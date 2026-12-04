import React, { useState, useEffect, useContext, useCallback, useMemo, useRef } from 'react';
import { useSelector } from 'react-redux';
import { X, Loader2, Search, Check, Plus, Trash2, Info, ArrowUpRight } from 'lucide-react';
import '@/components/common/popup/ConditionBuilderPopup.css';
import { DpRequestPageApi } from '../DpRequestPageApi';
import { loadingSpinnerContext } from '@/components/common/LoadingSpinner.jsx';
import { modalContext } from '@/components/common/Modal.jsx';
import {
    COMBO_SHARED_CSS,
    ComboCheckbox,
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

const KIND_LABELS = {
    combo: '문항 조합 요약표',
    scale: '척도 요약표',
    open: '숫자 요약표',
};

const SummaryQuickEditModal = ({ show, stubItem, onClose, onSaved, onJumpToSummaryEditor }) => {
    const auth = useSelector((store) => store.auth);
    const loadingSpinner = useContext(loadingSpinnerContext);
    const modal = useContext(modalContext);
    const {
        getSummaryItemDetail,
        saveSummaryItem,
        previewSummaryCombo,
    } = DpRequestPageApi();

    const [isLoadingDetail, setIsLoadingDetail] = useState(false);
    const [summaryKind, setSummaryKind] = useState('combo');
    const [summaryRefId, setSummaryRefId] = useState('');
    const [siblingStubIds, setSiblingStubIds] = useState([]);
    const [bannerCandidates, setBannerCandidates] = useState([]);
    const [sourceVariables, setSourceVariables] = useState([]);
    const [defaultBannerId, setDefaultBannerId] = useState('');

    // combo 전용 상태
    const [comboSpec, setComboSpec] = useState(() => createDefaultComboSpec(''));
    const [varSearch, setVarSearch] = useState('');
    const [displayPolicy, setDisplayPolicy] = useState({ show_n: true, show_percent: true });
    const [previewData, setPreviewData] = useState(null);
    const [activePreviewIdx, setActivePreviewIdx] = useState(0);
    const [isPreviewLoading, setIsPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState('');
    const previewSeqRef = useRef(0);

    // scale / open 전용 상태
    const [tableModel, setTableModel] = useState(null);

    const sourceVarMap = useMemo(() => {
        const m = new Map();
        sourceVariables.forEach(v => {
            if (v?.id) m.set(v.id, v);
        });
        return m;
    }, [sourceVariables]);

    const comboValidation = useMemo(() => validateComboSpec(comboSpec), [comboSpec]);

    const stubItemRef = useRef(stubItem);
    stubItemRef.current = stubItem;
    const latestApiRef = useRef({});
    latestApiRef.current = { getSummaryItemDetail, previewSummaryCombo, modal, onClose };
    const targetStubId = stubItem?.recoded_var_id || '';

    // 상세 정보 로드 (모달 오픈 시 1회)
    useEffect(() => {
        const curStub = stubItemRef.current;
        if (!show || !curStub || !targetStubId) return;
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) return;

        const inferredKind = curStub.summary_kind || (
            String(curStub.recoded_var_id || '').startsWith('summary_combo_')
                ? 'combo'
                : (curStub.type === 'statistics' ? 'open' : 'scale')
        );
        const inferredRefId = curStub.summary_ref_id || curStub.source_var_id || curStub.id || '';

        let cancelled = false;
        setIsLoadingDetail(true);
        setPreviewData(null);
        setPreviewError('');

        (async () => {
            try {
                const res = await latestApiRef.current.getSummaryItemDetail.mutateAsync({
                    pageid: pageId,
                    user,
                    summary_kind: inferredKind,
                    summary_ref_id: inferredRefId,
                    stub_id: curStub.recoded_var_id,
                });
                if (cancelled) return;

                if (res?.success !== undefined && String(res.success) !== '777' && res?.status !== 'success') {
                    latestApiRef.current.modal.showAlert('오류', res?.message || res?.Message || '요약표 상세 정보를 불러오지 못했습니다.');
                    latestApiRef.current.onClose?.();
                    return;
                }

                const data = res?.data?.resultjson || res?.resultjson || res?.data || res || {};
                const resolvedKind = data.summary_kind || inferredKind;
                const resolvedRefId = data.summary_ref_id || inferredRefId;
                const candidates = Array.isArray(data.banner_candidates) ? data.banner_candidates : [];
                const srcVars = Array.isArray(data.source_variables) ? data.source_variables : [];
                const defBanner = data.default_banner_id || candidates.find(c => c.is_default_banner)?.id || candidates[0]?.id || '';

                setSummaryKind(resolvedKind);
                setSummaryRefId(resolvedRefId);
                setSiblingStubIds(Array.isArray(data.sibling_stub_ids) ? data.sibling_stub_ids : []);
                setBannerCandidates(candidates);
                setSourceVariables(srcVars);
                setDefaultBannerId(defBanner);

                if (resolvedKind === 'combo') {
                    setComboSpec(normalizeComboSpec(data.combo_spec || {}, defBanner));
                    setTableModel(null);
                } else {
                    const rawTbl = data.scale_or_open_table || {};
                    const rawVars = Array.isArray(rawTbl.vars)
                        ? rawTbl.vars.map(v => (typeof v === 'object' ? { name: v.name || v.id, label: v.label || v.name || v.id } : { name: String(v), label: String(v) }))
                        : (Array.isArray(curStub.items) ? curStub.items.map(id => ({ name: id, label: id })) : []);
                    const rawBands = Array.isArray(rawTbl.bands)
                        ? rawTbl.bands.map(b => ({
                            kind: b.kind || b.name || 'Top2',
                            valuesStr: Array.isArray(b.values) ? b.values.join(', ') : String(b.values ?? ''),
                        }))
                        : [];
                    const rawBanners = Array.isArray(rawTbl.banners)
                        ? rawTbl.banners
                        : (Array.isArray(rawTbl.banner)
                            ? rawTbl.banner
                            : (rawTbl.banner ? [rawTbl.banner] : (Array.isArray(curStub.x_info) ? curStub.x_info : (curStub.x_info ? [curStub.x_info] : []))));

                    setTableModel({
                        ...rawTbl,
                        id: rawTbl.id || resolvedRefId,
                        name: rawTbl.name || curStub.var_label || '',
                        min: rawTbl.min ?? 1,
                        scale: rawTbl.scale ?? 5,
                        reverse: Boolean(rawTbl.reverse),
                        vars: rawVars,
                        bands: rawBands,
                        stats: {
                            mean: Boolean(rawTbl.stats?.mean ?? (resolvedKind === 'open')),
                            sd: Boolean(rawTbl.stats?.sd),
                            median: Boolean(rawTbl.stats?.median),
                            mode: Boolean(rawTbl.stats?.mode),
                        },
                        banner: rawBanners,
                    });
                }
            } catch (err) {
                if (!cancelled) {
                    console.error('getSummaryItemDetail failed:', err);
                    latestApiRef.current.modal.showAlert('오류', err?.response?.data?.message || err?.message || '요약표 상세 조회 중 오류가 발생했습니다.');
                    latestApiRef.current.onClose?.();
                }
            } finally {
                if (!cancelled) {
                    setIsLoadingDetail(false);
                }
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [show, targetStubId, auth?.user?.userId]);

    // combo일 때 디바운스 미리보기
    useEffect(() => {
        if (!show || isLoadingDetail || summaryKind !== 'combo') return;
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) return;

        if (!Array.isArray(comboSpec.source_var_ids) || comboSpec.source_var_ids.length === 0) {
            setPreviewData(null);
            setPreviewError('');
            return;
        }
        if (comboValidation.scaleOverlapError) {
            setPreviewError(comboValidation.scaleOverlapError);
            return;
        }

        const seq = ++previewSeqRef.current;
        setIsPreviewLoading(true);
        setPreviewError('');

        const timer = setTimeout(async () => {
            try {
                const res = await previewSummaryCombo.mutateAsync({
                    pageid: pageId,
                    user,
                    spec: comboSpec,
                    filter_expression: null,
                    weight_col: null,
                    display_policy: displayPolicy,
                    ui_settings: null,
                });
                if (seq !== previewSeqRef.current) return;
                if (res?.success !== undefined && String(res.success) !== '777' && res?.status !== 'success') {
                    setPreviewError(res?.message || res?.Message || '미리보기 계산에 실패했습니다.');
                    setPreviewData(null);
                } else {
                    const payload = res?.data?.resultjson || res?.resultjson || res?.data || res || {};
                    setPreviewData(payload);
                    setActivePreviewIdx(prev => {
                        const len = Array.isArray(payload.tables) ? payload.tables.length : 0;
                        return prev < len ? prev : 0;
                    });
                }
            } catch (err) {
                if (seq !== previewSeqRef.current) return;
                setPreviewError(err?.response?.data?.message || err?.message || '미리보기 호출 오류');
            } finally {
                if (seq === previewSeqRef.current) {
                    setIsPreviewLoading(false);
                }
            }
        }, 280);

        return () => clearTimeout(timer);
    }, [show, isLoadingDetail, summaryKind, comboSpec, displayPolicy, comboValidation.scaleOverlapError, auth?.user?.userId]);

    const handleToggleComboVar = useCallback((varId) => {
        setComboSpec(prev => {
            const cur = prev.source_var_ids || [];
            const nextIds = cur.includes(varId)
                ? cur.filter(id => id !== varId)
                : [...cur, varId];
            return applySourceVarSelectionToSpec(prev, nextIds, sourceVarMap, defaultBannerId);
        });
    }, [defaultBannerId, sourceVarMap]);

    const handleSave = async () => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) return;

        if (summaryKind === 'combo') {
            const check = validateComboSpec(comboSpec);
            if (!check.valid) {
                modal.showAlert('알림', check.message);
                return;
            }
        } else {
            if (!tableModel || !Array.isArray(tableModel.vars) || tableModel.vars.length === 0) {
                modal.showAlert('알림', '대상 문항을 최소 1개 이상 선택해주세요.');
                return;
            }
        }

        loadingSpinner.show();
        let ok = false;
        try {
            let scaleOrOpenPayload = null;
            if (summaryKind !== 'combo' && tableModel) {
                const { bands, ...restTbl } = tableModel;
                scaleOrOpenPayload = {
                    ...restTbl,
                    banner: restTbl.banner || [],
                    banners: restTbl.banner || [],
                    bands: (bands || []).map(b => ({
                        kind: b.kind || '구간',
                        values: String(b.valuesStr || '')
                            .split(',')
                            .map(s => Number(s.trim()))
                            .filter(n => !Number.isNaN(n)),
                    })),
                };
            }

            const res = await saveSummaryItem.mutateAsync({
                pageid: pageId,
                user,
                summary_kind: summaryKind,
                summary_ref_id: summaryRefId,
                combo_spec: summaryKind === 'combo' ? comboSpec : null,
                scale_or_open_table: summaryKind === 'combo' ? null : scaleOrOpenPayload,
            });

            if (res?.success !== undefined && String(res.success) !== '777' && res?.status !== 'success') {
                modal.showAlert('오류', res?.message || res?.Message || '요약표 저장에 실패했습니다.');
                return;
            }
            ok = true;
            await onSaved?.();
            onClose?.();
        } catch (err) {
            console.error('saveSummaryItem error:', err);
            modal.showAlert('오류', err?.response?.data?.message || err?.message || '요약표 저장 중 오류가 발생했습니다.');
        } finally {
            loadingSpinner.hide();
        }

        if (ok) {
            setTimeout(() => {
                modal.showAlert('알림', '요약표 설정이 즉시 반영되었습니다.');
            }, 60);
        }
    };

    const filteredVars = useMemo(() => {
        const kw = varSearch.trim().toLowerCase();
        return sourceVariables.filter(v => {
            if (!v) return false;
            if (summaryKind === 'scale' && v.question_family && v.question_family !== 'scale') return false;
            if (summaryKind === 'open' && v.question_family && v.question_family !== 'numeric') return false;
            if (kw) {
                const hay = `${v.spss_name || ''} ${v.id || ''} ${v.label || ''}`.toLowerCase();
                if (!hay.includes(kw)) return false;
            }
            return true;
        });
    }, [sourceVariables, summaryKind, varSearch]);

    if (!show) return null;

    const previewTables = Array.isArray(previewData?.tables) ? previewData.tables : [];
    const currentPreviewTable = previewTables[activePreviewIdx] || previewTables[0] || null;
    const hasPreviewTable = Boolean(
        currentPreviewTable?.entry?.result?.columns?.length ||
        currentPreviewTable?.entry?.result?.rows?.length
    );
    const baseMismatchInfo = extractBaseMismatchInfo(
        currentPreviewTable?.entry?.result?.is_base_mismatch ??
        currentPreviewTable?.is_base_mismatch ??
        previewData?.is_base_mismatch
    );
    const isSaveDisabled = isLoadingDetail || (summaryKind === 'combo' && !comboValidation.valid);

    return (
        <div
            className="advanced-filter-overlay-cbp theme-blue srt-combo-modal-root"
            onClick={onClose}
        >
            <style>{COMBO_SHARED_CSS}</style>
            <div
                className="advanced-filter-content-cbp"
                onClick={(e) => e.stopPropagation()}
                style={{
                    width: summaryKind === 'combo' ? '1260px' : '860px',
                    maxWidth: '96vw',
                    height: summaryKind === 'combo' ? '840px' : '760px',
                    maxHeight: '90vh',
                }}
            >
                {/* 모달 헤더 (표 상세설정 팝업과 공통 디자인) */}
                <div className="filter-popup-header-cbp" style={{ padding: '18px 24px' }}>
                    <div className="header-title-cbp" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '10px', flexWrap: 'wrap', minWidth: 0 }}>
                        <h3 style={{ margin: 0, whiteSpace: 'nowrap' }}>
                            {KIND_LABELS[summaryKind] || '요약표'} 즉시 편집
                        </h3>
                        {(stubItem?.var_label || stubItem?.recoded_var_id) && (
                            <span style={{
                                fontSize: '13px',
                                fontWeight: 600,
                                color: '#475569',
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: '6px',
                                padding: '3px 10px',
                                maxWidth: '420px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}>
                                {stubItem?.var_label || stubItem?.recoded_var_id}
                            </span>
                        )}
                        {siblingStubIds.length > 1 && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', fontWeight: 600, color: 'var(--srt-primary-700)', background: 'var(--srt-primary-50)', border: '1px solid var(--srt-primary-200)', borderRadius: '999px', padding: '2px 9px' }}>
                                <Info size={12} color="var(--srt-primary-600)" />
                                동일 세트 분리 스터브 {siblingStubIds.length}개 연동
                            </span>
                        )}
                    </div>
                    <div className="header-actions-cbp" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        {onJumpToSummaryEditor && (
                            <button
                                type="button"
                                onClick={() => onJumpToSummaryEditor({ summaryKind, summaryRefId, stubItem })}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    height: '32px',
                                    padding: '0 12px',
                                    color: 'var(--srt-primary-700, #3730a3)',
                                    backgroundColor: 'var(--srt-primary-50, #eef2ff)',
                                    border: '1px solid var(--srt-primary-200, #c7d2fe)',
                                    borderRadius: '6px',
                                    fontSize: '12.5px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    whiteSpace: 'nowrap',
                                    transition: 'all 0.15s ease',
                                }}
                                title="4. 요약표 스텝의 전용 편집기 화면으로 이동합니다."
                            >
                                <ArrowUpRight size={14} />
                                <span style={{ fontSize: '12.5px' }}>요약표 전용 편집기로 이동</span>
                            </button>
                        )}
                        <button type="button" onClick={onClose} className="close-btn-cbp">
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* 모달 바디 */}
                {isLoadingDetail ? (
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: '#64748b', fontSize: '13.5px', background: 'var(--srt-primary-25, #f8fafc)' }}>
                        <Loader2 size={18} className="animate-spin" color="var(--srt-primary-600)" />
                        <span style={{ fontSize: '13.5px' }}>요약표 상세 설정을 불러오는 중입니다...</span>
                    </div>
                ) : summaryKind === 'combo' ? (
                    <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: '12px', padding: '14px', background: 'var(--srt-primary-25, #f8fafc)', overflow: 'hidden' }}>
                        {/* 좌측: 문항 선택 */}
                        <div style={{ width: '275px', flexShrink: 0, background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                            <div style={{ padding: '10px 12px', borderBottom: '1px solid #e2e8f0', fontSize: '12.5px', fontWeight: 700, color: '#0f172a' }}>
                                원천 문항 ({(comboSpec.source_var_ids || []).length}개 선택)
                            </div>
                            <div style={{ padding: '8px 10px', borderBottom: '1px solid #e2e8f0' }}>
                                <div style={{ position: 'relative' }}>
                                    <Search size={13} color="#94a3b8" style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)' }} />
                                    <input
                                        type="text"
                                        value={varSearch}
                                        onChange={(e) => setVarSearch(e.target.value)}
                                        placeholder="문항 검색..."
                                        style={{ width: '100%', height: '28px', padding: '0 8px 0 26px', border: '1px solid #cbd5e1', borderRadius: '5px', fontSize: '12px', boxSizing: 'border-box' }}
                                    />
                                </div>
                            </div>
                            <div style={{ flex: 1, overflowY: 'auto', padding: '8px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                {filteredVars.map(v => {
                                    const checked = (comboSpec.source_var_ids || []).includes(v.id);
                                    const badge = getComboVarBadgeProps(v);
                                    return (
                                        <div
                                            key={v.id}
                                            onClick={() => handleToggleComboVar(v.id)}
                                            style={{
                                                padding: '9px 11px',
                                                borderRadius: '8px',
                                                border: checked ? '1.5px solid var(--srt-primary-400, #60a5fa)' : '1px solid #cbd5e1',
                                                background: checked ? 'color-mix(in srgb, var(--srt-primary-50) 60%, #ffffff)' : '#ffffff',
                                                cursor: 'pointer',
                                                userSelect: 'none',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '8px',
                                            }}
                                        >
                                            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                                <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', lineHeight: 1.35, wordBreak: 'keep-all' }}>
                                                    {v.label || v.spss_name || v.id}
                                                </div>
                                                <div style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', lineHeight: 1.2 }}>
                                                    {v.spss_name || v.id}
                                                </div>
                                            </div>
                                            <span className={`question-type-badge ${badge.cls}`} style={{ flexShrink: 0 }}>
                                                {badge.text}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* 중앙: 옵션 패널 */}
                        <div style={{ width: '345px', flexShrink: 0, overflowY: 'auto' }}>
                            <ComboConfigCenterPanel
                                spec={comboSpec}
                                onChangeSpec={setComboSpec}
                                bannerCandidates={bannerCandidates}
                                sourceVariables={sourceVariables}
                                previewTables={previewTables}
                                validation={comboValidation}
                            />
                        </div>

                        {/* 우측: 실시간 미리보기 */}
                        <div style={{ flex: 1, minWidth: 0, background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                            <div style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a' }}>실시간 미리보기</span>
                                    {baseMismatchInfo?.hasMismatch && (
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
                                                whiteSpace: 'nowrap',
                                            }}
                                        >
                                            Base 불일치
                                        </span>
                                    )}
                                    {isPreviewLoading && <Loader2 size={13} className="animate-spin" color="var(--srt-primary-600)" />}
                                </div>
                                {hasPreviewTable && (
                                    <div style={{ display: 'flex', gap: '5px' }}>
                                        <button
                                            type="button"
                                            className={`srt-combo-pill ${displayPolicy.show_percent ? 'active' : ''}`}
                                            onClick={() => setDisplayPolicy(p => ({ ...p, show_percent: !p.show_percent }))}
                                        >
                                            비율(%)
                                        </button>
                                        <button
                                            type="button"
                                            className={`srt-combo-pill ${displayPolicy.show_n ? 'active' : ''}`}
                                            onClick={() => setDisplayPolicy(p => ({ ...p, show_n: !p.show_n }))}
                                        >
                                            사례수(N)
                                        </button>
                                    </div>
                                )}
                            </div>
                            {previewTables.length > 1 && (
                                <div style={{ padding: '6px 14px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', flexShrink: 0 }}>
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
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: '180px', flex: '0 1 260px' }}>
                                            <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', whiteSpace: 'nowrap' }}>표 제목</span>
                                            <input
                                                type="text"
                                                value={comboSpec.split_title_overrides?.[currentPreviewTable.split_metric_key] ?? ''}
                                                placeholder={currentPreviewTable.title || ''}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    const mKey = currentPreviewTable.split_metric_key;
                                                    setComboSpec(prev => {
                                                        const nextMap = { ...(prev.split_title_overrides || {}) };
                                                        if (!val) delete nextMap[mKey];
                                                        else nextMap[mKey] = val;
                                                        return { ...prev, split_title_overrides: nextMap };
                                                    });
                                                }}
                                                style={{ flex: 1, height: '25px', padding: '0 8px', border: '1px solid #cbd5e1', borderRadius: '5px', fontSize: '11.5px', color: '#0f172a', minWidth: 0, outline: 'none' }}
                                            />
                                        </div>
                                    )}
                                </div>
                            )}
                            <div style={{ flex: 1, minHeight: 0, minWidth: 0, overflow: 'auto', padding: '12px' }}>
                                {previewError ? (
                                    <div style={{ padding: '14px', borderRadius: '6px', background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', fontSize: '12px', fontWeight: 600 }}>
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
                    </div>
                ) : tableModel ? (
                    /* 척도(scale) / 숫자(open) 단건 즉시 편집 UI */
                    <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: '14px', padding: '16px', background: 'var(--srt-primary-25, #f8fafc)', overflow: 'hidden' }}>
                        {/* 좌측: 대상 문항 선택 및 문구 편집 */}
                        <div style={{ flex: 1, background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                            <div style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0', fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                                포함 문항 및 행 문구 ({tableModel.vars.length}개)
                            </div>
                            <div style={{ flex: 1, overflowY: 'auto', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {tableModel.vars.map((vItem, idx) => {
                                    const srcVar = sourceVarMap.get(vItem.name);
                                    return (
                                        <div key={`${vItem.name}_${idx}`} style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '6px 8px' }}>
                                            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--srt-primary-700)', minWidth: '56px' }}>
                                                {srcVar?.spss_name || vItem.name}
                                            </span>
                                            <input
                                                type="text"
                                                value={vItem.label || ''}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setTableModel(prev => ({
                                                        ...prev,
                                                        vars: prev.vars.map((it, i) => (i === idx ? { ...it, label: val } : it)),
                                                    }));
                                                }}
                                                style={{ flex: 1, height: '28px', padding: '0 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setTableModel(prev => ({ ...prev, vars: prev.vars.filter((_, i) => i !== idx) }))}
                                                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px', color: '#94a3b8' }}
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    );
                                })}

                                <div style={{ borderTop: '1px dashed #e2e8f0', marginTop: '6px', paddingTop: '8px' }}>
                                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b', marginBottom: '6px' }}>문항 추가 선택</div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                        {filteredVars
                                            .filter(v => !tableModel.vars.some(tv => tv.name === v.id))
                                            .map(v => (
                                                <button
                                                    key={v.id}
                                                    type="button"
                                                    className="srt-combo-pill"
                                                    onClick={() => setTableModel(prev => ({
                                                        ...prev,
                                                        vars: [...prev.vars, { name: v.id, label: v.label || v.spss_name || v.id }],
                                                    }))}
                                                >
                                                    <Plus size={11} />
                                                    <span style={{ fontSize: '11.5px' }}>{v.spss_name || v.id}</span>
                                                </button>
                                            ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* 우측: 요약표 제목 / 배너 / 지표 설정 */}
                        <div style={{ width: '360px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto' }}>
                            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' }}>
                                <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>요약표 제목</div>
                                <input
                                    type="text"
                                    value={tableModel.name || ''}
                                    onChange={(e) => setTableModel(prev => ({ ...prev, name: e.target.value }))}
                                    style={{ width: '100%', height: '32px', padding: '0 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12.5px', boxSizing: 'border-box' }}
                                />
                            </div>

                            {summaryKind === 'scale' ? (
                                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>척도 구간 및 평균</span>
                                        <ComboCheckbox
                                            checked={Boolean(tableModel.reverse)}
                                            onChange={(checked) => setTableModel(prev => ({ ...prev, reverse: checked }))}
                                            label="역코딩"
                                        />
                                    </div>
                                    {(tableModel.bands || []).map((band, bIdx) => (
                                        <div key={bIdx} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <input
                                                type="text"
                                                value={band.kind}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setTableModel(prev => ({
                                                        ...prev,
                                                        bands: prev.bands.map((b, i) => (i === bIdx ? { ...b, kind: val } : b)),
                                                    }));
                                                }}
                                                placeholder="구간명 (예: Top2)"
                                                style={{ width: '95px', height: '28px', padding: '0 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                            />
                                            <input
                                                type="text"
                                                value={band.valuesStr}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setTableModel(prev => ({
                                                        ...prev,
                                                        bands: prev.bands.map((b, i) => (i === bIdx ? { ...b, valuesStr: val } : b)),
                                                    }));
                                                }}
                                                placeholder="점수 (예: 4, 5)"
                                                style={{ flex: 1, height: '28px', padding: '0 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setTableModel(prev => ({ ...prev, bands: prev.bands.filter((_, i) => i !== bIdx) }))}
                                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', padding: '2px' }}
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    ))}
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                        <button
                                            type="button"
                                            className="srt-combo-outline-btn"
                                            onClick={() => setTableModel(prev => ({ ...prev, bands: [...(prev.bands || []), { kind: '구간', valuesStr: '' }] }))}
                                            style={{ height: '28px', fontSize: '11.5px' }}
                                        >
                                            <Plus size={12} /> 구간 추가
                                        </button>
                                        <ComboCheckbox
                                            checked={Boolean(tableModel.stats?.mean)}
                                            onChange={(checked) => setTableModel(prev => ({ ...prev, stats: { ...(prev.stats || {}), mean: checked } }))}
                                            label="평균(Mean) 포함"
                                        />
                                    </div>
                                </div>
                            ) : (
                                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>포함 통계량</div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                        {[
                                            { key: 'mean', label: '평균 (Mean)' },
                                            { key: 'sd', label: '표준편차 (SD)' },
                                            { key: 'median', label: '중앙값 (Median)' },
                                            { key: 'mode', label: '최빈값 (Mode)' },
                                        ].map(st => {
                                            const active = Boolean(tableModel.stats?.[st.key]);
                                            return (
                                                <button
                                                    key={st.key}
                                                    type="button"
                                                    className={`srt-combo-pill ${active ? 'active' : ''}`}
                                                    onClick={() => setTableModel(prev => ({
                                                        ...prev,
                                                        stats: { ...(prev.stats || {}), [st.key]: !active },
                                                    }))}
                                                >
                                                    {active && <Check size={11} strokeWidth={3} />}
                                                    <span style={{ fontSize: '12px' }}>{st.label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {bannerCandidates.length > 0 && (
                                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' }}>
                                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>적용 배너</div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', maxHeight: '140px', overflowY: 'auto' }}>
                                        {bannerCandidates.map(b => {
                                            const checked = (tableModel.banner || []).includes(b.id);
                                            return (
                                                <button
                                                    key={b.id}
                                                    type="button"
                                                    className={`srt-combo-pill ${checked ? 'active' : ''}`}
                                                    onClick={() => setTableModel(prev => {
                                                        const cur = prev.banner || [];
                                                        const next = cur.includes(b.id) ? cur.filter(x => x !== b.id) : [...cur, b.id];
                                                        return { ...prev, banner: next };
                                                    })}
                                                >
                                                    {checked && <Check size={11} strokeWidth={3} />}
                                                    <span style={{ fontSize: '11.5px' }}>{b.label || b.spss_name || b.id}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                ) : null}

                {/* 모달 푸터 (표 상세설정 팝업과 공통 디자인) */}
                <div className="filter-popup-footer-cbp">
                    <div className="footer-right-cbp">
                        <button type="button" className="btn-cancel-cbp" onClick={onClose}>
                            취소
                        </button>
                        <button
                            type="button"
                            className="btn-apply-cbp"
                            disabled={isSaveDisabled}
                            title={summaryKind === 'combo' && !comboValidation.valid ? comboValidation.message : undefined}
                            onClick={handleSave}
                            style={{ opacity: isSaveDisabled ? 0.5 : 1, cursor: isSaveDisabled ? 'not-allowed' : 'pointer' }}
                        >
                            {summaryKind === 'combo' && (comboSpec.source_var_ids || []).length === 0
                                ? '원천 문항을 선택해주세요'
                                : '저장'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SummaryQuickEditModal;

