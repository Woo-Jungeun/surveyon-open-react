import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSelector } from 'react-redux';
import DataHeader from '@/services/dataStatus/components/DataHeader';
import MapManagementPageModal from './MapManagementPageModal';
import { MapManagementPageApi } from './MapManagementPageApi';
import { modalContext } from "@/components/common/Modal.jsx";
import { loadingSpinnerContext } from "@/components/common/LoadingSpinner.jsx";
import { MapManagementContext, EDITABLE_FIELDS, SERVER_ERROR_FIELD_TO_COL, recalcVariables } from './MapManagementUtils';
import MapConfigTab from './MapConfigTab';
import ViewLabelTab from './ViewLabelTab';
import LogicCheckTab from './LogicCheckTab';
import AddLabelPopup from './AddLabelPopup';
import LogicEditPopup from './LogicEditPopup';
import MapConfigFilterPopup from '../../../../components/common/popup/MapConfigFilterPopup';
import DownloadModal from './DownloadModal';
import CustomDownloadModal from './CustomDownloadModal';
import UploadModal from './UploadModal';
import DataUpdateModal from './DataUpdateModal';
import RelabelModal from './RelabelModal';
import BatchMapEditModal from './BatchMapEditModal';
import OpenTypeCheckModal from './OpenTypeCheckModal';
import { Download, Upload, Tags, RefreshCw, FileSpreadsheet, FileCheck } from 'lucide-react';

import '../../../../assets/css/grid_vertical_borders.css';
import './MapManagementPage.css';

// ─────────────────────────────────────────────
// 메인 컴포넌트
// ─────────────────────────────────────────────
const MapManagementPage = () => {
    const { getMapVariables, srtTransfer, createCheckMapVariables, createMapVariables, updateMapVariables, updateMapLabels, createMapLabels, syncMap, updateMap, checkMapLabels, generateLogicChecks, runCheckLogic, fetchCheckLogicDetail, getCheckLogicFixForm, checkLogicOne, getCheckLogicSyntax, getVariableTitles, restoreExcelVersion } = MapManagementPageApi();
    const auth = useSelector((store) => store.auth);
    const modal = React.useContext(modalContext);
    const loadingSpinner = React.useContext(loadingSpinnerContext);

    // ── 상태 선언 ──
    const [variables, _setVariables] = useState([]);          // 현재 그리드 데이터
    const variablesRef = useRef([]);
    const setVariables = useCallback((updater) => {
        _setVariables((prev) => {
            const next = typeof updater === 'function' ? updater(prev) : updater;
            variablesRef.current = next;
            return next;
        });
    }, []);
    const newRowSeqRef = useRef(0);                           // 새 줄 고유 임시 음수 ID 시퀀스
    const [newRowErrors, setNewRowErrors] = useState({});     // create-check 904 셀별 오류 { [rowId]: { [colField]: message } }
    const [originalVariables, setOriginalVariables] = useState([]); // 조회 시점 원본 (변경 감지용)
    const [deletedIds, setDeletedIds] = useState([]);         // 삭제된 기존 변수 id 목록
    const [isDataLoaded, setIsDataLoaded] = useState(false);  // 초기 데이터 로드 완료 여부
    const [refreshKey, setRefreshKey] = useState(0);          // 재조회 트리거

    const [activeTab, setActiveTab] = useState('mapping');    // 'mapping' | 'category' | 'logic'
    const [isDetailed, setIsDetailed] = useState(false);      // 상세 설정 토글
    const [selectedVariableId, setSelectedVariableId] = useState(null); // 보기 레이블 탭에서 선택된 변수 id
    const [selectedVariableIds, setSelectedVariableIds] = useState([]); // 보기 레이블 탭에서 다중 선택된 변수 id 목록
    const [modalTargetIds, setModalTargetIds] = useState(null);          // 모달 오픈 시 적용 대상 변수 ID 목록
    const [editingRowId, setEditingRowId] = useState(null);   // 현재 편집 중인 행 id
    const [editingField, setEditingField] = useState(null);   // 현재 편집 진입 시 클릭한 필드명

    const [sidebarSearchQuery, setSidebarSearchQuery] = useState(''); // 변수 목록 검색어
    const [mappingSearchQuery, setMappingSearchQuery] = useState(''); // MAP 구성 탭 검색어

    const [editingCategoryPopupOpen, SetEditingCategoryPopupOpen] = useState(null); // 보기 변경 팝업
    const [editingLogicPopupOpen, setEditingLogicPopupOpen] = useState(null);       // 로직 변경 팝업
    const [downloadModalOpen, setDownloadModalOpen] = useState(false);              // 다운로드 모달 상태
    const [customDownloadModalOpen, setCustomDownloadModalOpen] = useState(false);  // 커스텀 다운로드 모달 상태
    const [customFilterInfo, setCustomFilterInfo] = useState(null);                 // 적용된 커스텀 추출 조건 상태
    const [uploadModalOpen, setUploadModalOpen] = useState(false);                  // 업로드 모달 상태
    const [dataUpdateModalOpen, setDataUpdateModalOpen] = useState(false);          //  데이터 등록 모달 상태
    const [reLabelModalOpen, setReLabelModalOpen] = useState(false);                // Re_Label 모달 상태
    const [addValueModalOpen, setAddValueModalOpen] = useState(false);              // 레이블 추가 팝업 상태
    const [batchMapEditModalOpen, setBatchMapEditModalOpen] = useState(false);      // 맵 세팅 관리 모달 상태
    const [openTypeCheckModalOpen, setOpenTypeCheckModalOpen] = useState(false);    // 오픈 유형 검사 모달 상태

    const [sort, setSort] = useState([]);
    const [filter, setFilter] = useState(null);
    const [skip, setSkip] = useState(0);
    const [pageSize, setPageSize] = useState(100);

    const [isForceDirty, setIsForceDirty] = useState(false);  // 자동생성 등으로 인한 강제 변경 활성화 플래그

    // ── 변경 감지 최적화 ──
    const originalMap = useMemo(() => {
        return new Map(originalVariables.map(v => [v.id, v]));
    }, [originalVariables]);

    const hasChanges = useMemo(() => {
        if (isForceDirty) return true;
        if (!isDataLoaded) return false;
        if (deletedIds.length > 0) return true;
        if (variables.some(v => v.isNew)) return true;

        // variables와 originalVariables의 개수가 다르면 (신규 추가 등) 변경 있음
        if (variables.length !== originalVariables.length) return true;

        return variables.some(v => {
            const orig = originalMap.get(v.id);
            if (!orig) return true;
            // 필드 비교 (최적화: 루프 대신 명시적 비교가 빠를 수 있으나, 가독성을 위해 maintain)
            return EDITABLE_FIELDS.some(f => v[f] !== orig[f]);
        });
    }, [variables, originalMap, deletedIds, isDataLoaded, isForceDirty]);

    const loadData = async () => {
        if (!auth?.user?.userId) return;
        const userId = auth.user.userId;
        const pn = sessionStorage.getItem('merge_pn') || sessionStorage.getItem('projectnum');
        if (!pn) {
            setIsDataLoaded(true);
            return;
        }

        try {
            loadingSpinner.show();
            const result = await getMapVariables.mutateAsync({ user: userId, pn });

            if (String(result?.success) === '777' && result?.resultjson?.variables) {
                const transformedData = result.resultjson.variables.map(item => {
                    const categoryStr = (item.labels || [])
                        .map(l => `${l.code}=${l.label}`)
                        .join(', ');

                    return {
                        id: item.id,
                        sysName: item.cQuestionVariable || '',
                        name: item.cQuestionVariable || '',
                        label: item.label || '',
                        reLabel: item.reLabel || '',
                        type: (item.type || 'single').toLowerCase(),
                        startPos: item.startPos || 0,
                        valLen: item.codeLen || 0,
                        valCnt: item.optCount || 0,
                        totalLen: item.totalLen || 0,
                        etcOpen: item.openRule || '',
                        logic: item.logicCheck || '',
                        excludeCode: item.excludeCode || '',
                        spssName: item.spssName || '',
                        decimal: item.decimalPlaces || 0,
                        memo: item.memo || '',
                        multiValChange: !!item.multiChange,
                        minQuestions: item.minAnswer || 0,
                        excludeOpenMerge: !!item.noOpenMerge,
                        isAiOpened: !!item.isAiOpened,
                        verificationVar: !!item.isValid,
                        excludeOutput: !!item.noOutput,
                        category: categoryStr,
                        labels: item.labels || [],
                        ranking: item.ranking || 0,
                        isBaked: (item.type || '').toLowerCase() === 'custom' ? false : !!item.isBaked,
                        isSilsa: (item.type || '').toLowerCase() === 'custom' ? false : !!(item.isBakedMng !== undefined ? item.isBakedMng : item.isSilsa)
                    };
                });

                const allZero = transformedData.every(v => v.startPos === 0);
                const finalData = allZero ? recalcVariables(transformedData, true) : transformedData;

                setVariables(finalData);
                setOriginalVariables(JSON.parse(JSON.stringify(finalData)));
                setNewRowErrors({});
                setSkip(prev => prev >= finalData.length ? 0 : prev);
            } else if (String(result?.success) !== '777') {
                const errorMsg = result?.errortext || result?.errorcontent || result?.message || "프로젝트 매핑 정보를 조회할 수 없습니다.";
                modal.showErrorAlert("에러", errorMsg);
                setVariables([]);
                setOriginalVariables([]);
            } else {
                setVariables([]);
                setOriginalVariables([]);
            }
        } catch (error) {
            console.error("맵 변수 조회 오류:", error);
            setVariables([]);
            setOriginalVariables([]);
            if (error?.response?.status === 404) {
                modal.showErrorAlert("알림", "프로젝트를 찾을 수 없습니다.");
            } else if (error?.response?.status === 400) {
                modal.showErrorAlert("알림", "잘못된 요청입니다.");
            } else {
                modal.showErrorAlert("에러", "맵 목록 조회 중 오류가 발생했습니다.");
            }
        } finally {
            setIsDataLoaded(true);
            loadingSpinner.hide();
        }
    };

    // ── 데이터 조회 ──
    useEffect(() => {
        loadData();
    }, [auth?.user?.userId, refreshKey]);

    useEffect(() => {
        const handlePageSelected = () => {
            setActiveTab('mapping');
            setRefreshKey(prev => prev + 1);
            setSkip(0);
        };
        const handleOpenUpload = () => setUploadModalOpen(true);
        window.addEventListener("pageSelected", handlePageSelected);
        window.addEventListener("openUploadModal", handleOpenUpload);
        return () => {
            window.removeEventListener("pageSelected", handlePageSelected);
            window.removeEventListener("openUploadModal", handleOpenUpload);
        };
    }, []);

    // 탭 변경 시 검색어 및 선택 항목 초기화
    useEffect(() => {
        setSidebarSearchQuery('');
        setMappingSearchQuery('');
        setSelectedVariableId(null);
        setSelectedVariableIds([]);
        setModalTargetIds(null);
    }, [activeTab]);

    // 보기 레이블 탭 진입 시 첫 번째 항목 자동 선택
    useEffect(() => {
        if (activeTab === 'category' && variables.length > 0 && !selectedVariableId) {
            setSelectedVariableId(variables[0].id);
        }
    }, [activeTab, variables, selectedVariableId]);

    const selectedVariable = variables.find(v => v.id === selectedVariableId) ?? null;

    const filteredMappingVariables = useMemo(() => {
        if (!mappingSearchQuery.trim()) return variables;
        const q = mappingSearchQuery.toLowerCase().trim();
        return variables.filter(v =>
            v.isNew ||
            (v.sysName && String(v.sysName).toLowerCase().includes(q)) ||
            (v.name && String(v.name).toLowerCase().includes(q)) ||
            (v.spssName && String(v.spssName).toLowerCase().includes(q)) ||
            (v.label && String(v.label).toLowerCase().includes(q)) ||
            (v.reLabel && String(v.reLabel).toLowerCase().includes(q))
        );
    }, [variables, mappingSearchQuery]);

    const handleMappingSearchChange = (query) => {
        setMappingSearchQuery(query);
        setSkip(0);
    };

    // 로직체크 → 맵의 그 문항 줄로 이동(변수명으로 찾기) + 로직 편집 팝업
    const goToVariableFromLogic = (name) => {
        const key = String(name || '').trim();
        if (!key) return false;
        const v = variables.find(x => x.name === key || x.sysName === key || x.spssName === key);
        if (!v) return false;
        setActiveTab('mapping');
        handleMappingSearchChange(v.name || v.sysName);
        setEditingRowId(v.id);
        setEditingLogicPopupOpen(v);
        return true;
    };

    // ── 핸들러 ──
    const pageChange = (event) => {
        setSkip(event.page.skip);
        setPageSize(event.page.take);
    };

    const handleCategorySave = (id, newCategoryStr) => {
        setVariables(variables.map(v => v.id === id ? { ...v, category: newCategoryStr } : v));
        SetEditingCategoryPopupOpen(null);
    };

    const handleLogicSave = (id, newLogicStr, info) => {
        setVariables(variables.map(v => v.id === id ? { ...v, logic: newLogicStr, logicInfo: info } : v));
        setEditingLogicPopupOpen(null);
    };

    // 로직 체크 탭 — check-logic/one 으로 서버에 저장된 뒤 화면 맵 상태만 맞춤 (저장 안 된 변경으로 잡히지 않게 원본도 같이)
    const applyLogicFromCheck = (id, newLogicStr, info) => {
        const patch = x => x.id === id ? { ...x, logic: newLogicStr, ...(info !== undefined ? { logicInfo: info } : {}) } : x;
        setVariables(prev => prev.map(patch));
        setOriginalVariables(prev => prev.map(patch));
    };

    const handleAddValueSave = (newLabels) => {
        let targetIds = [];
        if (modalTargetIds && modalTargetIds.length > 0) {
            targetIds = modalTargetIds;
        } else if (selectedVariableIds.length > 0) {
            targetIds = selectedVariableIds;
        } else if (selectedVariableId) {
            targetIds = [selectedVariableId];
        }

        if (targetIds.length === 0) return;

        const targetSet = new Set(targetIds);

        setVariables(prev => prev.map(v => {
            if (!targetSet.has(v.id)) return v;

            const existingLabels = v.labels || [];
            const existingLabelsMap = new Map();
            existingLabels.forEach(l => existingLabelsMap.set(l.code, l));

            const mergedLabels = newLabels.map(nl => {
                const existing = existingLabelsMap.get(nl.code);
                if (existing) {
                    return { ...existing, label: nl.label };
                }
                return nl;
            });

            const newCategoryStr = mergedLabels.map(l => `{${l.code};${l.label}}`).join('');
            return { ...v, labels: mergedLabels, category: newCategoryStr };
        }));

        setAddValueModalOpen(false);
    };

    const handleDeleteLabel = (codeToRemove) => {
        if (!selectedVariableId) return;
        const currentLabels = selectedVariable?.labels || [];
        const newLabels = currentLabels.filter(l => l.code !== codeToRemove);
        const newCategoryStr = newLabels.map(l => `{${l.code};${l.label}}`).join('');

        setVariables(variables.map(v =>
            v.id === selectedVariableId
                ? { ...v, labels: newLabels, category: newCategoryStr }
                : v
        ));
    };

    const clearFieldError = useCallback((rowId, colField) => {
        setNewRowErrors((prev) => {
            if (!prev[rowId]) return prev;
            if (!colField) {
                const next = { ...prev };
                delete next[rowId];
                return next;
            }
            if (!prev[rowId][colField]) return prev;
            const nextRowErrs = { ...prev[rowId] };
            delete nextRowErrs[colField];
            const next = { ...prev };
            if (Object.keys(nextRowErrs).length === 0) {
                delete next[rowId];
            } else {
                next[rowId] = nextRowErrs;
            }
            return next;
        });
    }, []);

    const handleDeleteVariable = useCallback((id) => {
        const target = variablesRef.current.find(v => v.id === id);
        if (!target) return;
        const isNew = !!target.isNew;

        let nextDeletedCount = deletedIds.length;
        if (!isNew) {
            nextDeletedCount += 1;
            setDeletedIds(prev => [...prev, id]);
        }

        clearFieldError(id);

        setVariables(prev => {
            const filtered = prev.filter(v => v.id !== id);
            // 새 줄이 모두 지워지고 기존 줄 삭제/순서변경/자리수 수정도 없다면 원본 시작 자리수·순서를 그대로 복원
            const hasRemainingNew = filtered.some(v => v.isNew);
            if (
                !hasRemainingNew &&
                nextDeletedCount === 0 &&
                filtered.length === originalVariables.length &&
                filtered.every((v, idx) => {
                    const orig = originalVariables[idx];
                    return orig && v.id === orig.id && v.valLen === orig.valLen && v.valCnt === orig.valCnt;
                })
            ) {
                return filtered.map((v, idx) => {
                    const orig = originalVariables[idx];
                    if (v.startPos === orig.startPos && v.totalLen === orig.totalLen && v.ranking === orig.ranking) {
                        return v;
                    }
                    return {
                        ...v,
                        startPos: orig.startPos,
                        totalLen: orig.totalLen,
                        ranking: orig.ranking,
                    };
                });
            }
            return recalcVariables(filtered, true);
        });
    }, [deletedIds.length, originalVariables, clearFieldError, setVariables]);

    const handleAddVariable = useCallback((afterId) => {
        const newId = --newRowSeqRef.current;
        let insertedIndex = 0;

        setVariables(prev => {
            const newRow = {
                id: newId,
                sysName: '',
                name: '',
                spssName: '',
                label: '',
                reLabel: '',
                type: 'single',
                startPos: 1,
                valLen: 1,
                valCnt: 1,
                totalLen: 1,
                etcOpen: '',
                logic: '',
                excludeCode: '',
                decimal: 0,
                memo: '',
                multiValChange: false,
                minQuestions: 0,
                excludeOpenMerge: false,
                isAiOpened: false,
                verificationVar: false,
                excludeOutput: false,
                category: '',
                labels: [],
                ranking: 1,
                isBaked: true,
                isSilsa: false,
                isNew: true,
            };

            let next;
            if (afterId != null) {
                const idx = prev.findIndex(v => v.id === afterId);
                if (idx !== -1) {
                    insertedIndex = idx + 1;
                    next = [...prev];
                    next.splice(insertedIndex, 0, newRow);
                } else {
                    insertedIndex = 0;
                    next = [newRow, ...prev];
                }
            } else {
                insertedIndex = 0;
                next = [newRow, ...prev];
            }

            return recalcVariables(next, true);
        });

        setEditingRowId(newId);
        setEditingField('sysName');
        setSkip((prevSkip) => {
            if (insertedIndex < prevSkip || insertedIndex >= prevSkip + pageSize) {
                return Math.floor(insertedIndex / pageSize) * pageSize;
            }
            return prevSkip;
        });
    }, [pageSize, setVariables]);



    const executeSave = async (showSuccessModal = true) => {
        try {
            const pn = sessionStorage.getItem('merge_pn') || sessionStorage.getItem('projectnum') || '';
            const userId = auth?.user?.userId || '';

            if (activeTab === 'category') {
                const originalMap = new Map(originalVariables.map(v => [v.id, v]));
                const variablesWithLabelChanges = variables.filter(v => {
                    if (v.isNew) return false;
                    const orig = originalMap.get(v.id);
                    if (!orig) return false;
                    return JSON.stringify(v.labels || []) !== JSON.stringify(orig.labels || []);
                });

                if (variablesWithLabelChanges.length === 0) {
                    if (showSuccessModal) modal.showAlert("알림", "변경된 데이터가 없습니다.", () => { });
                    return true;
                }

                let allSuccess = true;

                for (const v of variablesWithLabelChanges) {
                    const origLabels = originalMap.get(v.id)?.labels || [];
                    const currentLabels = v.labels || [];

                    const currentCodesSet = new Set(currentLabels.map(l => l.code));
                    const deletedLabelIds = origLabels
                        .filter(l => !currentCodesSet.has(l.code))
                        .map(l => l.id)
                        .filter(id => id != null);

                    const origLabelsMap = new Map(origLabels.map(l => [l.code, l]));
                    const updatedLabelPayloads = [];
                    const createdLabelPayloads = [];

                    currentLabels.forEach((l, index) => {
                        const orig = origLabelsMap.get(l.code);
                        const rankingVal = l.ranking !== undefined ? l.ranking : (orig?.ranking !== undefined ? orig.ranking : index + 1);

                        const isOpenVal = l.isOpen !== undefined ? l.isOpen : false;
                        const lenNumVal = l.lenNum || 0;
                        const isNumVal = l.isNum !== undefined ? l.isNum : false;

                        if (l.id) {
                            const isChanged = !orig ||
                                orig.label !== l.label ||
                                (orig.isOpen || false) !== isOpenVal ||
                                (orig.lenNum || 0) !== lenNumVal ||
                                (orig.isNum || false) !== isNumVal ||
                                (orig.ranking !== undefined ? orig.ranking : index + 1) !== rankingVal;

                            if (isChanged) {
                                updatedLabelPayloads.push({
                                    id: l.id,
                                    pn: l.pn || pn,
                                    variableId: v.id,
                                    code: l.code,
                                    label: l.label,
                                    isOpen: isOpenVal,
                                    lenNum: lenNumVal,
                                    isNum: isNumVal,
                                    ranking: rankingVal,
                                    createdAt: l.createdAt || new Date().toISOString(),
                                    updatedAt: new Date().toISOString()
                                });
                            }
                        } else {
                            createdLabelPayloads.push({
                                id: 0,
                                code: l.code,
                                label: l.label,
                                isOpen: isOpenVal,
                                lenNum: lenNumVal,
                                isNum: isNumVal,
                                ranking: rankingVal
                            });
                        }
                    });

                    // Update/Delete labels
                    if (updatedLabelPayloads.length > 0 || deletedLabelIds.length > 0) {
                        const payload = {
                            variableId: v.id,
                            user: userId,
                            updated: updatedLabelPayloads,
                            deleted: deletedLabelIds
                        };
                        const saveResult = await updateMapLabels.mutateAsync(payload);
                        if (!(String(saveResult?.success) === '777' || saveResult?.success === true)) {
                            allSuccess = false;
                            const errorMsg = saveResult?.errortext || saveResult?.errorcontent || saveResult?.message;
                            if (errorMsg) {
                                modal.showErrorAlert("에러", errorMsg);
                                return false;
                            }
                        }
                    }

                    // Create new labels
                    if (createdLabelPayloads.length > 0) {
                        const createPayload = {
                            variableId: v.id,
                            user: userId,
                            labels: createdLabelPayloads
                        };
                        const createResult = await createMapLabels.mutateAsync(createPayload);
                        if (!(String(createResult?.success) === '777' || createResult?.success === true)) {
                            allSuccess = false;
                            const errorMsg = createResult?.errortext || createResult?.errorcontent || createResult?.message;
                            if (errorMsg) {
                                modal.showErrorAlert("에러", errorMsg);
                                return false;
                            }
                        }
                    }
                }

                if (allSuccess) {
                    await loadData();
                    if (showSuccessModal) modal.showAlert("알림", "보기 레이블 정보가 저장되었습니다.");
                    return true;
                } else {
                    modal.showErrorAlert("에러", "일부 보기 레이블 저장 중 에러가 발생했습니다.");
                    return false;
                }
            }

            // 포커스 중인 입력창이 있으면 먼저 blur 커밋 후 최신 상태(variablesRef.current) 기준으로 저장
            if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') {
                document.activeElement.blur();
            }

            const currentVars = variablesRef.current;
            const originalMap = new Map(originalVariables.map(v => [v.id, v]));

            // 신규 행과 기존 행 분리 (새 줄은 절대 /map/variables/update 에 섞지 않음)
            const newRows = currentVars.filter(v => v.isNew);

            const parseRequiredInt = (val) => {
                if (val === '' || val === null || val === undefined) return null;
                const trimmed = String(val).trim();
                if (trimmed === '') return null;
                const n = Number(trimmed);
                return Number.isFinite(n) ? Math.trunc(n) : null;
            };

            const toUpdatePayload = (v) => ({
                id: v.id,
                projectId: 0,
                pn,
                sQuestionVariable: v.sysName || '',
                cQuestionVariable: v.name || v.sysName || '',
                label: v.label || '',
                reLabel: v.reLabel || '',
                type: v.type || '',
                startPos: Number(v.startPos) || 0,
                codeLen: Number(v.valLen) || 0,
                optCount: Number(v.valCnt) || 0,
                totalLen: Number(v.totalLen) || 0,
                openRule: v.etcOpen || '',
                logicCheck: v.logic || '',
                excludeCode: (v.excludeCode || '').replace(/\s+/g, ''),
                spssName: v.spssName || '',
                decimalPlaces: Number(v.decimal) || 0,
                memo: v.memo || '',
                multiChange: !!v.multiValChange,
                minAnswer: Number(v.minQuestions) || 0,
                noOpenMerge: !!v.excludeOpenMerge,
                isValid: !!v.verificationVar,
                noOutput: !!v.excludeOutput,
                ranking: Number(v.ranking) || 0,
                isBaked: String(v.type || '').toLowerCase() === 'custom' ? false : !!v.isBaked,
                isBakedMng: String(v.type || '').toLowerCase() === 'custom' ? false : !!v.isSilsa,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                labels: v.labels || []
            });

            let varsAfterCheck = currentVars;

            // ① 새 줄이 있으면 먼저 POST /map/variables/create-check 호출 (저장 안 함 · 시작 자리수/순서 제외)
            if (newRows.length > 0) {
                const checkVariables = newRows.map((v) => {
                    const rowDto = {
                        cQuestionVariable: String(v.sysName ?? v.name ?? ''),
                        label: String(v.label ?? ''),
                        type: String(v.type ?? ''),
                        codeLen: parseRequiredInt(v.valLen),
                        optCount: parseRequiredInt(v.valCnt),
                    };
                    if (v.spssName != null && String(v.spssName).trim() !== '') {
                        rowDto.spssName = String(v.spssName);
                    }
                    if (v.reLabel) rowDto.reLabel = String(v.reLabel);
                    if (v.etcOpen) rowDto.openRule = String(v.etcOpen);
                    if (v.logic) rowDto.logicCheck = String(v.logic);
                    if (v.excludeCode) rowDto.excludeCode = String(v.excludeCode).replace(/\s+/g, '');
                    if (v.memo) rowDto.memo = String(v.memo);
                    if (v.decimal !== '' && v.decimal != null && Number(v.decimal) !== 0) {
                        rowDto.decimalPlaces = Math.trunc(Number(v.decimal));
                    }
                    if (v.minQuestions !== '' && v.minQuestions != null && Number(v.minQuestions) !== 0) {
                        rowDto.minAnswer = Math.trunc(Number(v.minQuestions));
                    }
                    if (v.multiValChange) rowDto.multiChange = true;
                    if (v.excludeOpenMerge) rowDto.noOpenMerge = true;
                    if (v.verificationVar) rowDto.isValid = true;
                    if (v.excludeOutput) rowDto.noOutput = true;
                    rowDto.isBaked = String(v.type || '').toLowerCase() === 'custom' ? false : !!v.isBaked;
                    rowDto.isBakedMng = String(v.type || '').toLowerCase() === 'custom' ? false : !!v.isSilsa;
                    return rowDto;
                });

                const checkRequest = {
                    pn,
                    user: userId,
                    variables: checkVariables,
                    ...(deletedIds.length > 0 ? { deletedIds } : {}),
                };

                const checkRes = await createCheckMapVariables(checkRequest);

                // ② 904 / 900 / 909 / 500 등 검사 미통과 → 아무것도 저장하지 않고 서버 문장 + 셀별 빨간 오류 표시
                if (String(checkRes?.success) !== '777') {
                    const checkRows = checkRes?.resultjson?.check?.rows;
                    if (Array.isArray(checkRows)) {
                        const errMap = {};
                        let firstFailedRowId = null;
                        let needsDefaultCols = false;
                        let needsDetailedCols = false;

                        checkRows.forEach((cr) => {
                            const targetNewRow = newRows[cr?.index];
                            if (!targetNewRow || !Array.isArray(cr?.errors) || cr.errors.length === 0) return;
                            if (firstFailedRowId === null) firstFailedRowId = targetNewRow.id;

                            const rowFieldErrs = {};
                            cr.errors.forEach((errObj) => {
                                const colKey = SERVER_ERROR_FIELD_TO_COL[errObj?.field] || errObj?.field;
                                if (!colKey) return;
                                if (colKey === 'valLen' || colKey === 'valCnt') needsDefaultCols = true;
                                if (['reLabel', 'excludeCode', 'memo'].includes(colKey)) needsDetailedCols = true;
                                if (errObj?.message) {
                                    rowFieldErrs[colKey] = rowFieldErrs[colKey]
                                        ? `${rowFieldErrs[colKey]}\n${errObj.message}`
                                        : errObj.message;
                                }
                            });

                            if (Object.keys(rowFieldErrs).length > 0) {
                                errMap[targetNewRow.id] = rowFieldErrs;
                            }
                        });

                        setNewRowErrors(errMap);

                        if (needsDefaultCols && isDetailed) {
                            setIsDetailed(false);
                        } else if (needsDetailedCols && !isDetailed && !needsDefaultCols) {
                            setIsDetailed(true);
                        }

                        if (firstFailedRowId !== null) {
                            if (mappingSearchQuery.trim()) setMappingSearchQuery('');
                            const fullIdx = currentVars.findIndex(v => v.id === firstFailedRowId);
                            if (fullIdx !== -1) {
                                const targetSkip = Math.floor(fullIdx / pageSize) * pageSize;
                                setSkip(targetSkip);
                            }
                            setEditingRowId(firstFailedRowId);
                        }
                    }

                    const checkErrMsg =
                        checkRes?.message ||
                        checkRes?.resultjson?.errorcontent ||
                        checkRes?.errorcontent ||
                        checkRes?.errortext ||
                        '새 변수 검사를 통과하지 못했습니다.';
                    modal.showErrorAlert("알림", checkErrMsg);
                    return false;
                }

                // ③ 777 통과 → 서버가 돌려준 variable(SPSS명 · totalLen · 기본값 채워진 줄)과 화면의 startPos · ranking 정렬 후 POST /map/variables/create
                setNewRowErrors({});
                const passedRows = Array.isArray(checkRes?.resultjson?.rows) ? checkRes.resultjson.rows : [];
                const passedVarByIndex = new Map(passedRows.map((r) => [r.index, r.variable]));

                let newOrderCursor = 0;
                varsAfterCheck = recalcVariables(
                    currentVars.map((v) => {
                        if (!v.isNew) return v;
                        const myIndex = newOrderCursor++;
                        const sv = passedVarByIndex.get(myIndex);
                        if (!sv) return v;
                        return {
                            ...v,
                            valLen: sv.codeLen ?? (Number(v.valLen) || 0),
                            valCnt: sv.optCount ?? (Number(v.valCnt) || 0),
                            totalLen: sv.totalLen ?? ((Number(v.valLen) || 0) * (Number(v.valCnt) || 0)),
                        };
                    }),
                    true
                );

                const syncedNewRows = varsAfterCheck.filter((v) => v.isNew);
                const createVariablesList = passedRows.map((r) => {
                    const localNew = syncedNewRows[r.index];
                    return {
                        ...r.variable,
                        pn,
                        startPos: Number(localNew?.startPos) || 1,
                        ranking: Number(localNew?.ranking) || (r.index + 1),
                    };
                });

                const createPayload = {
                    pn,
                    user: userId,
                    variables: createVariablesList,
                };
                const createResult = await createMapVariables.mutateAsync(createPayload);
                if (String(createResult?.success) !== '777') {
                    // create 실패 시 update 를 부르지 않고 서버 문장 그대로 알림
                    const errorMsg =
                        createResult?.message ||
                        createResult?.resultjson?.errorcontent ||
                        createResult?.errorcontent ||
                        createResult?.errortext ||
                        '새 변수 저장에 실패했습니다.';
                    modal.showErrorAlert("에러", errorMsg);
                    return false;
                }
            }

            // ④ 수정된 기존 행(밀린 시작 자리수 · 순서 포함) + 삭제된 기존 행 → POST /map/variables/update (새 줄은 절대 넣지 않음)
            const modifiedRows = varsAfterCheck.filter(v => {
                if (v.isNew) return false;
                const orig = originalMap.get(v.id);
                if (!orig) return false;
                return EDITABLE_FIELDS.some(f => v[f] !== orig[f]);
            });

            let updateResult = null;
            if (modifiedRows.length > 0 || deletedIds.length > 0) {
                const updatePayload = {
                    pn,
                    user: userId,
                    updated: modifiedRows.map(v => toUpdatePayload(v)),
                    deleted: deletedIds,
                };
                updateResult = await updateMapVariables.mutateAsync(updatePayload);
                if (!(String(updateResult?.success) === '777' || updateResult?.success === true)) {
                    const errorMsg =
                        updateResult?.message ||
                        updateResult?.resultjson?.errorcontent ||
                        updateResult?.errorcontent ||
                        updateResult?.errortext ||
                        '맵 변경사항 저장에 실패했습니다.';
                    modal.showErrorAlert("에러", errorMsg);
                    return false;
                }
            }

            // ⑤ 모두 성공 → POST /read 로 맵 새로고침 (새 줄이 id 를 받아 변수명 잠금으로 전환)
            setDeletedIds([]);
            setNewRowErrors({});
            setIsForceDirty(false);
            await loadData();
            try {
                await syncMap.mutateAsync({ user: userId, pn });
            } catch (err) {
                console.error("Map sync error:", err);
            }
            if (showSuccessModal) {
                const extraMessages = updateResult?.resultjson?.messages;
                if (Array.isArray(extraMessages) && extraMessages.length > 0) {
                    modal.showAlert("알림", extraMessages.join('\n'));
                } else {
                    modal.showAlert("알림", "저장되었습니다.");
                }
            }
            return true;
        } catch (e) {
            console.error('저장 오류:', e);
            modal.showErrorAlert("에러", "저장 중 오류가 발생했습니다.");
            return false;
        }
    };

    const handleSave = () => {
        if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }
        modal.showConfirm("알림", "변경사항을 저장하시겠습니까?", {
            btns: [
                { title: "취소", click: () => { } },
                { title: "확인", click: () => executeSave(true) },
            ]
        });
    };

    // 커스텀 다운로드 열기 — 서버는 저장된 맵(문항 이름) 기준으로 조건을 확인하므로, 저장 안 된 변경이 있으면 먼저 안내
    const handleOpenCustomDownload = () => {
        if (!hasChanges) {
            setCustomDownloadModalOpen(true);
            return;
        }
        modal.showConfirm(
            "알림",
            "저장하지 않은 맵 변경 사항이 있습니다.\n커스텀 다운로드는 저장된 맵 기준으로 응답을 찾으므로 먼저 저장해 주세요.",
            {
                btns: [
                    { title: "취소", click: () => { } },
                    {
                        title: "저장 후 열기",
                        click: async () => {
                            const success = await executeSave(false);
                            if (success) setCustomDownloadModalOpen(true);
                        }
                    }
                ]
            }
        );
    };

    const handleUpdateMap = () => {
        modal.showConfirm("알림", "큐마의 최신맵으로 대체됩니다.\n주의사항 : 설문온 맵작성에서 설정한 옵션들은 모두 초기화됩니다.", {
            btns: [
                { title: "취소", click: () => { } },
                { title: "확인", click: () => executeUpdateMap() },
            ]
        });
    };

    const executeUpdateMap = async () => {
        const pn = sessionStorage.getItem('merge_pn') || sessionStorage.getItem('projectnum');
        const userId = auth?.user?.userId || '';

        if (!pn) {
            modal.showErrorAlert("알림", "프로젝트 정보를 찾을 수 없습니다.");
            return;
        }

        let myConnectionId = null;
        let connection = null;
        if (window.signalR) {
            try {
                const baseUrl = window.API_CONFIG?.API_BASE_URL_DATAMANAGEMENT || "";
                let hubUrl = baseUrl.replace(/\/+$/, '') + "/hubs/task-progress";
                if (!hubUrl.startsWith('http')) {
                    hubUrl = window.location.origin + hubUrl;
                }

                connection = new window.signalR.HubConnectionBuilder()
                    .withUrl(hubUrl)
                    .withAutomaticReconnect()
                    .configureLogging(window.signalR.LogLevel.None)
                    .build();

                await connection.start();
                myConnectionId = connection.connectionId;
            } catch (e) {
                console.error("SignalR Connection Error in Map Refresh:", e);
            }
        }

        try {
            const payload = {
                pn,
                user: userId,
                bakeTarget: "both"
            };
            if (myConnectionId) {
                payload.connectionId = myConnectionId;
            }

            const res = await updateMap.mutateAsync(payload);

            if (String(res?.success) === '777') {
                modal.showAlert("알림", "맵 새로고침이 완료되었습니다.");
                loadData();
            } else {
                modal.showErrorAlert("에러", res?.message || "맵 새로고침 중 오류가 발생했습니다.");
            }
        } catch (error) {
            console.error("Map refresh error:", error);
            modal.showErrorAlert("에러", "맵 새로고침 요청 중 오류가 발생했습니다.");
        } finally {
            if (connection) {
                try {
                    connection.stop();
                } catch (e) {
                    console.error(e);
                }
            }
        }
    };

    const handleTabChange = async (targetTab) => {
        if (targetTab === activeTab) return;

        if (hasChanges) {
            const action = await new Promise((resolve) => {
                modal.showConfirm("알림", "저장하지 않은 변경 사항이 있습니다.\n이동하시겠습니까?", {
                    btns: [
                        { title: "취소", click: () => resolve("cancel") },
                        { title: "이동", click: () => resolve("go") },
                        { title: "저장 후 이동", click: () => resolve("saveThenGo") }
                    ]
                });
            });

            if (action === "cancel") {
                return;
            } else if (action === "go") {
                // 변경 무시: 원본 데이터로 되돌림
                setVariables(originalVariables.map(v => ({ ...v })));
                setDeletedIds([]);
                setNewRowErrors({});
                setSelectedVariableId(null);
                setSidebarSearchQuery('');
                setActiveTab(targetTab);
            } else if (action === "saveThenGo") {
                const success = await executeSave(false);
                if (success) {
                    setSelectedVariableId(null);
                    setSidebarSearchQuery('');
                    setActiveTab(targetTab);
                }
            }
        } else {
            setActiveTab(targetTab);
        }
    };

    const moveVariable = useCallback((fromIndex, toIndex) => {
        setVariables(prev => {
            const newVariables = [...prev];
            const [moved] = newVariables.splice(fromIndex, 1);
            newVariables.splice(toIndex, 0, moved);
            return recalcVariables(newVariables, true);
        });
    }, []);

    const contextValue = useMemo(() => ({
        variables,
        setVariables,
        originalMap,
        newRowErrors,
        clearFieldError,
        editingRowId,
        setEditingRowId,
        editingField,
        setEditingField,
        SetEditingCategoryPopupOpen,
        setEditingLogicPopupOpen,
        isDetailed,
        onAdd: handleAddVariable,
        onDelete: handleDeleteVariable,
        moveVariable,
        setIsForceDirty,
        refreshData: () => setRefreshKey(prev => prev + 1)
    }), [variables, setVariables, originalMap, newRowErrors, clearFieldError, editingRowId, editingField, isDetailed, handleAddVariable, handleDeleteVariable, moveVariable, setIsForceDirty]);

    // ── 렌더 ──
    return (
        <MapManagementContext.Provider value={contextValue}>
            <div className="variable-page" data-theme="data-management">
                <DataHeader
                    title="맵 관리"
                    saveButtonLabel="변경사항 저장"
                    onSave={activeTab === 'logic' ? undefined : handleSave}  // 로직체크는 바로 저장 → 버튼 숨김
                    saveButtonDisabled={false}
                >
                    {activeTab === 'mapping' && (
                        <>
                            {/* <button
                                className="data-header-btn"
                                onClick={() => setReLabelModalOpen(true)}
                                style={{
                                    height: '32px',
                                    padding: '0 12px',
                                    border: '1px solid #16a34a',
                                    background: '#fff',
                                    color: '#16a34a',
                                    marginRight: '8px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px'
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#f0faf5'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = '#fff'; }}
                            >
                                <Tags size={16} />
                                Re_Label
                            </button> */}
                            {/* <button
                                className="data-header-btn"
                                onClick={handleUpdateMap}
                                title="큐마의 최신맵으로 대체됩니다."
                                style={{
                                    height: '32px',
                                    padding: '0 12px',
                                    border: '1px solid #16a34a',
                                    background: '#fff',
                                    color: '#16a34a',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px'
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#f0faf5'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = '#fff'; }}
                            >
                                <RefreshCw size={16} />
                                맵 새로고침
                            </button> */}
                            <button
                                className="data-header-btn"
                                onClick={() => setBatchMapEditModalOpen(true)}
                                style={{
                                    height: '32px',
                                    padding: '0 12px',
                                    border: '1px solid #16a34a',
                                    background: '#fff',
                                    color: '#16a34a',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px'
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#f0faf5'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = '#fff'; }}
                            >
                                <FileSpreadsheet size={16} />
                                맵 세팅 관리
                            </button>
                            {/* 세로 구분선 (맵 세팅 vs 오픈 유형 검사) */}
                            <div style={{
                                width: '1px',
                                height: '16px',
                                backgroundColor: '#cbd5e1',
                                margin: '0 4px',
                                alignSelf: 'center'
                            }}></div>
                            <button
                                className="data-header-btn"
                                onClick={() => setOpenTypeCheckModalOpen(true)}
                                style={{
                                    height: '32px',
                                    padding: '0 12px',
                                    border: '1px solid #16a34a',
                                    background: '#fff',
                                    color: '#16a34a',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px'
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#f0faf5'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = '#fff'; }}
                            >
                                <FileCheck size={16} />
                                오픈 유형 검사
                            </button>
                            {/* 세로 구분선 1 및 데이터 등록 버튼 (servername이 NEW일 경우에만 표출) */}
                            {(sessionStorage.getItem("servername") || sessionStorage.getItem("serverName") || "").toUpperCase() === "NEW" && (
                                <>
                                    <div style={{
                                        width: '1px',
                                        height: '16px',
                                        backgroundColor: '#cbd5e1',
                                        margin: '0 4px',
                                        alignSelf: 'center'
                                    }}></div>
                                    <button
                                        className="data-header-btn"
                                        onClick={() => setDataUpdateModalOpen(true)}
                                        style={{
                                            height: '32px',
                                            padding: '0 12px',
                                            border: '1px solid #16a34a',
                                            background: '#fff',
                                            color: '#16a34a',
                                        }}
                                        onMouseEnter={e => { e.currentTarget.style.background = '#f0faf5'; }}
                                        onMouseLeave={e => { e.currentTarget.style.background = '#fff'; }}
                                    >
                                        <Upload size={16} />
                                        데이터 등록
                                    </button>
                                </>
                            )}
                            <button
                                className="data-header-btn"
                                onClick={() => setDownloadModalOpen(true)}
                                style={{
                                    height: '32px',
                                    padding: '0 12px',
                                    border: '1px solid #16a34a',
                                    background: '#fff',
                                    color: '#16a34a',
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#f0faf5'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = '#fff'; }}
                            >
                                <Download size={16} />
                                다운로드
                            </button>
                            {/* 세로 구분선 2 */}
                            <div style={{
                                width: '1px',
                                height: '16px',
                                backgroundColor: '#cbd5e1',
                                margin: '0 4px',
                                alignSelf: 'center'
                            }}></div>
                        </>
                    )}
                </DataHeader>


                <div className="variable-page-content">
                    {/* 탭 버튼 */}
                    <div className="tab-container">
                        <button
                            className={`tab-btn ${activeTab === 'mapping' ? 'active' : ''}`}
                            onClick={() => handleTabChange('mapping')}
                        >
                            MAP 구성
                        </button>
                        <button
                            className={`tab-btn ${activeTab === 'category' ? 'active' : ''}`}
                            onClick={() => handleTabChange('category')}
                        >
                            보기 레이블
                        </button>
                        <button
                            id="map-tab-logic-check"
                            className={`tab-btn ${activeTab === 'logic' ? 'active' : ''}`}
                            onClick={() => handleTabChange('logic')}
                        >
                            로직 체크
                        </button>
                        {/* 탭 바로 옆 주요 액션 자리 (교차 검증 재실행 느낌) */}
                        <div id="map-tab-action" style={{ display: 'flex', alignItems: 'center', marginLeft: '12px', alignSelf: 'center' }} />
                        {/* 탭별 도구 자리 — 로직 체크 탭이 판정 정보·버튼을 여기에 그림 */}
                        <div id="map-tab-extra" style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', minWidth: 0, alignSelf: 'center' }} />
                    </div>

                    {activeTab === 'logic' ? (
                        <LogicCheckTab
                            variables={variables}
                            auth={auth}
                            generateLogicChecks={generateLogicChecks}
                            runCheckLogic={runCheckLogic}
                            fetchCheckLogicDetail={fetchCheckLogicDetail}
                            getCheckLogicFixForm={getCheckLogicFixForm}
                            getVariableTitles={getVariableTitles}
                            restoreExcelVersion={restoreExcelVersion}
                            onMapReload={loadData}
                            onGoToVariable={goToVariableFromLogic}
                            onLogicSaved={applyLogicFromCheck}
                            checkLogicOne={checkLogicOne}
                            getCheckLogicSyntax={getCheckLogicSyntax}
                        />
                    ) : activeTab === 'mapping' ? (
                        <MapConfigTab
                            variables={filteredMappingVariables}
                            isDetailed={isDetailed}
                            setIsDetailed={setIsDetailed}
                            sort={sort}
                            filter={filter}
                            setSort={setSort}
                            setFilter={setFilter}
                            skip={skip}
                            pageSize={pageSize}
                            pageChange={pageChange}
                            setEditingRowId={setEditingRowId}
                            searchQuery={mappingSearchQuery}
                            setSearchQuery={handleMappingSearchChange}
                        />
                    ) : (
                        <ViewLabelTab
                            variables={variables}
                            sidebarSearchQuery={sidebarSearchQuery}
                            setSidebarSearchQuery={setSidebarSearchQuery}
                            selectedVariableId={selectedVariableId}
                            setSelectedVariableId={setSelectedVariableId}
                            selectedVariableIds={selectedVariableIds}
                            setSelectedVariableIds={setSelectedVariableIds}
                            setModalTargetIds={setModalTargetIds}
                            selectedVariable={selectedVariable}
                            SetEditingCategoryPopupOpen={SetEditingCategoryPopupOpen}
                            setAddValueModalOpen={setAddValueModalOpen}
                            handleDeleteLabel={handleDeleteLabel}
                            auth={auth}
                            checkMapLabels={checkMapLabels}
                            hasChanges={hasChanges}
                        />
                    )}
                </div>

                {/* 기존 보기(카테고리) 편집 팝업 */}
                {editingCategoryPopupOpen && (
                    <MapManagementPageModal
                        variable={editingCategoryPopupOpen}
                        onClose={() => SetEditingCategoryPopupOpen(null)}
                        onSave={handleCategorySave}
                    />
                )}

                {/* 로직 편집 팝업 */}
                {editingLogicPopupOpen && (
                    <MapConfigFilterPopup
                        auth={auth}
                        pageId={sessionStorage.getItem('merge_pn') || sessionStorage.getItem('projectnum')}
                        initialVariables={[]}
                        variablesList={variables}
                        initialLogic={editingLogicPopupOpen.logic}
                        initialInfo={editingLogicPopupOpen.logicInfo}
                        title={`로직 검수 설정 - ${editingLogicPopupOpen?.sysName || editingLogicPopupOpen?.title || editingLogicPopupOpen?.id}`}
                        onClose={() => setEditingLogicPopupOpen(null)}
                        onSave={(varId, logicStr, varLabel, info) => {
                            handleLogicSave(editingLogicPopupOpen.id, logicStr, info);
                        }}
                    />
                )}

                {/* 레이블 팝업 (textarea) */}
                <AddLabelPopup
                    isOpen={addValueModalOpen}
                    onClose={() => {
                        setAddValueModalOpen(false);
                        setModalTargetIds(null);
                    }}
                    onSave={handleAddValueSave}
                    initialLabels={selectedVariable?.labels}
                    targetCount={modalTargetIds ? modalTargetIds.length : (selectedVariableIds.length > 0 ? selectedVariableIds.length : (selectedVariableId ? 1 : 0))}
                />

                {/* 다운로드 모달 */}
                <DownloadModal
                    isOpen={downloadModalOpen}
                    onClose={() => setDownloadModalOpen(false)}
                    onCustomDownload={handleOpenCustomDownload}
                    customFilterInfo={customFilterInfo}
                    onClearCustomFilter={() => setCustomFilterInfo(null)}
                />

                {/* 커스텀 다운로드 모달 */}
                <CustomDownloadModal
                    isOpen={customDownloadModalOpen}
                    onClose={() => setCustomDownloadModalOpen(false)}
                    onCloseAll={() => {
                        setCustomDownloadModalOpen(false);
                        setDownloadModalOpen(false);
                    }}
                    variables={variables}
                    customFilterInfo={customFilterInfo}
                    onApplyCustomFilter={(info) => setCustomFilterInfo(info)}
                    onClearCustomFilter={() => setCustomFilterInfo(null)}
                />

                {/* 업로드 모달 */}
                <UploadModal
                    isOpen={uploadModalOpen}
                    onClose={() => setUploadModalOpen(false)}
                    refreshData={() => setRefreshKey(prev => prev + 1)}
                />

                {/*  데이터 등록 모달 */}
                <DataUpdateModal
                    isOpen={dataUpdateModalOpen}
                    onClose={() => setDataUpdateModalOpen(false)}
                    refreshData={() => setRefreshKey(prev => prev + 1)}
                    onOpenBatchMapEdit={() => setBatchMapEditModalOpen(true)}
                />

                {/* Re_Label 모달 (데이터업데이트 구조 완전복붙형) */}
                <RelabelModal
                    isOpen={reLabelModalOpen}
                    onClose={() => setReLabelModalOpen(false)}
                    refreshData={() => setRefreshKey(prev => prev + 1)}
                />

                {/* 맵 세팅 관리 모달 */}
                <BatchMapEditModal
                    isOpen={batchMapEditModalOpen}
                    onClose={() => setBatchMapEditModalOpen(false)}
                    variables={variables}
                    hasChanges={hasChanges}
                    refreshData={() => setRefreshKey(prev => prev + 1)}
                    openOpenTypeCheckModal={() => setOpenTypeCheckModalOpen(true)}
                />

                {/* 오픈 유형 검사 및 교정 모달 */}
                <OpenTypeCheckModal
                    isOpen={openTypeCheckModalOpen}
                    onClose={() => setOpenTypeCheckModalOpen(false)}
                    refreshData={() => setRefreshKey(prev => prev + 1)}
                />
            </div>
        </MapManagementContext.Provider>
    );
};

export default MapManagementPage;
