import React, { useState, useEffect, useContext, useCallback, useMemo, useRef, forwardRef, useImperativeHandle } from 'react';
import { useSelector } from 'react-redux';
import {
    Search, X,
    Loader2, ChevronLeft, ChevronRight, ChevronUp, ChevronDown
} from 'lucide-react';
import { DpRequestPageApi } from '../DpRequestPageApi';
import { loadingSpinnerContext } from '@/components/common/LoadingSpinner.jsx';
import { modalContext } from '@/components/common/Modal.jsx';
import {
    FAMILY_META,
    COMBO_SHARED_CSS,
    getComboVarBadgeProps,
    formatSplitMetricLabel,
    extractBaseMismatchInfo,
    createDefaultComboSpec,
    normalizeComboSpec,
    applySourceVarSelectionToSpec,
    validateComboSpec,
    ComboPreviewTable,
    ComboConfigCenterPanel,
} from './comboSummaryShared';

const FAMILY_FILTER_TABS = [
    { key: 'all', label: '전체' },
    { key: 'scale', label: '척도' },
    { key: 'rank', label: '순위' },
    { key: 'numeric', label: '숫자오픈' },
    { key: 'choice', label: '단일·복수' },
];

const ComboSummaryTab = forwardRef(({ initialEditComboId = '', onUnsavedChange, onRefresh, onComboCountChange }, ref) => {
    const auth = useSelector((store) => store.auth);
    const loadingSpinner = useContext(loadingSpinnerContext);
    const modal = useContext(modalContext);
    const {
        getSummaryComboList,
        previewSummaryCombo,
        saveSummaryCombo,
        deleteSummaryCombo,
    } = DpRequestPageApi();

    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [isSavedListOpen, setIsSavedListOpen] = useState(true);
    const [leftMode, setLeftMode] = useState('questions'); // 'questions' | 'bundles'
    const [familyFilter, setFamilyFilter] = useState('all');
    const [varSearch, setVarSearch] = useState('');

    const [comboSpecs, setComboSpecs] = useState([]);
    const [defaultBannerId, setDefaultBannerId] = useState('');
    const [bannerCandidates, setBannerCandidates] = useState([]);
    const [sourceVariables, setSourceVariables] = useState([]);
    const [recommendedBundles, setRecommendedBundles] = useState([]);
    const [uiSettings, setUiSettings] = useState(null);

    const [spec, setSpec] = useState(() => createDefaultComboSpec(''));
    const [displayPolicy, setDisplayPolicy] = useState({ show_n: true, show_percent: true });

    const [previewData, setPreviewData] = useState(null);
    const [activePreviewIdx, setActivePreviewIdx] = useState(0);
    const [isPreviewLoading, setIsPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState('');

    const previewSeqRef = useRef(0);
    const isInitialLoadRef = useRef(true);
    const isFetchingListRef = useRef(false);
    const pendingEditIdRef = useRef(initialEditComboId || '');
    const latestCtxRef = useRef({});
    latestCtxRef.current = {
        getSummaryComboList,
        previewSummaryCombo,
        saveSummaryCombo,
        deleteSummaryCombo,
        loadingSpinner,
        modal,
        onUnsavedChange,
        onRefresh,
        onComboCountChange,
    };

    const sourceVarMap = useMemo(() => {
        const m = new Map();
        sourceVariables.forEach(v => {
            if (v?.id) m.set(v.id, v);
        });
        return m;
    }, [sourceVariables]);

    const validation = useMemo(() => validateComboSpec(spec), [spec]);

    // 초기 목록 로드 (1회 호출 보장)
    const fetchComboInit = useCallback(async (preserveCurrentSpec = false) => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user || isFetchingListRef.current) return;

        isFetchingListRef.current = true;
        const ctx = latestCtxRef.current;
        ctx.loadingSpinner.show();
        try {
            const res = await ctx.getSummaryComboList.mutateAsync({ pageid: pageId, user });
            const payload = res?.data?.resultjson || res?.resultjson || res?.data || res || {};

            const loadedSpecs = Array.isArray(payload.combo_specs) ? payload.combo_specs : [];
            const defBanner = payload.default_banner_id || '';
            const candidates = Array.isArray(payload.banner_candidates) ? payload.banner_candidates : [];
            const srcVars = Array.isArray(payload.source_variables) ? payload.source_variables : [];
            const bundles = Array.isArray(payload.recommended_bundles) ? payload.recommended_bundles : [];

            setComboSpecs(loadedSpecs);
            setDefaultBannerId(defBanner);
            setBannerCandidates(candidates);
            setSourceVariables(srcVars);
            setRecommendedBundles(bundles);
            setUiSettings(payload.ui_settings || null);
            latestCtxRef.current.onComboCountChange?.(loadedSpecs.length);

            if (!preserveCurrentSpec) {
                isInitialLoadRef.current = true;
                const jumpId = pendingEditIdRef.current;
                const matchedJumpSpec = jumpId ? loadedSpecs.find(s => s.id === jumpId) : null;
                pendingEditIdRef.current = '';
                if (matchedJumpSpec) {
                    setSpec(normalizeComboSpec(matchedJumpSpec, defBanner));
                    setIsSavedListOpen(true);
                } else {
                    setSpec(createDefaultComboSpec(defBanner));
                    setIsSavedListOpen(loadedSpecs.length > 0);
                }
                latestCtxRef.current.onUnsavedChange?.(false);
            }
        } catch (err) {
            console.error('fetchComboInit failed:', err);
            latestCtxRef.current.modal.showAlert('오류', err?.response?.data?.message || err?.message || '문항 조합 요약표 정보를 불러오지 못했습니다.');
        } finally {
            isFetchingListRef.current = false;
            latestCtxRef.current.loadingSpinner.hide();
        }
    }, [auth?.user?.userId]);

    useEffect(() => {
        fetchComboInit(false);
        const handlePageSelected = () => fetchComboInit(false);
        window.addEventListener('pageSelected', handlePageSelected);
        return () => window.removeEventListener('pageSelected', handlePageSelected);
    }, [fetchComboInit]);

    // 디바운스(280ms) 실시간 미리보기 호출
    useEffect(() => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) return;

        if (!Array.isArray(spec.source_var_ids) || spec.source_var_ids.length === 0) {
            setPreviewData(null);
            setPreviewError('');
            setIsPreviewLoading(false);
            return;
        }

        if (validation.scaleOverlapError) {
            setPreviewError(validation.scaleOverlapError);
            setIsPreviewLoading(false);
            return;
        }

        const seq = ++previewSeqRef.current;
        setIsPreviewLoading(true);
        setPreviewError('');

        const timer = setTimeout(async () => {
            try {
                const res = await latestCtxRef.current.previewSummaryCombo.mutateAsync({
                    pageid: pageId,
                    user,
                    spec,
                    filter_expression: null,
                    weight_col: null,
                    display_policy: displayPolicy,
                    ui_settings: uiSettings,
                });
                if (seq !== previewSeqRef.current) return;

                if (res?.success !== undefined && String(res.success) !== '777' && res?.status !== 'success') {
                    setPreviewError(res?.message || res?.Message || '미리보기 계산에 실패했습니다.');
                    setPreviewData(null);
                } else {
                    const data = res?.data?.resultjson || res?.resultjson || res?.data || res || {};
                    setPreviewData(data);
                    setActivePreviewIdx(prev => {
                        const len = Array.isArray(data.tables) ? data.tables.length : 0;
                        return prev < len ? prev : 0;
                    });
                }
            } catch (err) {
                if (seq !== previewSeqRef.current) return;
                setPreviewError(err?.response?.data?.message || err?.message || '미리보기 호출 중 오류가 발생했습니다.');
            } finally {
                if (seq === previewSeqRef.current) {
                    setIsPreviewLoading(false);
                }
            }
        }, 280);

        return () => clearTimeout(timer);
    }, [auth?.user?.userId, spec, displayPolicy, uiSettings, validation.scaleOverlapError]);

    const handleSpecChange = useCallback((updater) => {
        setSpec(prev => {
            const next = typeof updater === 'function' ? updater(prev) : updater;
            if (next.question_family && next.question_family !== prev.question_family) {
                setFamilyFilter(curFilter => (curFilter === 'all' ? 'all' : next.question_family));
            }
            return next;
        });
        if (!isInitialLoadRef.current) {
            latestCtxRef.current.onUnsavedChange?.(true);
        }
        isInitialLoadRef.current = false;
    }, []);

    const handleFamilyFilterClick = useCallback((nextKey) => {
        setFamilyFilter(nextKey);
        if (nextKey !== 'all') {
            setSpec(prev => {
                if (prev.question_family === nextKey) return prev;
                // 이미 선택된 문항들이 다른 유형인 경우에만 선택 유지 여부에 따라 옵션 탭 동기화
                const hasSelected = Array.isArray(prev.source_var_ids) && prev.source_var_ids.length > 0;
                if (!hasSelected) {
                    return { ...prev, question_family: nextKey };
                }
                const allMatchNext = prev.source_var_ids.every(id => sourceVarMap.get(id)?.question_family === nextKey);
                if (allMatchNext) {
                    return { ...prev, question_family: nextKey };
                }
                // 다른 유형 탭으로 필터를 바꾼 경우 새 유형 기준으로 전환 가능하도록 옵션 탭도 함께 전환
                return { ...prev, question_family: nextKey };
            });
        }
    }, [sourceVarMap]);

    const handleToggleSourceVar = useCallback((varId) => {
        isInitialLoadRef.current = false;
        setSpec(prev => {
            const cur = prev.source_var_ids || [];
            const nextIds = cur.includes(varId)
                ? cur.filter(id => id !== varId)
                : [...cur, varId];
            return applySourceVarSelectionToSpec(prev, nextIds, sourceVarMap, defaultBannerId);
        });
        latestCtxRef.current.onUnsavedChange?.(true);
    }, [defaultBannerId, sourceVarMap]);

    const handleSelectBundle = useCallback((bundle) => {
        if (!bundle || !Array.isArray(bundle.source_var_ids)) return;
        isInitialLoadRef.current = false;
        const base = createDefaultComboSpec(defaultBannerId);
        const next = applySourceVarSelectionToSpec(
            { ...base, name: bundle.title || '' },
            bundle.source_var_ids,
            sourceVarMap,
            defaultBannerId,
            {
                fromRecommendedBundle: true,
                forcedFamily: bundle.question_family || undefined,
            }
        );
        setSpec(next);
        latestCtxRef.current.onUnsavedChange?.(true);
    }, [defaultBannerId, sourceVarMap]);

    const handleCreateNew = useCallback(() => {
        isInitialLoadRef.current = true;
        setSpec(createDefaultComboSpec(defaultBannerId));
        setPreviewData(null);
        setPreviewError('');
        latestCtxRef.current.onUnsavedChange?.(false);
    }, [defaultBannerId]);

    const handleLoadSavedSpec = useCallback((savedSpec) => {
        isInitialLoadRef.current = true;
        setSpec(normalizeComboSpec(savedSpec, defaultBannerId));
        setActivePreviewIdx(0);
        latestCtxRef.current.onUnsavedChange?.(false);
    }, [defaultBannerId]);

    const handleSaveCombo = useCallback(async () => {
        const isEditingExisting = Boolean(spec.id);
        const check = validateComboSpec(spec);
        const ctx = latestCtxRef.current;
        if (!check.valid) {
            ctx.modal.showAlert('알림', check.message);
            return false;
        }

        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) {
            ctx.modal.showAlert('알림', '사용자 정보나 페이지 정보를 확인할 수 없습니다.');
            return false;
        }

        ctx.loadingSpinner.show();
        let savedOk = false;
        let savedStubCount = 1;
        try {
            const res = await ctx.saveSummaryCombo.mutateAsync({
                pageid: pageId,
                user,
                spec,
            });
            if (res?.success !== undefined && String(res.success) !== '777' && res?.status !== 'success') {
                ctx.modal.showAlert('오류', res?.message || res?.Message || '문항 조합 요약표 저장에 실패했습니다.');
                return false;
            }
            const payload = res?.data?.resultjson || res?.resultjson || res?.data || res || {};
            const updatedList = Array.isArray(payload.combo_specs) ? payload.combo_specs : comboSpecs;
            if (comboSpecs.length === 0 && updatedList.length > 0) {
                setIsSavedListOpen(true);
            }
            setComboSpecs(updatedList);
            ctx.onComboCountChange?.(updatedList.length);

            // 저장 완료 후에는 기존 요약표를 덮어쓰지 않도록 항상 새 요약표 작성 상태(id: "")로 초기화
            isInitialLoadRef.current = true;
            setSpec(createDefaultComboSpec(defaultBannerId));
            setPreviewData(null);
            setPreviewError('');
            setActivePreviewIdx(0);

            savedStubCount = Array.isArray(payload.stub_ids) ? payload.stub_ids.length : 1;
            ctx.onUnsavedChange?.(false);
            await ctx.onRefresh?.();
            savedOk = true;
        } catch (err) {
            console.error('handleSaveCombo error:', err);
            ctx.modal.showAlert('오류', err?.response?.data?.message || err?.message || '문항 조합 요약표 저장 중 오류가 발생했습니다.');
            return false;
        } finally {
            ctx.loadingSpinner.hide();
        }

        if (savedOk) {
            setTimeout(() => {
                latestCtxRef.current.modal.showAlert(
                    '알림',
                    isEditingExisting
                        ? `문항 조합 요약표 수정 내용이 저장되어 스터브(${savedStubCount}개)에 반영되었습니다.`
                        : `새 문항 조합 요약표가 생성되어 스터브(${savedStubCount}개)에 반영되었습니다.`
                );
            }, 60);
        }
        return true;
    }, [auth?.user?.userId, comboSpecs, defaultBannerId, spec]);

    useImperativeHandle(ref, () => ({
        save: async () => {
            if (!Array.isArray(spec.source_var_ids) || spec.source_var_ids.length === 0) {
                latestCtxRef.current.onUnsavedChange?.(false);
                latestCtxRef.current.modal.showAlert('알림', '문항 조합 요약표 목록이 이미 저장되어 있습니다.');
                return true;
            }
            return handleSaveCombo();
        },
    }), [handleSaveCombo, spec.source_var_ids]);

    const handleDeleteCombo = useCallback((targetId, targetTitle) => {
        if (!targetId) return;
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) return;

        latestCtxRef.current.modal.showConfirm(
            '알림',
            `'${targetTitle || targetId}' 요약표와 연결된 스터브를 함께 삭제하시겠습니까?`,
            {
                btns: [
                    { title: '취소', click: () => { } },
                    {
                        title: '삭제',
                        click: async () => {
                            const ctx = latestCtxRef.current;
                            ctx.loadingSpinner.show();
                            let isDeleted = false;
                            try {
                                const res = await ctx.deleteSummaryCombo.mutateAsync({
                                    pageid: pageId,
                                    user,
                                    id: targetId,
                                });
                                if (res?.success !== undefined && String(res.success) !== '777' && res?.status !== 'success') {
                                    ctx.modal.showAlert('오류', res?.message || res?.Message || '삭제 처리에 실패했습니다.');
                                    return;
                                }
                                const payload = res?.data?.resultjson || res?.resultjson || res?.data || res || {};
                                const nextSpecs = Array.isArray(payload.combo_specs)
                                    ? payload.combo_specs
                                    : comboSpecs.filter(item => item.id !== targetId);
                                setComboSpecs(nextSpecs);
                                ctx.onComboCountChange?.(nextSpecs.length);

                                if (spec.id === targetId) {
                                    isInitialLoadRef.current = true;
                                    if (nextSpecs.length > 0) {
                                        setSpec(normalizeComboSpec(nextSpecs[0], defaultBannerId));
                                    } else {
                                        setSpec(createDefaultComboSpec(defaultBannerId));
                                    }
                                    ctx.onUnsavedChange?.(false);
                                }
                                await ctx.onRefresh?.();
                                isDeleted = true;
                            } catch (err) {
                                console.error('handleDeleteCombo error:', err);
                                ctx.modal.showAlert('오류', err?.response?.data?.message || err?.message || '삭제 중 오류가 발생했습니다.');
                            } finally {
                                ctx.loadingSpinner.hide();
                            }
                            if (isDeleted) {
                                setTimeout(() => {
                                    latestCtxRef.current.modal.showAlert('알림', '문항 조합 요약표가 삭제되었습니다.');
                                }, 60);
                            }
                        }
                    }
                ]
            }
        );
    }, [auth?.user?.userId, comboSpecs, defaultBannerId, spec.id]);

    const filteredSourceVars = useMemo(() => {
        const kw = varSearch.trim().toLowerCase();
        return sourceVariables.filter(v => {
            if (!v) return false;
            if (familyFilter !== 'all' && v.question_family !== familyFilter) return false;
            if (kw) {
                const hay = `${v.spss_name || ''} ${v.id || ''} ${v.label || ''}`.toLowerCase();
                if (!hay.includes(kw)) return false;
            }
            return true;
        });
    }, [sourceVariables, familyFilter, varSearch]);

    const filteredBundles = useMemo(() => {
        const kw = varSearch.trim().toLowerCase();
        return recommendedBundles.filter(b => {
            if (!b) return false;
            if (familyFilter !== 'all' && b.question_family !== familyFilter) return false;
            if (kw) {
                const hay = `${b.title || ''} ${b.badge || ''}`.toLowerCase();
                if (!hay.includes(kw)) return false;
            }
            return true;
        });
    }, [recommendedBundles, familyFilter, varSearch]);

    const previewTables = Array.isArray(previewData?.tables) ? previewData.tables : [];
    const currentPreviewTable = previewTables[activePreviewIdx] || previewTables[0] || null;
    const hasPreviewTable = Boolean(
        currentPreviewTable?.entry?.result?.columns?.length ||
        currentPreviewTable?.entry?.result?.rows?.length
    );
    const headerBadges = Array.isArray(previewData?.option_badges)
        ? previewData.option_badges
        : (Array.isArray(currentPreviewTable?.option_badges) ? currentPreviewTable.option_badges : []);
    const baseMismatchInfo = extractBaseMismatchInfo(
        currentPreviewTable?.entry?.result?.is_base_mismatch ??
        currentPreviewTable?.is_base_mismatch ??
        previewData?.is_base_mismatch
    );
    const showBaseMismatchBadge = Boolean(
        baseMismatchInfo?.hasMismatch &&
        !headerBadges.some(b => String(b).includes('Base 불일치'))
    );

    return (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: '12px', margin: '14px 16px 16px 16px', overflow: 'hidden' }}>
            <style>{COMBO_SHARED_CSS}</style>

            {/* Pane 1: 좌측 문항 선택 (전체 문항 | 추천 묶음 2탭 분리 · 단일 스크롤) */}
            {!isSidebarOpen ? (
                <div
                    onClick={() => setIsSidebarOpen(true)}
                    title="문항 선택 패널 열기"
                    style={{
                        width: '36px',
                        height: '100%',
                        background: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '10px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        paddingTop: '12px',
                        cursor: 'pointer',
                        flexShrink: 0,
                    }}
                >
                    <ChevronRight size={16} color="#475569" />
                </div>
            ) : (
                <div className="srt-combo-pane-card" style={{ width: '315px', height: '100%', minHeight: 0, flexShrink: 0 }}>
                    <div className="srt-combo-pane-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                            <span className="srt-combo-step-badge">1</span>
                            <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>문항 선택</span>
                            {(spec.source_var_ids || []).length > 0 && (
                                <button
                                    type="button"
                                    title="클릭하여 선택 전체 해제"
                                    onClick={() => handleSpecChange(prev => ({ ...prev, source_var_ids: [] }))}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        padding: '2px 7px',
                                        borderRadius: '999px',
                                        background: 'var(--srt-primary-50)',
                                        color: 'var(--srt-primary-700)',
                                        border: '1px solid var(--srt-primary-200)',
                                        whiteSpace: 'nowrap',
                                        cursor: 'pointer'
                                    }}
                                >
                                    <span style={{ fontSize: '11px' }}>{(spec.source_var_ids || []).length}개 선택</span>
                                    <X size={11} />
                                </button>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsSidebarOpen(false)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', display: 'flex', color: '#64748b' }}
                            title="패널 접기"
                        >
                            <ChevronLeft size={16} />
                        </button>
                    </div>

                    {/* 좌측 메인 2탭: 전체 문항 vs 추천 묶음 */}
                    <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#ffffff', flexShrink: 0 }}>
                        <button
                            type="button"
                            onClick={() => setLeftMode('questions')}
                            style={{
                                flex: 1,
                                height: '36px',
                                border: 'none',
                                borderBottom: leftMode === 'questions' ? '2px solid var(--srt-primary-600, #2563eb)' : '2px solid transparent',
                                background: 'transparent',
                                color: leftMode === 'questions' ? 'var(--srt-primary-700, #1d4ed8)' : '#64748b',
                                fontSize: '12.5px',
                                fontWeight: leftMode === 'questions' ? 700 : 600,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '5px',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            <span style={{ fontSize: '12.5px' }}>전체 문항</span>
                            <span style={{ fontSize: '11px', color: leftMode === 'questions' ? 'var(--srt-primary-600)' : '#94a3b8' }}>
                                {filteredSourceVars.length}
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setLeftMode('bundles')}
                            style={{
                                flex: 1,
                                height: '36px',
                                border: 'none',
                                borderBottom: leftMode === 'bundles' ? '2px solid var(--srt-primary-600, #2563eb)' : '2px solid transparent',
                                background: 'transparent',
                                color: leftMode === 'bundles' ? 'var(--srt-primary-700, #1d4ed8)' : '#64748b',
                                fontSize: '12.5px',
                                fontWeight: leftMode === 'bundles' ? 700 : 600,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '5px',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            <span style={{ fontSize: '12.5px' }}>추천 묶음</span>
                            <span style={{ fontSize: '11px', color: leftMode === 'bundles' ? 'var(--srt-primary-600)' : '#94a3b8' }}>
                                {filteredBundles.length}
                            </span>
                        </button>
                    </div>

                    {/* 유형 필터 탭 + 검색창 */}
                    <div style={{ padding: '10px 12px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
                        <div style={{ display: 'flex', gap: '3px', background: '#eef2f6', padding: '3px', borderRadius: '7px', overflowX: 'auto' }}>
                            {FAMILY_FILTER_TABS.map(tab => {
                                const active = familyFilter === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => handleFamilyFilterClick(tab.key)}
                                        style={{
                                            flex: 1,
                                            height: '25px',
                                            padding: '0 6px',
                                            borderRadius: '5px',
                                            fontSize: '11.5px',
                                            fontWeight: active ? 700 : 600,
                                            whiteSpace: 'nowrap',
                                            cursor: 'pointer',
                                            border: active ? '1px solid var(--srt-primary-200, #bfdbfe)' : '1px solid transparent',
                                            background: active ? '#ffffff' : 'transparent',
                                            color: active ? 'var(--srt-primary-700, #1d4ed8)' : '#64748b',
                                            boxShadow: active ? '0 1px 2px rgba(15, 23, 42, 0.06)' : 'none',
                                        }}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>
                        <div className="dp-search-input-wrapper" style={{ width: '100%', marginBottom: 0 }}>
                            <Search size={14} className="dp-search-input-icon" />
                            <input
                                type="text"
                                placeholder={leftMode === 'bundles' ? '추천 묶음 검색...' : '변수명 또는 라벨 검색...'}
                                value={varSearch}
                                onChange={(e) => setVarSearch(e.target.value)}
                                className="dp-search-input"
                                style={{ background: '#ffffff' }}
                            />
                        </div>
                    </div>

                    {/* 단일 풀높이 스크롤 영역 */}
                    <div style={{ flex: 1, overflowY: 'auto', minHeight: 0, padding: '8px 10px 12px 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {leftMode === 'questions' ? (
                            <>
                                {filteredSourceVars.map(v => {
                                    const isSelected = (spec.source_var_ids || []).includes(v.id);
                                    const badge = getComboVarBadgeProps(v);

                                    return (
                                        <div
                                            key={v.id}
                                            onClick={() => handleToggleSourceVar(v.id)}
                                            style={{
                                                padding: '10px 12px',
                                                borderRadius: '8px',
                                                border: isSelected ? '1.5px solid var(--srt-primary-400, #60a5fa)' : '1px solid #cbd5e1',
                                                background: isSelected ? 'color-mix(in srgb, var(--srt-primary-50, #eff6ff) 60%, #ffffff)' : '#ffffff',
                                                cursor: 'pointer',
                                                userSelect: 'none',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '10px',
                                                transition: 'border-color 0.12s, background-color 0.12s',
                                            }}
                                        >
                                            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.38, wordBreak: 'keep-all' }}>
                                                    {v.label || v.spss_name || v.id}
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#94a3b8', lineHeight: 1.2 }}>
                                                        {v.spss_name || v.id}
                                                    </span>
                                                    {v.has_filter_condition && (
                                                        <span
                                                            title={v.condition_summary || '필터 조건 있음'}
                                                            style={{ fontSize: '10px', fontWeight: 600, padding: '0px 5px', borderRadius: '4px', background: '#f1f5f9', color: '#64748b' }}
                                                        >
                                                            조건
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <span className={`question-type-badge ${badge.cls}`} style={{ flexShrink: 0 }}>
                                                {badge.text}
                                            </span>
                                        </div>
                                    );
                                })}
                                {filteredSourceVars.length === 0 && (
                                    <div style={{ padding: '32px 8px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                                        조건에 맞는 문항이 없습니다.
                                    </div>
                                )}
                            </>
                        ) : (
                            <>
                                {filteredBundles.map(bundle => {
                                    const bIds = bundle.source_var_ids || [];
                                    const curIds = spec.source_var_ids || [];
                                    const isBundleActive = bIds.length > 0 && bIds.length === curIds.length && bIds.every((id, i) => curIds[i] === id);
                                    const fMeta = FAMILY_META[bundle.question_family] || FAMILY_META.choice;
                                    const badgeCls = bundle.question_family === 'scale'
                                        ? 'scale'
                                        : (bundle.question_family === 'rank'
                                            ? 'rank'
                                            : (bundle.question_family === 'numeric' ? 'open-num' : 'single'));
                                    const varCodesText = bIds.map(id => sourceVarMap.get(id)?.spss_name || id).join(', ');
                                    const subInfoText = bundle.badge && bundle.badge !== fMeta.label
                                        ? (varCodesText ? `${bundle.badge} · ${varCodesText}` : bundle.badge)
                                        : varCodesText;

                                    return (
                                        <div
                                            key={bundle.id}
                                            onClick={() => handleSelectBundle(bundle)}
                                            title={varCodesText ? `${bundle.title}\n포함 문항: ${varCodesText}` : bundle.title}
                                            style={{
                                                padding: '10px 12px',
                                                borderRadius: '8px',
                                                border: isBundleActive ? '1.5px solid var(--srt-primary-400, #60a5fa)' : '1px solid #cbd5e1',
                                                background: isBundleActive ? 'color-mix(in srgb, var(--srt-primary-50, #eff6ff) 60%, #ffffff)' : '#ffffff',
                                                cursor: 'pointer',
                                                userSelect: 'none',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '10px',
                                                transition: 'border-color 0.12s, background-color 0.12s',
                                            }}
                                        >
                                            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.38, wordBreak: 'keep-all' }}>
                                                    {bundle.title}
                                                </div>
                                                {subInfoText && (
                                                    <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#94a3b8', lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                        {subInfoText}
                                                    </div>
                                                )}
                                            </div>
                                            <span className={`question-type-badge ${badgeCls}`} style={{ flexShrink: 0 }}>
                                                {fMeta.label}
                                            </span>
                                        </div>
                                    );
                                })}
                                {filteredBundles.length === 0 && (
                                    <div style={{ padding: '32px 8px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                                        추천 문항 묶음이 없습니다.
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Pane 2: 중앙 요약 구성 · 배너 · 출력 설정 */}
            <div className="srt-combo-pane-card" style={{ width: '380px', height: '100%', minHeight: 0, flexShrink: 0, background: '#f8fafc' }}>
                <div className="srt-combo-pane-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <span className="srt-combo-step-badge">2</span>
                        <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>요약 구성 · 배너 설정</span>
                        {spec.id && (
                            <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', background: 'var(--srt-primary-50)', color: 'var(--srt-primary-700)', border: '1px solid var(--srt-primary-200)', whiteSpace: 'nowrap' }}>
                                편집 중
                            </span>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={handleCreateNew}
                        style={{
                            fontSize: '11.5px',
                            fontWeight: 600,
                            color: spec.id ? 'var(--srt-primary-700, #1d4ed8)' : '#475569',
                            background: spec.id ? 'var(--srt-primary-50, #eff6ff)' : '#f8fafc',
                            border: spec.id ? '1px solid var(--srt-primary-200, #bfdbfe)' : '1px solid #cbd5e1',
                            borderRadius: '5px',
                            cursor: 'pointer',
                            padding: '4px 10px',
                            whiteSpace: 'nowrap',
                        }}
                        title={spec.id ? '편집을 취소하고 새 요약표 작성으로 전환' : '새 요약표 작성으로 초기화'}
                    >
                        {spec.id ? '편집 취소' : '초기화'}
                    </button>
                </div>

                <div style={{ flex: 1, overflowY: 'auto', minHeight: 0, padding: '12px' }}>
                    <ComboConfigCenterPanel
                        spec={spec}
                        onChangeSpec={handleSpecChange}
                        bannerCandidates={bannerCandidates}
                        sourceVariables={sourceVariables}
                        previewTables={previewTables}
                        validation={validation}
                    />
                </div>

                <div style={{ padding: '10px 12px', background: '#ffffff', borderTop: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    {spec.id && (
                        <button
                            type="button"
                            onClick={() => handleDeleteCombo(spec.id, spec.name)}
                            style={{
                                height: '36px',
                                padding: '0 14px',
                                borderRadius: '7px',
                                border: '1px solid #fecaca',
                                background: '#ffffff',
                                color: '#dc2626',
                                fontSize: '12.5px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            삭제
                        </button>
                    )}
                    <button
                        type="button"
                        className="srt-combo-primary-btn"
                        disabled={!validation.valid}
                        title={!validation.valid ? validation.message : undefined}
                        onClick={handleSaveCombo}
                        style={{ flex: 1 }}
                    >
                        <span style={{ fontSize: '13px' }}>
                            {(spec.source_var_ids || []).length === 0
                                ? '좌측에서 문항을 선택해주세요'
                                : !validation.valid
                                    ? '옵션 설정을 확인해주세요'
                                    : spec.id
                                        ? '수정 저장 및 스터브 반영'
                                        : '요약표 저장 및 스터브 반영'}
                        </span>
                    </button>
                </div>
            </div>

            {/* Pane 3: 우측 실시간 미리보기 + 저장된 문항 조합 요약표 목록 */}
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '12px', height: '100%', minHeight: 0 }}>
                {/* 상단: 실시간 미리보기 카드 */}
                <div className="srt-combo-pane-card" style={{ flex: 1, minHeight: 0 }}>
                    <div className="srt-combo-pane-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span className="srt-combo-step-badge">3</span>
                            <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>실시간 미리보기</span>
                            {isPreviewLoading && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', color: 'var(--srt-primary-600)', whiteSpace: 'nowrap' }}>
                                    <Loader2 size={13} className="animate-spin" /> 계산 중...
                                </span>
                            )}
                        </div>
                        {hasPreviewTable && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                <button
                                    type="button"
                                    className={`srt-combo-pill ${displayPolicy.show_percent ? 'active' : ''}`}
                                    onClick={() => setDisplayPolicy(prev => ({ ...prev, show_percent: !prev.show_percent }))}
                                >
                                    비율(%)
                                </button>
                                <button
                                    type="button"
                                    className={`srt-combo-pill ${displayPolicy.show_n ? 'active' : ''}`}
                                    onClick={() => setDisplayPolicy(prev => ({ ...prev, show_n: !prev.show_n }))}
                                >
                                    사례수(N)
                                </button>
                            </div>
                        )}
                    </div>

                    {/* 배지 및 앵커 위치 표시 바 */}
                    {(headerBadges.length > 0 || showBaseMismatchBadge || previewData?.anchor_label) && (
                        <div style={{ padding: '8px 14px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', flexShrink: 0 }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
                                {headerBadges.map((badge, bIdx) => (
                                    <span
                                        key={bIdx}
                                        style={{
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            padding: '2px 8px',
                                            borderRadius: '999px',
                                            background: 'var(--srt-primary-50, #eff6ff)',
                                            color: 'var(--srt-primary-700, #1d4ed8)',
                                            border: '1px solid var(--srt-primary-200, #bfdbfe)',
                                        }}
                                    >
                                        {badge}
                                    </span>
                                ))}
                                {showBaseMismatchBadge && (
                                    <span
                                        title={baseMismatchInfo.tooltip}
                                        style={{
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            padding: '2px 8px',
                                            borderRadius: '999px',
                                            background: '#fffbeb',
                                            color: '#b45309',
                                            border: '1px solid #fde68a',
                                        }}
                                    >
                                        Base 불일치
                                    </span>
                                )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', color: '#475569', fontWeight: 600 }}>
                                {previewData?.anchor_label && (
                                    <span style={{ fontSize: '11.5px', whiteSpace: 'nowrap' }}>
                                        배치 위치: {previewData.anchor_label}
                                    </span>
                                )}
                                {previewData?.expected_stub_count !== undefined && (
                                    <span style={{ fontSize: '11.5px', color: 'var(--srt-primary-700)', whiteSpace: 'nowrap' }}>
                                        · {previewData.output_mode === 'split' ? `분리 스터브 ${previewData.expected_stub_count}개` : '통합 스터브 1개'} 생성
                                    </span>
                                )}
                            </div>
                        </div>
                    )}

                    {/* 분리(split) 다중 테이블 탭 전환 + 선택된 표 제목 인라인 연동 */}
                    {previewTables.length > 1 && (
                        <div style={{ padding: '6px 14px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', flexShrink: 0, background: '#ffffff' }}>
                            <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', alignItems: 'center' }}>
                                {previewTables.map((tbl, idx) => {
                                    const shortTab = formatSplitMetricLabel(tbl.split_metric_key, tbl, sourceVarMap);
                                    const fullTitle = tbl.title || tbl.entry?.table_name || `표 ${idx + 1}`;
                                    return (
                                        <button
                                            key={tbl.stub_id || idx}
                                            type="button"
                                            title={fullTitle}
                                            className={`srt-combo-pill ${activePreviewIdx === idx ? 'active' : ''}`}
                                            onClick={() => setActivePreviewIdx(idx)}
                                        >
                                            {shortTab}
                                        </button>
                                    );
                                })}
                            </div>
                            {currentPreviewTable?.split_metric_key && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: '220px', flex: '0 1 320px' }}>
                                    <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', whiteSpace: 'nowrap' }}>표 제목</span>
                                    <input
                                        type="text"
                                        value={spec.split_title_overrides?.[currentPreviewTable.split_metric_key] ?? ''}
                                        placeholder={currentPreviewTable.title || currentPreviewTable.entry?.table_name || ''}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            const mKey = currentPreviewTable.split_metric_key;
                                            handleSpecChange(prev => {
                                                const nextMap = { ...(prev.split_title_overrides || {}) };
                                                if (!val) delete nextMap[mKey];
                                                else nextMap[mKey] = val;
                                                return { ...prev, split_title_overrides: nextMap };
                                            });
                                        }}
                                        style={{ flex: 1, height: '26px', padding: '0 8px', border: '1px solid #cbd5e1', borderRadius: '5px', fontSize: '11.5px', color: '#0f172a', minWidth: 0, outline: 'none' }}
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    {/* 미리보기 테이블 본문 */}
                    <div style={{ flex: 1, minHeight: 0, minWidth: 0, overflow: 'auto', padding: '14px' }}>
                        {previewError ? (
                            <div style={{ padding: '16px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', fontSize: '12.5px', fontWeight: 600 }}>
                                {previewError}
                            </div>
                        ) : (
                            <ComboPreviewTable
                                tableResult={currentPreviewTable?.entry?.result}
                                displayPolicy={displayPolicy}
                            />
                        )}
                    </div>
                </div>

                {/* 하단: 생성된 문항 조합 요약표 목록 (접기/펼치기 아코디언) */}
                <div
                    className="srt-combo-pane-card"
                    style={{
                        height: !isSavedListOpen ? '40px' : (comboSpecs.length === 0 ? '104px' : '205px'),
                        flexShrink: 0,
                        transition: 'height 0.18s ease',
                    }}
                >
                    <div
                        className="srt-combo-pane-header"
                        onClick={() => setIsSavedListOpen(prev => !prev)}
                        style={{
                            height: '40px',
                            cursor: 'pointer',
                            userSelect: 'none',
                            borderBottom: isSavedListOpen ? '1px solid #e2e8f0' : 'none',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                            <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                                생성된 문항 조합 요약표 목록
                            </span>
                            <span style={{
                                fontSize: '12px',
                                fontWeight: 600,
                                color: '#64748b',
                            }}>
                                {comboSpecs.length}개
                            </span>
                        </div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#64748b' }}>
                            <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748b' }}>
                                {isSavedListOpen ? '접기' : '펼치기'}
                            </span>
                            {isSavedListOpen ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
                        </div>
                    </div>
                    {isSavedListOpen && (
                    <div style={{ flex: 1, overflowY: 'auto', padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {comboSpecs.length === 0 ? (
                            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '12px' }}>
                                아직 생성된 문항 조합 요약표가 없습니다.
                            </div>
                        ) : (
                            comboSpecs.map(item => {
                                const isCurrent = spec.id && spec.id === item.id;
                                const fMeta = FAMILY_META[item.question_family] || FAMILY_META.choice;
                                const modeLabel = item.layout_mode === 'side_by_side'
                                    ? '항목열 나란히 (통합 1개)'
                                    : (item.output_mode === 'split' ? '배너별 보기 (분리)' : '배너별 보기 (통합 1개)');
                                const varLabels = (item.source_var_ids || []).map(vid => sourceVarMap.get(vid)?.spss_name || vid).join(', ');

                                return (
                                    <div
                                        key={item.id}
                                        onClick={() => (isCurrent ? handleCreateNew() : handleLoadSavedSpec(item))}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '10px',
                                            padding: '7px 12px',
                                            borderRadius: '7px',
                                            border: isCurrent ? '1px solid var(--srt-primary-400, #60a5fa)' : '1px solid #e2e8f0',
                                            background: isCurrent ? 'color-mix(in srgb, var(--srt-primary-50, #eff6ff) 45%, #ffffff)' : '#f8fafc',
                                            cursor: 'pointer',
                                            userSelect: 'none',
                                            transition: 'border-color 0.12s, background-color 0.12s',
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1, flexWrap: 'wrap' }}>
                                            <span className={`question-type-badge ${fMeta.cls || 'single'}`} style={{ flexShrink: 0 }}>
                                                {fMeta.label}
                                            </span>
                                            <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: '2px' }}>
                                                {item.name || item.id}
                                            </span>
                                            <span style={{ fontSize: '11px', fontWeight: 600, padding: '1px 8px', borderRadius: '999px', background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0', flexShrink: 0 }}>
                                                {modeLabel}
                                            </span>
                                            {varLabels && (
                                                <span style={{ fontSize: '11.5px', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: '2px' }}>
                                                    ({varLabels})
                                                </span>
                                            )}
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                            <button
                                                type="button"
                                                className="srt-combo-outline-btn"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (isCurrent) handleCreateNew();
                                                    else handleLoadSavedSpec(item);
                                                }}
                                                style={{
                                                    height: '26px',
                                                    padding: '0 10px',
                                                    fontSize: '11.5px',
                                                    ...(isCurrent ? {
                                                        borderColor: 'var(--srt-primary-300, #93c5fd)',
                                                        background: 'var(--srt-primary-50, #eff6ff)',
                                                        color: 'var(--srt-primary-700, #1d4ed8)',
                                                        fontWeight: 700,
                                                    } : {}),
                                                }}
                                            >
                                                {isCurrent ? '편집 취소' : '편집'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleDeleteCombo(item.id, item.name);
                                                }}
                                                style={{
                                                    height: '26px',
                                                    padding: '0 10px',
                                                    borderRadius: '6px',
                                                    border: '1px solid #fecaca',
                                                    background: '#ffffff',
                                                    color: '#dc2626',
                                                    fontSize: '11.5px',
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                삭제
                                            </button>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                    )}
                </div>
            </div>
        </div>
    );
});

export default ComboSummaryTab;
