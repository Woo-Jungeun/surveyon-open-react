import React, { useState, useEffect, useContext, useCallback, useMemo, forwardRef, useImperativeHandle, useRef } from 'react';
import { useSelector } from 'react-redux';
import { Settings, Trash2, Search, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Info, HelpCircle, Wand2, Plus, Copy, ChevronDown, ChevronUp, Sparkles, Table2, BarChart3, Cloud, BarChart2, BarChartHorizontal, LineChart, PieChart, Donut, AreaChart, LayoutGrid, Radar, Layers, Percent, Filter, Aperture, MoveVertical, MoreHorizontal, Waves, GitCommitVertical, Target, X, Download, Check, LayoutList, Loader2, FileText, RotateCcw, Play } from 'lucide-react';
import { Popup } from '@progress/kendo-react-popup';
import { DpRequestPageApi } from '../dpRequest/DpRequestPageApi';
import GlobalFilterBadge from '../../common/GlobalFilterBadge';
import { getSpss } from '../../common/spssName';
import KendoGridV2, { GridColumn as Column } from "@/components/kendo/KendoGridV2";
import KendoChart from '../../../components/KendoChart';
import '@/services/fieldManagement/app/fieldProgress/FieldProgressPage.css';
import { loadingSpinnerContext } from "@/components/common/LoadingSpinner.jsx";
import { saveAs } from '@progress/kendo-file-saver';
import { CHART_THEME_OPTIONS } from '../../../constants/chartThemes';
import { modalContext } from "@/components/common/Modal.jsx";
import useUpdateHistory from '@/hooks/useUpdateHistory';
import { sanitizeRichHtml, sanitizeCssText } from '@/common/utils/sanitizeHtml';
import DataHeader from "@/services/dataStatus/components/DataHeader";
import { PageSizeSelector } from "@/services/dataStatus/components/SideBar";
import { DropDownList } from '@progress/kendo-react-dropdowns';
import Toast from '@/components/common/Toast';

// --- 상수 ---
const CROSS_FILTER_ALL_ID = "__all__";
const EMPTY_ARRAY = [];
const SIG_TYPE_OPTIONS = [
    { text: '미적용', value: 'none' },
    { text: '단일표본 차이검증(z-test)', value: 'z-test' },
    { text: '독립표본 차이검증(t-test)', value: 't-test' },
    { text: '전체값 대비 차이검증(편차)', value: 'deviation' }
];

const PRESET_PROMPTS = [
    {
        id: 'total_summary',
        label: '전체(Base) 기준 요약',
        prompt: '전체(Base) 항목을 기준으로 전반적인 주요 응답 경향과 핵심 특징만을 명확하고 간결하게 요약 분석해줘.'
    },
    {
        id: 'demographic_gap',
        label: '인구통계 격차 강조',
        prompt: '성별, 연령 등 인구통계 그룹 간 가장 뚜렷한 격차(최고-최저 차이)와 유의미한 이상치를 중심으로 시사점을 도출해줘.'
    },
    {
        id: 'business_strategy',
        label: '비즈니스 전략 제언',
        prompt: '응답 분포 결과를 바탕으로 향후 제품 개발 및 마케팅 전략 관점에서 즉시 실행 가능한 구체적인 비즈니스 제언을 제시해줘.'
    }
];

const AiBannerGroupCard = React.memo(({ groupItem, visibleSubItems, selectedSubs, onToggleGroup, onToggleSubItem }) => {
    const selectedSet = useMemo(() => new Set(selectedSubs), [selectedSubs]);
    const itemsToRender = visibleSubItems || groupItem.subItems;
    const totalLen = groupItem.subItems.length;
    const selLen = selectedSubs.length;
    const isGroupChecked = totalLen > 0 && selLen === totalLen;
    const isGroupPartial = selLen > 0 && selLen < totalLen;
    const hasAnySelected = selLen > 0;

    return (
        <div
            style={{
                border: hasAnySelected ? '1px solid var(--srt-primary-200)' : '1px solid #e2e8f0',
                borderRadius: '8px',
                padding: '11px 14px',
                backgroundColor: hasAnySelected
                    ? 'color-mix(in srgb, var(--srt-primary-50) 35%, #ffffff)'
                    : '#ffffff',
                flexShrink: 0
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div
                    onClick={() => onToggleGroup(groupItem.key, groupItem.subItems, isGroupChecked)}
                    style={{ display: 'flex', alignItems: 'center', gap: '7px', cursor: 'pointer', userSelect: 'none' }}
                >
                    <div style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '4px',
                        backgroundColor: isGroupChecked
                            ? 'var(--srt-primary-600)'
                            : (isGroupPartial ? 'var(--srt-primary-50)' : '#ffffff'),
                        border: (isGroupChecked || isGroupPartial)
                            ? '1.5px solid var(--srt-primary-600)'
                            : '1.5px solid #cbd5e1',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                    }}>
                        {isGroupChecked && <Check size={12} color="var(--srt-on-primary, #ffffff)" strokeWidth={3.2} />}
                        {isGroupPartial && (
                            <div style={{ width: '8px', height: '2px', borderRadius: '1px', backgroundColor: 'var(--srt-primary-600)' }} />
                        )}
                    </div>

                    {!groupItem.isDefault && (
                        <span style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            color: hasAnySelected ? 'var(--srt-primary-700)' : '#64748b',
                            backgroundColor: hasAnySelected ? 'var(--srt-primary-50)' : '#f1f5f9',
                            border: hasAnySelected ? '1px solid var(--srt-primary-200)' : '1px solid #e2e8f0',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            lineHeight: 1.35,
                            flexShrink: 0
                        }}>
                            배너
                        </span>
                    )}

                    <span style={{
                        fontSize: '13px',
                        fontWeight: 700,
                        color: groupItem.isDefault
                            ? '#0f172a'
                            : (hasAnySelected ? 'var(--srt-primary-700)' : '#1e293b')
                    }}>
                        {groupItem.displayGroup}
                    </span>

                    {groupItem.isDefault && (
                        <span style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            color: 'var(--srt-primary-700)',
                            backgroundColor: 'var(--srt-primary-50)',
                            border: '1px solid var(--srt-primary-200)',
                            padding: '1px 7px',
                            borderRadius: '4px',
                            lineHeight: 1.35
                        }}>
                            기본
                        </span>
                    )}
                </div>

                <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748b', flexShrink: 0 }}>
                    <strong style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        color: hasAnySelected ? 'var(--srt-primary-600)' : '#64748b'
                    }}>
                        {selLen}
                    </strong> / {totalLen} 선택
                </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
                {itemsToRender.map((sub) => {
                    const isSubChecked = selectedSet.has(sub);
                    return (
                        <button
                            key={`${groupItem.key}::${sub}`}
                            type="button"
                            className={`srt-ai-banner-pill ${isSubChecked ? 'checked' : ''}`}
                            onClick={() => onToggleSubItem(groupItem.key, sub)}
                        >
                            {isSubChecked && <Check size={12} color="var(--srt-on-primary, #ffffff)" strokeWidth={2.8} />}
                            <span style={{
                                fontSize: '12px',
                                fontWeight: 600,
                                color: isSubChecked ? 'var(--srt-on-primary, #ffffff)' : '#475569',
                                lineHeight: 1.3
                            }}>
                                {sub}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
});

const AiSummaryPromptModal = React.memo(({
    isOpen,
    onClose,
    availableBannerGroups,
    initialPrompt,
    initialSelection,
    onSaveOnly,
    onSaveAndRunBatch,
    onValidationAlert
}) => {
    const [draftAiPrompt, setDraftAiPrompt] = useState('');
    const [draftBannerSelection, setDraftBannerSelection] = useState({});
    const [bannerSearchKeyword, setBannerSearchKeyword] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const prevOpenRef = useRef(false);

    useEffect(() => {
        if (isOpen && !prevOpenRef.current) {
            setDraftAiPrompt(initialPrompt || '');
            setDraftBannerSelection(initialSelection || { '__default_total__': ['전체'] });
            setBannerSearchKeyword('');
            setIsSaving(false);
        }
        prevOpenRef.current = isOpen;
    }, [isOpen, initialPrompt, initialSelection]);

    const filteredBannerEntries = useMemo(() => {
        const kw = bannerSearchKeyword.trim().toLowerCase();
        if (!kw) {
            return availableBannerGroups.map(g => ({ groupItem: g, visibleSubItems: g.subItems }));
        }
        const matched = [];
        availableBannerGroups.forEach(g => {
            const groupMatched =
                String(g.displayGroup || '').toLowerCase().includes(kw) ||
                String(g.group || '').toLowerCase().includes(kw);
            if (groupMatched) {
                matched.push({ groupItem: g, visibleSubItems: g.subItems });
            } else {
                const subMatched = g.subItems.filter(sub => String(sub || '').toLowerCase().includes(kw));
                if (subMatched.length > 0) {
                    matched.push({ groupItem: g, visibleSubItems: subMatched });
                }
            }
        });
        return matched;
    }, [availableBannerGroups, bannerSearchKeyword]);

    const totalSubItemCount = useMemo(
        () => availableBannerGroups.reduce((acc, g) => acc + g.subItems.length, 0),
        [availableBannerGroups]
    );

    const selectedSubItemCount = useMemo(
        () => availableBannerGroups.reduce((acc, g) => acc + (draftBannerSelection[g.key]?.length || 0), 0),
        [availableBannerGroups, draftBannerSelection]
    );

    const defaultSelectedCount = (draftBannerSelection['__default_total__'] || EMPTY_ARRAY).length;
    const isAllSelected = totalSubItemCount > 0 && selectedSubItemCount === totalSubItemCount;
    const isOnlyTotalSelected = selectedSubItemCount === 1 && defaultSelectedCount === 1;

    const handleToggleGroup = useCallback((groupKey, subItems, currentlyAllChecked) => {
        setDraftBannerSelection(prev => {
            const next = { ...prev };
            if (currentlyAllChecked) {
                delete next[groupKey];
            } else {
                next[groupKey] = [...subItems];
            }
            return next;
        });
    }, []);

    const handleToggleSubItem = useCallback((groupKey, sub) => {
        setDraftBannerSelection(prev => {
            const cur = prev[groupKey] || EMPTY_ARRAY;
            const exists = cur.includes(sub);
            const updated = exists ? cur.filter(x => x !== sub) : [...cur, sub];
            const next = { ...prev };
            if (updated.length === 0) {
                delete next[groupKey];
            } else {
                next[groupKey] = updated;
            }
            return next;
        });
    }, []);

    const buildTargetBannersPayload = useCallback(() => {
        return availableBannerGroups
            .map(g => {
                const chosen = draftBannerSelection[g.key] || EMPTY_ARRAY;
                if (chosen.length === 0) return null;
                const validSet = new Set(g.subItems);
                const subItems = chosen.filter(sub => validSet.has(sub));
                if (subItems.length === 0) return null;
                return {
                    group: g.group,
                    varId: g.varId,
                    subItems
                };
            })
            .filter(Boolean);
    }, [availableBannerGroups, draftBannerSelection]);

    if (!isOpen) return null;

    const handleClickSaveOnly = async () => {
        const targetBannersPayload = buildTargetBannersPayload();
        if (targetBannersPayload.length === 0) {
            onValidationAlert?.('분석 대상 배너 항목을 최소 1개 이상 선택해주세요.');
            return;
        }
        try {
            setIsSaving(true);
            await onSaveOnly(draftAiPrompt.trim(), targetBannersPayload);
        } finally {
            setIsSaving(false);
        }
    };

    const handleClickSaveAndRun = async () => {
        const targetBannersPayload = buildTargetBannersPayload();
        if (targetBannersPayload.length === 0) {
            onValidationAlert?.('분석 대상 배너 항목을 최소 1개 이상 선택해주세요.');
            return;
        }
        try {
            setIsSaving(true);
            await onSaveAndRunBatch(draftAiPrompt.trim(), targetBannersPayload);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div
            style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(15, 23, 42, 0.5)',
                zIndex: 100000,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '16px'
            }}
        >
            <style>{`
                .srt-ai-banner-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 5px;
                    padding: 5px 12px;
                    border-radius: 999px;
                    border: 1px solid #cbd5e1;
                    background-color: #ffffff;
                    cursor: pointer;
                    user-select: none;
                }
                .srt-ai-banner-pill:hover {
                    background-color: var(--srt-primary-50);
                    border-color: var(--srt-primary-300);
                }
                .srt-ai-banner-pill.checked {
                    border-color: var(--srt-primary-600);
                    background-color: var(--srt-primary-600);
                }
                .srt-ai-banner-pill.checked:hover {
                    background-color: var(--srt-primary-700);
                    border-color: var(--srt-primary-700);
                }
                .srt-ai-quick-btn {
                    padding: 4px 10px;
                    border-radius: 6px;
                    border: 1px solid #cbd5e1;
                    background-color: #ffffff;
                    cursor: pointer;
                }
                .srt-ai-quick-btn:not(:disabled):hover {
                    background-color: var(--srt-primary-50);
                    border-color: var(--srt-primary-300);
                }
                .srt-ai-quick-btn.active {
                    border-color: var(--srt-primary-300);
                    background-color: var(--srt-primary-50);
                }
                .srt-ai-preset-chip {
                    padding: 4px 12px;
                    border-radius: 999px;
                    border: 1px solid #cbd5e1;
                    background-color: #f8fafc;
                    cursor: pointer;
                }
                .srt-ai-preset-chip:hover {
                    background-color: var(--srt-primary-50);
                    border-color: var(--srt-primary-300);
                }
                .srt-ai-preset-chip.active {
                    border-color: var(--srt-primary-500);
                    background-color: var(--srt-primary-50);
                }
            `}</style>
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    width: '740px',
                    maxWidth: '95vw',
                    maxHeight: '90vh',
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    boxSizing: 'border-box',
                    fontFamily: "var(--srt-font-family, 'Pretendard', 'Spoqa Han Sans Neo', sans-serif)"
                }}
            >
                {/* 1. Modal Header */}
                <div style={{
                    padding: '16px 24px',
                    borderBottom: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    backgroundColor: '#ffffff',
                    flexShrink: 0
                }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{
                                display: 'inline-block',
                                width: '3.5px',
                                height: '16px',
                                backgroundColor: 'var(--srt-primary-600)',
                                borderRadius: '2px',
                                flexShrink: 0
                            }} />
                            <span style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', lineHeight: 1.3 }}>
                                AI 요약 분석 지침 및 대상 배너 설정
                            </span>
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px', paddingLeft: '11.5px', lineHeight: 1.45 }}>
                            교차분석 AI 요약 시 적용할 사용자 맞춤 지침과 분석 대상 배너 항목을 지정합니다.
                        </div>
                    </div>

                    <button
                        type="button"
                        aria-label="닫기"
                        disabled={isSaving}
                        onClick={onClose}
                        style={{
                            background: 'none',
                            border: 'none',
                            cursor: isSaving ? 'not-allowed' : 'pointer',
                            color: '#64748b',
                            padding: '6px',
                            borderRadius: '6px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                        }}
                        onMouseOver={(e) => { e.currentTarget.style.backgroundColor = '#f1f5f9'; e.currentTarget.style.color = '#0f172a'; }}
                        onMouseOut={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = '#64748b'; }}
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* 2. Modal Body */}
                <div
                    className="custom-scrollbar"
                    style={{
                        flex: 1,
                        minHeight: 0,
                        overflowY: 'auto',
                        padding: '16px 24px',
                        backgroundColor: '#f8fafc',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '14px'
                    }}
                >
                    {/* 섹션 1 */}
                    <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '10px',
                        padding: '14px 16px',
                        gap: '10px',
                        flexShrink: 0
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>
                                    1. 분석 대상 배너 및 상세 항목 지정
                                </span>
                                <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>
                                    선택: <strong style={{ fontSize: '11.5px', color: 'var(--srt-primary-600)', fontWeight: 700 }}>{selectedSubItemCount.toLocaleString()}</strong> / {totalSubItemCount.toLocaleString()}건
                                </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                    type="button"
                                    className={`srt-ai-quick-btn ${isAllSelected ? 'active' : ''}`}
                                    onClick={() => {
                                        const allMap = {};
                                        availableBannerGroups.forEach(g => {
                                            allMap[g.key] = [...g.subItems];
                                        });
                                        setDraftBannerSelection(allMap);
                                    }}
                                >
                                    <span style={{
                                        fontSize: '11.5px',
                                        fontWeight: isAllSelected ? 700 : 600,
                                        color: isAllSelected ? 'var(--srt-primary-700)' : '#475569'
                                    }}>
                                        전체 선택
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    className={`srt-ai-quick-btn ${isOnlyTotalSelected ? 'active' : ''}`}
                                    onClick={() => {
                                        setDraftBannerSelection({ '__default_total__': ['전체'] });
                                    }}
                                >
                                    <span style={{
                                        fontSize: '11.5px',
                                        fontWeight: isOnlyTotalSelected ? 700 : 600,
                                        color: isOnlyTotalSelected ? 'var(--srt-primary-700)' : '#475569'
                                    }}>
                                        전체 열만
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    className="srt-ai-quick-btn"
                                    disabled={selectedSubItemCount === 0}
                                    onClick={() => setDraftBannerSelection({})}
                                    style={{
                                        opacity: selectedSubItemCount === 0 ? 0.55 : 1,
                                        cursor: selectedSubItemCount === 0 ? 'default' : 'pointer'
                                    }}
                                >
                                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748b' }}>
                                        선택 해제
                                    </span>
                                </button>
                            </div>
                        </div>

                        <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '-4px' }}>
                            선택한 배너 항목의 데이터만 반영하여 AI가 집중 분석합니다.
                        </div>

                        {/* 배너 리스트 컨테이너 (상단 일체형 검색바 + 하단 스크롤 목록) */}
                        <div style={{
                            borderRadius: '8px',
                            border: '1px solid #e2e8f0',
                            backgroundColor: '#f8fafc',
                            overflow: 'hidden',
                            display: 'flex',
                            flexDirection: 'column'
                        }}>
                            {/* 리스트 상단 고정 검색바 */}
                            <div style={{
                                padding: '8px 10px',
                                backgroundColor: '#ffffff',
                                borderBottom: '1px solid #e2e8f0',
                                position: 'relative',
                                display: 'flex',
                                alignItems: 'center'
                            }}>
                                <Search
                                    size={13.5}
                                    color="#94a3b8"
                                    style={{ position: 'absolute', left: '19px', pointerEvents: 'none' }}
                                />
                                <input
                                    type="text"
                                    value={bannerSearchKeyword}
                                    onChange={(e) => setBannerSearchKeyword(e.target.value)}
                                    placeholder="배너명 또는 상세 항목 검색"
                                    style={{
                                        width: '100%',
                                        height: '30px',
                                        padding: '0 28px 0 30px',
                                        borderRadius: '6px',
                                        border: '1px solid #e2e8f0',
                                        backgroundColor: '#f8fafc',
                                        fontSize: '12px',
                                        color: '#1e293b',
                                        outline: 'none',
                                        boxSizing: 'border-box'
                                    }}
                                    onFocus={(e) => {
                                        e.currentTarget.style.backgroundColor = '#ffffff';
                                        e.currentTarget.style.borderColor = 'var(--srt-primary-500)';
                                    }}
                                    onBlur={(e) => {
                                        e.currentTarget.style.backgroundColor = '#f8fafc';
                                        e.currentTarget.style.borderColor = '#e2e8f0';
                                    }}
                                />
                                {bannerSearchKeyword && (
                                    <button
                                        type="button"
                                        aria-label="검색어 지우기"
                                        onClick={() => setBannerSearchKeyword('')}
                                        style={{
                                            position: 'absolute',
                                            right: '17px',
                                            border: 'none',
                                            background: 'transparent',
                                            padding: '2px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            color: '#94a3b8'
                                        }}
                                    >
                                        <X size={13} />
                                    </button>
                                )}
                            </div>

                            <div
                                className="custom-scrollbar"
                                style={{
                                    maxHeight: '240px',
                                    overflowY: 'auto',
                                    padding: '10px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '8px'
                                }}
                            >
                                {filteredBannerEntries.length === 0 ? (
                                    <div style={{ padding: '24px 12px', textAlign: 'center' }}>
                                        <span style={{ fontSize: '12px', color: '#94a3b8', fontWeight: 500 }}>
                                            일치하는 배너 항목이 없습니다.
                                        </span>
                                    </div>
                                ) : (
                                    filteredBannerEntries.map(({ groupItem, visibleSubItems }) => (
                                        <AiBannerGroupCard
                                            key={groupItem.key}
                                            groupItem={groupItem}
                                            visibleSubItems={visibleSubItems}
                                            selectedSubs={draftBannerSelection[groupItem.key] || EMPTY_ARRAY}
                                            onToggleGroup={handleToggleGroup}
                                            onToggleSubItem={handleToggleSubItem}
                                        />
                                    ))
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 섹션 2 */}
                    <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '10px',
                        padding: '14px 16px',
                        gap: '10px',
                        flexShrink: 0
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>
                                2. 사용자 추가 분석 지침 (프롬프트 가이드)
                            </span>
                            <span style={{ fontSize: '11.5px', fontWeight: 500, color: '#64748b' }}>
                                작성 시 시스템 기본 지침보다 최우선 적용됩니다.
                            </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569', marginRight: '2px' }}>추천 프리셋:</span>
                            {PRESET_PROMPTS.map((preset) => {
                                const isPresetActive = draftAiPrompt.trim() === preset.prompt;
                                return (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        className={`srt-ai-preset-chip ${isPresetActive ? 'active' : ''}`}
                                        onClick={() => setDraftAiPrompt(isPresetActive ? '' : preset.prompt)}
                                    >
                                        <span style={{
                                            fontSize: '12px',
                                            fontWeight: isPresetActive ? 700 : 600,
                                            color: isPresetActive ? 'var(--srt-primary-700)' : '#475569'
                                        }}>
                                            {preset.label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <textarea
                            value={draftAiPrompt}
                            onChange={(e) => setDraftAiPrompt(e.target.value)}
                            placeholder="예: 전체(Base) 항목을 기준으로만 전반적인 경향을 서술해줘. 성별에서는 20대와 30대의 뚜렷한 격차와 이상치를 중심으로 시사점을 도출해줘."
                            rows={3}
                            style={{
                                width: '100%',
                                height: '88px',
                                resize: 'none',
                                padding: '11px 13px',
                                borderRadius: '8px',
                                border: '1px solid #cbd5e1',
                                fontSize: '12.5px',
                                lineHeight: 1.6,
                                color: '#1e293b',
                                backgroundColor: '#fafafa',
                                outline: 'none',
                                boxSizing: 'border-box',
                                fontFamily: 'inherit'
                            }}
                            onFocus={(e) => {
                                e.currentTarget.style.backgroundColor = '#ffffff';
                                e.currentTarget.style.borderColor = 'var(--srt-primary-500)';
                                e.currentTarget.style.boxShadow = '0 0 0 3px color-mix(in srgb, var(--srt-primary-500) 15%, transparent)';
                            }}
                            onBlur={(e) => {
                                e.currentTarget.style.backgroundColor = '#fafafa';
                                e.currentTarget.style.borderColor = '#cbd5e1';
                                e.currentTarget.style.boxShadow = 'none';
                            }}
                        />
                    </div>
                </div>

                {/* 3. Modal Footer */}
                <div style={{
                    padding: '14px 24px',
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap',
                    backgroundColor: '#ffffff',
                    flexShrink: 0
                }}>
                    <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => {
                            setDraftBannerSelection({ '__default_total__': ['전체'] });
                            setDraftAiPrompt('');
                        }}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '7px 10px',
                            borderRadius: '6px',
                            border: '1px solid transparent',
                            backgroundColor: 'transparent',
                            color: '#64748b',
                            cursor: isSaving ? 'not-allowed' : 'pointer'
                        }}
                        onMouseOver={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--srt-primary-50)';
                            e.currentTarget.style.color = 'var(--srt-primary-700)';
                        }}
                        onMouseOut={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent';
                            e.currentTarget.style.color = '#64748b';
                        }}
                    >
                        <RotateCcw size={13} />
                        <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'inherit' }}>
                            기본값으로 초기화
                        </span>
                    </button>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                            type="button"
                            disabled={isSaving}
                            onClick={onClose}
                            style={{
                                padding: '8px 16px',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                cursor: isSaving ? 'not-allowed' : 'pointer'
                            }}
                            onMouseOver={(e) => { e.currentTarget.style.backgroundColor = '#f8fafc'; }}
                            onMouseOut={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; }}
                        >
                            <span style={{ fontSize: '13px', fontWeight: 600, color: '#475569' }}>닫기</span>
                        </button>

                        <button
                            type="button"
                            disabled={isSaving || selectedSubItemCount === 0}
                            onClick={handleClickSaveOnly}
                            style={{
                                padding: '8px 16px',
                                borderRadius: '6px',
                                border: `1px solid ${selectedSubItemCount === 0 ? '#e2e8f0' : 'var(--srt-primary-300)'}`,
                                backgroundColor: selectedSubItemCount === 0 ? '#f1f5f9' : 'var(--srt-primary-50)',
                                cursor: (isSaving || selectedSubItemCount === 0) ? 'not-allowed' : 'pointer'
                            }}
                            onMouseOver={(e) => {
                                if (!isSaving && selectedSubItemCount > 0) {
                                    e.currentTarget.style.backgroundColor = 'var(--srt-primary-100)';
                                }
                            }}
                            onMouseOut={(e) => {
                                if (!isSaving && selectedSubItemCount > 0) {
                                    e.currentTarget.style.backgroundColor = 'var(--srt-primary-50)';
                                }
                            }}
                        >
                            <span style={{
                                fontSize: '13px',
                                fontWeight: 700,
                                color: selectedSubItemCount === 0 ? '#94a3b8' : 'var(--srt-primary-700)'
                            }}>
                                설정 저장
                            </span>
                        </button>

                        <button
                            type="button"
                            disabled={isSaving || selectedSubItemCount === 0}
                            onClick={handleClickSaveAndRun}
                            style={{
                                padding: '8px 18px',
                                borderRadius: '6px',
                                border: 'none',
                                background: selectedSubItemCount === 0
                                    ? '#e2e8f0'
                                    : 'linear-gradient(135deg, var(--srt-primary-500) 0%, var(--srt-primary-700) 100%)',
                                boxShadow: selectedSubItemCount === 0
                                    ? 'none'
                                    : '0 2px 6px color-mix(in srgb, var(--srt-primary-600) 28%, transparent)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                cursor: (isSaving || selectedSubItemCount === 0) ? 'not-allowed' : 'pointer'
                            }}
                            onMouseOver={(e) => {
                                if (!isSaving && selectedSubItemCount > 0) {
                                    e.currentTarget.style.filter = 'brightness(0.96)';
                                }
                            }}
                            onMouseOut={(e) => {
                                e.currentTarget.style.filter = 'none';
                            }}
                        >
                            {isSaving ? (
                                <Loader2 className="animate-spin" size={14} color="var(--srt-on-primary, #ffffff)" />
                            ) : (
                                <Play
                                    size={12}
                                    fill={selectedSubItemCount === 0 ? '#94a3b8' : 'var(--srt-on-primary, #ffffff)'}
                                    color={selectedSubItemCount === 0 ? '#94a3b8' : 'var(--srt-on-primary, #ffffff)'}
                                />
                            )}
                            <span style={{
                                fontSize: '13px',
                                fontWeight: 700,
                                color: selectedSubItemCount === 0 ? '#94a3b8' : 'var(--srt-on-primary, #ffffff)'
                            }}>
                                전체 AI 요약 실행
                            </span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
});

const formatCountValue = (val, policy) => {
    if (val === null || val === undefined || val === '') return '-';
    const digits = policy?.n_digits ?? 0;
    return Number(val).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

const formatPercentValue = (val, policy) => {
    if (val === null || val === undefined || val === '') return '-';
    const digits = policy?.percent_digits ?? 1;
    return Number(val).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

const buildSigPolicy = (sigTypeVal, excludeN, excludeEtc, level, diffMin, diffMax, excludeColUnderN, upColor, showArrow) => {
    let mode = 'none';
    if (sigTypeVal === 't-test') mode = 't-test';
    else if (sigTypeVal === 'z-test') mode = 'z-test';
    else if (sigTypeVal === 'deviation') mode = 'deviation';

    return {
        sig_diff_fin_mode: mode,
        sig_diff_test_mode: mode === 'deviation',
        sig_level: Number(level ?? 95),
        sig_exclude_under_n: Number(excludeN ?? 3),
        sig_exclude_etc: Boolean(excludeEtc),
        sig_diff_min: Number(diffMin ?? 5),
        sig_diff_max: Number(diffMax ?? 100),
        sig_exclude_column_under_n: Number(excludeColUnderN ?? 0),
        sig_up_color: String(upColor ?? "red"),
        sig_show_arrow: Boolean(showArrow)
    };
};

const SIG_UP_COLOR_OPTIONS = [
    { text: 'UP 빨강 / DOWN 파랑', value: 'red' },
    { text: 'UP 파랑 / DOWN 빨강', value: 'blue' }
];

const renderSigUpColorContent = (item) => {
    if (!item) return null;
    const val = typeof item === 'object' ? item.value : item;
    if (val === 'red') {
        return (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '11px', fontWeight: 500, userSelect: 'none', cursor: 'pointer' }}>
                <span style={{ color: '#ef4444', fontWeight: 600, fontSize: '10px' }}>UP</span> 빨강 / <span style={{ color: 'var(--srt-primary-500)', fontWeight: 600, fontSize: '10px' }}>DOWN</span> 파랑
            </span>
        );
    }
    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '11px', fontWeight: 500, userSelect: 'none', cursor: 'pointer' }}>
            <span style={{ color: 'var(--srt-primary-500)', fontWeight: 600, fontSize: '10px' }}>UP</span> 파랑 / <span style={{ color: '#ef4444', fontWeight: 600, fontSize: '10px' }}>DOWN</span> 빨강
        </span>
    );
};

const buildColumnHeaderGroups = (columns, key) => {
    const groups = [];
    columns.forEach((column, index) => {
        const label = String(column[key] ?? "").trim();
        const currentGroup = groups[groups.length - 1];
        if (currentGroup && currentGroup.label === label) {
            currentGroup.span += 1;
            return;
        }
        groups.push({ label, startIndex: index, span: 1 });
    });
    return groups;
};

const toRechartsData = (resultjson, activeDataType) => {
    if (!resultjson) return { data: [], series: [] };
    const labels = resultjson.labels || [];
    const seriesList = resultjson.series || [];

    // Series represent the stubs (rows) - use unique indexed field keys so multi-section stubs never collide
    const series = labels.map((lbl, idx) => {
        return {
            field: `s_${idx}_${String(lbl.key ?? idx)}`,
            name: lbl.label || lbl.key
        };
    });

    // Data points represent the banner columns
    const data = seriesList.map(s => {
        const nameParts = [s.label3, s.label2, s.label]
            .map(p => String(p || '').trim())
            .filter(Boolean);
        const fullLabel = nameParts.reverse().join('\n');

        const item = {
            label: fullLabel,
            name: fullLabel,
            rawSeries: s
        };

        labels.forEach((lbl, idx) => {
            const fieldKey = `s_${idx}_${String(lbl.key ?? idx)}`;
            const valArr = activeDataType === 'percent' ? s.percent : s.count;
            if (Array.isArray(valArr)) {
                item[fieldKey] = valArr[idx] ?? null;
            } else if (valArr && typeof valArr === 'object') {
                item[fieldKey] = valArr[lbl.key] ?? valArr[idx] ?? null;
            } else {
                item[fieldKey] = null;
            }
        });

        return item;
    });

    return { data, series };
};

const CrossTableGrid = React.memo(({ dataItem, showN, showPct, decimalN, decimalPct, uiSettings, hideZeroBaseColumns }) => {
    if (!dataItem) return <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>선택된 표가 없습니다. 좌측에서 항목을 선택해주세요.</div>;

    const resultData = dataItem.dataResult || {};
    const rawColumns = resultData.columns || [];
    const rows = resultData.rows || [];

    const columns = rawColumns;

    const effectivePolicy = {
        n_digits: decimalN === '' ? 0 : decimalN,
        percent_digits: decimalPct === '' ? 1 : decimalPct,
        mean_digits: uiSettings?.mean_digits ?? 2,
        std_digits: uiSettings?.std_digits ?? 2,
        median_digits: uiSettings?.median_digits ?? 2,
        min_digits: uiSettings?.min_digits ?? 0,
        max_digits: uiSettings?.max_digits ?? 0,
        var_digits: uiSettings?.var_digits ?? 2,
    };

    const showLabel3Header = columns.some(c => String(c.label3 ?? "").trim());
    const showLabel2Header = columns.some(c => String(c.label2 ?? "").trim());

    const showRowLabel3 = rows.some(r => String(r.label3 ?? "").trim());
    const showRowLabel2 = rows.some(r => String(r.label2 ?? "").trim());

    const rowSpansL3 = {};
    const rowSpansL2 = {};

    if (showRowLabel3 || showRowLabel2) {
        let i = 0;
        while (i < rows.length) {
            let j = i + 1;
            while (j < rows.length && rows[j].label3 === rows[i].label3) j++;
            rowSpansL3[i] = j - i;
            i = j;
        }

        i = 0;
        while (i < rows.length) {
            let j = i + 1;
            while (j < rows.length && rows[j].label3 === rows[i].label3 && rows[j].label2 === rows[i].label2) j++;
            rowSpansL2[i] = j - i;
            i = j;
        }
    }

    const label3Groups = showLabel3Header ? buildColumnHeaderGroups(columns, "label3") : [];
    const label2Groups = showLabel2Header ? buildColumnHeaderGroups(columns, "label2") : [];
    const hasGroupedHeaders = showLabel3Header || showLabel2Header;

    const headerRowCount = 1 + (showLabel3Header ? 1 : 0) + (showLabel2Header ? 1 : 0);

    const headerBorder = `${uiSettings?.theme_header_divider_width || '1px'} ${uiSettings?.theme_header_divider_style || 'solid'} ${uiSettings?.theme_header_divider_color || '#cbd5e1'}`;
    const stubBorder = `${uiSettings?.theme_stub_divider_width || '1px'} ${uiSettings?.theme_stub_divider_style || 'solid'} ${uiSettings?.theme_stub_divider_color || '#cbd5e1'}`;
    const gridBorder = `${uiSettings?.theme_grid_width || '1px'} ${uiSettings?.theme_grid_style || 'solid'} ${uiSettings?.theme_grid_color || '#e2e8f0'}`;
    const sectionBorder = `${uiSettings?.theme_section_separator_width || '2px'} ${uiSettings?.theme_section_separator_style || 'dashed'} ${uiSettings?.theme_section_separator_color || '#000'}`;

    // new outer edge logic
    const topOuter = `${uiSettings?.theme_table_outer_top_width || '0px'} ${uiSettings?.theme_table_outer_top_style || 'none'} ${uiSettings?.theme_table_outer_top_color || 'transparent'}`;
    const bottomOuter = `${uiSettings?.theme_table_outer_bottom_width || '0px'} ${uiSettings?.theme_table_outer_bottom_style || 'none'} ${uiSettings?.theme_table_outer_bottom_color || 'transparent'}`;
    const leftOuter = `${uiSettings?.theme_table_outer_left_width || '0px'} ${uiSettings?.theme_table_outer_left_style || 'none'} ${uiSettings?.theme_table_outer_left_color || 'transparent'}`;
    const rightOuter = `${uiSettings?.theme_table_outer_right_width || '0px'} ${uiSettings?.theme_table_outer_right_style || 'none'} ${uiSettings?.theme_table_outer_right_color || 'transparent'}`;

    if (columns.length === 0 && rows.length === 0) {
        return (
            <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
                <span>API 응답 데이터 구조 확인 필요 (결과 데이터 없음)</span>
                <span style={{ fontSize: '12px', marginTop: '4px' }}>(선택된 X 기준변수와 매칭되는 교차표 값이 비어있습니다)</span>
            </div>
        );
    }

    return (
        <div style={{
            height: '100%',
            overflow: 'auto',
            background: uiSettings?.theme_bg || '#fff',
            fontFamily: uiSettings?.font_family || 'inherit',
        }} className="dp-table-container">
            <style>{`
                .dp-table-container {
                    padding: 0 !important;
                }
                .dp-html-table th {
                    border-right: ${gridBorder};
                    padding: 2px 4px !important;
                }
                .dp-html-table td {
                    border-right: ${gridBorder};
                    border-bottom: ${gridBorder};
                    padding: 2px 4px !important;
                }
                .dp-html-table .stub-header,
                .dp-html-table .stub-cell {
                    position: sticky !important;
                    
                    z-index: 100 !important;
                    background-color: ${uiSettings?.theme_stub_header_bg || '#D9E1F2'} !important;
                    border-right: ${stubBorder} !important;
                    margin: 0 !important;
                    padding: 0 !important; 
                    color: ${uiSettings?.theme_stub_header_fg || '#000'} !important;
                }
                .dp-html-table .stub-cell > div {
                    display: block !important;
                    width: 100% !important;
                    padding: 2px 4px !important;
                    box-sizing: border-box !important;
                    white-space: nowrap !important;
                    overflow: hidden !important;
                    text-overflow: ellipsis !important;
                }
                .dp-html-table .stub-header {
                    z-index: 110 !important;
                    background-color: ${uiSettings?.theme_primary || '#f8fafc'} !important;
                    color: ${uiSettings?.theme_primary_fg || 'inherit'} !important;
                    border-bottom: ${headerBorder} !important;
                    border-right: ${stubBorder} !important;
                }
                /* 막기용 의사 요소 */
                .dp-html-table .stub-header::before,
                .dp-html-table .stub-header::after {
                    content: '';
                    position: absolute;
                    top: 0; left: 0; right: 0; bottom: 0;
                    z-index: -1;
                    background-color: inherit;
                }
                
                /* Outer Edge Borders */
                .dp-html-table {
                    border-top: ${topOuter} !important;
                    border-bottom: ${bottomOuter} !important;
                    border-left: ${leftOuter} !important;
                    border-right: ${rightOuter} !important;
                }
            `}</style>
            <table className="dp-html-table" style={{
                width: 'max-content',
                borderCollapse: 'separate',
                borderSpacing: 0,
                margin: 0,
                padding: 0,
                fontSize: uiSettings?.font_size ? `${uiSettings.font_size}px` : '12px',
                tableLayout: 'fixed',
                color: uiSettings?.theme_text || '#0f172a'
            }}>
                <colgroup>
                    {showRowLabel3 && <col style={{ width: '110px' }} />}
                    {showRowLabel2 && <col style={{ width: '110px' }} />}
                    <col style={{ width: '110px' }} />
                    {columns.map((col, i) => (
                        <col key={col.key || i} style={{ width: col.width || '80px' }} />
                    ))}
                </colgroup>
                <thead style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 50,
                    background: uiSettings?.theme_primary || '#f8fafc',
                    color: uiSettings?.theme_primary_fg || 'inherit'
                }}>
                    {showLabel3Header && (
                        <tr>
                            <th colSpan={(showRowLabel3 ? 1 : 0) + (showRowLabel2 ? 1 : 0) + 1} rowSpan={headerRowCount} className="stub-header" style={{ left: 0, padding: '3px 8px', fontWeight: 700, textAlign: 'center', verticalAlign: 'middle', fontSize: uiSettings?.font_size ? `${uiSettings.font_size}px` : '12px' }}>구분</th>
                            {label3Groups.map((g, i) => (
                                <th key={`l3-${i}`} colSpan={g.span} style={{ borderLeft: i > 0 ? gridBorder : 'none', borderBottom: headerBorder, background: uiSettings?.theme_primary || '#f8fafc', color: uiSettings?.theme_primary_fg || 'inherit', padding: '3px 6px', fontWeight: 500, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: uiSettings?.font_size ? `${uiSettings.font_size}px` : '12px' }}>{g.label || '\u00A0'}</th>
                            ))}
                        </tr>
                    )}
                    {showLabel2Header && (
                        <tr>
                            {!showLabel3Header && <th colSpan={(showRowLabel3 ? 1 : 0) + (showRowLabel2 ? 1 : 0) + 1} rowSpan={headerRowCount} className="stub-header" style={{ left: 0, padding: '8px', fontWeight: 700, textAlign: 'center', fontSize: uiSettings?.font_size ? `${uiSettings.font_size}px` : '12px' }}>구분</th>}
                            {label2Groups.map((g, i) => (
                                <th key={`l2-${i}`} colSpan={g.span} style={{ borderLeft: i > 0 ? gridBorder : 'none', borderBottom: headerBorder, background: uiSettings?.theme_primary || '#f8fafc', color: uiSettings?.theme_primary_fg || 'inherit', padding: '3px 6px', fontWeight: 500, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: uiSettings?.font_size ? `${uiSettings.font_size}px` : '12px' }}>{g.label || '\u00A0'}</th>
                            ))}
                        </tr>
                    )}
                    <tr>
                        {(!showLabel2Header && !showLabel3Header) && <th colSpan={(showRowLabel3 ? 1 : 0) + (showRowLabel2 ? 1 : 0) + 1} className="stub-header" style={{ left: 0, padding: '8px', fontWeight: 700, textAlign: 'center', fontSize: uiSettings?.font_size ? `${uiSettings.font_size}px` : '12px' }}>구분</th>}
                        {columns.map((col, i) => {
                            const columnTotal = col.column_total ?? col.total ?? null;
                            return (
                                <th key={col.key || i} style={{ borderLeft: i > 0 ? gridBorder : 'none', borderBottom: headerBorder, background: uiSettings?.theme_primary || '#f8fafc', color: uiSettings?.theme_primary_fg || 'inherit', padding: '3px 8px', fontWeight: 500, textAlign: 'center', verticalAlign: 'middle', fontSize: uiSettings?.font_size ? `${uiSettings.font_size}px` : '12px' }}>
                                    <div style={{ lineHeight: 1.1, fontSize: uiSettings?.font_size ? `${uiSettings.font_size}px` : '12px' }}>{col.label}</div>
                                    {/* {columnTotal !== null && <div style={{ fontSize: uiSettings?.font_size ? `${Math.max(8, uiSettings.font_size - 2)}px` : '10px', color: uiSettings?.theme_primary_fg ? 'rgba(255,255,255,0.7)' : '#64748b', fontWeight: 400, lineHeight: 1, marginTop: '1px' }}>total {formatCountValue(columnTotal, effectivePolicy)}</div>} */}
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, rowIndex) => {
                        // Find matching info item
                        const infoItem = dataItem?.raw?.info?.find(item => item.label === row.label || item.key === row.key) || {};
                        const isBaseRow = String(row.row_role ?? "").toLowerCase() === "base";
                        const isGroupRow = String(row.row_role ?? "").toLowerCase() === "group";
                        const groupFallbackBg = isGroupRow
                            ? (Number(row.tier) === 2 ? '#f8fafc' : '#f1f5f9')
                            : undefined;
                        const customColor = infoItem.color || row.color || groupFallbackBg;
                        const customLine = infoItem.line || row.line;

                        // 이전 행이 커스텀 구분선을 가졌는지 확인 (중복 테두리 방지)
                        let prevHasCustomLine = false;
                        if (rowIndex > 0) {
                            const prevRow = rows[rowIndex - 1];
                            const prevInfoItem = dataItem?.raw?.info?.find(item => item.label === prevRow.label || item.key === prevRow.key) || {};
                            const prevLine = prevInfoItem.line || prevRow?.line;
                            if (prevLine && prevLine !== 'none') {
                                prevHasCustomLine = true;
                            }
                        }

                        const isSectionAgg = ['top', 'bottom', 'mean', 'std'].some(role => String(row.row_role ?? "").toLowerCase().includes(role));

                        const defaultRowBg = (rowIndex % 2 === 1 ? (uiSettings?.theme_bg_alt || uiSettings?.theme_stripe || '#fafafa') : (uiSettings?.theme_bg || '#fff'));
                        const rowBg = customColor || defaultRowBg;
                        const stubBg = customColor || uiSettings?.theme_stub_header_bg || '#D9E1F2';

                        let customTopBorderAttr = undefined;
                        if (customLine && customLine !== 'none') {
                            const lineStyle = customLine === 'thick' ? 'solid' : customLine;
                            const lineWidth = customLine === 'double' ? '3px' : '2px';
                            customTopBorderAttr = `${lineWidth} ${lineStyle} #475569`; // 프리뷰와 동일한 진한 색상 사용
                        }

                        const topBorderAttr = customTopBorderAttr || (isBaseRow ? 'none' : (isSectionAgg ? sectionBorder : (prevHasCustomLine ? 'none' : gridBorder)));

                        return (
                            <tr key={row.key || rowIndex} style={{
                                background: rowBg,
                                color: uiSettings?.theme_text || 'inherit'
                            }}>
                                {showRowLabel3 && rowSpansL3[rowIndex] !== undefined && (
                                    <td className="stub-cell" rowSpan={rowSpansL3[rowIndex]} style={{
                                        borderTop: topBorderAttr,
                                        borderRight: gridBorder,
                                        background: stubBg,
                                        color: uiSettings?.theme_stub_header_fg || '#000',
                                        padding: 0,
                                        left: 0,
                                        minWidth: '110px', width: '110px', maxWidth: '110px'
                                    }}>
                                        <div title={row.label3} style={{ textAlign: 'center', }}>
                                            {row.label3}
                                        </div>
                                    </td>
                                )}
                                {showRowLabel2 && rowSpansL2[rowIndex] !== undefined && (
                                    <td className="stub-cell" rowSpan={rowSpansL2[rowIndex]} style={{
                                        borderTop: topBorderAttr,
                                        borderRight: gridBorder,
                                        background: stubBg,
                                        color: uiSettings?.theme_stub_header_fg || '#000',
                                        padding: 0,
                                        left: showRowLabel3 ? '110px' : 0,
                                        minWidth: '110px', width: '110px', maxWidth: '110px'
                                    }}>
                                        <div title={row.label2} style={{ textAlign: 'center', }}>
                                            {row.label2}
                                        </div>
                                    </td>
                                )}
                                <td className="stub-cell" style={{
                                    borderTop: topBorderAttr,
                                    background: stubBg,
                                    color: uiSettings?.theme_stub_header_fg || '#000',
                                    padding: 0,
                                    left: (showRowLabel3 ? 110 : 0) + (showRowLabel2 ? 110 : 0) + 'px'
                                }}>
                                    <div title={row.label} style={{
                                        lineHeight: 1.2,
                                        padding: '2px 8px',
                                        paddingLeft: row.indent ? '24px' : '8px',
                                        fontSize: uiSettings?.font_size ? `${uiSettings.font_size}px` : '12px',
                                        fontWeight: (isBaseRow || isGroupRow) ? 700 : undefined,
                                        textAlign: 'center'
                                    }}>{row.label}</div>
                                </td>
                                {columns.map((col, i) => {
                                    const cell = row.cells?.[col.key] || resultData.data?.[row.key]?.[col.key];
                                    if (!cell || cell.is_na === true || cell.cell_type === 'na' || (typeof cell !== 'object' && cell === '')) return <td key={col.key} style={{ borderTop: topBorderAttr, borderLeft: i > 0 ? gridBorder : 'none', padding: '2px 8px', textAlign: 'right', color: uiSettings?.theme_text_muted || '#cbd5e1' }}>-</td>;

                                    const isExplicitStatCell = String(cell.cell_type ?? "").toLowerCase() === 'stat' || String(row.row_role ?? "").toLowerCase() === 'stat';
                                    let valN = isExplicitStatCell ? null : (cell.count ?? cell.n ?? null);
                                    let valP = isExplicitStatCell ? null : (cell.percent ?? cell.pct ?? null);
                                    let singleVal = isExplicitStatCell
                                        ? (cell.value ?? null)
                                        : ((valN === null && valP === null) ? (cell.value ?? cell) : null);
                                    const isZeroProtected = cell.protect_zero_value === true;

                                    const isBaseCell = !isExplicitStatCell && (cell.is_base || isBaseRow || String(cell.cell_type ?? "").toLowerCase() === "base");

                                    let formattedSingleVal = singleVal;
                                    const cellPostfix = cell.postfix ?? row.postfix ?? infoItem.postfix ?? '';
                                    if (singleVal !== null && typeof singleVal !== 'object') {
                                        const statType = String(cell.stat_type || row.stat_type || row.type || "").toLowerCase();
                                        const role = String(cell.cell_type === 'stat' ? 'stat' : (row.row_role || "")).toLowerCase();
                                        if (statType === 'n') {
                                            formattedSingleVal = Math.round(Number(singleVal)).toLocaleString();
                                        } else if (role === 'stat' || ['mean', 'std', 'median', 'mode', 'min', 'max', 'var', 'wscore', 'nps', 'diff', 'ratio'].includes(statType)) {
                                            const digitsKey = `${statType}_digits`;
                                            const fallbackDigits = (statType === 'nps' || statType === 'diff' || statType === 'ratio') ? 1 : 2;
                                            const digits = effectivePolicy[digitsKey] ?? fallbackDigits;
                                            formattedSingleVal = Number(singleVal).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
                                        } else if (typeof singleVal === 'number' || (!isNaN(Number(singleVal)) && String(singleVal).trim() !== '')) {
                                            formattedSingleVal = Number(singleVal).toLocaleString();
                                        } else {
                                            formattedSingleVal = String(singleVal);
                                        }
                                    }

                                    return (
                                        <td key={col.key} style={{
                                            borderTop: topBorderAttr,
                                            borderLeft: i > 0 ? gridBorder : 'none',
                                            padding: '2px 8px',
                                            textAlign: 'right'
                                        }}>
                                            {valN !== null && (showN || isBaseCell) && (
                                                <div style={{
                                                    fontSize: uiSettings?.font_size ? `${uiSettings.font_size}px` : '12px',
                                                    fontWeight: isGroupRow ? 700 : 500,
                                                    color: uiSettings?.theme_text || 'inherit'
                                                }}>
                                                    {isBaseCell ? (row.prefix || infoItem.prefix || '') : ''}
                                                    {formatCountValue(valN, effectivePolicy)}
                                                    {isBaseCell ? (row.postfix || infoItem.postfix || '') : ''}
                                                </div>
                                            )}
                                            {valP !== null && showPct && !isBaseCell && (
                                                <div style={{
                                                    fontSize: '11px',
                                                    fontWeight: isGroupRow ? 600 : undefined,
                                                    color: uiSettings?.theme_text_muted || '#64748b',
                                                    marginTop: '-2px'
                                                }}>{formatPercentValue(valP, effectivePolicy)}%</div>
                                            )}
                                            {singleVal !== null && typeof singleVal !== 'object' && (
                                                <div
                                                    data-protect-zero={isZeroProtected ? 'true' : undefined}
                                                    style={{ fontSize: uiSettings?.font_size ? `${uiSettings.font_size}px` : '12px' }}
                                                >
                                                    {row.prefix || infoItem.prefix || ''}
                                                    {formattedSingleVal}
                                                    {cellPostfix}
                                                </div>
                                            )}
                                            {singleVal === null && valN === null && valP === null && <span style={{ color: uiSettings?.theme_text_muted || '#cbd5e1' }}>-</span>}
                                        </td>
                                    );
                                })}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
});

// --- 커스텀 헤더 셀 (조건 아이콘) ---
const ConditionHeaderCell = (props) => {
    const anchorRef = useRef(null);
    const [show, setShow] = useState(false);

    return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
            <span>{props.title}</span>
            <div
                ref={anchorRef}
                onMouseEnter={() => setShow(true)}
                onMouseLeave={() => setShow(false)}
                style={{ cursor: 'pointer', display: 'flex' }}
                onClick={(e) => e.stopPropagation()}
            >
                <Info size={14} color="#94a3b8" />
            </div>

            <Popup
                anchor={anchorRef.current}
                show={show}
                animate={false}
                popupClass="condition-tooltip-popup"
                style={{ zIndex: 100000 }} // Grid header 위에 잘 보이도록 z-index 높임
            >
                <div style={{
                    padding: '12px 16px',
                    background: '#ffffff',
                    width: 'max-content',
                    minWidth: '160px',
                    lineHeight: '1.6',
                    color: '#334155',
                    textAlign: 'left' // 헤더 중앙정렬 영향을 받지 않도록 분리
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                        <div style={{
                            width: '18px', height: '18px', borderRadius: '50%',
                            background: '#e2e8f0', color: '#64748b',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: '11px',
                        }}>i</div>
                        <span style={{ color: 'var(--srt-primary-600)', fontWeight: '800', fontSize: '13px' }}>조건</span>
                    </div>
                    <div style={{ fontSize: '13px', letterSpacing: '-0.3px', marginLeft: '4px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div><span style={{ fontWeight: 600 }}>• 동등 대조:</span> <span>GENDER == 1, REGION == 'A'</span></div>
                        <div><span style={{ fontWeight: 600 }}>• 비교 대조:</span> <span>AGE &gt;= 20, AGE &lt; 30</span></div>
                        <div><span style={{ fontWeight: 600 }}>• IN 연산:</span> <span>AGE_GROUP in [2, 3, 4]</span></div>
                        <div><span style={{ fontWeight: 600 }}>• 다중 조건:</span> <span>(SQ1 == 1 or SQ1 == 2) and SQ2 == 1</span></div>
                    </div>
                </div>
            </Popup>
        </div>
    );
};

const BannerBlock = React.memo(({ banner, index, isLast, showN, showPct, decimalN, decimalPct, uiSettings, projectNum, overviewPayload, userId, styleCss, evaluateChartData, selectedXInfo, filterExpression, defaultBannerId, selectedModel, globalAiSummaryOpen, globalAiResult, globalAiRunning, isTranspose: propIsTranspose, aiSummaryCustomPrompt, aiSummaryTargetBanners, aiSettingSummaryInfo }) => {
    const [localAiSummaryOpen, setLocalAiSummaryOpen] = useState(false);
    const isAiSummaryOpen = globalAiSummaryOpen || localAiSummaryOpen;

    const [isGridOpen, setIsGridOpen] = useState(true);
    const [isChartOpen, setIsChartOpen] = useState(false);
    const [chartMode, setChartMode] = useState('column');
    const [paletteId, setPaletteId] = useState('default');
    const [selectedChartGroups, setSelectedChartGroups] = useState([]);
    const [showPercentSymbol, setShowPercentSymbol] = useState(false);
    // Data extraction for chart
    const resultData = banner.dataResult || {};
    const columns = useMemo(() => resultData.columns || EMPTY_ARRAY, [resultData.columns]);
    const rows = useMemo(() => resultData.rows || EMPTY_ARRAY, [resultData.rows]);

    const initialBannerRef = useRef(null);

    const bannerVarList = useMemo(() => {
        if (selectedXInfo && selectedXInfo !== '__none__') {
            return [selectedXInfo];
        }
        const rawBanner = banner.raw?.banner || banner.raw?.config?.banner;
        const rawBanners = banner.raw?.banners || banner.raw?.config?.banners;

        let candidate = null;
        if (rawBanner && (Array.isArray(rawBanner) ? rawBanner.length > 0 : String(rawBanner).trim() !== '')) {
            candidate = Array.isArray(rawBanner) ? rawBanner : [rawBanner];
        } else if (rawBanners && (Array.isArray(rawBanners) ? rawBanners.length > 0 : String(rawBanners).trim() !== '')) {
            candidate = Array.isArray(rawBanners) ? rawBanners : [rawBanners];
        }

        if (candidate && candidate.length > 0) {
            const isStubId = candidate.length === 1 && String(candidate[0]) === String(banner.id);
            if (!isStubId) {
                initialBannerRef.current = candidate;
                return candidate;
            } else if (initialBannerRef.current) {
                return initialBannerRef.current;
            }
            return candidate;
        }

        if (initialBannerRef.current) {
            return initialBannerRef.current;
        }

        if (defaultBannerId) {
            return [defaultBannerId];
        }
        return [];
    }, [selectedXInfo, banner.raw?.banner, banner.raw?.config?.banner, banner.raw?.banners, banner.raw?.config?.banners, defaultBannerId, banner.id]);

    const bannerVarKey = useMemo(() => bannerVarList.join(','), [bannerVarList]);

    const isTranspose = useMemo(() => {
        if (propIsTranspose !== undefined && propIsTranspose !== null) {
            return Boolean(propIsTranspose);
        }
        return Boolean(
            uiSettings?.is_transpose ??
            uiSettings?.display_policy?.is_transpose ??
            uiSettings?.format_is_transpose ??
            overviewPayload?.display_policy?.is_transpose ??
            overviewPayload?.ui_settings?.is_transpose ??
            false
        );
    }, [propIsTranspose, uiSettings, overviewPayload]);

    const [aiSummaryData, setAiSummaryData] = useState(null);
    const [isAiSummaryLoading, setIsAiSummaryLoading] = useState(false);

    // Derived states from globalAiResult
    const displayAiSummaryData = useMemo(() => {
        if (globalAiResult && globalAiResult.status === 'completed') {
            return globalAiResult.result_data;
        }
        return aiSummaryData;
    }, [globalAiResult, aiSummaryData]);

    const displayAiSummaryLoading = useMemo(() => {
        if (globalAiRunning) {
            if (!globalAiResult || globalAiResult.status === 'pending') return true;
            if (globalAiResult.status === 'completed') return false;
        }
        return isAiSummaryLoading;
    }, [globalAiRunning, globalAiResult, isAiSummaryLoading]);

    const { getCrosstabAiSummary } = DpRequestPageApi();
    const targetBannersSerializeKey = useMemo(() => JSON.stringify(aiSummaryTargetBanners || null), [aiSummaryTargetBanners]);
    useEffect(() => {
        setAiSummaryData(null);
    }, [banner?.id, selectedXInfo, filterExpression, uiSettings?.weight_variable, selectedModel, aiSummaryCustomPrompt, targetBannersSerializeKey]);

    const [showDownloadMenu, setShowDownloadMenu] = useState(false);
    const [isPaletteMenuOpen, setIsPaletteMenuOpen] = useState(false);
    const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
    const [isChartOptionsOpen, setIsChartOptionsOpen] = useState(false);
    const [chartDataType, setChartDataType] = useState(() => {
        if (!showPct && showN) return 'frequency';
        return 'percentage';
    });
    const [showChartValues, setShowChartValues] = useState(true);
    const [showLegend, setShowLegend] = useState(false);
    const chartContainerRef = useRef(null);
    const downloadMenuRef = useRef(null);
    const paletteMenuRef = useRef(null);
    const filterMenuRef = useRef(null);
    const chartOptionsMenuRef = useRef(null);

    useEffect(() => {
        if (!showPct && showN) {
            setChartDataType('frequency');
        } else if (showPct) {
            setChartDataType('percentage');
        }
    }, [showN, showPct]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (downloadMenuRef.current && !downloadMenuRef.current.contains(event.target)) {
                setShowDownloadMenu(false);
            }
            if (paletteMenuRef.current && !paletteMenuRef.current.contains(event.target)) {
                setIsPaletteMenuOpen(false);
            }
            if (filterMenuRef.current && !filterMenuRef.current.contains(event.target)) {
                setIsFilterMenuOpen(false);
            }
            if (chartOptionsMenuRef.current && !chartOptionsMenuRef.current.contains(event.target)) {
                setIsChartOptionsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const aiSummaryFetchingRef = useRef(false);

    const fetchAiSummaryData = useCallback(async (targetModel = selectedModel) => {
        const pageId = sessionStorage.getItem('pageId');
        if (!pageId || !userId) return;

        try {
            aiSummaryFetchingRef.current = true;
            setIsAiSummaryLoading(true);
            setAiSummaryData(null);

            if (!bannerVarList.length) {
                setAiSummaryData("요약할 데이터의 기준변수(Banner)를 지정해주세요.");
                return;
            }

            const payload = {
                pageId: pageId,
                variableId: banner.id,
                banner: bannerVarList,
                filterExpression: filterExpression || "",
                weightCol: uiSettings?.weight_variable || "",
                model: targetModel,
                user: userId,
                customPrompt: aiSummaryCustomPrompt || "",
                targetBanners: Array.isArray(aiSummaryTargetBanners)
                    ? aiSummaryTargetBanners
                    : [{ group: '전체', varId: 'total', subItems: ['전체'] }]
            };

            const res = await getCrosstabAiSummary.mutateAsync(payload);

            if (String(res?.success) === "777" && res?.resultjson?.result_data) {
                setAiSummaryData(res.resultjson.result_data);
            } else {
                setAiSummaryData("요약 데이터를 불러오지 못했습니다.");
            }
        } catch (error) {
            console.error("AI Summary Error:", error);
            setAiSummaryData("요약 데이터를 불러오는 중 오류가 발생했습니다.");
        } finally {
            setIsAiSummaryLoading(false);
            aiSummaryFetchingRef.current = false;
        }
    }, [banner?.id, bannerVarList, userId, filterExpression, uiSettings?.weight_variable, getCrosstabAiSummary, selectedModel, aiSummaryCustomPrompt, aiSummaryTargetBanners]);

    useEffect(() => {
        if (!isAiSummaryOpen || !projectNum || !banner?.id) return;
        if (displayAiSummaryData || aiSummaryFetchingRef.current) return;
        if (globalAiRunning) return;

        fetchAiSummaryData(selectedModel);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAiSummaryOpen, banner?.id, projectNum, globalAiRunning, globalAiResult, displayAiSummaryData, fetchAiSummaryData, selectedModel]);

    const getChartTypeName = (mode) => {
        const typeMap = {
            'column': 'column',
            'bar': 'bar',
            'stackedColumn': 'stacked_column',
            'stacked100Column': 'stacked_100_column',
            'line': 'line',
            'pie': 'pie',
            'donut': 'donut',
            'radarArea': 'radar',
            'funnel': 'funnel',
            'scatterPoint': 'scatter',
            'area': 'area',
            'heatmap': 'heatmap'
        };
        return typeMap[mode] || 'chart';
    };

    const handleDownload = async (format) => {
        if (!chartContainerRef.current) {
            alert('차트를 찾을 수 없습니다.');
            return;
        }

        try {
            const chartElement = chartContainerRef.current.querySelector('.k-chart');
            if (!chartElement) {
                alert('차트를 찾을 수 없습니다.');
                return;
            }

            const svgElement = chartElement.querySelector('svg');
            if (!svgElement) {
                alert('차트 SVG를 찾을 수 없습니다.');
                return;
            }

            const bbox = svgElement.getBBox();
            const viewBox = svgElement.getAttribute('viewBox');
            const rect = svgElement.getBoundingClientRect();

            const padding = 20;
            let width, height;
            let minX = 0, minY = 0;

            if (viewBox) {
                const [vx, vy, vbWidth, vbHeight] = viewBox.split(' ').map(Number);
                minX = vx;
                minY = vy;
                width = vbWidth;
                height = vbHeight;
            } else {
                minX = Math.min(0, bbox.x) - padding;
                minY = Math.min(0, bbox.y) - padding;
                width = Math.max(bbox.width, rect.width) + padding * 2;
                height = Math.max(bbox.height, rect.height) + padding * 2;
            }

            const clonedSvg = svgElement.cloneNode(true);
            let finalWidth = width;
            let finalHeight = height;

            const legendDiv = chartContainerRef.current.querySelector('.custom-kendo-legend');
            if (legendDiv) {
                const legendItems = Array.from(legendDiv.children);
                if (legendItems.length > 0) {
                    const canvasHelper = document.createElement('canvas');
                    const ctxWrapper = canvasHelper.getContext('2d');
                    ctxWrapper.font = '12px sans-serif';

                    const legendGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
                    legendGroup.setAttribute('transform', `translate(${minX + 10}, ${minY + height + 15})`);

                    let curX = 0;
                    let curY = 0;
                    let maxLegendWidth = finalWidth - 20;

                    legendItems.forEach(item => {
                        const box = item.querySelector('div');
                        const span = item.querySelector('span');
                        if (!box || !span) return;

                        const color = box.style.backgroundColor;
                        const text = span.textContent || span.innerText || '';
                        const textWidth = ctxWrapper.measureText(text).width;
                        const itemWidth = 10 + 6 + textWidth + 16;

                        if (curX + itemWidth > maxLegendWidth && curX > 0) {
                            curX = 0;
                            curY += 20;
                        }

                        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
                        rect.setAttribute('x', curX);
                        rect.setAttribute('y', curY + 2);
                        rect.setAttribute('width', 10);
                        rect.setAttribute('height', 10);
                        rect.setAttribute('fill', color);
                        rect.setAttribute('rx', 2);

                        const textNode = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                        textNode.setAttribute('x', curX + 16);
                        textNode.setAttribute('y', curY + 11);
                        textNode.setAttribute('font-size', '12px');
                        textNode.setAttribute('fill', item.style.opacity === '0.4' ? '#94a3b8' : '#334155');
                        textNode.setAttribute('font-family', 'sans-serif');
                        textNode.textContent = text;

                        legendGroup.appendChild(rect);
                        legendGroup.appendChild(textNode);

                        curX += itemWidth;
                    });

                    finalHeight += (curY + 30);
                    clonedSvg.appendChild(legendGroup);
                }
            }

            clonedSvg.setAttribute('viewBox', `${minX} ${minY} ${finalWidth} ${finalHeight}`);
            clonedSvg.setAttribute('width', finalWidth);
            clonedSvg.setAttribute('height', finalHeight);

            const svgString = new XMLSerializer().serializeToString(clonedSvg);

            if (format === 'svg') {
                const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
                const chartTypeName = getChartTypeName(chartMode);
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = `chart_${banner.id}_${chartTypeName}.svg`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
            } else if (format === 'png') {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                const img = new Image();

                img.onload = () => {
                    canvas.width = finalWidth * 2;
                    canvas.height = finalHeight * 2;
                    ctx.fillStyle = 'white';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                    canvas.toBlob((blob) => {
                        const chartTypeName = getChartTypeName(chartMode);
                        saveAs(blob, `chart_${banner.id}_${chartTypeName}.png`);
                    });
                };

                img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgString)));
            }

            setShowDownloadMenu(false);
        } catch (error) {
            console.error('Chart export error:', error);
            alert('차트 다운로드 중 오류가 발생했습니다.');
        }
    };


    const [rawChartData, setRawChartData] = useState(null);
    const [isChartLoading, setIsChartLoading] = useState(false);

    useEffect(() => {
        const fetchChartData = async () => {
            if (!isChartOpen) return;

            if (!banner?.id) return;

            const stub = (Array.isArray(banner.raw?.stub) && banner.raw.stub.length > 0)
                ? banner.raw.stub
                : [banner.id];

            if (!stub.length || !bannerVarList.length) {
                // console.warn("fetchChartData diagnostic - early return due to empty stub or bannerVarList", { stub, bannerVarList });
                setRawChartData(null);
                return;
            }

            try {
                setIsChartLoading(true);
                const pageId = sessionStorage.getItem('pageId');

                const payload = {
                    pageid: pageId,
                    user: userId,
                    table: {
                        id: banner.id,
                        stub: stub,
                        banner: bannerVarList
                    },
                    weight_col: uiSettings?.weight_variable || null,
                    filter_expression: filterExpression || "",
                    display_policy: {
                        is_transpose: isTranspose
                    }
                };

                const res = await evaluateChartData.mutateAsync(payload);
                if (String(res?.success) === "777" && res.resultjson) {
                    setRawChartData(res.resultjson);
                } else {
                    setRawChartData(null);
                }
            } catch (err) {
                console.error("Failed to fetch chart data:", err);
                setRawChartData(null);
            } finally {
                setIsChartLoading(false);
            }
        };

        fetchChartData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        isChartOpen,
        banner?.id,
        bannerVarKey,
        userId,
        uiSettings?.weight_variable,
        filterExpression,
        isTranspose
    ]);

    const availableChartGroups = useMemo(() => {
        if (rawChartData) {
            const groups = new Set();
            rawChartData.series.forEach(s => {
                const groupName = String(s.label2 || s.label3 || s.var_label || '').trim();
                const lbl = String(s.label || s.key || '').trim();
                if (lbl === '전체' || groupName === '전체') {
                    groups.add('전체');
                } else if (groupName && groupName.toLowerCase() !== 'base') {
                    groups.add(groupName);
                }
            });
            if (groups.size === 0) {
                groups.add('전체');
            }
            return Array.from(groups);
        }

        const groups = new Set();
        columns.forEach(col => {
            const groupName = String(col.label3 || col.label2 || col.parent_label || '').trim();
            const lbl = String(col.label || col.name || '').trim();
            if (lbl === '전체' || groupName === '전체') {
                groups.add('전체');
            } else if (groupName && groupName.toLowerCase() !== 'base') {
                groups.add(groupName);
            }
        });
        return Array.from(groups);
    }, [columns, rawChartData]);

    useEffect(() => {
        if (availableChartGroups.length > 0) {
            setSelectedChartGroups(availableChartGroups);
        }
    }, [availableChartGroups.join(',')]);

    const { apiChartData, apiChartSeries } = useMemo(() => {
        if (!rawChartData) return { apiChartData: [], apiChartSeries: [] };
        const activeDataType = chartDataType === 'frequency' ? 'count' : 'percent';
        const { data, series } = toRechartsData(rawChartData, activeDataType);

        // Filter data points (categories/columns) based on selectedChartGroups
        const filteredData = data.filter(item => {
            const sItem = item.rawSeries;
            if (!sItem) return true;
            const groupName = String(sItem.label2 || sItem.label3 || sItem.var_label || sItem.parent_label || '').trim();
            const lbl = String(sItem.label || sItem.key || '').trim();
            if (lbl === '전체' || groupName === '전체') {
                return selectedChartGroups.includes('전체');
            } else if (groupName && availableChartGroups.includes(groupName)) {
                return selectedChartGroups.includes(groupName);
            }
            return true;
        });

        return { apiChartData: filteredData, apiChartSeries: series };
    }, [rawChartData, chartDataType, selectedChartGroups, availableChartGroups]);

    const chartData = useMemo(() => {
        const targetColumns = columns.filter(col => {
            const lbl = String(col.label || col.name || '').trim();
            const groupName = String(col.label3 || col.label2 || col.parent_label || '').trim();
            if (lbl.toLowerCase() === 'base') return false;

            if (lbl === '전체' || groupName === '전체') {
                if (!selectedChartGroups.includes('전체')) return false;
            } else if (groupName && availableChartGroups.includes(groupName)) {
                if (!selectedChartGroups.includes(groupName)) return false;
            }
            return true;
        });

        return targetColumns.map((col, cIdx) => {
            const labelParts = [col.label3, col.label2, col.label || col.name || `c${cIdx}`];
            const validParts = labelParts
                .map(p => String(p || '').trim())
                .filter(p => p !== '');

            // Reverse the array so the specific item (e.g., '남성') is on top, 
            // and the group (e.g., '성별') is on the bottom, then join with newline.
            const fullLabel = validParts.reverse().join('\n');

            const flatCol = { label: fullLabel, name: fullLabel };

            rows.forEach((row, rIdx) => {
                const role = String(row.row_role || '').toLowerCase();
                const rLbl = String(row.label || row.name || '').trim();
                if (role === 'base' || rLbl.toLowerCase() === 'base') return;

                const fieldKey = `r${rIdx}`;
                const originalColKey = col.key || `c${columns.indexOf(col)}`;
                const cellBox = row.cells?.[originalColKey] || {};

                flatCol[`${fieldKey}_n`] = cellBox.count !== undefined ? cellBox.count : (cellBox.n || 0);
                flatCol[`${fieldKey}_pct`] = cellBox.percent !== undefined ? cellBox.percent : (cellBox.pct || 0);
            });
            return flatCol;
        });
    }, [rows, columns, selectedChartGroups]);

    const usePercentFields = chartDataType === 'percentage';

    const chartSeries = useMemo(() => {
        return rows
            .map((row, rIdx) => {
                const role = String(row.row_role || '').toLowerCase();
                const rLbl = String(row.label || row.name || '').trim();
                const fieldKey = `r${rIdx}`;
                return {
                    role,
                    originalLabel: rLbl,
                    field: usePercentFields ? `${fieldKey}_pct` : `${fieldKey}_n`,
                    name: rLbl.replace(/\n/g, ' ')
                };
            })
            .filter(series => series.role !== 'base' && series.originalLabel.toLowerCase() !== 'base')
            .map(({ field, name }) => ({ field, name }));
    }, [rows, usePercentFields]);

    const allowedTypes = useMemo(() => {
        let types = [chartMode];
        if (chartMode === 'column' || chartMode === 'bar') {
            types = ['column', 'bar'];
        } else if (chartMode === 'stackedColumn' || chartMode === 'stacked100Column') {
            types = ['stackedColumn', 'stacked100Column'];
        }
        return types;
    }, [chartMode]);

    return (
        <React.Fragment>
            {index > 0 && (
                <div style={{ width: '100%', borderBottom: '2px dashed #cbd5e1', margin: '10px 0 10px 0' }} />
            )}
            <div id={`banner_block_${banner.id}`} data-table-id={banner.id} style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingBottom: isLast ? '10px' : '0' }}>
                {/* Title Indicator + Read-Only Summary Option Badges */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{
                        display: 'inline-flex', alignItems: 'center',
                        background: 'var(--srt-primary-100, #e0e7ff)',
                        padding: '6px 16px',
                        borderRadius: '24px'
                    }}>
                        <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--srt-primary-900)', lineHeight: 1.3 }}>
                            {banner.label}
                        </span>
                    </div>
                    {(
                        (Array.isArray(banner.optionBadges) && banner.optionBadges.length > 0) ||
                        banner.baseMismatchInfo?.hasMismatch
                    ) && (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                {(banner.optionBadges || []).map((badge, bIdx) => (
                                    <span
                                        key={bIdx}
                                        style={{
                                            fontSize: '11.5px',
                                            fontWeight: 600,
                                            padding: '3px 10px',
                                            borderRadius: '999px',
                                            background: '#f1f5f9',
                                            color: '#475569',
                                            border: '1px solid #e2e8f0',
                                            lineHeight: 1.3,
                                            userSelect: 'none'
                                        }}
                                    >
                                        {badge}
                                    </span>
                                ))}
                                {banner.baseMismatchInfo?.hasMismatch && !(banner.optionBadges || []).some(b => String(b).includes('Base 불일치')) && (
                                    <span
                                        title={banner.baseMismatchInfo.tooltip}
                                        style={{
                                            fontSize: '11.5px',
                                            fontWeight: 700,
                                            padding: '3px 10px',
                                            borderRadius: '999px',
                                            background: '#fffbeb',
                                            color: '#b45309',
                                            border: '1px solid #fde68a',
                                            lineHeight: 1.3,
                                            userSelect: 'none'
                                        }}
                                    >
                                        Base 불일치
                                    </span>
                                )}
                            </div>
                        )}
                </div>
                {/* 1. Data Grid (Moved up) */}
                <div style={{ background: '#fff', borderRadius: '10px', border: '1px solid #e2e8f0', padding: 0, overflow: 'hidden', boxShadow: '0 1px 2px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
                    <div onClick={() => setIsGridOpen(!isGridOpen)} style={{ cursor: 'pointer', padding: '12px 16px', fontSize: '14px', fontWeight: 700, color: '#0f172a', borderBottom: isGridOpen ? '1px solid #e2e8f0' : 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Table2 size={16} /> 교차 분석표</div>
                        {isGridOpen ? <ChevronUp size={16} color="#64748b" /> : <ChevronDown size={16} color="#64748b" />}
                    </div>
                    {isGridOpen && (
                        <div style={{ flex: 1, minHeight: 0 }}>
                            <iframe
                                sandbox="allow-same-origin"
                                srcDoc={`<!doctype html><html style="margin:0;padding:0;overflow:hidden;"><head><meta charset="utf-8"/><style>html,body{margin:0;padding:0;box-sizing:border-box;} ${sanitizeCssText(styleCss || '')}</style></head><body style="margin: 0; padding: 0 12px 12px 0; background: transparent; overflow-x: auto; overflow-y: hidden; box-sizing: border-box; font-family: sans-serif;">${sanitizeRichHtml(banner.html || '', { allowStyleTag: true })}</body></html>`}
                                style={{ width: '100%', height: 'auto', border: 'none', overflow: 'hidden' }}
                                title={`table-${banner.id}`}
                                onLoad={(e) => {
                                    try {
                                        const iframe = e.target;
                                        if (iframe && iframe.contentWindow && iframe.contentWindow.document) {
                                            const doc = iframe.contentWindow.document;
                                            const updateHeight = () => {
                                                const table = doc.querySelector('table');
                                                let rawHeight = 0;
                                                if (table) {
                                                    rawHeight = Math.max(table.getBoundingClientRect().height, table.offsetHeight);
                                                }
                                                if (!rawHeight && doc.body) {
                                                    rawHeight = doc.body.scrollHeight;
                                                }
                                                const isHorizontalScrollable = doc.body && (doc.body.scrollWidth > doc.body.clientWidth || doc.documentElement.scrollWidth > doc.documentElement.clientWidth);
                                                const scrollbarBuffer = isHorizontalScrollable ? 28 : 12;
                                                const totalNeededHeight = Math.ceil(rawHeight + scrollbarBuffer);

                                                if (totalNeededHeight > 600) {
                                                    iframe.style.height = '600px';
                                                    if (iframe.parentElement) iframe.parentElement.style.height = '600px';
                                                    if (doc.documentElement) doc.documentElement.style.overflowY = 'auto';
                                                    if (doc.body) {
                                                        doc.body.style.overflowY = 'auto';
                                                        doc.body.style.maxHeight = '600px';
                                                    }
                                                } else {
                                                    const calcHeight = Math.max(totalNeededHeight, 100);
                                                    iframe.style.height = `${calcHeight}px`;
                                                    if (iframe.parentElement) iframe.parentElement.style.height = `${calcHeight}px`;
                                                    if (doc.documentElement) doc.documentElement.style.overflowY = 'hidden';
                                                    if (doc.body) {
                                                        doc.body.style.overflowY = 'hidden';
                                                        doc.body.style.maxHeight = 'none';
                                                    }
                                                }
                                            };
                                            setTimeout(updateHeight, 50);
                                            if (iframe.contentWindow.ResizeObserver && doc.body) {
                                                const resizeObserver = new iframe.contentWindow.ResizeObserver(() => {
                                                    updateHeight();
                                                });
                                                resizeObserver.observe(doc.body);
                                            }
                                        }
                                    } catch (err) {
                                        console.error("Iframe autoheight error:", err);
                                    }
                                }}
                            />
                        </div>
                    )}
                </div>

                {/* 2. AI Summary */}
                <div style={{ background: '#fff', borderRadius: '10px', border: '1px solid #e2e8f0', padding: isAiSummaryOpen ? '12px' : '8px 12px', boxShadow: '0 1px 2px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--srt-primary-900)', marginBottom: isAiSummaryOpen ? '8px' : 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div onClick={() => setLocalAiSummaryOpen(!isAiSummaryOpen)} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0, flexWrap: 'wrap', userSelect: 'none' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '14px', fontWeight: 700, color: 'var(--srt-primary-900)' }}>
                                <Sparkles size={16} /> AI 데이터 요약
                            </span>
                            {aiSettingSummaryInfo && (
                                <span
                                    title={aiSettingSummaryInfo.tooltip}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        padding: '2px 8px',
                                        borderRadius: '999px',
                                        border: aiSettingSummaryInfo.isCustom
                                            ? '1px solid var(--srt-primary-200)'
                                            : '1px solid #e2e8f0',
                                        backgroundColor: aiSettingSummaryInfo.isCustom
                                            ? 'var(--srt-primary-50)'
                                            : '#f8fafc',
                                        fontSize: '11.5px',
                                        fontWeight: aiSettingSummaryInfo.isCustom ? 700 : 500,
                                        color: aiSettingSummaryInfo.isCustom ? 'var(--srt-primary-700)' : '#64748b',
                                        lineHeight: 1.35,
                                        cursor: 'help',
                                        userSelect: 'none'
                                    }}
                                >
                                    {aiSettingSummaryInfo.label}
                                </span>
                            )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexShrink: 0 }}>
                            <div onClick={() => setLocalAiSummaryOpen(!isAiSummaryOpen)} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                                {isAiSummaryOpen ? <ChevronUp size={16} color="#64748b" /> : <ChevronDown size={16} color="#64748b" />}
                            </div>
                        </div>
                    </div>
                    {isAiSummaryOpen && (
                        <div style={{ display: 'flex', alignItems: 'flex-start', minHeight: '60px', background: '#f8fafc', borderRadius: '6px', border: '1px dashed #cbd5e1', color: '#334155', padding: '16px' }}>
                            {displayAiSummaryLoading ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '13px', width: '100%', justifyContent: 'center' }}>
                                    <Loader2 className="animate-spin" size={16} />
                                    AI 분석 결과를 가져오는 중입니다...
                                </div>
                            ) : displayAiSummaryData ? (
                                typeof displayAiSummaryData === 'string' ? (
                                    <div style={{ fontSize: '13px', lineHeight: '1.6', whiteSpace: 'pre-wrap', wordBreak: 'keep-all', width: '100%' }}>
                                        {displayAiSummaryData}
                                    </div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%', textAlign: 'left' }}>
                                        {/* 응답자특성 분석 */}
                                        {displayAiSummaryData.mode_a_demographic_analysis && displayAiSummaryData.mode_a_demographic_analysis.length > 0 && (
                                            <div>
                                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#475569', marginBottom: '8px' }}>
                                                    응답자특성 분석
                                                </div>
                                                <ul style={{ listStyleType: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                    {displayAiSummaryData.mode_a_demographic_analysis.map((item, idx) => (
                                                        <li key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '4px', fontSize: '13px', lineHeight: '1.6' }}>
                                                            <span style={{ color: 'var(--srt-primary-600)', marginRight: '4px', fontSize: '16px', lineHeight: 1 }}>•</span>
                                                            <div style={{ wordBreak: 'keep-all' }}>
                                                                <span style={{ fontWeight: 700, color: '#1e293b' }}>[{item.variable_name}]</span>
                                                                <span style={{ color: 'var(--srt-primary-600)', fontWeight: 600, marginLeft: '6px', marginRight: '6px' }}>({item.max_min_gap})</span>
                                                                <span style={{ color: '#334155' }}>{item.finding}</span>
                                                            </div>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {/* 배너별 주요분석 */}
                                        {displayAiSummaryData.mode_b_parallel_summary && displayAiSummaryData.mode_b_parallel_summary.key_insights_by_banner && displayAiSummaryData.mode_b_parallel_summary.key_insights_by_banner.length > 0 && (
                                            <div>
                                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#475569', marginBottom: '8px' }}>
                                                    배너별 주요분석
                                                </div>
                                                <ul style={{ listStyleType: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                    {displayAiSummaryData.mode_b_parallel_summary.key_insights_by_banner.map((item, idx) => (
                                                        <li key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '4px', fontSize: '13px', lineHeight: '1.6' }}>
                                                            <span style={{ color: 'var(--srt-primary-600)', marginRight: '4px', fontSize: '16px', lineHeight: 1 }}>•</span>
                                                            <div style={{ wordBreak: 'keep-all' }}>
                                                                <span style={{ fontWeight: 700, color: '#1e293b' }}>[{item.banner_name}]</span>
                                                                <span style={{ color: '#334155', marginLeft: '6px' }}>{item.insight}</span>
                                                            </div>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {/* 전략적 핵심 요약 */}
                                        {displayAiSummaryData.mode_b_parallel_summary && (
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--srt-primary-600)' }}>
                                                    전략적 핵심 요약
                                                </div>
                                                {displayAiSummaryData.mode_b_parallel_summary.result_data && (
                                                    <div style={{
                                                        borderLeft: '3px solid var(--srt-primary-600)',
                                                        paddingLeft: '12px',
                                                        color: '#1e293b',
                                                        fontSize: '14px',
                                                        lineHeight: '1.6',
                                                        fontWeight: 500,
                                                        margin: '4px 0',
                                                        wordBreak: 'keep-all'
                                                    }}>
                                                        {displayAiSummaryData.mode_b_parallel_summary.result_data}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )
                            ) : (
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', color: '#64748b' }}>
                                    <span style={{ fontSize: '13px' }}>AI 분석 요약 결과를 가져올 수 없습니다.</span>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* 3. Chart */}
                <div style={{ background: '#fff', borderRadius: '10px', border: '1px solid #e2e8f0', padding: isChartOpen ? '12px' : '8px 12px', boxShadow: '0 1px 2px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: isChartOpen ? '8px' : 0 }}>
                        <div onClick={() => setIsChartOpen(!isChartOpen)} style={{ cursor: 'pointer', flex: 1, display: 'flex', alignItems: 'center', height: '100%' }}>
                            <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <BarChart3 size={16} /> 데이터 시각화 (차트)
                            </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            {/* 차트 리모콘 */}
                            {isChartOpen && (
                                <div className="chart-type-toolbar">
                                    <div className="download-menu-container" ref={downloadMenuRef}>
                                        <button className={`view-option-btn download-btn ${showDownloadMenu ? 'active' : ''}`} onClick={(e) => { e.stopPropagation(); setShowDownloadMenu(!showDownloadMenu); }} title="차트 다운로드">
                                            <Download size={16} />
                                        </button>
                                        {showDownloadMenu && (
                                            <div className="download-dropdown" style={{ top: 'calc(100% + 4px)', right: 0, left: 'auto', minWidth: '160px', zIndex: 1100, position: 'absolute', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}>
                                                <button onClick={(e) => { e.stopPropagation(); handleDownload('png'); }}>PNG (이미지)</button>
                                                <button onClick={(e) => { e.stopPropagation(); handleDownload('svg'); }}>SVG (PPT용)</button>
                                            </div>
                                        )}
                                    </div>

                                    <div className="download-menu-container" ref={paletteMenuRef}>
                                        <button className={`view-option-btn ${isPaletteMenuOpen ? 'active' : ''}`} onClick={(e) => { e.stopPropagation(); setIsPaletteMenuOpen(!isPaletteMenuOpen); }} title="색상 테마 설정">
                                            {(() => {
                                                const theme = CHART_THEME_OPTIONS.find(opt => opt.id === paletteId) || CHART_THEME_OPTIONS[0];
                                                const colors = theme.preview;
                                                return (<div style={{ width: '16px', height: '16px', borderRadius: '50%', background: `conic-gradient(${colors[0]}, ${colors[1]}, ${colors[2]}, ${colors[0]})`, border: '1px solid #e2e8f0' }}></div>);
                                            })()}
                                        </button>
                                        {isPaletteMenuOpen && (
                                            <div className="download-dropdown" style={{ top: 'calc(100% + 4px)', right: 0, left: 'auto', minWidth: '160px', zIndex: 1100, position: 'absolute', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}>
                                                {CHART_THEME_OPTIONS.map((option) => (
                                                    <button key={option.id} onClick={(e) => { e.stopPropagation(); setPaletteId(option.id); setIsPaletteMenuOpen(false); }} className={paletteId === option.id ? 'active' : ''} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <div style={{ display: 'flex', gap: '2px' }}>
                                                            {option.preview.map((color, idx) => (
                                                                <div key={idx} style={{ width: '8px', height: '8px', borderRadius: '1px', background: color }}></div>
                                                            ))}
                                                        </div>
                                                        {option.name}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div style={{ width: '1px', height: '16px', background: '#cbd5e1', margin: '0 4px', alignSelf: 'center' }} />

                                    <button
                                        onClick={() => setShowLegend(!showLegend)}
                                        style={{
                                            display: 'flex', alignItems: 'center', gap: '6px',
                                            padding: '0 10px', boxSizing: 'border-box', justifyContent: 'center', border: `1px solid ${showLegend ? 'var(--srt-primary-500)' : '#e2e8f0'}`, borderRadius: '6px',
                                            background: showLegend ? 'var(--srt-primary-50)' : '#fff',
                                            color: showLegend ? 'var(--srt-primary-600)' : '#64748b',
                                            fontSize: '12px', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s', height: '28px', alignSelf: 'center'
                                        }}
                                        title="범례 보기/숨기기"
                                    >
                                        <LayoutList size={14} style={{ flexShrink: 0 }} />
                                        <span style={{ whiteSpace: 'nowrap' }}>범례</span>
                                    </button>

                                    <div style={{ width: '1px', height: '16px', background: '#cbd5e1', margin: '0 4px', alignSelf: 'center' }} />

                                    {availableChartGroups.length > 0 && (
                                        <div style={{ position: 'relative', alignSelf: 'center' }} ref={filterMenuRef}>
                                            <button
                                                onClick={() => setIsFilterMenuOpen(!isFilterMenuOpen)}
                                                style={{
                                                    display: 'flex', alignItems: 'center', gap: '6px',
                                                    padding: '0 10px', boxSizing: 'border-box', justifyContent: 'center', border: `1px solid ${(selectedChartGroups.length > 0 && selectedChartGroups.length < availableChartGroups.length) ? 'var(--srt-primary-500)' : '#e2e8f0'}`, borderRadius: '6px',
                                                    background: (selectedChartGroups.length > 0 && selectedChartGroups.length < availableChartGroups.length) ? 'var(--srt-primary-50)' : '#fff',
                                                    color: (selectedChartGroups.length > 0 && selectedChartGroups.length < availableChartGroups.length) ? 'var(--srt-primary-600)' : '#64748b',
                                                    fontSize: '12px', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s', height: '28px',
                                                    maxWidth: '220px'
                                                }}
                                            >
                                                <Filter size={14} style={{ flexShrink: 0 }} />
                                                <div style={{ display: 'flex', alignItems: 'center', overflow: 'hidden', width: '100%' }}>
                                                    {selectedChartGroups.length === availableChartGroups.length ? (
                                                        <span style={{ whiteSpace: 'nowrap' }}>그룹 필터 (전체)</span>
                                                    ) : selectedChartGroups.length === 0 ? (
                                                        <span style={{ whiteSpace: 'nowrap' }}>선택 없음</span>
                                                    ) : selectedChartGroups.length === 1 ? (
                                                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                            {selectedChartGroups[0]}
                                                        </span>
                                                    ) : (
                                                        <>
                                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 1 }}>
                                                                {selectedChartGroups[0]}
                                                            </span>
                                                            <span style={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                                                                &nbsp;외 {selectedChartGroups.length - 1}개
                                                            </span>
                                                        </>
                                                    )}
                                                </div>
                                            </button>

                                            {isFilterMenuOpen && (
                                                <div style={{
                                                    position: 'absolute', top: '100%', right: 0, marginTop: '4px',
                                                    background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px',
                                                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)', zIndex: 1000,
                                                    minWidth: '200px', padding: '8px',
                                                    display: 'flex', flexDirection: 'column', gap: '4px'
                                                }}>
                                                    <div style={{ padding: '4px 8px', borderBottom: '1px solid #f1f5f9', paddingBottom: '8px', marginBottom: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                        <span style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>X축 그룹 보기</span>
                                                        <button
                                                            onClick={() => setSelectedChartGroups(availableChartGroups)}
                                                            style={{ fontSize: '12px', color: '#64748b', background: '#f1f5f9', border: 'none', cursor: 'pointer', padding: '4px 8px', borderRadius: '4px' }}
                                                        >
                                                            초기화
                                                        </button>
                                                    </div>
                                                    <div style={{ maxHeight: '250px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                                        <div
                                                            onClick={() => {
                                                                if (selectedChartGroups.length === availableChartGroups.length) {
                                                                    setSelectedChartGroups([]);
                                                                } else {
                                                                    setSelectedChartGroups(availableChartGroups);
                                                                }
                                                            }}
                                                            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600, color: '#0f172a', borderBottom: '1px solid #f1f5f9', marginBottom: '4px' }}
                                                        >
                                                            <div style={{
                                                                width: '14px', height: '14px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                border: `1px solid ${selectedChartGroups.length === availableChartGroups.length ? 'var(--srt-primary-600)' : '#cbd5e1'}`,
                                                                borderRadius: '3px',
                                                                background: selectedChartGroups.length === availableChartGroups.length ? 'var(--srt-primary-600)' : '#fff'
                                                            }}>
                                                                {selectedChartGroups.length === availableChartGroups.length && <Check size={10} color="#fff" strokeWidth={3} />}
                                                            </div>
                                                            <span>전체 선택</span>
                                                        </div>
                                                        {availableChartGroups.map(group => {
                                                            const isChecked = selectedChartGroups.includes(group);
                                                            return (
                                                                <div
                                                                    key={group}
                                                                    onClick={() => {
                                                                        setSelectedChartGroups(prev =>
                                                                            prev.includes(group) ? prev.filter(g => g !== group) : [...prev, group]
                                                                        );
                                                                    }}
                                                                    style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', cursor: 'pointer', fontSize: '13px', color: '#334155', borderRadius: '4px', background: isChecked ? '#f8fafc' : 'transparent', ':hover': { background: '#f8fafc' } }}
                                                                >
                                                                    <div style={{
                                                                        width: '14px', height: '14px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                        border: `1px solid ${isChecked ? 'var(--srt-primary-600)' : '#cbd5e1'}`,
                                                                        borderRadius: '3px',
                                                                        background: isChecked ? 'var(--srt-primary-600)' : '#fff'
                                                                    }}>
                                                                        {isChecked && <Check size={10} color="#fff" strokeWidth={3} />}
                                                                    </div>
                                                                    <span style={{ wordBreak: 'keep-all', lineHeight: 1.2 }}>{group}</span>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    <div style={{ width: '1px', height: '16px', background: '#cbd5e1', margin: '0 4px', alignSelf: 'center' }} />

                                    {/* Chart Options Menu */}
                                    <div style={{ position: 'relative', alignSelf: 'center' }} ref={chartOptionsMenuRef}>
                                        <button
                                            onClick={() => setIsChartOptionsOpen(!isChartOptionsOpen)}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: '6px',
                                                padding: '0 10px', boxSizing: 'border-box', justifyContent: 'center', border: `1px solid ${isChartOptionsOpen ? 'var(--srt-primary-500)' : '#e2e8f0'}`, borderRadius: '6px',
                                                background: isChartOptionsOpen ? 'var(--srt-primary-50)' : '#fff',
                                                color: isChartOptionsOpen ? 'var(--srt-primary-600)' : '#64748b',
                                                fontSize: '12px', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s', height: '28px'
                                            }}
                                            title="차트 옵션"
                                        >
                                            <Settings size={14} style={{ flexShrink: 0 }} />
                                            <span style={{ whiteSpace: 'nowrap' }}>옵션</span>
                                        </button>

                                        {isChartOptionsOpen && (
                                            <div style={{
                                                position: 'absolute', top: '100%', right: 0, marginTop: '4px',
                                                background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px',
                                                boxShadow: '0 4px 16px rgba(0, 0, 0, 0.08)', zIndex: 1000,
                                                minWidth: '220px', padding: '16px',
                                                display: 'flex', flexDirection: 'column', gap: '16px'
                                            }}>
                                                <div>
                                                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '8px' }}>차트 표출 데이터</span>
                                                    <div style={{ display: 'flex', background: '#f1f5f9', borderRadius: '6px', padding: '4px' }}>
                                                        <div
                                                            onClick={() => setChartDataType('frequency')}
                                                            style={{
                                                                flex: 1, textAlign: 'center', padding: '6px 0', fontSize: '12px',
                                                                fontWeight: chartDataType === 'frequency' ? 700 : 500,
                                                                color: chartDataType === 'frequency' ? 'var(--srt-primary-600)' : '#64748b',
                                                                background: chartDataType === 'frequency' ? '#fff' : 'transparent',
                                                                borderRadius: '4px', cursor: 'pointer',
                                                                boxShadow: chartDataType === 'frequency' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
                                                                transition: 'all 0.2s'
                                                            }}
                                                        >
                                                            빈도
                                                        </div>
                                                        <div
                                                            onClick={() => setChartDataType('percentage')}
                                                            style={{
                                                                flex: 1, textAlign: 'center', padding: '6px 0', fontSize: '12px',
                                                                fontWeight: chartDataType === 'percentage' ? 700 : 500,
                                                                color: chartDataType === 'percentage' ? 'var(--srt-primary-600)' : '#64748b',
                                                                background: chartDataType === 'percentage' ? '#fff' : 'transparent',
                                                                borderRadius: '4px', cursor: 'pointer',
                                                                boxShadow: chartDataType === 'percentage' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
                                                                transition: 'all 0.2s'
                                                            }}
                                                        >
                                                            비율
                                                        </div>
                                                    </div>
                                                </div>
                                                <div style={{ height: '1px', background: '#e2e8f0' }} />
                                                <div>
                                                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '8px' }}>차트 값 표기</span>
                                                    <div
                                                        onClick={() => setShowChartValues(!showChartValues)}
                                                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '4px 0' }}
                                                    >
                                                        <span style={{ fontSize: '13px', color: '#475569', fontWeight: 500 }}>값 표출하기</span>
                                                        <div style={{
                                                            width: '36px', height: '20px', background: showChartValues ? 'var(--srt-primary-500)' : '#e2e8f0',
                                                            borderRadius: '20px', position: 'relative', transition: 'background 0.2s', flexShrink: 0
                                                        }}>
                                                            <div style={{
                                                                position: 'absolute', top: '2px', left: showChartValues ? '18px' : '2px',
                                                                width: '16px', height: '16px', background: '#fff', borderRadius: '50%',
                                                                transition: 'left 0.2s', boxShadow: '0 1px 2px rgba(0,0,0,0.1)'
                                                            }} />
                                                        </div>
                                                    </div>
                                                    {chartDataType !== 'frequency' && (
                                                        <div
                                                            onClick={() => setShowPercentSymbol(!showPercentSymbol)}
                                                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '4px 0', marginTop: '8px' }}
                                                        >
                                                            <span style={{ fontSize: '13px', color: '#475569', fontWeight: 500 }}>% 표출</span>
                                                            <div style={{
                                                                width: '36px', height: '20px', background: showPercentSymbol ? 'var(--srt-primary-500)' : '#e2e8f0',
                                                                borderRadius: '20px', position: 'relative', transition: 'background 0.2s', flexShrink: 0
                                                            }}>
                                                                <div style={{
                                                                    position: 'absolute', top: '2px', left: showPercentSymbol ? '18px' : '2px',
                                                                    width: '16px', height: '16px', background: '#fff', borderRadius: '50%',
                                                                    transition: 'left 0.2s', boxShadow: '0 1px 2px rgba(0,0,0,0.1)'
                                                                }} />
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    <div style={{ width: '1px', height: '16px', background: '#cbd5e1', margin: '0 4px', alignSelf: 'center' }} />

                                    <button className={`view-option-btn ${chartMode === 'column' ? 'active' : ''}`} onClick={() => setChartMode('column')} title="세로 막대형"><BarChart2 size={16} /></button>
                                    <button className={`view-option-btn ${chartMode === 'bar' ? 'active' : ''}`} onClick={() => setChartMode('bar')} title="가로 막대형"><BarChartHorizontal size={16} /></button>
                                    <button className={`view-option-btn ${chartMode === 'stackedColumn' ? 'active' : ''}`} onClick={() => setChartMode('stackedColumn')} title="누적 막대형"><Layers size={16} /></button>
                                    <button className={`view-option-btn ${chartMode === 'stacked100Column' ? 'active' : ''}`} onClick={() => setChartMode('stacked100Column')} title="100% 누적 막대형"><Percent size={16} /></button>
                                    <button className={`view-option-btn ${chartMode === 'line' ? 'active' : ''}`} onClick={() => setChartMode('line')} title="선형"><LineChart size={16} /></button>
                                    <button className={`view-option-btn ${chartMode === 'pie' ? 'active' : ''}`} onClick={() => setChartMode('pie')} title="원형"><PieChart size={16} /></button>
                                    <button className={`view-option-btn ${chartMode === 'donut' ? 'active' : ''}`} onClick={() => setChartMode('donut')} title="도넛형"><Donut size={16} /></button>
                                    <button className={`view-option-btn ${chartMode === 'radarArea' ? 'active' : ''}`} onClick={() => setChartMode('radarArea')} title="방사형"><Aperture size={16} /></button>
                                    <button className={`view-option-btn ${chartMode === 'scatterPoint' ? 'active' : ''}`} onClick={() => setChartMode('scatterPoint')} title="점도표"><MoreHorizontal size={16} /></button>
                                    <button className={`view-option-btn ${chartMode === 'area' ? 'active' : ''}`} onClick={() => setChartMode('area')} title="영역형"><AreaChart size={16} /></button>
                                    <button className={`view-option-btn ${chartMode === 'heatmap' ? 'active' : ''}`} onClick={() => setChartMode('heatmap')} title="히트맵"><LayoutGrid size={16} /></button>
                                </div>
                            )}

                            {/* 열기/닫기 토글 아이콘 */}
                            <div onClick={() => setIsChartOpen(!isChartOpen)} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                                {isChartOpen ? <ChevronUp size={16} color="#64748b" /> : <ChevronDown size={16} color="#64748b" />}
                            </div>
                        </div>
                    </div>
                    {isChartOpen && (
                        <div className="agg-chart-container" style={{ height: '350px', position: 'relative', marginTop: '10px' }} ref={chartContainerRef}>
                            {bannerVarList.length === 0 ? (
                                <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', borderRadius: '6px', border: '1px dashed #cbd5e1', color: '#64748b', fontSize: '13px' }}>
                                    기준변수(Banner)가 설정되지 않아 차트를 표시할 수 없습니다.
                                </div>
                            ) : (
                                <>
                                    {isChartLoading && (
                                        <div style={{
                                            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            background: 'rgba(255, 255, 255, 0.7)', zIndex: 10
                                        }}>
                                            <Loader2 className="animate-spin" size={24} color="var(--srt-primary-500)" />
                                        </div>
                                    )}
                                    {(rawChartData ? apiChartData.length > 0 : (columns.length > 0 || rows.length > 0)) ? (
                                        <KendoChart
                                            key={`${banner.id}-${chartMode}-${paletteId}-${chartDataType}-${usePercentFields ? decimalPct : decimalN}-${rawChartData ? 'api' : 'local'}`}
                                            data={rawChartData ? apiChartData : chartData}
                                            seriesNames={rawChartData ? apiChartSeries : chartSeries}
                                            initialType={chartMode}
                                            labelLimit={12}
                                            suffix={usePercentFields && showPercentSymbol ? "%" : ""}
                                            isPercent={usePercentFields}
                                            paletteId={paletteId}
                                            allowedTypes={[chartMode]}
                                            hideHeader={true}
                                            externalShowLegend={showLegend}
                                            showLabels={showChartValues}
                                            decimals={usePercentFields ? decimalPct : decimalN}
                                            allowAggregate={true}
                                            excludeZeroValues={true}
                                        />
                                    ) : (
                                        !isChartLoading && (
                                            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', borderRadius: '6px', border: '1px dashed #cbd5e1', color: '#64748b', fontSize: '13px' }}>
                                                표시할 차트 데이터가 없습니다.
                                            </div>
                                        )
                                    )}
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </React.Fragment>
    );
});

const CrossAnalysisPage = forwardRef(({ onUnsavedChange }, ref) => {
    const auth = useSelector((store) => store.auth);
    const { getOverviewContext, getTableDetail, getOverviewStyled, savePageSettings, exportOverviewXlsx, exportOverviewHwpx, createSnapshot, evaluateChartData, deleteBaseVariable, getAiModels, getCrosstabAiSummaryAll, cancelCrosstabAiSummary } = DpRequestPageApi();
    const [models, setModels] = useState([]);
    const [selectedModel, setSelectedModel] = useState("");
    const modelsFetchedRef = useRef(false);

    useEffect(() => {
        const fetchModels = async () => {
            if (modelsFetchedRef.current) return;
            try {
                modelsFetchedRef.current = true;
                const res = await getAiModels.mutateAsync({ user: auth?.user?.userId || '' });
                if (String(res?.success) === '777' && Array.isArray(res?.resultjson)) {
                    const mapped = res.resultjson.map(m => ({ text: m.label, value: m.value }));
                    if (mapped.length > 0) {
                        setModels(mapped);
                        // 가져온 분석 모델 리스트 중 첫 번째 모델 선택
                        setSelectedModel(mapped[0].value);
                    }
                }
            } catch (e) {
                console.error("AI 모델 조회 오류:", e);
                modelsFetchedRef.current = false;
            }
        };
        fetchModels();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auth?.user?.userId]);

    const loadingSpinner = useContext(loadingSpinnerContext);
    const modal = useContext(modalContext);

    // --- 히스토리 관리 (Undo/Redo) ---
    const history = useUpdateHistory('dp-banner');

    const [toast, setToast] = useState({ show: false, message: '' });
    const [isSnapshotModalOpen, setIsSnapshotModalOpen] = useState(false);
    const [isExcelModalOpen, setIsExcelModalOpen] = useState(false); // 엑셀 다운로드 확인 모달 열림 여부
    const [isExcelDropdownOpen, setIsExcelDropdownOpen] = useState(false); // 엑셀 다운로드 시트 모드 드롭다운 열림 여부
    const [excelSheetMode, setExcelSheetMode] = useState('single'); // 'single' | 'per_question'
    const excelDropdownRef = useRef(null);
    const [isHwpxModalOpen, setIsHwpxModalOpen] = useState(false); // 한글(HWPX) 종합보고서 다운로드 모달 열림 여부
    const [hwpxOrientation, setHwpxOrientation] = useState('landscape'); // 'landscape' | 'portrait'
    const [hwpxIncludeChart, setHwpxIncludeChart] = useState(true);
    const [hwpxIncludeAiSummary, setHwpxIncludeAiSummary] = useState(true);
    const [snapshotLabel, setSnapshotLabel] = useState('');
    const [snapshotMemo, setSnapshotMemo] = useState('');
    const isHistoryAction = useRef(false);
    const isSidebarClickScrolling = useRef(false);

    const [banners, setBanners] = useState([]);
    const [styleCss, setStyleCss] = useState("");
    const [showTTest, setShowTTest] = useState(false);

    // 차이검증 분석 기준 상태 및 디바운스 상태
    const [sigType, setSigType] = useState('none'); // 'none', 't-test', 'deviation'
    const [sigExcludeUnderN, setSigExcludeUnderN] = useState(3);
    const [sigExcludeEtc, setSigExcludeEtc] = useState(true);
    const [sigLevel, setSigLevel] = useState(95);
    const [sigDiffMin, setSigDiffMin] = useState(10);
    const [sigDiffMax, setSigDiffMax] = useState(60);
    const [sigExcludeColumnUnderN, setSigExcludeColumnUnderN] = useState(0);
    const [sigUpColor, setSigUpColor] = useState("red");
    const [sigShowArrow, setSigShowArrow] = useState(false);

    const [localSigExcludeUnderN, setLocalSigExcludeUnderN] = useState(3);
    const [localSigExcludeEtc, setLocalSigExcludeEtc] = useState(true);
    const [localSigLevel, setLocalSigLevel] = useState(95);
    const [localSigDiffMin, setLocalSigDiffMin] = useState(10);
    const [localSigDiffMax, setLocalSigDiffMax] = useState(60);
    const [localSigExcludeColumnUnderN, setLocalSigExcludeColumnUnderN] = useState(0);
    const [localSigUpColor, setLocalSigUpColor] = useState("red");
    const [localSigShowArrow, setLocalSigShowArrow] = useState(false);

    const [isSigPopupOpen, setIsSigPopupOpen] = useState(false);
    const [animateSettingsTrigger, setAnimateSettingsTrigger] = useState(0);
    const sigAnchorRef = useRef(null);
    const sigPopupRef = useRef(null);
    const isSavingDirectlyRef = useRef(false);



    // 디바운스 타이머



    const [showN, setShowN] = useState(false);
    const [decimalN, setDecimalN] = useState(0);
    const [showPct, setShowPct] = useState(true);
    const [isTranspose, setIsTranspose] = useState(false);
    const [excelShowPct, setExcelShowPct] = useState(true); // 엑셀 다운로드 시 % 표출 여부
    const [excelShowBaseParenthesis, setExcelShowBaseParenthesis] = useState(true); // 엑셀 다운로드 시 Base 기본 괄호 여부
    const [excelDecimalPct, setExcelDecimalPct] = useState(1); // 엑셀 다운로드 시 % 소수점 자리수
    const [decimalPct, setDecimalPct] = useState(1);
    const [hideZeroBaseColumns, setHideZeroBaseColumns] = useState(false);
    // eslint-disable-next-line no-unused-vars
    const [selectedXInfo, setSelectedXInfo] = useState('__none__');
    const [uiSettings, setUiSettings] = useState({});

    // AI 데이터 요약 상태
    const [projectNum, setProjectNum] = useState("");
    const [overviewPayload, setOverviewPayload] = useState(null);
    const [globalAiSummaryOpen, setGlobalAiSummaryOpen] = useState(false);
    const [isAiPromptModalOpen, setIsAiPromptModalOpen] = useState(false);
    const [aiSummaryCustomPrompt, setAiSummaryCustomPrompt] = useState("");
    const [aiSummaryTargetBanners, setAiSummaryTargetBanners] = useState(null);
    const [aiModalInitialSelection, setAiModalInitialSelection] = useState({ '__default_total__': ['전체'] });
    const aiSummaryCustomPromptRef = useRef("");
    const aiSummaryTargetBannersRef = useRef(null);

    const [localDecimalN, setLocalDecimalN] = useState(0);
    const [localDecimalPct, setLocalDecimalPct] = useState(1);
    const [localWeight, setLocalWeight] = useState('없음');
    const [localSigType, setLocalSigType] = useState('none');
    const [localShowN, setLocalShowN] = useState(true);
    const [localShowPct, setLocalShowPct] = useState(true);
    const [localIsTranspose, setLocalIsTranspose] = useState(false);

    const [selectedWeight, setSelectedWeight] = useState('없음');
    const [weightOptions, setWeightOptions] = useState([{ text: '없음', value: '없음' }]);

    const contextFetchedRef = useRef(false);
    const recodedVariablesRef = useRef({});
    const baseVariablesRef = useRef({});
    const isFirstLoadRef = useRef(true);
    const isInitialSetupRef = useRef(true);

    const pageId = sessionStorage.getItem('pageId');
    const userId = auth?.user?.userId;

    useEffect(() => {
        contextFetchedRef.current = false;
        isInitialSetupRef.current = true;
        isFirstLoadRef.current = true;
    }, [pageId, userId]);


    const [xInfoOptions, setXInfoOptions] = useState([]);

    const defaultBannerId = useMemo(() => {
        const opt = xInfoOptions.find(o => {
            const val = String(o.value).toLowerCase();
            return val !== '__none__' && (val === 'banner' || val.startsWith('banner_') || val.startsWith('overview_'));
        });
        return opt ? opt.value : null;
    }, [xInfoOptions]);

    const [selectedComputedFilterIds, setSelectedComputedFilterIds] = useState([CROSS_FILTER_ALL_ID]);
    const [draftComputedFilterIds, setDraftComputedFilterIds] = useState([CROSS_FILTER_ALL_ID]);
    const [computedFilterOptions, setComputedFilterOptions] = useState([]);
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const filterAnchorRef = useRef(null);
    const filterPopupRef = useRef(null);
    const [isDisplaySettingsOpen, setIsDisplaySettingsOpen] = useState(false);
    const displaySettingsRef = useRef(null);

    useEffect(() => {
        if (isDisplaySettingsOpen) {
            setLocalWeight(selectedWeight);
            setLocalSigType(sigType);
            setLocalShowN(showN);
            setLocalShowPct(showPct);
            setLocalIsTranspose(isTranspose);
            setLocalDecimalN(decimalN);
            setLocalDecimalPct(decimalPct);

            setLocalSigExcludeUnderN(sigExcludeUnderN);
            setLocalSigExcludeEtc(sigExcludeEtc);
            setLocalSigLevel(sigLevel);
            setLocalSigDiffMin(sigDiffMin);
            setLocalSigDiffMax(sigDiffMax);
            setLocalSigExcludeColumnUnderN(sigExcludeColumnUnderN);
            setLocalSigUpColor(sigUpColor);
            setLocalSigShowArrow(sigShowArrow);
        }
    }, [
        isDisplaySettingsOpen, selectedWeight, sigType, showN, showPct, isTranspose, decimalN, decimalPct,
        sigExcludeUnderN, sigExcludeEtc, sigLevel, sigDiffMin, sigDiffMax,
        sigExcludeColumnUnderN, sigUpColor, sigShowArrow
    ]);

    const [filterSearchQuery, setFilterSearchQuery] = useState('');

    const filteredGroupedFilters = useMemo(() => {
        const query = filterSearchQuery.trim().toLowerCase();
        const groups = [];

        computedFilterOptions.forEach(opt => {
            let group = groups.find(g => g.variableId === opt.variableId);
            if (!group) {
                group = {
                    variableId: opt.variableId,
                    variableLabel: opt.variableLabel,
                    options: []
                };
                groups.push(group);
            }
            group.options.push(opt);
        });

        if (!query) return groups;

        return groups.map(g => {
            const parentMatches = g.variableLabel.toLowerCase().includes(query) || g.variableId.toLowerCase().includes(query);
            const matchedOptions = g.options.filter(o => o.label.toLowerCase().includes(query));

            if (parentMatches) {
                return g;
            } else if (matchedOptions.length > 0) {
                return { ...g, options: matchedOptions };
            }
            return null;
        }).filter(Boolean);
    }, [computedFilterOptions, filterSearchQuery]);


    const filterExpression = useMemo(() => {
        if (selectedComputedFilterIds.includes(CROSS_FILTER_ALL_ID)) return "";
        const activeOptions = computedFilterOptions.filter(o => selectedComputedFilterIds.includes(o.id));
        if (activeOptions.length === 0) return "";

        // Group logic expressions by variableId
        const groups = {};
        activeOptions.forEach(o => {
            const varId = o.variableId || 'default';
            if (!groups[varId]) {
                groups[varId] = [];
            }
            groups[varId].push(o.logic);
        });

        const groupExpressions = Object.values(groups).map(logics => {
            const joined = logics.join(" or ");
            return `(${joined})`;
        });

        return groupExpressions.join(" and ");
    }, [selectedComputedFilterIds, computedFilterOptions]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (isFilterOpen &&
                filterAnchorRef.current &&
                !filterAnchorRef.current.contains(event.target) &&
                filterPopupRef.current &&
                !filterPopupRef.current.contains(event.target)) {
                setSelectedComputedFilterIds(draftComputedFilterIds);
                setIsFilterOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isFilterOpen, draftComputedFilterIds]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (isDisplaySettingsOpen &&
                displaySettingsRef.current &&
                !displaySettingsRef.current.contains(event.target)) {
                // If they clicked inside a Kendo popup or dropdown, do not close!
                const target = event.target;
                const isKendoClick = target.closest && (target.closest('.k-animation-container') || target.closest('.k-popup') || target.closest('.k-list-container'));
                if (!isKendoClick) {
                    setIsDisplaySettingsOpen(false);
                }
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isDisplaySettingsOpen]);

    useEffect(() => {
        if (!isExcelDropdownOpen) return;
        const handleClickOutsideExcel = (event) => {
            if (excelDropdownRef.current && !excelDropdownRef.current.contains(event.target)) {
                setIsExcelDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutsideExcel);
        return () => document.removeEventListener('mousedown', handleClickOutsideExcel);
    }, [isExcelDropdownOpen]);

    const handleTogglePopup = () => {
        if (!isFilterOpen) {
            setDraftComputedFilterIds(selectedComputedFilterIds);
        }
        setIsFilterOpen(!isFilterOpen);
    };

    const applyFilterAndClose = () => {
        setSelectedComputedFilterIds(draftComputedFilterIds);
        setIsFilterOpen(false);
    };

    const toggleFilter = (id) => {
        setDraftComputedFilterIds(prev => {
            if (id === CROSS_FILTER_ALL_ID) {
                return [CROSS_FILTER_ALL_ID];
            }
            const next = prev.filter(x => x !== CROSS_FILTER_ALL_ID);
            const isChecked = prev.includes(id);
            const updated = isChecked ? next.filter(x => x !== id) : [...next, id];
            return updated.length > 0 ? updated : [CROSS_FILTER_ALL_ID];
        });
    };

    const toggleParentFilter = (group) => {
        const allChildIds = group.options.map(o => o.id);
        const checkedChildIds = allChildIds.filter(id => draftComputedFilterIds.includes(id));
        const isAllChecked = checkedChildIds.length === allChildIds.length;

        setDraftComputedFilterIds(prev => {
            let next = prev.filter(x => x !== CROSS_FILTER_ALL_ID);
            if (isAllChecked) {
                // Uncheck all
                next = next.filter(id => !allChildIds.includes(id));
            } else {
                // Check all
                allChildIds.forEach(id => {
                    if (!next.includes(id)) {
                        next.push(id);
                    }
                });
            }
            return next.length > 0 ? next : [CROSS_FILTER_ALL_ID];
        });
    };

    // eslint-disable-next-line no-unused-vars
    const toggleAllFilters = () => {
        const allOptionIds = computedFilterOptions.map(o => o.id);
        const isAllChecked = allOptionIds.length > 0 && allOptionIds.every(id => draftComputedFilterIds.includes(id));
        if (isAllChecked) {
            setDraftComputedFilterIds([CROSS_FILTER_ALL_ID]);
        } else {
            setDraftComputedFilterIds(allOptionIds);
        }
    };

    const getFilterButtonText = () => {
        const activeIds = selectedComputedFilterIds.filter(id => id !== CROSS_FILTER_ALL_ID);
        if (activeIds.length === 0) return '필터 선택';

        const groups = {};
        activeIds.forEach(id => {
            const opt = computedFilterOptions.find(o => o.id === id);
            if (opt) {
                if (!groups[opt.variableId]) {
                    groups[opt.variableId] = {
                        variableLabel: opt.variableLabel,
                        count: 0
                    };
                }
                groups[opt.variableId].count += 1;
            }
        });

        const selectedSummary = Object.values(groups).map(g => `${g.variableLabel}(${g.count})`);
        return selectedSummary.length > 0 ? selectedSummary.join(', ') : '전체';
    };

    const activeFilterChips = useMemo(() => {
        if (selectedComputedFilterIds.includes(CROSS_FILTER_ALL_ID)) return [];

        const groups = {};
        selectedComputedFilterIds.forEach(id => {
            const opt = computedFilterOptions.find(o => o.id === id);
            if (opt) {
                if (!groups[opt.variableId]) {
                    groups[opt.variableId] = {
                        variableId: opt.variableId,
                        variableLabel: opt.variableLabel,
                        labels: []
                    };
                }
                groups[opt.variableId].labels.push(opt.label);
            }
        });

        return Object.values(groups).map(g => {
            const displayText = `${g.variableLabel} (${g.labels.join(', ')})`;
            return {
                variableId: g.variableId,
                displayText
            };
        });
    }, [selectedComputedFilterIds, computedFilterOptions]);

    const handleRemoveFilterChip = (variableId) => {
        setSelectedComputedFilterIds(prev => {
            const next = prev.filter(id => {
                const opt = computedFilterOptions.find(o => o.id === id);
                return !opt || opt.variableId !== variableId;
            });
            const updated = next.length > 0 ? next : [CROSS_FILTER_ALL_ID];
            setDraftComputedFilterIds(updated);
            return updated;
        });
    };

    const handleResetAllFilters = () => {
        setSelectedComputedFilterIds([CROSS_FILTER_ALL_ID]);
        setDraftComputedFilterIds([CROSS_FILTER_ALL_ID]);
    };

    const [selectedBanner, setSelectedBanner] = useState('');
    const [baseVariables, setBaseVariables] = useState([]);
    const [isBannerSidebarOpen, setIsBannerSidebarOpen] = useState(true);
    const [bannerSearchInput, setBannerSearchInput] = useState('');
    const [bannerSearch, setBannerSearch] = useState('');
    const [currentLabel, setCurrentLabel] = useState('');
    const [currentId, setCurrentId] = useState('');
    const [currentXInfo, setCurrentXInfo] = useState('');

    const [currentPage, setCurrentPage] = useState(1);
    const [totalTables, setTotalTables] = useState(0);
    const [pageSize, setPageSize] = useState(() => {
        const saved = Number(sessionStorage.getItem('srt_crosstab_page_size'));
        return [10, 20, 50, 100].includes(saved) ? saved : 20;
    });
    const pageSizeRef = useRef(pageSize);
    useEffect(() => {
        pageSizeRef.current = pageSize;
    }, [pageSize]);

    // Refs to avoid stale closures in event listeners
    const showNRef = useRef(showN);
    const showPctRef = useRef(showPct);
    const isTransposeRef = useRef(isTranspose);
    const decimalNRef = useRef(decimalN);
    const decimalPctRef = useRef(decimalPct);
    const hideZeroBaseColumnsRef = useRef(hideZeroBaseColumns);
    const selectedWeightRef = useRef(selectedWeight);
    const bannerSearchRef = useRef(bannerSearch);
    const selectedXInfoRef = useRef(selectedXInfo);
    const sigTypeRef = useRef(sigType);
    const sigExcludeUnderNRef = useRef(sigExcludeUnderN);
    const sigExcludeEtcRef = useRef(sigExcludeEtc);
    const sigLevelRef = useRef(sigLevel);
    const sigDiffMinRef = useRef(sigDiffMin);
    const sigDiffMaxRef = useRef(sigDiffMax);
    const sigExcludeColumnUnderNRef = useRef(sigExcludeColumnUnderN);
    const sigUpColorRef = useRef(sigUpColor);
    const sigShowArrowRef = useRef(sigShowArrow);
    const uiSettingsRef = useRef(uiSettings);

    useEffect(() => {
        showNRef.current = showN;
        showPctRef.current = showPct;
        isTransposeRef.current = isTranspose;
        decimalNRef.current = decimalN;
        decimalPctRef.current = decimalPct;
        hideZeroBaseColumnsRef.current = hideZeroBaseColumns;
        selectedWeightRef.current = selectedWeight;
        bannerSearchRef.current = bannerSearch;
        selectedXInfoRef.current = selectedXInfo;
        sigTypeRef.current = sigType;
        sigExcludeUnderNRef.current = sigExcludeUnderN;
        sigExcludeEtcRef.current = sigExcludeEtc;
        sigLevelRef.current = sigLevel;
        sigDiffMinRef.current = sigDiffMin;
        sigDiffMaxRef.current = sigDiffMax;
        sigExcludeColumnUnderNRef.current = sigExcludeColumnUnderN;
        sigUpColorRef.current = sigUpColor;
        sigShowArrowRef.current = sigShowArrow;
        uiSettingsRef.current = uiSettings;
    }, [
        showN, showPct, decimalN, decimalPct, hideZeroBaseColumns, selectedWeight, bannerSearch, selectedXInfo,
        sigType, sigExcludeUnderN, sigExcludeEtc, sigLevel, sigDiffMin, sigDiffMax,
        sigExcludeColumnUnderN, sigUpColor, sigShowArrow, uiSettings
    ]);


    // 키보드 이벤트 (Undo/Redo)
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.ctrlKey || e.metaKey) {
                if (e.key.toLowerCase() === 'z') {
                    if (e.shiftKey) { // Redo (Ctrl+Shift+Z)
                        const redoData = history.redo();
                        if (redoData) {
                            isHistoryAction.current = true;
                            setBanners([...redoData]);
                        }
                    } else { // Undo (Ctrl+Z)
                        const undoData = history.undo();
                        if (undoData) {
                            isHistoryAction.current = true;
                            setBanners([...undoData]);
                        }
                    }
                } else if (e.key.toLowerCase() === 'y') { // Redo (Ctrl+Y)
                    const redoData = history.redo();
                    if (redoData) {
                        isHistoryAction.current = true;
                        setBanners([...redoData]);
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [history]);

    // 데이터 변경 감지 및 히스토리 커밋
    useEffect(() => {
        if (isHistoryAction.current) {
            isHistoryAction.current = false;
            return;
        }
        if (banners.length > 0) {
            history.commit(banners);
        }
    }, [banners, history]);


    const handleDeleteBanner = (e, bannerId) => {
        e.stopPropagation();

        if (bannerId.startsWith('NEW_')) {
            const nextBanners = banners.filter(b => b.id !== bannerId);
            setBanners(nextBanners);

            if (selectedBanner === bannerId) {
                if (nextBanners.length > 0) {
                    setSelectedBanner(nextBanners[0].id);
                    setCurrentId(nextBanners[0].id);
                    setCurrentLabel(nextBanners[0].label);
                    setCurrentXInfo(nextBanners[0].type || '단일 응답형 (Single)');
                } else {
                    setSelectedBanner('');
                    setCurrentId('');
                    setCurrentLabel('');
                    setCurrentXInfo('');
                }
            }
            return;
        }

        // 2. 이미 서버에 존재하는 경우 (확인창 띄우고 API 호출)
        modal.showConfirm('알림', <span style={{ wordBreak: 'break-all' }}>문항({banners.find(b => b.id === bannerId)?.displayId || bannerId})을 삭제하시겠습니까?</span>, {
            btns: [
                { title: "취소", click: () => { } },
                {
                    title: "삭제",
                    click: async () => {
                        const pageId = sessionStorage.getItem('pageId');
                        const user = auth?.user?.userId;
                        if (!pageId || !auth?.user?.userId) return;
                        // const pageId = "446bd14c-d053-47c8-bf01-59384cb37746";
                        // const user = "sbbok";

                        try {
                            const result = await deleteBaseVariable.mutateAsync({
                                pageid: pageId,
                                user: user,
                                variables: [bannerId]
                            });

                            if (String(result?.success) === '777') {
                                modal.showAlert('알림', '삭제되었습니다.');
                                // 현재 보고 있는 아이템이 삭제되었다면 'delete' 모드로 패치하여 첫번째 아이템 강제 선택
                                if (selectedBanner === bannerId) {
                                    await fetchCrossAnalysisData('delete');
                                } else {
                                    await fetchCrossAnalysisData('normal');
                                }
                            } else {
                                modal.showAlert('오류', result?.Message || '삭제 중 문제가 발생했습니다.');
                            }
                        } catch (error) {
                            console.error('Delete error:', error);
                            modal.showAlert('오류', '삭제 요청에 실패했습니다.');
                        }
                    }
                }
            ]
        });
    };

    // --- 데이터 로직 ---
    const fetchCrossAnalysisData = async (mode = 'normal', targetIdToSelect = null, targetPage = currentPage, currentFilterExp = filterExpression, overrideSigSettings = null, overrideWeight = undefined, searchOverride = undefined, overridePageSize = undefined) => {
        const effectivePageSize = overridePageSize ?? pageSizeRef.current;
        // 실제 데이터 연동 시 사용할 주석:
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) return;

        const currentSearch = searchOverride !== undefined ? searchOverride : (bannerSearchRef.current || bannerSearch || "");
        bannerSearchRef.current = currentSearch;

        try {
            loadingSpinner.show();

            let fetchedUi = uiSettingsRef.current;
            let recodedVars = recodedVariablesRef.current;
            let baseVars = baseVariablesRef.current;
            let initialWeightFromCtx = undefined;

            let currentShowN = showNRef.current;
            let currentShowPct = showPctRef.current;
            let currentDecimalN = decimalNRef.current;
            let currentDecimalPct = decimalPctRef.current;
            let currentHideZeroBaseColumns = hideZeroBaseColumnsRef.current;

            if (!contextFetchedRef.current) {
                // 1. Context 데이터 가져오기
                const contextRes = await getOverviewContext.mutateAsync({ pageid: pageId, user: user });

                // X 정보 (기준변수) 리스트 세팅 및 데이터 필터 (파생문항) 세팅
                const ctxPayload = contextRes?.resultjson || contextRes || {};

                // DP 의뢰서 표설정(table/detail)의 display_policy를 기본값으로 사용 (null 값은 제외)
                let detailDp = {};
                try {
                    const detailRes = await getTableDetail.mutateAsync({ pageid: pageId, user: user });
                    const rawDp = (detailRes?.resultjson || detailRes || {})?.display_policy || {};
                    detailDp = Object.fromEntries(
                        Object.entries(rawDp).filter(([, v]) => v !== null && v !== undefined)
                    );
                } catch (e) {
                    console.error("table/detail display_policy 조회 실패:", e);
                }
                // ui_settings에서 사용하는 format_* 키로도 매핑
                const detailFormatAlias = {};
                const aliasMap = {
                    show_n: "format_show_n",
                    show_percent: "format_show_percent",
                    bracket_all_n: "format_bracket_all_n",
                    format_bracket_all_n: "format_bracket_all_n",
                    n_digits: "format_n_round",
                    percent_digits: "format_percent_round",
                    mean_digits: "format_mean_round",
                    std_digits: "format_std_round",
                    median_digits: "format_median_round",
                    min_digits: "format_min_round",
                    max_digits: "format_max_round",
                    var_digits: "format_var_round",
                    percent_symbol: "format_percent_symbol",
                    percent_as_column: "format_percent_as_column",
                    base_prefix: "format_base_prefix",
                    base_postfix: "format_base_postfix",
                };
                Object.entries(aliasMap).forEach(([k, alias]) => {
                    if (detailDp[k] !== undefined) detailFormatAlias[alias] = detailDp[k];
                });

                if (ctxPayload) {
                    // Parse weight variables from recoded_variables (keys starting with 'weight_')
                    const recodedVarsForWeights = ctxPayload.recoded_variables || {};
                    const loadedWeights = [];
                    Object.keys(recodedVarsForWeights).forEach(key => {
                        if (key.startsWith("weight_")) {
                            const item = recodedVarsForWeights[key];
                            if (item) {
                                loadedWeights.push({
                                    text: item.label || item.name || item.id || key,
                                    value: item.id || key
                                });
                            }
                        }
                    });
                    setWeightOptions([{ text: '없음', value: '없음' }, ...loadedWeights]);

                    const initialWeight = ctxPayload.ui_settings?.weight_variable || ctxPayload.display_policy?.weight_variable || ctxPayload.weight_variable || '없음';
                    setSelectedWeight(initialWeight);
                    selectedWeightRef.current = initialWeight;
                    initialWeightFromCtx = initialWeight;

                    setProjectNum(ctxPayload.pn || "");
                    const resolvedMeanDigits = detailDp.mean_digits ?? ctxPayload.display_policy?.mean_digits ?? ctxPayload.ui_settings?.format_mean_round ?? 2;
                    const resolvedStdDigits = detailDp.std_digits ?? ctxPayload.display_policy?.std_digits ?? ctxPayload.ui_settings?.format_std_round ?? 2;
                    const resolvedMedianDigits = detailDp.median_digits ?? ctxPayload.display_policy?.median_digits ?? ctxPayload.ui_settings?.format_median_round ?? 2;
                    const resolvedMinDigits = detailDp.min_digits ?? ctxPayload.display_policy?.min_digits ?? ctxPayload.ui_settings?.format_min_round ?? 0;
                    const resolvedMaxDigits = detailDp.max_digits ?? ctxPayload.display_policy?.max_digits ?? ctxPayload.ui_settings?.format_max_round ?? 0;
                    const resolvedVarDigits = detailDp.var_digits ?? ctxPayload.display_policy?.var_digits ?? ctxPayload.ui_settings?.format_var_round ?? 2;
                    const resolvedNDigits = detailDp.n_digits ?? ctxPayload.display_policy?.n_digits ?? ctxPayload.ui_settings?.format_n_round ?? 0;
                    const resolvedPercentDigits = detailDp.percent_digits ?? ctxPayload.display_policy?.percent_digits ?? ctxPayload.ui_settings?.format_percent_round ?? 1;

                    fetchedUi = {
                        ...(ctxPayload.display_policy || {}),
                        ...(ctxPayload.ui_settings || {}),
                        // table/detail display_policy 우선 적용
                        ...detailDp,
                        ...detailFormatAlias,
                        percent_symbol: detailDp.percent_symbol ?? ctxPayload.ui_settings?.percent_symbol ?? ctxPayload.ui_settings?.format_percent_symbol ?? ctxPayload.display_policy?.percent_symbol ?? true,
                        percent_as_column: detailDp.percent_as_column ?? ctxPayload.ui_settings?.percent_as_column ?? ctxPayload.ui_settings?.format_percent_as_column ?? ctxPayload.display_policy?.percent_as_column ?? false,
                        base_prefix: detailDp.base_prefix ?? ctxPayload.ui_settings?.base_prefix ?? ctxPayload.ui_settings?.format_base_prefix ?? ctxPayload.display_policy?.base_prefix ?? "(",
                        base_postfix: detailDp.base_postfix ?? ctxPayload.ui_settings?.base_postfix ?? ctxPayload.ui_settings?.format_base_postfix ?? ctxPayload.display_policy?.base_postfix ?? ")",
                        is_transpose: detailDp.is_transpose ?? ctxPayload.ui_settings?.is_transpose ?? ctxPayload.display_policy?.is_transpose ?? false,
                        mean_digits: resolvedMeanDigits,
                        std_digits: resolvedStdDigits,
                        median_digits: resolvedMedianDigits,
                        min_digits: resolvedMinDigits,
                        max_digits: resolvedMaxDigits,
                        var_digits: resolvedVarDigits,
                        n_digits: resolvedNDigits,
                        percent_digits: resolvedPercentDigits,
                    };
                    setUiSettings(fetchedUi);
                    uiSettingsRef.current = fetchedUi;
                    const savedAiPrompt = typeof fetchedUi.crosstab_ai_summary_custom_prompt === 'string'
                        ? fetchedUi.crosstab_ai_summary_custom_prompt
                        : '';
                    const savedTargetBanners = Array.isArray(fetchedUi.crosstab_ai_summary_target_banners)
                        ? fetchedUi.crosstab_ai_summary_target_banners
                        : null;
                    setAiSummaryCustomPrompt(savedAiPrompt);
                    aiSummaryCustomPromptRef.current = savedAiPrompt;
                    setAiSummaryTargetBanners(savedTargetBanners);
                    aiSummaryTargetBannersRef.current = savedTargetBanners;
                    currentShowN = fetchedUi.format_show_n ?? true;
                    currentDecimalN = fetchedUi.format_n_round ?? ctxPayload.n_digits ?? 0;
                    currentShowPct = fetchedUi.format_show_percent ?? true;
                    currentDecimalPct = fetchedUi.format_percent_round ?? ctxPayload.percent_digits ?? 1;
                    currentHideZeroBaseColumns = fetchedUi.hide_zero_base_columns ?? false;
                    const currentIsTranspose = fetchedUi.is_transpose ?? false;

                    // Update refs immediately so they are fresh for this synchronous execution
                    showNRef.current = currentShowN;
                    decimalNRef.current = currentDecimalN;
                    showPctRef.current = currentShowPct;
                    decimalPctRef.current = currentDecimalPct;
                    isTransposeRef.current = currentIsTranspose;
                    hideZeroBaseColumnsRef.current = currentHideZeroBaseColumns;

                    setShowN(currentShowN);
                    setDecimalN(currentDecimalN);
                    setShowPct(currentShowPct);
                    setDecimalPct(currentDecimalPct);
                    setIsTranspose(currentIsTranspose);
                    setHideZeroBaseColumns(currentHideZeroBaseColumns);
                    const resolvedSigType = fetchedUi.sig_diff_fin_mode ?? fetchedUi.sig_type ?? (fetchedUi.show_t_test ? 't-test' : 'none');
                    setSigType(resolvedSigType);
                    sigTypeRef.current = resolvedSigType;

                    let defaultExcludeN = 3;
                    let defaultExcludeEtc = true;
                    let defaultLevel = 95;
                    let defaultDiffMin = 10;
                    let defaultDiffMax = 60;

                    if (resolvedSigType === 't-test') {
                        defaultExcludeN = 20;
                        defaultExcludeEtc = true;
                        defaultLevel = 95;
                    } else if (resolvedSigType === 'deviation') {
                        defaultExcludeN = 30;
                        defaultExcludeEtc = false;
                        defaultDiffMin = 5;
                        defaultDiffMax = 100;
                    }

                    const initialExcludeN = fetchedUi.sig_exclude_under_n ?? defaultExcludeN;
                    const initialExcludeEtc = fetchedUi.sig_exclude_etc ?? defaultExcludeEtc;
                    const initialLevel = fetchedUi.sig_level ?? defaultLevel;
                    const initialDiffMin = fetchedUi.sig_diff_min ?? defaultDiffMin;
                    const initialDiffMax = fetchedUi.sig_diff_max ?? defaultDiffMax;
                    const initialExcludeColUnderN = fetchedUi.sig_exclude_column_under_n ?? ctxPayload.display_policy?.sig_exclude_column_under_n ?? 0;
                    const initialUpColor = fetchedUi.sig_up_color ?? ctxPayload.display_policy?.sig_up_color ?? "red";
                    const initialShowArrow = fetchedUi.sig_show_arrow ?? ctxPayload.display_policy?.sig_show_arrow ?? false;

                    setSigExcludeUnderN(initialExcludeN);
                    setSigExcludeEtc(initialExcludeEtc);
                    setSigLevel(initialLevel);
                    setSigDiffMin(initialDiffMin);
                    setSigDiffMax(initialDiffMax);
                    setSigExcludeColumnUnderN(initialExcludeColUnderN);
                    setSigUpColor(initialUpColor);
                    setSigShowArrow(initialShowArrow);

                    sigExcludeUnderNRef.current = initialExcludeN;
                    sigExcludeEtcRef.current = initialExcludeEtc;
                    sigLevelRef.current = initialLevel;
                    sigDiffMinRef.current = initialDiffMin;
                    sigDiffMaxRef.current = initialDiffMax;
                    sigExcludeColumnUnderNRef.current = initialExcludeColUnderN;
                    sigUpColorRef.current = initialUpColor;
                    sigShowArrowRef.current = initialShowArrow;

                    setLocalSigExcludeUnderN(initialExcludeN);
                    setLocalSigExcludeEtc(initialExcludeEtc);
                    setLocalSigLevel(initialLevel);
                    setLocalSigDiffMin(initialDiffMin);
                    setLocalSigDiffMax(initialDiffMax);
                    setLocalSigExcludeColumnUnderN(initialExcludeColUnderN);
                    setLocalSigUpColor(initialUpColor);
                    setLocalSigShowArrow(initialShowArrow);

                    setShowTTest(resolvedSigType === 't-test');

                    let hasBaseParenthesis = true;
                    if (fetchedUi.base_prefix !== undefined && fetchedUi.base_prefix !== null) {
                        hasBaseParenthesis = (fetchedUi.base_prefix === "(" && fetchedUi.base_postfix === ")");
                    } else if (ctxPayload.display_policy?.base_prefix !== undefined && ctxPayload.display_policy?.base_prefix !== null) {
                        hasBaseParenthesis = (ctxPayload.display_policy.base_prefix === "(" && ctxPayload.display_policy.base_postfix === ")");
                    } else if (fetchedUi.show_base_parenthesis !== undefined && fetchedUi.show_base_parenthesis !== null) {
                        hasBaseParenthesis = fetchedUi.show_base_parenthesis;
                    } else if (ctxPayload.display_policy?.show_base_parenthesis !== undefined && ctxPayload.display_policy?.show_base_parenthesis !== null) {
                        hasBaseParenthesis = ctxPayload.display_policy.show_base_parenthesis;
                    }
                    setExcelShowBaseParenthesis(hasBaseParenthesis);

                    recodedVars = ctxPayload.recoded_variables || {};
                    baseVars = ctxPayload.base_variables || {};
                    recodedVariablesRef.current = recodedVars;
                    baseVariablesRef.current = baseVars;


                    const dynamicXInfoOptions = Object.entries(recodedVars)
                        .filter(([key, value]) => {
                            const id = String(value?.id ?? key).trim().toLowerCase();
                            if (!id) return false;
                            if (id === "banner" || id.startsWith("banner_")) return true;
                            return id.startsWith("overview_");
                        })
                        .map(([key]) => key)
                        .sort((a, b) => a.localeCompare(b, "ko"))
                        .map(key => ({
                            text: recodedVars[key]?.label || key,
                            value: key
                        }));

                    setXInfoOptions([
                        { text: '기본 (스터브 설정값) ', value: '__none__' },
                        ...dynamicXInfoOptions
                    ]);

                    const filterOpts = Object.entries(baseVars)
                        .filter(([key, value]) => {
                            const variableId = String(value?.id ?? key).trim();
                            const isAddQuestion = variableId.toUpperCase().startsWith("ADD_");
                            if (isAddQuestion) {
                                return String(value?.recoded_type ?? "").toLowerCase() === "computed";
                            }
                            return true; // 일반 문항은 다 표출
                        })
                        .flatMap(([key, value]) => {
                            const variableId = String(value?.id ?? key);
                            const variableLabel = String(value?.label ?? key).trim() || variableId;
                            const infoList = Array.isArray(value?.info) ? value.info : [];
                            return infoList
                                .map((info, index) => {
                                    const label = String(info?.label ?? "").trim();
                                    const logic = String(info?.logic ?? "").trim();
                                    if (!label || !logic) return null;
                                    const rawValue = info?.value ?? index + 1;
                                    return {
                                        id: `${variableId}::${String(rawValue).trim() || String(index + 1)}::${index}`,
                                        label,
                                        logic,
                                        variableId,
                                        variableLabel,
                                    };
                                })
                                .filter(Boolean);
                        });

                    setComputedFilterOptions(filterOpts);
                }

                contextFetchedRef.current = true;
                setTimeout(() => { isInitialSetupRef.current = false; }, 100);
            }

            // 2. 전체표 목록 (Overview) 가져오기
            const currentSigType = overrideSigSettings && overrideSigSettings.sigType ? overrideSigSettings.sigType : sigTypeRef.current;
            const currentExcludeN = overrideSigSettings ? overrideSigSettings.excludeN : sigExcludeUnderNRef.current;
            const currentExcludeEtc = overrideSigSettings ? overrideSigSettings.excludeEtc : sigExcludeEtcRef.current;
            const currentSigLevel = overrideSigSettings ? overrideSigSettings.level : sigLevelRef.current;
            const currentDiffMin = overrideSigSettings ? overrideSigSettings.diffMin : sigDiffMinRef.current;
            const currentDiffMax = overrideSigSettings ? overrideSigSettings.diffMax : sigDiffMaxRef.current;
            const currentSigExcludeColUnderN = overrideSigSettings && overrideSigSettings.excludeColumnUnderN !== undefined ? overrideSigSettings.excludeColumnUnderN : sigExcludeColumnUnderNRef.current;
            const currentSigUpColor = overrideSigSettings && overrideSigSettings.upColor !== undefined ? overrideSigSettings.upColor : sigUpColorRef.current;
            const currentSigShowArrow = overrideSigSettings && overrideSigSettings.showArrow !== undefined ? overrideSigSettings.showArrow : sigShowArrowRef.current;

            const sigPolicy = buildSigPolicy(currentSigType, currentExcludeN, currentExcludeEtc, currentSigLevel, currentDiffMin, currentDiffMax, currentSigExcludeColUnderN, currentSigUpColor, currentSigShowArrow);

            const currentWeight = overrideWeight !== undefined ? overrideWeight : (initialWeightFromCtx !== undefined ? initialWeightFromCtx : selectedWeightRef.current);

            const reqData = {
                pageid: pageId,
                user: user,
                banner_mode: selectedXInfoRef.current === '__none__' ? 'stub' : 'override',
                start: (targetPage - 1) * effectivePageSize,
                limit: effectivePageSize,
                search: currentSearch,
                filter_expression: currentFilterExp,
                use_recoded: true,
                include_stats: currentSigType === 't-test' ? ["t-test"] : (currentSigType === 'z-test' ? ["z-test"] : []),
                weight_mode: currentWeight !== '없음' ? 'weight' : 'none',
                weight_variable: currentWeight !== '없음' ? currentWeight : null,
                display_policy: {
                    show_n: currentShowN,
                    show_percent: currentShowPct,
                    is_transpose: isTransposeRef.current ?? false,
                    percent_symbol: isInitialSetupRef.current ? (fetchedUi?.percent_symbol ?? fetchedUi?.format_percent_symbol ?? true) : (uiSettingsRef.current?.percent_symbol ?? uiSettingsRef.current?.format_percent_symbol ?? true),
                    percent_as_column: isInitialSetupRef.current ? (fetchedUi?.percent_as_column ?? false) : (uiSettingsRef.current?.percent_as_column ?? false),
                    stub_group_layout: isInitialSetupRef.current ? (fetchedUi?.stub_group_layout ?? 'merge') : (uiSettingsRef.current?.stub_group_layout ?? 'merge'),
                    hide_zero_base_columns: currentHideZeroBaseColumns,
                    hide_zero_stubs: isInitialSetupRef.current ? (fetchedUi?.hide_zero_stubs ?? false) : (uiSettingsRef.current?.hide_zero_stubs ?? false),
                    hide_zero_banners: isInitialSetupRef.current ? (fetchedUi?.hide_zero_banners ?? false) : (uiSettingsRef.current?.hide_zero_banners ?? false),
                    n_digits: Number(currentDecimalN === '' ? 0 : currentDecimalN),
                    percent_digits: Number(currentDecimalPct === '' ? 1 : currentDecimalPct),
                    mean_digits: fetchedUi?.mean_digits ?? uiSettingsRef.current?.mean_digits ?? 2,
                    std_digits: fetchedUi?.std_digits ?? uiSettingsRef.current?.std_digits ?? 2,
                    median_digits: fetchedUi?.median_digits ?? uiSettingsRef.current?.median_digits ?? 2,
                    min_digits: fetchedUi?.min_digits ?? uiSettingsRef.current?.min_digits ?? 0,
                    max_digits: fetchedUi?.max_digits ?? uiSettingsRef.current?.max_digits ?? 0,
                    var_digits: fetchedUi?.var_digits ?? uiSettingsRef.current?.var_digits ?? 2,
                    zero_display: fetchedUi?.zero_display || uiSettingsRef.current?.zero_display || "0",
                    empty_display: fetchedUi?.empty_display || uiSettingsRef.current?.empty_display || "blank",
                    format_bracket_all_n: isInitialSetupRef.current
                        ? !!(fetchedUi?.format_bracket_all_n ?? fetchedUi?.bracket_all_n ?? ctxPayload.display_policy?.format_bracket_all_n ?? ctxPayload.display_policy?.bracket_all_n ?? false)
                        : !!(uiSettingsRef.current?.format_bracket_all_n ?? uiSettingsRef.current?.bracket_all_n ?? false),
                    bracket_all_n: isInitialSetupRef.current
                        ? !!(fetchedUi?.format_bracket_all_n ?? fetchedUi?.bracket_all_n ?? ctxPayload.display_policy?.format_bracket_all_n ?? ctxPayload.display_policy?.bracket_all_n ?? false)
                        : !!(uiSettingsRef.current?.format_bracket_all_n ?? uiSettingsRef.current?.bracket_all_n ?? false),
                    base_prefix: isInitialSetupRef.current ? (fetchedUi?.base_prefix ?? "(") : (uiSettingsRef.current?.base_prefix ?? "("),
                    base_postfix: isInitialSetupRef.current ? (fetchedUi?.base_postfix ?? ")") : (uiSettingsRef.current?.base_postfix ?? ")"),
                    ...sigPolicy
                },
                _config: {
                    headers: {
                        significance: "true"
                    }
                }
            };
            if (selectedXInfoRef.current !== '__none__') {
                reqData.banner = [selectedXInfoRef.current];
            }

            const overviewRes = await getOverviewStyled.mutateAsync(reqData);

            // 응답 포맷 대응 (resultjson 래핑 및 tables/results 키 대응)
            const payload = overviewRes?.resultjson || overviewRes || {};
            const tablesList = payload.tables || payload.results || payload.data || [];

            setOverviewPayload(payload);
            if (payload.style_css) {
                setStyleCss(payload.style_css);
            }

            if (tablesList.length > 0 || (String(overviewRes?.success) === '777')) {
                const formatted = tablesList.map((t, i) => {
                    // 스터브 설정값(색상, 선 등 info 정보)을 컨텍스트의 recodedVars에서 매핑
                    const stubVarId = t.table_id || t.id;
                    const stubVar = recodedVars[stubVarId] || {};
                    const stubInfo = Array.isArray(stubVar.info) ? stubVar.info : (Array.isArray(t.info) ? t.info : []);

                    const optionBadges = Array.isArray(t.option_badges)
                        ? t.option_badges
                        : (Array.isArray(t.entry?.option_badges) ? t.entry.option_badges : []);
                    const rawMismatch = t.is_base_mismatch ?? t.result?.is_base_mismatch ?? t.entry?.result?.is_base_mismatch ?? null;
                    let baseMismatchInfo = null;
                    if (rawMismatch === true) {
                        baseMismatchInfo = { hasMismatch: true, tooltip: '조합된 문항 간 응답 모수(Base)가 서로 다릅니다.' };
                    } else if (typeof rawMismatch === 'string' && rawMismatch.trim() !== '') {
                        baseMismatchInfo = { hasMismatch: true, tooltip: rawMismatch.trim() };
                    } else if (rawMismatch && typeof rawMismatch === 'object' && rawMismatch.mismatch !== false && rawMismatch.is_mismatch !== false) {
                        baseMismatchInfo = {
                            hasMismatch: true,
                            tooltip: String(rawMismatch.summary || rawMismatch.message || rawMismatch.detail || '조합된 문항 간 응답 모수(Base)가 서로 다릅니다.')
                        };
                    }

                    return {
                        id: t.table_id || t.id || `table_${i}`,
                        label: t.title || t.label || t.name || t.id || t.table_name,
                        type: t.type === 'single' ? '단일 응답형 (Single)' :
                            t.type === 'double' ? '다중 응답형 (Double)' :
                                t.type === 'numeric' ? '숫자형 (Numeric)' : (t.type || '단일 응답형 (Single)'),
                        subId: t.table_id || t.id,
                        // 표출 전용 (저장/요청에는 id 사용)
                        displayId: getSpss(t) || getSpss(stubVar) || t.table_id || t.id,
                        optionBadges,
                        baseMismatchInfo,
                        raw: { ...t, info: stubInfo },
                        html: t.html,
                        info: stubInfo
                    };
                });
                const isSameList = banners.length === formatted.length &&
                    banners.every((b, idx) => b.id === formatted[idx].id);

                const finalBanners = isSameList
                    ? banners.map((b, idx) => ({
                        ...b,
                        html: formatted[idx].html,
                        raw: formatted[idx].raw,
                        displayId: formatted[idx].displayId,
                        optionBadges: formatted[idx].optionBadges,
                        baseMismatchInfo: formatted[idx].baseMismatchInfo
                    }))
                    : formatted;

                setBanners(finalBanners);
                history.reset(finalBanners);

                // 렌더링 후 스크롤 상단으로 완벽히 이동 (메인 화면 & 사이드바 모두)
                setTimeout(() => {
                    const scrollArea = document.getElementById('dp-content-scroll-area');
                    if (scrollArea) {
                        scrollArea.scrollTop = 0;
                    }
                    const sidebarList = document.querySelector('.dp-banner-list');
                    if (sidebarList) {
                        sidebarList.scrollTop = 0;
                    }
                }, 50);

                // 총 테이블 개수 갱신 (total / totalCount / row_count / count)
                let total = (payload.total !== undefined) ? payload.total : ((payload.totalCount !== undefined) ? payload.totalCount : ((payload.row_count !== undefined) ? payload.row_count : (payload.count !== undefined ? payload.count : undefined)));
                if (total === undefined) {
                    if (targetPage === 1 && formatted.length < effectivePageSize) {
                        total = formatted.length;
                    } else if (targetPage === 1) {
                        total = 1000; // 예상 fallback (서버에서 total을 안내려줄 경우)
                    } else {
                        total = totalTables; // 기존 유지
                    }
                }
                setTotalTables(total);

                if (formatted.length > 0) {
                    const isFresh = mode === 'fresh';
                    let target = isFresh ? formatted[formatted.length - 1] : formatted[0];
                    if (targetIdToSelect) {
                        const foundTarget = formatted.find(f => f.id === targetIdToSelect);
                        if (foundTarget) target = foundTarget;
                    }
                    if (isFresh || targetIdToSelect || !selectedBanner || !formatted.some(f => f.id === selectedBanner)) {
                        setSelectedBanner(target.id);
                        setCurrentLabel(target.label);
                        setCurrentId(target.id);
                        setCurrentXInfo(target.type || '단일 응답형 (Single)');
                    }
                } else {
                    setSelectedBanner('');
                    setCurrentLabel('');
                    setCurrentId('');
                    setCurrentXInfo('');
                }
            } else {
                setBanners([]);
                history.reset([]);
                setSelectedBanner('');
                setCurrentLabel('');
                setCurrentId('');
                setCurrentXInfo('');
            }
        } catch (error) {
            console.error('Fetch Overview Error:', error);
        } finally {
            loadingSpinner.hide();
        }
    };

    const updateBannerInfo = useCallback((newInfo) => {
        setBanners(prev => prev.map(b => b.id === selectedBanner ? { ...b, info: newInfo, isDirty: true } : b));
        if (onUnsavedChange) onUnsavedChange(true);
    }, [selectedBanner, onUnsavedChange]);

    const handleRowClick = useCallback((e) => {
        setBanners(prev => prev.map(b => b.id === selectedBanner ? { ...b, info: b.info.map(it => ({ ...it, inEdit: it === e.dataItem })) } : b));
    }, [selectedBanner]);

    // 문항 목록 필터링 (서버사이드 필터링 사용)
    const filteredBanners = banners;

    const handleSearchExecute = useCallback((overrideKeyword) => {
        const targetKeyword = typeof overrideKeyword === 'string' ? overrideKeyword : bannerSearchInput;
        const keyword = targetKeyword.trim();
        setBannerSearch(keyword);
    }, [bannerSearchInput]);

    const prevSearchRef = useRef(bannerSearch);
    const prevXInfoRef = useRef(selectedXInfo);
    const prevFilterRef = useRef(filterExpression);

    useEffect(() => {
        if (isInitialSetupRef.current && !isFirstLoadRef.current) {
            // Skip updates while initial settings from context are being applied
            return;
        }
        if (isFirstLoadRef.current) {
            isFirstLoadRef.current = false;
        }

        const searchChanged = prevSearchRef.current !== bannerSearch;
        const xInfoChanged = prevXInfoRef.current !== selectedXInfo;
        const filterChanged = prevFilterRef.current !== filterExpression;

        prevSearchRef.current = bannerSearch;
        prevXInfoRef.current = selectedXInfo;
        prevFilterRef.current = filterExpression;

        if (searchChanged || xInfoChanged || filterChanged) {
            const timer = setTimeout(() => {
                bannerSearchRef.current = bannerSearch;
                if (currentPage !== 1) {
                    setCurrentPage(1); // currentPage의 useEffect에서 fetch를 처리하도록 위임
                } else {
                    fetchCrossAnalysisData('normal', null, 1, filterExpression, null, undefined, bannerSearch);
                }
            }, 300);
            return () => clearTimeout(timer);
        } else {
            bannerSearchRef.current = bannerSearch;
            if (currentPage !== 1) {
                setCurrentPage(1); // currentPage의 useEffect에서 fetch를 처리하도록 위임
            } else {
                fetchCrossAnalysisData('normal', null, 1, filterExpression, null, undefined, bannerSearch);
            }
        }
    }, [bannerSearch, selectedXInfo, filterExpression, auth?.user?.userId]);

    useEffect(() => {
        const handlePageUpdate = () => {
            if (pollingIntervalRef.current) {
                clearInterval(pollingIntervalRef.current);
                pollingIntervalRef.current = null;
            }
            isPollingInFlightRef.current = false;
            activeBatchPayloadRef.current = null;
            setGlobalAiRunning(false);
            setGlobalAiProgress(null);
            setGlobalAiResults({});
            setGlobalAiSummaryOpen(false);
            setIsAiPromptModalOpen(false);

            contextFetchedRef.current = false;
            isInitialSetupRef.current = true;
            isFirstLoadRef.current = true;
            if (currentPage !== 1) {
                setCurrentPage(1);
            } else {
                fetchCrossAnalysisData('normal', null, 1, filterExpression);
            }
        };
        window.addEventListener("pageSelected", handlePageUpdate);
        return () => window.removeEventListener("pageSelected", handlePageUpdate);
    }, [currentPage, filterExpression]);

    const isInitialPageRender = useRef(true);
    useEffect(() => {
        const handleBrandThemeUpdate = (e) => {
            const detail = e?.detail || {};
            if (detail.tableThemeJson && typeof detail.tableThemeJson === 'object') {
                setUiSettings(prev => {
                    const next = { ...prev, ...detail.tableThemeJson };
                    uiSettingsRef.current = next;
                    return next;
                });
            }
            fetchCrossAnalysisData('normal', selectedBanner, currentPage, filterExpression);
        };
        window.addEventListener("srtBrandThemeUpdated", handleBrandThemeUpdate);
        return () => window.removeEventListener("srtBrandThemeUpdated", handleBrandThemeUpdate);
    }, [selectedBanner, currentPage, filterExpression]);
    const handlePageSizeChange = useCallback((rawVal) => {
        const nextSize = Number(typeof rawVal === 'number' ? rawVal : (rawVal?.value?.value ?? rawVal?.target?.value ?? 20));
        if (![10, 20, 50, 100].includes(nextSize) || nextSize === pageSizeRef.current) return;
        pageSizeRef.current = nextSize;
        setPageSize(nextSize);
        sessionStorage.setItem('srt_crosstab_page_size', String(nextSize));
        if (currentPage !== 1) {
            setCurrentPage(1);
        } else {
            fetchCrossAnalysisData('normal', null, 1, filterExpression, null, undefined, undefined, nextSize);
        }
    }, [currentPage, filterExpression]);

    useEffect(() => {
        if (isInitialPageRender.current) {
            isInitialPageRender.current = false;
            return;
        }
        fetchCrossAnalysisData('normal', null, currentPage, filterExpression);
    }, [currentPage]);

    const [globalAiProgress, setGlobalAiProgress] = useState(null);
    const [globalAiRunning, setGlobalAiRunning] = useState(false);
    const [globalAiResults, setGlobalAiResults] = useState({});
    const pollingIntervalRef = useRef(null);
    const isPollingInFlightRef = useRef(false);
    const activeBatchPayloadRef = useRef(null);

    const availableBannerGroups = useMemo(() => {
        const groups = [
            {
                key: '__default_total__',
                group: '전체',
                displayGroup: '행=Base',
                varId: 'total',
                subItems: ['전체'],
                isDefault: true
            }
        ];

        const recodedVars = recodedVariablesRef.current || {};
        let activeBannerVarIds = [];

        if (selectedXInfo && selectedXInfo !== '__none__') {
            activeBannerVarIds = [selectedXInfo];
        } else {
            const collected = new Set();
            filteredBanners.forEach(b => {
                const rawBanner = b.raw?.banner || b.raw?.config?.banner;
                const rawBanners = b.raw?.banners || b.raw?.config?.banners;
                if (rawBanner) {
                    (Array.isArray(rawBanner) ? rawBanner : [rawBanner]).forEach(id => {
                        if (id && String(id) !== String(b.id)) collected.add(String(id));
                    });
                }
                if (rawBanners) {
                    (Array.isArray(rawBanners) ? rawBanners : [rawBanners]).forEach(id => {
                        if (id && String(id) !== String(b.id)) collected.add(String(id));
                    });
                }
            });
            if (collected.size > 0) {
                activeBannerVarIds = Array.from(collected);
            } else if (defaultBannerId) {
                activeBannerVarIds = [defaultBannerId];
            } else {
                activeBannerVarIds = Object.keys(recodedVars).filter(key => {
                    const id = String(recodedVars[key]?.id ?? key).trim().toLowerCase();
                    return id === 'banner' || id.startsWith('banner_') || id.startsWith('overview_');
                });
            }
        }

        const groupMap = new Map();

        activeBannerVarIds.forEach(bVarId => {
            const bVar = recodedVars[bVarId];
            if (!bVar || !Array.isArray(bVar.info)) return;

            const infoList = bVar.info;
            const hasExplicitSubGroups = infoList.some(
                it => String(it?.label2 ?? '').trim() !== '' || String(it?.label3 ?? '').trim() !== ''
            );

            infoList.forEach(it => {
                const subLabel = String(it?.label ?? '').trim();
                if (!subLabel) return;

                const l2 = String(it?.label2 ?? '').trim();
                const l3 = String(it?.label3 ?? '').trim();
                const logic = String(it?.logic ?? '').trim();

                // 중분류/대분류가 지정된 배너에서 상단 단독 '전체' 행은 기본 카드(행=Base)와 중복되므로 제외
                if (hasExplicitSubGroups && !l2 && !l3 && subLabel === '전체' && !logic) {
                    return;
                }

                const isUngroupedBanner = !l2 && !l3;
                const bannerTitle = String(bVar.label || bVar.name || bVar.id || bVarId).trim();
                const rawGroup = isUngroupedBanner
                    ? (bannerTitle || String(bVarId))
                    : (l2 || l3);

                let displayGroup = rawGroup;
                if (rawGroup === '전체') {
                    displayGroup = '행=Base';
                } else {
                    displayGroup = rawGroup.replace(/^배너\s*:\s*/, '');
                }

                let inferredVarId = String(it?.target_var || it?.var_id || '').trim();
                if (!inferredVarId && logic) {
                    const logicMatch = logic.match(/\b([A-Za-z_][A-Za-z0-9_]*)\s*(?:==|!=|>=|<=|>|<|\bin\b)/i);
                    if (logicMatch && logicMatch[1]) {
                        inferredVarId = logicMatch[1];
                    }
                }
                if (!inferredVarId) {
                    inferredVarId = String(bVar.id || bVarId);
                }

                const mapKey = `${bVarId}::${rawGroup}`;
                if (!groupMap.has(mapKey)) {
                    groupMap.set(mapKey, {
                        key: mapKey,
                        group: rawGroup,
                        displayGroup,
                        varId: inferredVarId,
                        subItems: [],
                        isDefault: false
                    });
                }
                const entry = groupMap.get(mapKey);
                if (!entry.subItems.includes(subLabel)) {
                    entry.subItems.push(subLabel);
                }
            });
        });

        groupMap.forEach(val => {
            if (val.subItems.length > 0) {
                groups.push(val);
            }
        });

        return groups;
    }, [overviewPayload, filteredBanners, xInfoOptions, selectedXInfo, defaultBannerId]);

    const buildDraftSelectionFromSaved = useCallback((groups, savedBanners) => {
        if (Array.isArray(savedBanners) && savedBanners.length > 0) {
            const mapped = {};
            let totalMatched = 0;
            groups.forEach(g => {
                const matchedItems = new Set();
                savedBanners.forEach(sb => {
                    if (!sb || !Array.isArray(sb.subItems)) return;
                    const sbGroup = String(sb.group ?? '').trim();
                    const sbVarId = String(sb.varId ?? '').trim();
                    const isMatch =
                        (g.isDefault && (sbGroup === '전체' || sbGroup === '행=Base' || sbVarId === 'total')) ||
                        (!g.isDefault && (
                            sbGroup === g.group ||
                            sbGroup === g.displayGroup ||
                            (sbVarId && sbVarId === g.varId && (!sbGroup || sbGroup === g.group))
                        ));
                    if (isMatch) {
                        sb.subItems.forEach(item => {
                            const trimmed = String(item ?? '').trim();
                            if (g.subItems.includes(trimmed)) {
                                matchedItems.add(trimmed);
                            }
                        });
                    }
                });
                if (matchedItems.size > 0) {
                    mapped[g.key] = Array.from(matchedItems);
                    totalMatched += matchedItems.size;
                }
            });
            if (totalMatched > 0) {
                return mapped;
            }
        }
        return { '__default_total__': ['전체'] };
    }, []);

    const openAiPromptModal = useCallback(() => {
        setAiModalInitialSelection(buildDraftSelectionFromSaved(availableBannerGroups, aiSummaryTargetBannersRef.current));
        setIsAiPromptModalOpen(true);
    }, [availableBannerGroups, buildDraftSelectionFromSaved]);

    const aiSettingSummaryInfo = useMemo(() => {
        const trimmedPrompt = (aiSummaryCustomPrompt || '').trim();
        const bannersList = Array.isArray(aiSummaryTargetBanners) && aiSummaryTargetBanners.length > 0
            ? aiSummaryTargetBanners
            : [{ group: '전체', varId: 'total', subItems: ['전체'] }];

        const totalSubCount = bannersList.reduce(
            (acc, b) => acc + (Array.isArray(b?.subItems) ? b.subItems.length : 0),
            0
        );
        const isOnlyDefaultTotal =
            bannersList.length === 1 &&
            (bannersList[0].group === '전체' || bannersList[0].group === '행=Base' || bannersList[0].varId === 'total') &&
            Array.isArray(bannersList[0].subItems) &&
            bannersList[0].subItems.length === 1 &&
            bannersList[0].subItems[0] === '전체';

        const hasCustomPrompt = trimmedPrompt.length > 0;
        const hasCustomBanners = !isOnlyDefaultTotal;
        const isCustom = hasCustomPrompt || hasCustomBanners;

        let label = '공통 기본 지침 (행=Base)';
        if (hasCustomPrompt && hasCustomBanners) {
            label = `공통 맞춤 지침 · 배너 ${totalSubCount}건`;
        } else if (hasCustomPrompt) {
            label = '공통 맞춤 지침 · 행=Base';
        } else if (hasCustomBanners) {
            label = `공통 대상 배너 (${totalSubCount}건)`;
        }

        const bannerDesc = bannersList
            .map(b => {
                const gName = (b.group === '전체' || b.varId === 'total')
                    ? '행=Base'
                    : (String(b.group || '').startsWith('배너:') ? b.group : `배너:${b.group}`);
                const subs = Array.isArray(b.subItems) ? b.subItems.join(', ') : '';
                return `${gName}(${subs})`;
            })
            .join(' / ');

        const tooltip = [
            '[전체 AI 요약 공통 설정 기준]',
            `• 대상 배너 (${totalSubCount}건): ${bannerDesc}`,
            `• 추가 지침: ${hasCustomPrompt ? trimmedPrompt : '없음 (시스템 기본 지침)'}`,
            '',
            "※ 상단 '전체 AI 요약' 버튼에서 공통 설정을 변경할 수 있습니다."
        ].join('\n');

        return { isCustom, label, tooltip };
    }, [aiSummaryCustomPrompt, aiSummaryTargetBanners]);

    const persistAiPromptSettings = async (customPromptVal, targetBannersVal) => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) return false;

        const updatedUi = {
            ...(uiSettingsRef.current || uiSettings || {}),
            crosstab_ai_summary_custom_prompt: customPromptVal,
            crosstab_ai_summary_target_banners: targetBannersVal
        };

        await savePageSettings.mutateAsync({
            pageid: pageId,
            user: user,
            is_transpose: isTranspose,
            ui_settings: updatedUi,
            display_policy: {
                ...updatedUi,
                is_transpose: isTranspose
            }
        });

        setUiSettings(updatedUi);
        uiSettingsRef.current = updatedUi;
        setAiSummaryCustomPrompt(customPromptVal);
        aiSummaryCustomPromptRef.current = customPromptVal;
        setAiSummaryTargetBanners(targetBannersVal);
        aiSummaryTargetBannersRef.current = targetBannersVal;
        return true;
    };

    const closeAiPromptModal = useCallback(() => {
        setIsAiPromptModalOpen(false);
    }, []);

    const handleAiModalValidationAlert = useCallback((msg) => {
        modal.showAlert('알림', msg);
    }, [modal]);

    const handleAiModalSaveOnly = async (trimmedPrompt, targetBannersPayload) => {
        try {
            const prevPrompt = aiSummaryCustomPromptRef.current || '';
            const prevBannersJson = JSON.stringify(aiSummaryTargetBannersRef.current || null);
            const nextBannersJson = JSON.stringify(targetBannersPayload || null);
            const isSettingChanged = prevPrompt !== trimmedPrompt || prevBannersJson !== nextBannersJson;

            await persistAiPromptSettings(trimmedPrompt, targetBannersPayload);
            if (isSettingChanged) {
                setGlobalAiSummaryOpen(false);
                setGlobalAiResults({});
            }
            modal.showAlert('알림', 'AI 요약 분석 지침 및 대상 배너 설정이 저장되었습니다.');
        } catch (err) {
            console.error('AI 요약 설정 저장 실패:', err);
            modal.showAlert('오류', '설정 저장 중 오류가 발생했습니다.');
        }
    };

    const handleAiModalSaveAndRunBatch = async (trimmedPrompt, targetBannersPayload) => {
        try {
            await persistAiPromptSettings(trimmedPrompt, targetBannersPayload);
            setIsAiPromptModalOpen(false);
            if (filteredBanners.length > 0) {
                setGlobalAiRunning(true);
                setGlobalAiProgress(0);
            }
            setGlobalAiResults({});
            setGlobalAiSummaryOpen(true);
            await fetchAiSummaryStatus(true, {
                customPrompt: trimmedPrompt,
                targetBanners: targetBannersPayload
            });
        } catch (err) {
            console.error('전체 AI 재요약 실행 실패:', err);
            setGlobalAiRunning(false);
            modal.showAlert('오류', '전체 AI 요약 실행 중 오류가 발생했습니다.');
        }
    };

    const fetchAiSummaryStatus = async (triggerBatch = false, overrideAiConfig = null) => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || filteredBanners.length === 0) {
            if (triggerBatch) setGlobalAiRunning(false);
            return;
        }

        let bannerVarList = [];
        if (selectedXInfo && selectedXInfo !== '__none__') {
            bannerVarList = [selectedXInfo];
        } else {
            const allBanners = new Set();
            filteredBanners.forEach(b => {
                const rawBanner = b.raw?.banner || b.raw?.config?.banner;
                const rawBanners = b.raw?.banners || b.raw?.config?.banners;
                if (rawBanner) {
                    if (Array.isArray(rawBanner)) rawBanner.forEach(x => allBanners.add(x));
                    else allBanners.add(rawBanner);
                }
                if (rawBanners) {
                    if (Array.isArray(rawBanners)) rawBanners.forEach(x => allBanners.add(x));
                    else allBanners.add(rawBanners);
                }
            });
            if (allBanners.size > 0) {
                bannerVarList = Array.from(allBanners);
            } else if (defaultBannerId) {
                bannerVarList = [defaultBannerId];
            }
        }

        const recodedVars = recodedVariablesRef.current || {};
        const variablesPayload = Object.keys(recodedVars).map(key => {
            const item = recodedVars[key];
            let bannerVal = bannerVarList;
            if (item && item.banner) {
                if (Array.isArray(item.banner)) {
                    bannerVal = item.banner;
                } else if (typeof item.banner === 'string' && item.banner.trim() !== '') {
                    bannerVal = [item.banner];
                }
            }
            return {
                variableId: key,
                banner: bannerVal
            };
        });

        const resolvedCustomPrompt = overrideAiConfig
            ? (overrideAiConfig.customPrompt ?? '')
            : (aiSummaryCustomPromptRef.current ?? '');
        const resolvedTargetBanners = overrideAiConfig
            ? overrideAiConfig.targetBanners
            : aiSummaryTargetBannersRef.current;

        const baseJobPayload = {
            pageId: pageId,
            filterExpression: filterExpression || "",
            weightCol: selectedWeight === '없음' ? "" : selectedWeight,
            model: selectedModel || models[0]?.value || "",
            variables: variablesPayload,
            user: user,
            customPrompt: resolvedCustomPrompt,
            targetBanners: Array.isArray(resolvedTargetBanners)
                ? resolvedTargetBanners
                : [{ group: '전체', varId: 'total', subItems: ['전체'] }]
        };

        const payload = {
            ...baseJobPayload,
            triggerBatch: triggerBatch
        };

        try {
            if (triggerBatch) {
                stopPolling();
                setGlobalAiRunning(true);
                activeBatchPayloadRef.current = baseJobPayload;
            }
            const res = await getCrosstabAiSummaryAll.mutateAsync(payload);
            if (String(res?.success) === '777' && res?.resultjson) {
                const data = res.resultjson;
                setGlobalAiProgress(data.progress ?? null);
                setGlobalAiRunning(data.running ?? false);
                setGlobalAiResults(data.results || {});

                if (data.running) {
                    if (!activeBatchPayloadRef.current) {
                        activeBatchPayloadRef.current = baseJobPayload;
                    }
                    startPolling();
                } else {
                    stopPolling();
                }
            } else if (triggerBatch) {
                stopPolling();
            }
        } catch (err) {
            console.error("AI 요약 조회 오류:", err);
            if (triggerBatch) {
                setGlobalAiRunning(false);
                stopPolling();
            }
        }
    };

    const startPolling = () => {
        if (pollingIntervalRef.current) return;
        isPollingInFlightRef.current = false;
        pollingIntervalRef.current = setInterval(async () => {
            if (isPollingInFlightRef.current) return;
            const currentPageId = sessionStorage.getItem('pageId');
            const basePayload = activeBatchPayloadRef.current;
            if (!currentPageId || !basePayload || basePayload.pageId !== currentPageId) {
                stopPolling();
                return;
            }

            const payload = {
                ...basePayload,
                triggerBatch: false
            };

            isPollingInFlightRef.current = true;
            try {
                const res = await getCrosstabAiSummaryAll.mutateAsync(payload);
                if (!pollingIntervalRef.current) return;
                if (String(res?.success) === '777' && res?.resultjson) {
                    const data = res.resultjson;
                    setGlobalAiProgress(data.progress ?? null);
                    setGlobalAiRunning(data.running ?? false);
                    setGlobalAiResults(data.results || {});

                    if (!data.running) {
                        stopPolling();
                    }
                } else {
                    stopPolling();
                }
            } catch (err) {
                console.error("Polling error:", err);
                stopPolling();
            } finally {
                isPollingInFlightRef.current = false;
            }
        }, 2000);
    };

    const stopPolling = () => {
        if (pollingIntervalRef.current) {
            clearInterval(pollingIntervalRef.current);
            pollingIntervalRef.current = null;
        }
        isPollingInFlightRef.current = false;
        setGlobalAiRunning(false);
    };

    const handleStopGlobalAi = async () => {
        const snapshotPayload = activeBatchPayloadRef.current;
        stopPolling();
        activeBatchPayloadRef.current = null;
        setGlobalAiProgress(null);
        setGlobalAiSummaryOpen(false);
        setGlobalAiRunning(false);

        const pageId = snapshotPayload?.pageId || sessionStorage.getItem('pageId');
        const user = snapshotPayload?.user || auth?.user?.userId;
        if (!pageId || !user) return;

        const payload = {
            pageId: pageId,
            user: user,
            filterExpression: snapshotPayload ? snapshotPayload.filterExpression : (filterExpression || ""),
            weightCol: snapshotPayload ? snapshotPayload.weightCol : (selectedWeight === '없음' ? "" : selectedWeight),
            model: snapshotPayload ? snapshotPayload.model : (selectedModel || models[0]?.value || ""),
            customPrompt: snapshotPayload ? snapshotPayload.customPrompt : (aiSummaryCustomPromptRef.current ?? ""),
            targetBanners: snapshotPayload?.targetBanners || (
                Array.isArray(aiSummaryTargetBannersRef.current)
                    ? aiSummaryTargetBannersRef.current
                    : [{ group: '전체', varId: 'total', subItems: ['전체'] }]
            )
        };

        try {
            const res = await cancelCrosstabAiSummary.mutateAsync(payload);
            if (String(res?.success) === '777' && res?.resultjson?.cancelled) {
                //console.log("Global AI Summary successfully cancelled on server.");
            }
        } catch (error) {
            console.error("Failed to cancel Global AI Summary on server:", error);
        }
    };

    useEffect(() => {
        return () => {
            if (pollingIntervalRef.current) {
                clearInterval(pollingIntervalRef.current);
            }
        };
    }, []);



    // 팝업 외부 클릭 시 닫기
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (isSigPopupOpen &&
                sigAnchorRef.current &&
                !sigAnchorRef.current.contains(event.target) &&
                sigPopupRef.current &&
                !sigPopupRef.current.contains(event.target)) {
                setIsSigPopupOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isSigPopupOpen]);

    useEffect(() => {
        const handleObserver = (entries) => {
            if (isSidebarClickScrolling.current) return;
            const intersecting = entries.find(e => e.isIntersecting);
            if (intersecting) {
                const id = intersecting.target.id.replace('banner_block_', '');
                setSelectedBanner(prev => {
                    if (prev !== id) {
                        const banner = banners.find(b => b.id === id);
                        if (banner) {
                            setCurrentLabel(banner.label);
                            setCurrentId(banner.id);
                            setCurrentXInfo(banner.type || '단일 응답형 (Single)');
                        }

                        // 사이드바 목록 자동 스크롤 동기화
                        setTimeout(() => {
                            const sidebarItem = document.getElementById(`sidebar_item_${id}`);
                            if (sidebarItem) {
                                sidebarItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                            }
                        }, 50);

                        return id;
                    }
                    return prev;
                });
            }
        };

        const observer = new IntersectionObserver(handleObserver, {
            root: document.getElementById('dp-content-scroll-area'),
            rootMargin: '-10% 0px -50% 0px',
            threshold: 0
        });

        const timer = setTimeout(() => {
            filteredBanners.forEach(banner => {
                const el = document.getElementById(`banner_block_${banner.id}`);
                if (el) observer.observe(el);
            });
        }, 100);

        return () => {
            clearTimeout(timer);
            observer.disconnect();
        };
    }, [filteredBanners, banners]);

    const handleExcelExport = async (modeOverride) => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) return;

        const resolvedSheetMode = modeOverride === 'per_question' || modeOverride === 'single'
            ? modeOverride
            : (excelSheetMode || 'single');

        try {
            loadingSpinner.show();
            const sigPolicy = buildSigPolicy(sigType, sigExcludeUnderN, sigExcludeEtc, sigLevel, sigDiffMin, sigDiffMax, sigExcludeColumnUnderN, sigUpColor, sigShowArrow);

            const requestData = {
                pageid: pageId,
                user: user,
                sheet_mode: resolvedSheetMode,
                use_recoded: true,
                banner_mode: selectedXInfo === '__none__' ? 'stub' : 'override',
                hide_zero_base_columns: hideZeroBaseColumns,
                zero_base_columns: hideZeroBaseColumns,
                zero_banners: hideZeroBaseColumns,
                zero_stubs: uiSettings?.hide_zero_stubs ?? false,
                start: 0,
                limit: 0,
                search: bannerSearch,
                filter_expression: filterExpression,
                include_stats: sigType === 't-test' ? ["t-test"] : (sigType === 'z-test' ? ["z-test"] : []),
                weight_mode: selectedWeight !== '없음' ? 'weight' : 'none',
                weight_variable: selectedWeight !== '없음' ? selectedWeight : null,
                excel_show_percent: excelShowPct, // 엑셀 % 표출 여부 추가
                is_transpose: isTranspose,
                display_policy: {
                    show_n: showN,
                    show_percent: showPct,
                    is_transpose: isTranspose,
                    excel_show_percent: excelShowPct, // 엑셀 % 표출 여부 추가
                    percent_symbol: excelShowPct,
                    percent_as_column: uiSettings?.percent_as_column ?? uiSettings?.format_percent_as_column ?? false,
                    stub_group_layout: uiSettings?.stub_group_layout ?? 'merge',
                    hide_zero_base_columns: hideZeroBaseColumns,
                    hide_zero_stubs: uiSettings?.hide_zero_stubs ?? false,
                    hide_zero_banners: uiSettings?.hide_zero_banners ?? false,
                    n_digits: Number(decimalN === '' ? 0 : decimalN),
                    percent_digits: Number(excelDecimalPct === '' ? 1 : excelDecimalPct),
                    mean_digits: uiSettings?.mean_digits ?? 2,
                    std_digits: uiSettings?.std_digits ?? 2,
                    median_digits: uiSettings?.median_digits ?? 2,
                    min_digits: uiSettings?.min_digits ?? 0,
                    max_digits: uiSettings?.max_digits ?? 0,
                    var_digits: uiSettings?.var_digits ?? 2,
                    zero_display: uiSettings?.zero_display || "0",
                    empty_display: uiSettings?.empty_display || "blank",
                    format_bracket_all_n: !!(uiSettings?.format_bracket_all_n ?? uiSettings?.bracket_all_n ?? false),
                    bracket_all_n: !!(uiSettings?.format_bracket_all_n ?? uiSettings?.bracket_all_n ?? false),
                    show_base_parenthesis: excelShowBaseParenthesis,
                    base_prefix: excelShowBaseParenthesis ? "(" : "",
                    base_postfix: excelShowBaseParenthesis ? ")" : "",
                    ...sigPolicy
                },
                _config: {
                    headers: {
                        significance: "true"
                    }
                }
            };
            if (selectedXInfo !== '__none__') {
                requestData.banner = [selectedXInfo];
            }

            const result = await exportOverviewXlsx.mutateAsync(requestData);
            const payload = result?.resultjson || result || {};

            if (String(result?.success) === "777" && payload.content_base64) {
                const binaryString = window.atob(payload.content_base64);
                const len = binaryString.length;
                const bytes = new Uint8Array(len);
                for (let i = 0; i < len; i++) {
                    bytes[i] = binaryString.charCodeAt(i);
                }
                const blob = new Blob([bytes], { type: payload.mime_type || payload.content_type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.setAttribute('download', payload.filename || `${projectNum || pageId}_crosstab.xlsx`);
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
            } else {
                modal.showAlert('오류', '엑셀 데이터 생성에 실패했습니다.');
            }
        } catch (error) {
            console.error('CSV Export Error:', error);
            modal.showAlert('오류', '엑셀 다운로드 중 문제가 발생했습니다.');
        } finally {
            loadingSpinner.hide();
        }
    };

    const handleHwpxExport = async () => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) return;

        try {
            loadingSpinner.show();
            const sigPolicy = buildSigPolicy(sigType, sigExcludeUnderN, sigExcludeEtc, sigLevel, sigDiffMin, sigDiffMax, sigExcludeColumnUnderN, sigUpColor, sigShowArrow);

            const activeBanner = banners.find(b => b.id === selectedBanner) || banners[0];
            const baseRow = activeBanner?.info?.find(row =>
                String(row.row_role ?? "").toLowerCase() === 'base' ||
                String(row.type ?? "").toLowerCase() === 'base' ||
                String(row.key ?? "").toLowerCase() === 'base'
            ) || activeBanner?.dataResult?.rows?.find(row =>
                String(row.row_role ?? "").toLowerCase() === 'base' ||
                String(row.type ?? "").toLowerCase() === 'base' ||
                String(row.key ?? "").toLowerCase() === 'base'
            );
            const hasParenthesisOnScreen = baseRow
                ? (baseRow.prefix === "(" && baseRow.postfix === ")")
                : true;

            const requestData = {
                pageid: pageId,
                user: user,
                use_recoded: true,
                banner_mode: selectedXInfo === '__none__' ? 'stub' : 'override',
                hide_zero_base_columns: hideZeroBaseColumns,
                zero_base_columns: hideZeroBaseColumns,
                zero_banners: hideZeroBaseColumns,
                zero_stubs: uiSettings?.hide_zero_stubs ?? false,
                start: 0,
                limit: 0,
                search: bannerSearch,
                filter_expression: filterExpression,
                include_stats: sigType === 't-test' ? ["t-test"] : (sigType === 'z-test' ? ["z-test"] : []),
                weight_mode: selectedWeight !== '없음' ? 'weight' : 'none',
                weight_variable: selectedWeight !== '없음' ? selectedWeight : null,
                is_transpose: isTranspose,
                hwpx_orientation: hwpxOrientation || 'landscape',
                hwpx_include_chart: !!hwpxIncludeChart,
                hwpx_include_ai_summary: !!hwpxIncludeAiSummary,
                hwpx_selected_tables: null,
                display_policy: {
                    show_n: showN,
                    show_percent: showPct,
                    is_transpose: isTranspose,
                    percent_symbol: uiSettings?.percent_symbol ?? showPct,
                    percent_as_column: uiSettings?.percent_as_column ?? uiSettings?.format_percent_as_column ?? false,
                    stub_group_layout: uiSettings?.stub_group_layout ?? 'merge',
                    hide_zero_base_columns: hideZeroBaseColumns,
                    hide_zero_stubs: uiSettings?.hide_zero_stubs ?? false,
                    hide_zero_banners: uiSettings?.hide_zero_banners ?? false,
                    n_digits: Number(decimalN === '' ? 0 : decimalN),
                    percent_digits: Number(decimalPct === '' ? 1 : decimalPct),
                    mean_digits: uiSettings?.mean_digits ?? 2,
                    std_digits: uiSettings?.std_digits ?? 2,
                    median_digits: uiSettings?.median_digits ?? 2,
                    min_digits: uiSettings?.min_digits ?? 0,
                    max_digits: uiSettings?.max_digits ?? 0,
                    var_digits: uiSettings?.var_digits ?? 2,
                    zero_display: uiSettings?.zero_display || "0",
                    empty_display: uiSettings?.empty_display || "blank",
                    format_bracket_all_n: !!(uiSettings?.format_bracket_all_n ?? uiSettings?.bracket_all_n ?? false),
                    bracket_all_n: !!(uiSettings?.format_bracket_all_n ?? uiSettings?.bracket_all_n ?? false),
                    show_base_parenthesis: hasParenthesisOnScreen,
                    base_prefix: hasParenthesisOnScreen ? "(" : "",
                    base_postfix: hasParenthesisOnScreen ? ")" : "",
                    ...sigPolicy
                },
                _config: {
                    headers: {
                        significance: "true"
                    }
                }
            };
            if (selectedXInfo !== '__none__') {
                requestData.banner = [selectedXInfo];
            }

            const result = await exportOverviewHwpx.mutateAsync(requestData);
            const payload = result?.resultjson || result || {};

            if (String(result?.success) === "777" && payload.content_base64) {
                const binaryString = window.atob(payload.content_base64);
                const len = binaryString.length;
                const bytes = new Uint8Array(len);
                for (let i = 0; i < len; i++) {
                    bytes[i] = binaryString.charCodeAt(i);
                }
                const blob = new Blob([bytes], { type: payload.mime_type || payload.content_type || 'application/hwp+zip' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                const pageTitle = sessionStorage.getItem('pagetitle') || projectNum || pageId;
                link.setAttribute('download', payload.filename || `${pageTitle}_교차분석_종합보고서.hwpx`);
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
            } else {
                modal.showAlert('오류', payload?.message || result?.message || '한글(HWPX) 보고서 생성에 실패했습니다.');
            }
        } catch (error) {
            console.error('HWPX Export Error:', error);
            modal.showAlert('오류', '한글(HWPX) 다운로드 중 문제가 발생했습니다.');
        } finally {
            loadingSpinner.hide();
        }
    };

    return (
        <>
            <style>
                {`
                .dp-add-question-dropdown .k-input-value-text {
                    font-weight: 400 !important;
                }
                
                input[type="number"]::-webkit-inner-spin-button, 
                input[type="number"]::-webkit-outer-spin-button { 
                    -webkit-appearance: none; 
                    margin: 0; 
                }
                input[type="number"] {
                    -moz-appearance: textfield;
                }

                .dp-table-container .k-grid-header th.k-header {
                    font-size: 12px !important;
                    padding: 8px 12px !important;
                }
                .dp-table-container .k-grid-header th.k-header .k-column-title {
                    font-size: 12px !important;
                    font-weight: 600;
                    display: -webkit-box;
                    -webkit-line-clamp: 2;
                    -webkit-box-orient: vertical;
                    overflow: hidden;
                    white-space: normal !important;
                    word-break: break-all;
                    line-height: 1.3;
                }

                .custom-xinfo-dropdown.k-dropdownlist,
                .custom-xinfo-dropdown.k-picker {
                    background-color: transparent !important;
                    border: none !important;
                    box-shadow: none !important;
                    outline: none !important;
                }
                .custom-xinfo-dropdown.k-dropdownlist:hover,
                .custom-xinfo-dropdown.k-dropdownlist:focus,
                .custom-xinfo-dropdown.k-dropdownlist.k-focus,
                .custom-xinfo-dropdown.k-dropdownlist:focus-within {
                    border: none !important;
                    box-shadow: none !important;
                    outline: none !important;
                    background-color: transparent !important;
                }
                .custom-xinfo-dropdown .k-input-inner {
                    padding: 0 24px 0 10px !important;
                    width: 100% !important;
                }
                .custom-xinfo-dropdown .k-input-button,
                .custom-xinfo-dropdown .k-button {
                    display: none !important;
                }
                .custom-xinfo-dropdown .k-input-value-text {
                    font-size: 12px !important;
                }

                .custom-xinfo-popup .k-list-item-text {
                    font-size: 12px !important;
                }
                
                .filter-item-row:hover {
                    background-color: #f8fafc;
                }
                
                .filter-item-selected {
                    background-color: var(--srt-primary-100, #e6effd) !important;
                    color: var(--srt-primary-700, var(--srt-primary-700)) !important;
                }

                .custom-xinfo-dropdown.k-popup,
                .custom-xinfo-popup.k-popup,
                .custom-sig-popup.k-popup {
                    border: 1.5px solid var(--srt-primary-500, var(--srt-primary-500)) !important;
                    border-radius: 8px !important;
                    box-shadow: 0 8px 24px color-mix(in srgb, var(--srt-primary-600, var(--srt-primary-600)) 18%, transparent) !important;
                }
                .custom-xinfo-dropdown .k-list-item.k-selected,
                .custom-sig-popup .k-list-item.k-selected {
                    background-color: var(--srt-primary-50, var(--srt-primary-50)) !important;
                    color: var(--srt-primary-700, var(--srt-primary-700)) !important;
                    font-weight: 700 !important;
                }
                .custom-xinfo-dropdown .k-list-item:hover:not(.k-selected),
                .custom-sig-popup .k-list-item:hover:not(.k-selected) {
                    background-color: var(--srt-primary-25, var(--srt-primary-25)) !important;
                    color: var(--srt-primary-600, var(--srt-primary-600)) !important;
                }

                .custom-filter-popup.k-popup {
                    background-color: transparent !important;
                    border: none !important;
                    box-shadow: none !important;
                    overflow: visible !important;
                }
                .sig-input-container {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 56px;
                    height: 24px;
                    border: 1.5px solid #cbd5e1;
                    border-radius: 6px;
                    background: #ffffff;
                    transition: border-color 0.2s, box-shadow 0.2s;
                }
                .sig-input-container:focus-within {
                    border-color: var(--srt-primary-500);
                    box-shadow: 0 0 0 2px color-mix(in srgb, var(--srt-primary-500) 15%, transparent);
                }
                .sig-input-container input {
                    width: 100%;
                    height: 100%;
                    border: none;
                    background: transparent;
                    text-align: center;
                    font-size: 12px;
                    font-weight: 800;
                    color: var(--srt-primary-900);
                    outline: none;
                    padding: 0;
                }
                @keyframes sig-settings-spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }
                .animate-sig-highlight {
                    background-color: var(--srt-primary-50) !important;
                    color: var(--srt-primary-600) !important;
                }
                .animate-sig-highlight svg {
                    animation: sig-settings-spin 1.2s cubic-bezier(0.25, 1, 0.5, 1) 1;
                }
                `}
            </style>
            <DataHeader title="교차분석">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>



                    {/* X Info Dropdown Group
                    <div style={{
                        display: 'flex', alignItems: 'center', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', height: '32px', overflow: 'hidden'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', padding: '0 12px', height: '100%', background: '#f8fafc' }}>
                            <span style={{ fontSize: '13px', fontWeight: 600, color: '#475569' }}>배너</span>
                        </div>
                        <div style={{ width: '1px', height: '100%', background: '#cbd5e1' }} />
                        <div style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center' }}>
                            <DropDownList
                                data={xInfoOptions}
                                textField="text"
                                dataItemKey="value"
                                value={xInfoOptions.find(o => o.value === selectedXInfo) || xInfoOptions[0]}
                                onChange={(e) => setSelectedXInfo(e.value.value)}
                                style={{ width: '180px', height: '100%', border: 'none', fontSize: '13px', color: '#1e293b' }}
                                className="custom-xinfo-dropdown"
                                popupSettings={{ className: "custom-xinfo-popup" }}
                            />
                            <ChevronDown size={14} color="#64748b" style={{ position: 'absolute', right: '10px', pointerEvents: 'none' }} />
                        </div>
                    </div>
                    */}

                    {/* 표시 설정 Button and Popover Popup */}
                    <div style={{ position: 'relative' }} ref={displaySettingsRef}>
                        <button
                            onClick={() => setIsDisplaySettingsOpen(!isDisplaySettingsOpen)}
                            style={{
                                color: '#334155',
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                height: '32px',
                                padding: '0 16px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                borderRadius: '6px',
                                fontSize: '13px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                userSelect: 'none',
                                outline: 'none'
                            }}
                            className="dp-btn"
                        >
                            <Settings size={14} color="#64748b" />
                            <span>표시 설정</span>
                            <span style={{
                                background: 'var(--srt-primary-50)',
                                color: 'var(--srt-primary-600)',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                fontSize: '11px',
                                fontWeight: 700,
                                marginLeft: '4px'
                            }}>
                                {showN && showPct ? 'N, %' : showN ? 'N' : '%'}
                            </span>
                            <ChevronDown size={14} color="#64748b" style={{ marginLeft: '2px' }} />
                        </button>

                        {isDisplaySettingsOpen && (
                            <div style={{
                                position: 'absolute',
                                top: 'calc(100% + 6px)',
                                left: '50%',
                                transform: 'translateX(-50%)',
                                width: '350px',
                                background: '#ffffff',
                                borderRadius: '12px',
                                border: '1px solid #e2e8f0',
                                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                                padding: '16px',
                                zIndex: 1000,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '14px',
                                textAlign: 'left'
                            }}>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#1e293b', paddingBottom: '2px' }}>
                                    표시 설정
                                </div>

                                {/* 가중치 설정 */}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                                    <span style={{ fontSize: '13px', fontWeight: 600, color: '#475569' }}>가중치 설정</span>
                                    <div style={{ position: 'relative', width: '240px', height: '32px', borderRadius: '6px', border: '1px solid #cbd5e1', overflow: 'hidden', display: 'flex', alignItems: 'center' }}>
                                        <DropDownList
                                            data={weightOptions}
                                            textField="text"
                                            dataItemKey="value"
                                            value={weightOptions.find(o => o.value === localWeight) || weightOptions[0]}
                                            onChange={(e) => {
                                                const nextVal = (typeof e.value === 'object' && e.value !== null) ? e.value.value : e.value;
                                                setLocalWeight(nextVal);
                                            }}
                                            style={{ width: '100%', height: '100%', border: 'none', fontSize: '13px', color: '#1e293b' }}
                                            className="custom-xinfo-dropdown"
                                            popupSettings={{ className: "custom-xinfo-dropdown", width: "235px" }}
                                        />
                                        <ChevronDown size={14} color="#64748b" style={{ position: 'absolute', right: '10px', pointerEvents: 'none' }} />
                                    </div>
                                </div>

                                {/* 차이검증 */}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <span style={{ fontSize: '13px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap', flexShrink: 0 }}>차이검증</span>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                if (e) { e.stopPropagation(); e.preventDefault(); }
                                                window.open('/cross_analysis_help.html', '_blank', 'width=1040,height=710,scrollbars=yes,resizable=yes,top=80,left=80');
                                            }}
                                            style={{
                                                background: 'none',
                                                border: 'none',
                                                padding: '2px',
                                                margin: 0,
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                color: '#64748b',
                                                borderRadius: '4px',
                                                transition: 'all 0.15s ease'
                                            }}
                                            title="차이검증 설명 새창 보기"
                                        >
                                            <HelpCircle size={14} />
                                        </button>
                                    </div>
                                    <div ref={sigAnchorRef} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <div style={{ position: 'relative', width: localSigType !== 'none' ? '200px' : '240px', height: '32px', borderRadius: '6px', border: '1px solid #cbd5e1', overflow: 'hidden', display: 'flex', alignItems: 'center' }}>
                                            <DropDownList
                                                data={SIG_TYPE_OPTIONS}
                                                textField="text"
                                                dataItemKey="value"
                                                value={SIG_TYPE_OPTIONS.find(o => o.value === localSigType) || SIG_TYPE_OPTIONS[0]}
                                                onOpen={() => setIsSigPopupOpen(false)}
                                                onChange={(e) => {
                                                    const nextVal = (typeof e.value === 'object' && e.value !== null) ? e.value.value : e.value;
                                                    const prevVal = localSigType;
                                                    setLocalSigType(nextVal);

                                                    if (nextVal !== 'none') {
                                                        setIsSigPopupOpen(true);
                                                    } else {
                                                        setIsSigPopupOpen(false);
                                                    }

                                                    if (nextVal !== 'none' && nextVal !== prevVal) {
                                                        setAnimateSettingsTrigger(prev => prev + 1);
                                                    }

                                                    let nextExcludeN = localSigExcludeUnderN;
                                                    let nextExcludeEtc = localSigExcludeEtc;
                                                    let nextLevel = localSigLevel;
                                                    let nextDiffMin = localSigDiffMin;
                                                    let nextDiffMax = localSigDiffMax;

                                                    if (nextVal === 'z-test' || nextVal === 't-test') {
                                                        nextExcludeN = 20;
                                                        nextExcludeEtc = true;
                                                        nextLevel = 95;
                                                    } else if (nextVal === 'deviation') {
                                                        nextExcludeN = 30;
                                                        nextExcludeEtc = false;
                                                        nextDiffMin = 5;
                                                        nextDiffMax = 100;
                                                    } else if (nextVal === 'none') {
                                                        nextExcludeN = 3;
                                                        nextExcludeEtc = true;
                                                        nextLevel = 95;
                                                        nextDiffMin = 10;
                                                        nextDiffMax = 60;
                                                    }

                                                    setLocalSigExcludeUnderN(nextExcludeN);
                                                    setLocalSigExcludeEtc(nextExcludeEtc);
                                                    setLocalSigLevel(nextLevel);
                                                    setLocalSigDiffMin(nextDiffMin);
                                                    setLocalSigDiffMax(nextDiffMax);
                                                }}
                                                style={{ width: '100%', height: '100%', border: 'none', fontSize: '13px', color: '#1e293b' }}
                                                className="custom-xinfo-dropdown"
                                                popupSettings={{ className: "custom-xinfo-dropdown custom-sig-popup", width: "235px" }}
                                            />
                                            <ChevronDown size={14} color="#64748b" style={{ position: 'absolute', right: '10px', pointerEvents: 'none' }} />
                                        </div>
                                        {localSigType !== 'none' && (
                                            <button
                                                key={animateSettingsTrigger}
                                                onClick={() => {
                                                    setAnimateSettingsTrigger(prev => prev + 1);
                                                    setIsSigPopupOpen(!isSigPopupOpen);
                                                }}
                                                className={`dp-sig-settings-btn ${animateSettingsTrigger > 0 ? 'animate-sig-highlight' : ''}`}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    width: '32px',
                                                    height: '32px',
                                                    border: '1px solid #cbd5e1',
                                                    borderRadius: '6px',
                                                    background: isSigPopupOpen ? 'var(--srt-primary-50)' : '#ffffff',
                                                    color: isSigPopupOpen ? 'var(--srt-primary-600)' : '#64748b',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.2s',
                                                }}
                                                title="차이검증 세부 설정"
                                            >
                                                <Settings size={16} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* 차이검증 세부 설정 영역 (표시 설정 모달 내부 확장 카드) */}
                                {isSigPopupOpen && localSigType !== 'none' && (
                                    <div style={{
                                        marginTop: '4px',
                                        padding: '12px 14px',
                                        background: '#f8fafc',
                                        border: '1px solid #e2e8f0',
                                        borderRadius: '8px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '10px'
                                    }}>
                                        {/* 공통 필터링 설정 */}
                                        <div>
                                            <div style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                                                공통 필터링 설정
                                            </div>

                                            {/* N수 미만 제외 */}
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                                                <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>N수 미만 제외</span>
                                                <div className="sig-input-container">
                                                    <input
                                                        type="text"
                                                        value={localSigExcludeUnderN}
                                                        onChange={(e) => {
                                                            let val = e.target.value.replace(/[^0-9]/g, '');
                                                            setLocalSigExcludeUnderN(val !== '' ? parseInt(val) : '');
                                                        }}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'ArrowUp') {
                                                                e.preventDefault();
                                                                setLocalSigExcludeUnderN(prev => (prev === '' ? 3 : Number(prev)) + 1);
                                                            } else if (e.key === 'ArrowDown') {
                                                                e.preventDefault();
                                                                setLocalSigExcludeUnderN(prev => Math.max(0, (prev === '' ? 3 : Number(prev)) - 1));
                                                            }
                                                        }}
                                                        onBlur={() => {
                                                            if (localSigExcludeUnderN === '') setLocalSigExcludeUnderN(3);
                                                        }}
                                                    />
                                                </div>
                                            </div>

                                            {/* 전체 열 N수 미만 제외 */}
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                                                <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>전체 열 N수 미만 제외</span>
                                                <div className="sig-input-container">
                                                    <input
                                                        type="text"
                                                        value={localSigExcludeColumnUnderN}
                                                        onChange={(e) => {
                                                            let val = e.target.value.replace(/[^0-9]/g, '');
                                                            setLocalSigExcludeColumnUnderN(val !== '' ? parseInt(val) : '');
                                                        }}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'ArrowUp') {
                                                                e.preventDefault();
                                                                setLocalSigExcludeColumnUnderN(prev => (prev === '' ? 0 : Number(prev)) + 1);
                                                            } else if (e.key === 'ArrowDown') {
                                                                e.preventDefault();
                                                                setLocalSigExcludeColumnUnderN(prev => Math.max(0, (prev === '' ? 0 : Number(prev)) - 1));
                                                            }
                                                        }}
                                                        onBlur={() => {
                                                            if (localSigExcludeColumnUnderN === '') setLocalSigExcludeColumnUnderN(0);
                                                        }}
                                                    />
                                                </div>
                                            </div>

                                            {/* 기타/모름/무응답 제외 */}
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                                                <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>기타/모름/무응답 제외</span>
                                                <div
                                                    onClick={() => setLocalSigExcludeEtc(!localSigExcludeEtc)}
                                                    style={{
                                                        position: 'relative',
                                                        width: '38px', height: '20px',
                                                        borderRadius: '10px',
                                                        background: localSigExcludeEtc ? 'var(--srt-primary-500)' : '#cbd5e1',
                                                        cursor: 'pointer',
                                                        transition: 'background-color 0.2s ease',
                                                        userSelect: 'none'
                                                    }}
                                                >
                                                    <div style={{
                                                        position: 'absolute',
                                                        top: '2px',
                                                        left: localSigExcludeEtc ? '19px' : '2px',
                                                        width: '16px', height: '16px',
                                                        borderRadius: '50%',
                                                        background: '#ffffff',
                                                        boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                                                        transition: 'left 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                                                    }} />
                                                </div>
                                            </div>

                                            {/* 표출색상 */}
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                                                <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>표출색상</span>
                                                <div style={{ position: 'relative', width: '190px', height: '28px', borderRadius: '6px', border: '1px solid #cbd5e1', overflow: 'hidden', display: 'flex', alignItems: 'center', background: '#ffffff' }}>
                                                    <DropDownList
                                                        data={SIG_UP_COLOR_OPTIONS}
                                                        textField="text"
                                                        dataItemKey="value"
                                                        value={SIG_UP_COLOR_OPTIONS.find(o => o.value === localSigUpColor) || SIG_UP_COLOR_OPTIONS[0]}
                                                        onChange={(e) => {
                                                            const nextVal = (typeof e.value === 'object' && e.value !== null) ? e.value.value : e.value;
                                                            setLocalSigUpColor(nextVal);
                                                        }}
                                                        valueRender={(element, value) => React.cloneElement(element, { ...element.props }, renderSigUpColorContent(value))}
                                                        itemRender={(li, itemProps) => React.cloneElement(li, { ...li.props }, renderSigUpColorContent(itemProps.dataItem))}
                                                        style={{ width: '100%', height: '100%', border: 'none', fontSize: '11px', fontWeight: 600, color: '#1e293b' }}
                                                        className="custom-xinfo-dropdown"
                                                        popupSettings={{ className: "custom-xinfo-dropdown", width: "190px" }}
                                                    />
                                                    <ChevronDown size={14} color="#64748b" style={{ position: 'absolute', right: '8px', pointerEvents: 'none' }} />
                                                </div>
                                            </div>

                                            {/* 화살표 */}
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>화살표</span>
                                                <div
                                                    onClick={() => setLocalSigShowArrow(!localSigShowArrow)}
                                                    style={{
                                                        position: 'relative',
                                                        width: '38px', height: '20px',
                                                        borderRadius: '10px',
                                                        background: localSigShowArrow ? 'var(--srt-primary-500)' : '#cbd5e1',
                                                        cursor: 'pointer',
                                                        transition: 'background-color 0.2s ease',
                                                        userSelect: 'none'
                                                    }}
                                                >
                                                    <div style={{
                                                        position: 'absolute',
                                                        top: '2px',
                                                        left: localSigShowArrow ? '19px' : '2px',
                                                        width: '16px', height: '16px',
                                                        borderRadius: '50%',
                                                        background: '#ffffff',
                                                        boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                                                        transition: 'left 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                                                    }} />
                                                </div>
                                            </div>
                                        </div>

                                        {/* 구분선 */}
                                        <div style={{ height: '1px', background: '#e2e8f0' }} />

                                        {/* z-test / t-test 설정 */}
                                        {(localSigType === 't-test' || localSigType === 'z-test') && (
                                            <div>
                                                <div style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                                                    {localSigType === 'z-test' ? '단일표본 차이검증(Z-TEST)' : '독립표본 차이검증(T-TEST)'} 설정
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>신뢰도 (%)</span>
                                                    <div className="sig-input-container">
                                                        <input
                                                            type="text"
                                                            value={localSigLevel}
                                                            onChange={(e) => {
                                                                let val = e.target.value.replace(/[^0-9]/g, '');
                                                                if (val !== '') {
                                                                    let num = parseInt(val);
                                                                    if (num > 100) num = 100;
                                                                    setLocalSigLevel(num);
                                                                } else {
                                                                    setLocalSigLevel('');
                                                                }
                                                            }}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'ArrowUp') {
                                                                    e.preventDefault();
                                                                    setLocalSigLevel(prev => Math.min(100, (prev === '' ? 95 : Number(prev)) + 1));
                                                                } else if (e.key === 'ArrowDown') {
                                                                    e.preventDefault();
                                                                    setLocalSigLevel(prev => Math.max(0, (prev === '' ? 95 : Number(prev)) - 1));
                                                                }
                                                            }}
                                                            onBlur={() => {
                                                                if (localSigLevel === '') setLocalSigLevel(95);
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* 편차 설정 */}
                                        {localSigType === 'deviation' && (
                                            <div>
                                                <div style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                                                    전체값 대비 차이검증 설정
                                                </div>

                                                {/* 최소 차이 */}
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                                                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>최소 차이 (%)</span>
                                                    <div className="sig-input-container">
                                                        <input
                                                            type="text"
                                                            value={localSigDiffMin}
                                                            onChange={(e) => {
                                                                let val = e.target.value.replace(/[^0-9]/g, '');
                                                                if (val !== '') {
                                                                    let num = parseInt(val);
                                                                    if (num > 100) num = 100;
                                                                    setLocalSigDiffMin(num);
                                                                } else {
                                                                    setLocalSigDiffMin('');
                                                                }
                                                            }}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'ArrowUp') {
                                                                    e.preventDefault();
                                                                    setLocalSigDiffMin(prev => Math.min(100, (prev === '' ? 10 : Number(prev)) + 1));
                                                                } else if (e.key === 'ArrowDown') {
                                                                    e.preventDefault();
                                                                    setLocalSigDiffMin(prev => Math.max(0, (prev === '' ? 10 : Number(prev)) - 1));
                                                                }
                                                            }}
                                                            onBlur={() => {
                                                                if (localSigDiffMin === '') setLocalSigDiffMin(10);
                                                            }}
                                                        />
                                                    </div>
                                                </div>

                                                {/* 최대 차이 */}
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>최대 차이 (%)</span>
                                                    <div className="sig-input-container">
                                                        <input
                                                            type="text"
                                                            value={localSigDiffMax}
                                                            onChange={(e) => {
                                                                let val = e.target.value.replace(/[^0-9]/g, '');
                                                                if (val !== '') {
                                                                    let num = parseInt(val);
                                                                    if (num > 100) num = 100;
                                                                    setLocalSigDiffMax(num);
                                                                } else {
                                                                    setLocalSigDiffMax('');
                                                                }
                                                            }}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'ArrowUp') {
                                                                    e.preventDefault();
                                                                    setLocalSigDiffMax(prev => Math.min(100, (prev === '' ? 60 : Number(prev)) + 1));
                                                                } else if (e.key === 'ArrowDown') {
                                                                    e.preventDefault();
                                                                    setLocalSigDiffMax(prev => Math.max(0, (prev === '' ? 60 : Number(prev)) - 1));
                                                                }
                                                            }}
                                                            onBlur={() => {
                                                                if (localSigDiffMax === '') setLocalSigDiffMax(60);
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div style={{ height: '1px', background: '#e2e8f0', margin: '4px 0' }} />

                                <div style={{ fontSize: '13px', fontWeight: 600, color: '#475569', paddingBottom: '2px' }}>
                                    표시 값 / 소수점
                                </div>

                                {/* 행/열 순서 변경 */}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div
                                        onClick={() => setLocalIsTranspose(!localIsTranspose)}
                                        style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', userSelect: 'none' }}
                                    >
                                        <div style={{
                                            width: '18px', height: '18px', borderRadius: '4px',
                                            background: localIsTranspose ? 'var(--srt-primary-600)' : '#fff',
                                            border: `1.5px solid ${localIsTranspose ? 'var(--srt-primary-600)' : '#cbd5e1'}`,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            {localIsTranspose && (
                                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                                                    <polyline points="20 6 9 17 4 12"></polyline>
                                                </svg>
                                            )}
                                        </div>
                                        <span style={{ fontSize: '13px', fontWeight: 500, color: '#334155' }}>행/열 순서 변경</span>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div
                                        onClick={() => {
                                            if (localShowN && !localShowPct) {
                                                modal.showAlert("알림", "최소 1개 이상의 지표(N 또는 %)를 선택해야 합니다.");
                                                return;
                                            }
                                            setLocalShowN(!localShowN);
                                        }}
                                        style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', userSelect: 'none' }}
                                    >
                                        <div style={{
                                            width: '18px', height: '18px', borderRadius: '4px',
                                            background: localShowN ? 'var(--srt-primary-600)' : '#fff',
                                            border: `1.5px solid ${localShowN ? 'var(--srt-primary-600)' : '#cbd5e1'}`,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            {localShowN && (
                                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                                                    <polyline points="20 6 9 17 4 12"></polyline>
                                                </svg>
                                            )}
                                        </div>
                                        <span style={{ fontSize: '13px', fontWeight: 500, color: '#334155' }}>N</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <div style={{
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            width: '60px', height: '28px', border: '1px solid #cbd5e1', borderRadius: '6px',
                                            background: localShowN ? '#ffffff' : '#f8fafc'
                                        }}>
                                            <input
                                                type="text"
                                                disabled={!localShowN}
                                                value={localDecimalN}
                                                onChange={(e) => {
                                                    let val = e.target.value.replace(/[^0-9]/g, '');
                                                    if (val !== '') {
                                                        let num = parseInt(val);
                                                        if (num > 13) num = 13;
                                                        setLocalDecimalN(num);
                                                    } else {
                                                        setLocalDecimalN('');
                                                    }
                                                }}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'ArrowUp') {
                                                        e.preventDefault();
                                                        setLocalDecimalN(prev => Math.min(13, (prev === '' ? 0 : prev) + 1));
                                                    } else if (e.key === 'ArrowDown') {
                                                        e.preventDefault();
                                                        setLocalDecimalN(prev => Math.max(0, (prev === '' ? 0 : prev) - 1));
                                                    }
                                                }}
                                                onBlur={() => {
                                                    if (localDecimalN === '') setLocalDecimalN(0);
                                                }}
                                                style={{
                                                    width: '100%', height: '100%', border: 'none', background: 'transparent',
                                                    textAlign: 'center', fontSize: '13px', fontWeight: 500, color: localShowN ? '#1e293b' : '#94a3b8',
                                                    outline: 'none', padding: 0
                                                }}
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div
                                        onClick={() => {
                                            if (localShowPct && !localShowN) {
                                                modal.showAlert("알림", "최소 1개 이상의 지표(N 또는 %)를 선택해야 합니다.");
                                                return;
                                            }
                                            setLocalShowPct(!localShowPct);
                                        }}
                                        style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', userSelect: 'none' }}
                                    >
                                        <div style={{
                                            width: '18px', height: '18px', borderRadius: '4px',
                                            background: localShowPct ? 'var(--srt-primary-600)' : '#fff',
                                            border: `1.5px solid ${localShowPct ? 'var(--srt-primary-600)' : '#cbd5e1'}`,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            {localShowPct && (
                                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                                                    <polyline points="20 6 9 17 4 12"></polyline>
                                                </svg>
                                            )}
                                        </div>
                                        <span style={{ fontSize: '13px', fontWeight: 500, color: '#334155' }}>%</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <div style={{
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            width: '60px', height: '28px', border: '1px solid #cbd5e1', borderRadius: '6px',
                                            background: localShowPct ? '#ffffff' : '#f8fafc'
                                        }}>
                                            <input
                                                type="text"
                                                disabled={!localShowPct}
                                                value={localDecimalPct}
                                                onChange={(e) => {
                                                    let val = e.target.value.replace(/[^0-9]/g, '');
                                                    if (val !== '') {
                                                        let num = parseInt(val);
                                                        if (num > 13) num = 13;
                                                        setLocalDecimalPct(num);
                                                    } else {
                                                        setLocalDecimalPct('');
                                                    }
                                                }}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'ArrowUp') {
                                                        e.preventDefault();
                                                        setLocalDecimalPct(prev => Math.min(13, (prev === '' ? 1 : prev) + 1));
                                                    } else if (e.key === 'ArrowDown') {
                                                        e.preventDefault();
                                                        setLocalDecimalPct(prev => Math.max(0, (prev === '' ? 1 : prev) - 1));
                                                    }
                                                }}
                                                onBlur={() => {
                                                    if (localDecimalPct === '') setLocalDecimalPct(1);
                                                }}
                                                style={{
                                                    width: '100%', height: '100%', border: 'none', background: 'transparent',
                                                    textAlign: 'center', fontSize: '13px', fontWeight: 500, color: localShowPct ? '#1e293b' : '#94a3b8',
                                                    outline: 'none', padding: 0
                                                }}
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
                                    <button
                                        onClick={async () => {
                                            setIsDisplaySettingsOpen(false);

                                            const targetWeight = localWeight;
                                            const targetSigType = localSigType;
                                            const targetShowN = localShowN;
                                            const targetShowPct = localShowPct;
                                            const targetIsTranspose = localIsTranspose;
                                            const targetDecimalN = localDecimalN === '' ? 0 : Number(localDecimalN);
                                            const targetDecimalPct = localDecimalPct === '' ? 0 : Number(localDecimalPct);

                                            setSelectedWeight(targetWeight);
                                            setSigType(targetSigType);
                                            setShowN(targetShowN);
                                            setShowPct(targetShowPct);
                                            setIsTranspose(targetIsTranspose);
                                            setDecimalN(targetDecimalN);
                                            setDecimalPct(targetDecimalPct);

                                            setSigExcludeUnderN(localSigExcludeUnderN);
                                            setSigExcludeEtc(localSigExcludeEtc);
                                            setSigLevel(localSigLevel);
                                            setSigDiffMin(localSigDiffMin);
                                            setSigDiffMax(localSigDiffMax);
                                            setSigExcludeColumnUnderN(localSigExcludeColumnUnderN);
                                            setSigUpColor(localSigUpColor);
                                            setSigShowArrow(localSigShowArrow);

                                            // Update refs immediately
                                            showNRef.current = targetShowN;
                                            decimalNRef.current = targetDecimalN;
                                            showPctRef.current = targetShowPct;
                                            decimalPctRef.current = targetDecimalPct;
                                            isTransposeRef.current = targetIsTranspose;
                                            sigTypeRef.current = targetSigType;
                                            sigExcludeUnderNRef.current = localSigExcludeUnderN;
                                            sigExcludeEtcRef.current = localSigExcludeEtc;
                                            sigLevelRef.current = localSigLevel;
                                            sigDiffMinRef.current = localSigDiffMin;
                                            sigDiffMaxRef.current = localSigDiffMax;

                                            const pageId = sessionStorage.getItem('pageId');
                                            const user = auth?.user?.userId;
                                            if (pageId && user) {
                                                const newUi = {
                                                    ...uiSettings,
                                                    format_show_n: targetShowN,
                                                    format_n_round: targetDecimalN,
                                                    format_show_percent: targetShowPct,
                                                    format_percent_round: targetDecimalPct,
                                                    is_transpose: targetIsTranspose,
                                                    show_t_test: targetSigType === 't-test',
                                                    sig_type: targetSigType,
                                                    sig_diff_fin_mode: targetSigType,
                                                    sig_exclude_under_n: localSigExcludeUnderN,
                                                    sig_exclude_etc: localSigExcludeEtc,
                                                    sig_level: localSigLevel,
                                                    sig_diff_min: localSigDiffMin,
                                                    sig_diff_max: localSigDiffMax,
                                                    sig_exclude_column_under_n: localSigExcludeColumnUnderN,
                                                    sig_up_color: localSigUpColor,
                                                    sig_show_arrow: localSigShowArrow,
                                                    percent_symbol: uiSettings?.percent_symbol ?? true,
                                                    percent_as_column: uiSettings?.percent_as_column ?? false,
                                                    stub_group_layout: uiSettings?.stub_group_layout ?? 'merge',
                                                    base_prefix: uiSettings?.base_prefix ?? "(",
                                                    base_postfix: uiSettings?.base_postfix ?? ")",
                                                    weight_variable: targetWeight === '없음' ? null : targetWeight
                                                };
                                                setUiSettings(newUi);
                                                uiSettingsRef.current = newUi;

                                                isSavingDirectlyRef.current = true;
                                                try {
                                                    loadingSpinner.show();
                                                    await savePageSettings.mutateAsync({
                                                        pageid: pageId,
                                                        user: user,
                                                        is_transpose: targetIsTranspose,
                                                        ui_settings: newUi,
                                                        display_policy: {
                                                            ...newUi,
                                                            is_transpose: targetIsTranspose
                                                        }
                                                    });

                                                    await fetchCrossAnalysisData('normal', null, currentPage, filterExpression, {
                                                        sigType: targetSigType,
                                                        excludeN: localSigExcludeUnderN,
                                                        excludeEtc: localSigExcludeEtc,
                                                        level: localSigLevel,
                                                        diffMin: localSigDiffMin,
                                                        diffMax: localSigDiffMax
                                                    }, targetWeight);
                                                } catch (err) {
                                                    console.error("Failed to apply settings", err);
                                                } finally {
                                                    loadingSpinner.hide();
                                                    setTimeout(() => {
                                                        isSavingDirectlyRef.current = false;
                                                    }, 600);
                                                }
                                            }
                                        }}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            background: 'var(--srt-primary-500)',
                                            color: '#ffffff',
                                            border: 'none',
                                            borderRadius: '6px',
                                            padding: '6px 16px',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            transition: 'background-color 0.2s',
                                        }}
                                        onMouseOver={(e) => {
                                            e.currentTarget.style.background = 'var(--srt-primary-600)';
                                        }}
                                        onMouseOut={(e) => {
                                            e.currentTarget.style.background = 'var(--srt-primary-500)';
                                        }}
                                    >
                                        적용
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {globalAiRunning ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {/* 분석 중 (disabled) */}
                            <button
                                disabled={true}
                                style={{
                                    color: 'var(--srt-primary-500)',
                                    border: '1px solid var(--srt-primary-300)',
                                    background: 'var(--srt-primary-50)',
                                    height: '32px',
                                    padding: '0 16px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '6px',
                                    borderRadius: '6px',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    cursor: 'not-allowed',
                                    userSelect: 'none',
                                    outline: 'none'
                                }}
                                className="dp-btn"
                            >
                                <Loader2 className="animate-spin" size={14} color="var(--srt-primary-500)" />
                                <span>분석 중 ({Math.round(globalAiProgress ?? 0)}%)</span>
                            </button>

                            {/* 중지 버튼 */}
                            <button
                                onClick={handleStopGlobalAi}
                                style={{
                                    color: '#dc2626',
                                    border: '1px solid #fca5a5',
                                    background: '#fef2f2',
                                    height: '32px',
                                    padding: '0 16px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '6px',
                                    borderRadius: '6px',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    transition: 'background 0.2s',
                                    userSelect: 'none',
                                    outline: 'none'
                                }}
                                className="dp-btn"
                                onMouseOver={(e) => e.currentTarget.style.background = '#fee2e2'}
                                onMouseOut={(e) => e.currentTarget.style.background = '#fef2f2'}
                            >
                                <X size={14} color="#dc2626" />
                                <span>중지</span>
                            </button>
                        </div>
                    ) : (
                        /* 전체 AI 요약 활성 버튼 (클릭 시 지침 및 대상 배너 설정 모달 오픈) */
                        <button
                            onClick={openAiPromptModal}
                            style={{
                                color: 'var(--srt-primary-500)',
                                border: '1px solid var(--srt-primary-300)',
                                background: 'var(--srt-primary-50)',
                                height: '32px',
                                padding: '0 16px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px',
                                borderRadius: '6px',
                                fontSize: '13px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                userSelect: 'none',
                                outline: 'none'
                            }}
                            className="dp-btn"
                            onMouseOver={(e) => e.currentTarget.style.background = 'var(--srt-primary-100)'}
                            onMouseOut={(e) => e.currentTarget.style.background = 'var(--srt-primary-50)'}
                        >
                            <Sparkles size={14} color="var(--srt-primary-500)" />
                            <span>전체 AI 요약</span>
                        </button>
                    )}

                    {/* 세로 구분선 */}
                    <div style={{ width: '1px', height: '14px', background: '#e2e8f0', margin: '0 4px', alignSelf: 'center' }} />

                    {/* <button
                        className="dp-btn"
                        onClick={async () => {
                            const pageId = sessionStorage.getItem('pageId');
                            const user = auth?.user?.userId;
                            if (!pageId || !user) return;

                            try {
                                loadingSpinner.show();
                                const requestData = {
                                    pageid: pageId,
                                    user: user,
                                    use_recoded: true,
                                    banner_mode: selectedXInfo === '__none__' ? 'stub' : 'override',
                                    hide_zero_base_columns: hideZeroBaseColumns,
                                    zero_base_columns: hideZeroBaseColumns,
                                    zero_banners: hideZeroBaseColumns,
                                    zero_stubs: uiSettings?.hide_zero_stubs ?? false,
                                    start: 0,
                                    limit: 0,
                                    search: bannerSearch,
                                    filter_expression: filterExpression,
                                    display_policy: {
                                        show_n: showN,
                                        show_percent: showPct,
                                        is_transpose: isTranspose,
                                        hide_zero_base_columns: hideZeroBaseColumns,
                                        hide_zero_stubs: uiSettings?.hide_zero_stubs ?? false,
                                        hide_zero_banners: uiSettings?.hide_zero_banners ?? false,
                                        n_digits: Number(decimalN === '' ? 0 : decimalN),
                                        percent_digits: Number(decimalPct === '' ? 1 : decimalPct),
                                        mean_digits: uiSettings?.mean_digits ?? 2,
                                        std_digits: uiSettings?.std_digits ?? 2,
                                        median_digits: uiSettings?.median_digits ?? 2,
                                        min_digits: uiSettings?.min_digits ?? 0,
                                        max_digits: uiSettings?.max_digits ?? 0,
                                        var_digits: uiSettings?.var_digits ?? 2,
                                        zero_display: uiSettings?.zero_display || "0",
                                        empty_display: uiSettings?.empty_display || "blank"
                                    }
                                };
                                if (selectedXInfo !== '__none__') {
                                    requestData.banner = [selectedXInfo];
                                }

                                const result = await getOverviewStyled.mutateAsync(requestData);
                                const payload = result?.resultjson || result || {};

                                const css = payload.style_css || '';
                                const tables = payload.tables || payload.results || payload.data || [];
                                const tablesHtml = tables.map(t => t.html || '').join('<div style="height:24px;"></div>');
                                const fullHtml = `<!doctype html><html><head><meta charset="utf-8"/><style>${css}</style></head><body style="margin:0; padding:16px;">${tablesHtml || payload.html || ''}</body></html>`;

                                if (fullHtml && (tables.length > 0 || payload.html)) {
                                    try {
                                        const htmlBlob = new Blob([fullHtml], { type: 'text/html' });
                                        const textBlob = new Blob([fullHtml], { type: 'text/plain' });
                                        const clipboardItem = new window.ClipboardItem({
                                            'text/html': htmlBlob,
                                            'text/plain': textBlob
                                        });
                                        await navigator.clipboard.write([clipboardItem]);
                                        modal.showAlert('알림', `교차분석 결과(${tables.length || 0}개 표)가 스타일을 포함하여 클립보드에 복사되었습니다.`);
                                    } catch (clipErr) {
                                        // Fallback
                                        const textArea = document.createElement("textarea");
                                        textArea.value = fullHtml;
                                        document.body.appendChild(textArea);
                                        textArea.select();
                                        document.execCommand("copy");
                                        document.body.removeChild(textArea);
                                        modal.showAlert('알림', `교차분석 결과가 복사되었습니다.`);
                                    }
                                } else {
                                    modal.showAlert('오류', 'HTML 데이터 생성에 실패했습니다.');
                                }
                            } catch (error) {
                                console.error('HTML Copy Error:', error);
                                modal.showAlert('오류', 'HTML 복사 중 문제가 발생했습니다.');
                            } finally {
                                loadingSpinner.hide();
                            }
                        }}
                        style={{
                            color: 'var(--srt-primary-600)', border: '1px solid var(--srt-primary-600)', background: '#ffffff',
                            height: '32px', padding: '0 16px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', marginLeft: '0px'
                        }}
                    >
                        <Copy size={16} strokeWidth={2.5} style={{ marginRight: '6px' }} /> HTML 복사
                    </button> */}
                    <div ref={excelDropdownRef} style={{ position: 'relative', marginLeft: '8px' }}>
                        <button
                            type="button"
                            className="dp-btn"
                            onClick={() => setIsExcelDropdownOpen(prev => !prev)}
                            style={{
                                color: 'var(--srt-primary-600)', border: '1px solid var(--srt-primary-600)', background: isExcelDropdownOpen ? 'var(--srt-primary-50, #eff6ff)' : '#ffffff',
                                height: '32px', padding: '0 12px 0 14px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', gap: '6px'
                            }}
                        >
                            <Download size={16} strokeWidth={2.5} />
                            <span style={{ fontSize: '13px', fontWeight: 600, color: 'inherit' }}>엑셀 다운로드</span>
                            <ChevronDown
                                size={14}
                                strokeWidth={2.3}
                                style={{
                                    marginLeft: '1px',
                                    transition: 'transform 0.15s ease',
                                    transform: isExcelDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)'
                                }}
                            />
                        </button>

                        {isExcelDropdownOpen && (
                            <div
                                style={{
                                    position: 'absolute',
                                    top: 'calc(100% + 6px)',
                                    right: 0,
                                    width: '286px',
                                    padding: '5px',
                                    background: '#ffffff',
                                    borderRadius: '11px',
                                    border: '1px solid #e2e8f0',
                                    boxShadow: '0 12px 28px -6px rgba(15, 23, 42, 0.12), 0 4px 10px -4px rgba(15, 23, 42, 0.06)',
                                    zIndex: 10050,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '2px',
                                    boxSizing: 'border-box'
                                }}
                            >
                                {[
                                    {
                                        mode: 'single',
                                        title: '모든 문항 한시트',
                                        desc: 'Index + Tables 단일 시트로 다운로드',
                                        Icon: Table2
                                    },
                                    {
                                        mode: 'per_question',
                                        title: '모든 문항 시트별',
                                        desc: '문항별 개별 시트 생성 (Index의 Go 링크 연동)',
                                        Icon: Layers
                                    }
                                ].map((opt) => {
                                    const ItemIcon = opt.Icon;
                                    return (
                                        <button
                                            key={opt.mode}
                                            type="button"
                                            onClick={() => {
                                                const activeBanner = banners.find(b => b.id === selectedBanner) || banners[0];
                                                const baseRow = activeBanner?.info?.find(row =>
                                                    String(row.row_role ?? "").toLowerCase() === 'base' ||
                                                    String(row.type ?? "").toLowerCase() === 'base' ||
                                                    String(row.key ?? "").toLowerCase() === 'base'
                                                ) || activeBanner?.dataResult?.rows?.find(row =>
                                                    String(row.row_role ?? "").toLowerCase() === 'base' ||
                                                    String(row.type ?? "").toLowerCase() === 'base' ||
                                                    String(row.key ?? "").toLowerCase() === 'base'
                                                );

                                                const hasParenthesisOnScreen = baseRow
                                                    ? (baseRow.prefix === "(" && baseRow.postfix === ")")
                                                    : true;

                                                setExcelSheetMode(opt.mode);
                                                setExcelShowBaseParenthesis(hasParenthesisOnScreen);
                                                setExcelDecimalPct(decimalPct);
                                                setIsExcelDropdownOpen(false);
                                                setIsExcelModalOpen(true);
                                            }}
                                            onMouseEnter={(e) => {
                                                e.currentTarget.style.background = 'var(--srt-primary-50, #f8fafc)';
                                                const iconWrap = e.currentTarget.querySelector('.ca-xlsx-opt-icon');
                                                if (iconWrap) {
                                                    iconWrap.style.background = '#ffffff';
                                                    iconWrap.style.color = 'var(--srt-primary-600)';
                                                    iconWrap.style.borderColor = 'var(--srt-primary-200, #cbd5e1)';
                                                }
                                            }}
                                            onMouseLeave={(e) => {
                                                e.currentTarget.style.background = 'transparent';
                                                const iconWrap = e.currentTarget.querySelector('.ca-xlsx-opt-icon');
                                                if (iconWrap) {
                                                    iconWrap.style.background = '#f8fafc';
                                                    iconWrap.style.color = '#64748b';
                                                    iconWrap.style.borderColor = '#e2e8f0';
                                                }
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '9px 11px',
                                                background: 'transparent',
                                                border: 'none',
                                                borderRadius: '8px',
                                                textAlign: 'left',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'flex-start',
                                                gap: '10px',
                                                transition: 'background 0.15s ease'
                                            }}
                                        >
                                            <span
                                                className="ca-xlsx-opt-icon"
                                                style={{
                                                    width: '28px',
                                                    height: '28px',
                                                    borderRadius: '7px',
                                                    background: '#f8fafc',
                                                    border: '1px solid #e2e8f0',
                                                    color: '#64748b',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    flexShrink: 0,
                                                    marginTop: '2px',
                                                    transition: 'all 0.15s ease'
                                                }}
                                            >
                                                <ItemIcon size={14} strokeWidth={2} />
                                            </span>
                                            <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                                                <span style={{ fontSize: '13px', fontWeight: 600, color: '#1e293b', lineHeight: 1.35 }}>
                                                    {opt.title}
                                                </span>
                                                <span style={{ fontSize: '11.5px', fontWeight: 400, color: '#64748b', lineHeight: 1.35 }}>
                                                    {opt.desc}
                                                </span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    <button
                        type="button"
                        className="dp-btn"
                        onClick={() => {
                            setIsExcelDropdownOpen(false);
                            setIsHwpxModalOpen(true);
                        }}
                        onMouseOver={(e) => { e.currentTarget.style.background = 'var(--srt-primary-50, #eff6ff)'; }}
                        onMouseOut={(e) => { e.currentTarget.style.background = '#ffffff'; }}
                        style={{
                            color: 'var(--srt-primary-600)', border: '1px solid var(--srt-primary-600)', background: '#ffffff',
                            height: '32px', padding: '0 14px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', marginLeft: '8px', gap: '6px',
                            transition: 'background 0.15s ease'
                        }}
                    >
                        <FileText size={15} strokeWidth={2.3} />
                        <span style={{ fontSize: '13px', fontWeight: 600, color: 'inherit' }}>한글 다운로드</span>
                    </button>
                    {/* <button
                        className="dp-btn"
                        onClick={() => {
                            setSnapshotLabel('교차분석 전체 저장본');
                            setSnapshotMemo('');
                            setIsSnapshotModalOpen(true);
                        }}
                        style={{
                            color: '#3b5bdb', border: '1px solid #3b5bdb', background: '#ffffff',
                            height: '32px', padding: '0 16px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', marginLeft: '8px'
                        }}
                    >
                        <Cloud size={16} strokeWidth={2.5} style={{ marginRight: '6px' }} /> 현재 결과 저장
                    </button> */}
                </div>
            </DataHeader>

            {/* 필터 드롭다운 한 줄 영역 */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '12px 24px',
                background: '#ffffff',
                borderBottom: '1px solid #e2e8f0',
                zIndex: 99
            }}>
                <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>필터</span>

                {/* 필터 선택 드롭다운 */}
                <div ref={filterAnchorRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <div
                        onClick={handleTogglePopup}
                        style={{
                            width: '320px',
                            height: '32px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            border: `1px solid ${isFilterOpen ? 'var(--srt-primary-500)' : '#cbd5e1'}`,
                            borderRadius: '4px',
                            background: '#fff',
                            padding: '0 12px',
                            cursor: 'pointer',
                            userSelect: 'none'
                        }}
                    >
                        <span style={{ fontSize: '12px', color: '#334155', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '275px' }}>
                            {getFilterButtonText()}
                        </span>
                        <ChevronDown size={14} color="#94a3b8" />
                    </div>
                </div>

                {/* 필터 추가 버튼 */}
                <button
                    onClick={applyFilterAndClose}
                    style={{
                        height: '32px',
                        padding: '0 16px',
                        background: 'var(--srt-primary-500)',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '4px',
                        fontSize: '13px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease-in-out',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                    }}
                    onMouseOver={(e) => {
                        e.currentTarget.style.background = 'var(--srt-primary-600)';
                    }}
                    onMouseOut={(e) => {
                        e.currentTarget.style.background = 'var(--srt-primary-500)';
                    }}
                >
                    필터 추가
                </button>

                {/* 표설정 범용 데이터 필터 적용 힌트 (읽기 전용) */}
                <GlobalFilterBadge />

                {/* 적용된 조건 조합 칩 리스트 */}
                {(() => {
                    if (activeFilterChips.length === 0) return null;

                    return (
                        <>
                            <div style={{ width: '1px', height: '24px', backgroundColor: '#e2e8f0', margin: '0 4px' }} />
                            <span style={{ fontSize: '13px', color: '#64748b', fontWeight: 600, marginLeft: '8px', whiteSpace: 'nowrap' }}>
                                적용된 필터
                            </span>

                            <div style={{ flex: 1, position: 'relative', minWidth: 0, display: 'flex', alignItems: 'center' }}>
                                <div
                                    style={{
                                        display: 'flex',
                                        gap: '6px',
                                        flexWrap: 'wrap',
                                        alignItems: 'center',
                                        flex: 1,
                                    }}
                                >
                                    {activeFilterChips.map((chip) => {
                                        return (
                                            <div
                                                key={`chip-${chip.variableId}`}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                    background: 'var(--srt-primary-50)',
                                                    border: '1px solid var(--srt-primary-200)',
                                                    borderRadius: '16px',
                                                    padding: '4px 10px',
                                                    fontSize: '11px',
                                                    fontWeight: 500,
                                                    color: 'var(--srt-primary-600)',
                                                    userSelect: 'none',
                                                }}
                                            >
                                                <span style={{ fontSize: '11px', lineHeight: '1.4' }}>{chip.displayText}</span>
                                                <span
                                                    onClick={() => handleRemoveFilterChip(chip.variableId)}
                                                    style={{
                                                        cursor: 'pointer',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        width: '12px',
                                                        height: '12px',
                                                        borderRadius: '50%',
                                                        fontSize: '9px',
                                                        color: 'var(--srt-primary-500)',
                                                        fontWeight: 700,
                                                        transition: 'all 0.15s'
                                                    }}
                                                    onMouseOver={(e) => {
                                                        e.currentTarget.style.background = 'var(--srt-primary-100)';
                                                        e.currentTarget.style.color = 'var(--srt-primary-700)';
                                                    }}
                                                    onMouseOut={(e) => {
                                                        e.currentTarget.style.background = 'transparent';
                                                        e.currentTarget.style.color = 'var(--srt-primary-500)';
                                                    }}
                                                >
                                                    ✕
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginLeft: '12px', flexShrink: 0 }}>
                                <button
                                    onClick={handleResetAllFilters}
                                    style={{
                                        fontSize: '13px',
                                        color: '#475569',
                                        background: '#f1f5f9',
                                        border: '1px solid #cbd5e1',
                                        borderRadius: '12px',
                                        padding: '2px 10px',
                                        cursor: 'pointer',
                                        fontWeight: 600,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        transition: 'all 0.15s ease-in-out',
                                        whiteSpace: 'nowrap'
                                    }}
                                    onMouseOver={(e) => {
                                        e.currentTarget.style.background = '#e2e8f0';
                                        e.currentTarget.style.color = '#1e293b';
                                        e.currentTarget.style.borderColor = '#94a3b8';
                                    }}
                                    onMouseOut={(e) => {
                                        e.currentTarget.style.background = '#f1f5f9';
                                        e.currentTarget.style.color = '#475569';
                                        e.currentTarget.style.borderColor = '#cbd5e1';
                                    }}
                                >
                                    전체 초기화
                                </button>
                            </div>
                        </>
                    );
                })()}
            </div>
            <div className="dp-request-container" style={{ flex: 1, minHeight: 0, padding: '16px', gap: '12px', backgroundColor: 'var(--ds-page-bg, #f1f5f9)' }} onClick={() => updateBannerInfo(banners.find(b => b.id === selectedBanner)?.info.map(it => ({ ...it, inEdit: false })) || [])}>


                {/* 2. 메인 레이아웃 */}
                <div className="dp-main-layout" onClick={(e) => e.stopPropagation()} style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
                    <div className={`dp-sidebar-container ${!isBannerSidebarOpen ? 'collapsed' : ''}`} style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
                        {!isBannerSidebarOpen && (
                            <div className="dp-sidebar-collapsed-bar" onClick={() => setIsBannerSidebarOpen(true)}>
                                <div className="dp-collapsed-header">
                                    <ChevronRight size={16} />
                                </div>
                            </div>
                        )}
                        <div className="dp-sidebar custom-scrollbar" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
                            <div className="dp-sidebar-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span>테이블 목록 ({totalTables !== undefined && totalTables !== null ? (isNaN(Number(totalTables)) ? totalTables : Number(totalTables).toLocaleString()) : 0})</span>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <button className="dp-sidebar-toggle-btn-compact" onClick={() => setIsBannerSidebarOpen(false)}>
                                        <ChevronLeft size={16} />
                                    </button>
                                </div>
                            </div>
                            <div className="dp-sidebar-header" style={{ display: 'flex', alignItems: 'center', padding: '10px 12px', borderBottom: '1px solid #e2e8f0', flexShrink: 0 }}>
                                <div className="dp-search-input-wrapper" style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '6px', width: '100%' }}>
                                    <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                                        <Search size={14} className="dp-search-input-icon" />
                                        <input
                                            type="text"
                                            placeholder="변수명 또는 라벨 검색"
                                            value={bannerSearchInput}
                                            onChange={(e) => setBannerSearchInput(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    handleSearchExecute();
                                                }
                                            }}
                                            className="dp-search-input"
                                            style={{ width: '100%', paddingRight: bannerSearchInput ? '26px' : '10px' }}
                                        />
                                        {bannerSearchInput && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setBannerSearchInput('');
                                                    handleSearchExecute('');
                                                }}
                                                style={{
                                                    position: 'absolute',
                                                    right: '8px',
                                                    background: 'none',
                                                    border: 'none',
                                                    cursor: 'pointer',
                                                    color: '#94a3b8',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    padding: 0
                                                }}
                                                title="검색어 지우기"
                                            >
                                                <X size={13} />
                                            </button>
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleSearchExecute()}
                                        style={{
                                            height: '32px',
                                            padding: '0 10px',
                                            background: 'var(--srt-primary-500)',
                                            color: '#ffffff',
                                            border: 'none',
                                            borderRadius: '6px',
                                            fontSize: '12px',
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            whiteSpace: 'nowrap',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            flexShrink: 0,
                                            transition: 'background 0.15s'
                                        }}
                                        onMouseEnter={(e) => e.currentTarget.style.background = 'var(--srt-primary-600)'}
                                        onMouseLeave={(e) => e.currentTarget.style.background = 'var(--srt-primary-500)'}
                                    >
                                        검색
                                    </button>
                                </div>
                            </div>
                            <div className="dp-banner-list" style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
                                {filteredBanners.map(banner => (
                                    <div key={banner.id}
                                        id={`sidebar_item_${banner.id}`}
                                        className={`dp-banner-item ${selectedBanner === banner.id ? 'active' : ''}`}
                                        onClick={() => {
                                            isSidebarClickScrolling.current = true;
                                            setSelectedBanner(banner.id);
                                            setCurrentLabel(banner.label);
                                            setCurrentId(banner.id.startsWith('NEW_') ? '' : banner.id);
                                            setCurrentXInfo(banner.type || '단일 응답형 (Single)');
                                            setTimeout(() => {
                                                const el = document.getElementById(`banner_block_${banner.id}`);
                                                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                                setTimeout(() => {
                                                    isSidebarClickScrolling.current = false;
                                                }, 800); // 부드러운 스크롤이 끝날 때까지 Observer 무시
                                            }, 50);
                                        }}
                                        style={{ display: 'flex', alignItems: 'center', padding: '8px 12px', minHeight: '40px', borderRadius: '8px' }}
                                        title={`${banner.label || ''}${banner.id && !banner.id.startsWith('NEW_') ? ` (${banner.displayId || banner.id})` : ''}`}
                                    >
                                        <div className="dp-banner-item-info" style={{ flex: 1, paddingRight: '8px' }}>
                                            <span className="dp-banner-label" style={{ display: 'block', marginBottom: '1px', lineHeight: 1.3, fontSize: '12px', wordBreak: 'break-all' }}>
                                                {banner.id.startsWith('NEW_') ? (banner.label || '(새 문항 작성 중)') : banner.label}
                                            </span>
                                            <span className="dp-banner-sub" style={{ display: 'block', fontSize: '11px', opacity: 0.6, wordBreak: 'break-all', lineHeight: 1.3 }}>
                                                {banner.id.startsWith('NEW_') ? '저장 대기' : (banner.displayId || banner.id)}
                                            </span>
                                        </div>
                                        {banner.raw?.type && (
                                            <div style={{
                                                fontSize: '11px',
                                                padding: '2px 6px',
                                                borderRadius: '4px',
                                                whiteSpace: 'nowrap',
                                                fontWeight: '800',
                                                textTransform: 'lowercase',
                                                ...(banner.raw.type === 'single' ? { background: '#fff7ed', color: '#c2410c', border: '1px solid #ffedd5' } :
                                                    (banner.raw.type === 'double' || banner.raw.type === 'multi') ? { background: '#eff6ff', color: '#1d4ed8', border: '1px solid #dbeafe' } :
                                                        banner.raw.type === 'scale' ? { background: '#f0fdf4', color: '#15803d', border: '1px solid #dcfce7' } :
                                                            banner.raw.type === 'rank' ? { background: '#fdf4ff', color: '#a21caf', border: '1px solid #fae8ff' } :
                                                                { background: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0' })
                                            }}>
                                                {banner.raw.type === 'double' ? 'multi' : banner.raw.type}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>

                            {/* 페이징 UI */}
                            {totalTables > 0 && (() => {
                                const totalPages = Math.max(1, Math.ceil(totalTables / pageSize));
                                return (
                                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '4px', padding: '10px 8px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', flexShrink: 0 }}>
                                        <button
                                            type="button"
                                            onClick={() => setCurrentPage(1)}
                                            disabled={currentPage <= 1}
                                            style={{
                                                width: '25px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                padding: 0, border: '1px solid #e2e8f0', borderRadius: '6px',
                                                background: currentPage <= 1 ? '#f8fafc' : '#ffffff',
                                                cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
                                                color: currentPage <= 1 ? '#cbd5e1' : '#475569',
                                                flexShrink: 0
                                            }}
                                        >
                                            <ChevronsLeft size={15} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                            disabled={currentPage <= 1}
                                            style={{
                                                width: '25px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                padding: 0, border: '1px solid #e2e8f0', borderRadius: '6px',
                                                background: currentPage <= 1 ? '#f8fafc' : '#ffffff',
                                                cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
                                                color: currentPage <= 1 ? '#cbd5e1' : '#475569',
                                                flexShrink: 0
                                            }}
                                        >
                                            <ChevronLeft size={15} />
                                        </button>
                                        <div style={{ fontSize: '12.5px', fontWeight: 400, color: '#64748b', userSelect: 'none', margin: '0 4px', whiteSpace: 'nowrap' }}>
                                            <span style={{ fontWeight: 500, color: 'var(--srt-primary-900)' }}>{currentPage.toLocaleString()}</span> / <span style={{ color: '#64748b' }}>{totalPages.toLocaleString()}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                            disabled={currentPage >= totalPages}
                                            style={{
                                                width: '25px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                padding: 0, border: '1px solid #e2e8f0', borderRadius: '6px',
                                                background: currentPage >= totalPages ? '#f8fafc' : '#ffffff',
                                                cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                                                color: currentPage >= totalPages ? '#cbd5e1' : '#475569',
                                                flexShrink: 0
                                            }}
                                        >
                                            <ChevronRight size={15} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setCurrentPage(totalPages)}
                                            disabled={currentPage >= totalPages}
                                            style={{
                                                width: '25px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                padding: 0, border: '1px solid #e2e8f0', borderRadius: '6px',
                                                background: currentPage >= totalPages ? '#f8fafc' : '#ffffff',
                                                cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                                                color: currentPage >= totalPages ? '#cbd5e1' : '#475569',
                                                flexShrink: 0
                                            }}
                                        >
                                            <ChevronsRight size={15} />
                                        </button>
                                        <div style={{ width: '1px', height: '14px', background: '#cbd5e1', margin: '0 3px', flexShrink: 0 }} />
                                        <PageSizeSelector value={pageSize} onSelect={handlePageSizeChange} />
                                    </div>
                                );
                            })()}
                        </div>
                    </div>

                    <div id="dp-content-scroll-area" className="dp-content custom-scrollbar" style={{ flex: 1, overflowY: 'auto', padding: '10px', backgroundColor: 'var(--ds-page-bg, #f1f5f9)' }}>
                        {filteredBanners.length === 0 && (
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: '350px' }}>
                                <Table2 size={32} color="#94a3b8" style={{ marginBottom: '16px', strokeWidth: 1.5 }} />
                                <div style={{ fontSize: '15px', fontWeight: 500, color: '#1e293b', letterSpacing: '-0.03em' }}>표시할 데이터가 없습니다.</div>
                                <div style={{ fontSize: '13px', color: '#64748b', marginTop: '6px', fontWeight: 400, letterSpacing: '-0.01em' }}>DP의뢰서를 작성해주세요.</div>
                            </div>
                        )}
                        {filteredBanners.map((banner, index) => (
                            <BannerBlock
                                key={banner.id}
                                banner={banner}
                                index={index}
                                isLast={index === filteredBanners.length - 1}
                                showN={showN}
                                showPct={showPct}
                                decimalN={decimalN}
                                decimalPct={decimalPct}
                                uiSettings={uiSettings}
                                projectNum={projectNum}
                                overviewPayload={overviewPayload}
                                userId={auth?.user?.userId}
                                styleCss={styleCss}
                                evaluateChartData={evaluateChartData}
                                selectedXInfo={selectedXInfo}
                                filterExpression={filterExpression}
                                defaultBannerId={defaultBannerId}
                                selectedModel={selectedModel}
                                globalAiSummaryOpen={globalAiSummaryOpen}
                                globalAiResult={globalAiResults[banner.id] || null}
                                globalAiRunning={globalAiRunning}
                                isTranspose={isTranspose}
                                aiSummaryCustomPrompt={aiSummaryCustomPrompt}
                                aiSummaryTargetBanners={aiSummaryTargetBanners}
                                aiSettingSummaryInfo={aiSettingSummaryInfo}
                            />
                        ))}
                    </div>
                </div>
            </div>



            {/* 데이터 필터 모달 (Popup) */}
            <Popup
                anchor={filterAnchorRef.current}
                show={isFilterOpen}
                anchorAlign={{ horizontal: 'left', vertical: 'bottom' }}
                popupAlign={{ horizontal: 'left', vertical: 'top' }}
                popupClass="custom-filter-popup"
                style={{ width: '320px', marginTop: '4px', zIndex: 1000 }}
            >
                <div ref={filterPopupRef} style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: '6px', display: 'flex', flexDirection: 'column', maxHeight: '420px', overflow: 'hidden', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)' }}>
                    {/* 검색창 영역 */}
                    <div style={{ padding: '8px 8px 4px 8px', position: 'relative', borderBottom: '1px solid #e2e8f0' }} onClick={(e) => e.stopPropagation()}>
                        <input
                            type="text"
                            placeholder="필터 검색"
                            value={filterSearchQuery}
                            onChange={(e) => setFilterSearchQuery(e.target.value)}
                            style={{
                                width: '100%',
                                padding: '6px 10px 6px 30px',
                                fontSize: '12px',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                outline: 'none',
                                boxSizing: 'border-box',
                                height: '32px'
                            }}
                        />
                        <Search size={14} style={{ position: 'absolute', left: '18px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                        {filterSearchQuery && (
                            <X
                                size={14}
                                style={{ position: 'absolute', right: '18px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', cursor: 'pointer' }}
                                onClick={() => setFilterSearchQuery('')}
                            />
                        )}
                    </div>

                    <div className="custom-scrollbar" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>


                        {/* 문항 그룹 및 자식 필터 */}
                        <div style={{ padding: '2px 0' }}>
                            {filteredGroupedFilters.length === 0 ? (
                                <div style={{ padding: '16px', fontSize: '12px', color: '#94a3b8', textAlign: 'center' }}>
                                    {computedFilterOptions.length === 0 ? '등록된 파생 문항이 없습니다.' : '검색 결과가 없습니다.'}
                                </div>
                            ) : (
                                filteredGroupedFilters.map((group, index) => {
                                    const allChildIds = group.options.map(o => o.id);
                                    const checkedChildIds = allChildIds.filter(id => draftComputedFilterIds.includes(id));
                                    const isParentChecked = allChildIds.length > 0 && checkedChildIds.length === allChildIds.length;
                                    const isParentIndeterminate = checkedChildIds.length > 0 && checkedChildIds.length < allChildIds.length;

                                    return (
                                        <div key={group.variableId} style={{ display: 'flex', flexDirection: 'column', borderBottom: index === filteredGroupedFilters.length - 1 ? 'none' : '1px solid #cbd5e1', paddingBottom: '6px' }}>
                                            {/* Parent Node */}
                                            <div
                                                onClick={() => toggleParentFilter(group)}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '8px',
                                                    padding: '6px 14px',
                                                    cursor: 'pointer',
                                                    userSelect: 'none'
                                                }}
                                            >
                                                <div style={{
                                                    width: '13px',
                                                    height: '13px',
                                                    border: (isParentChecked || isParentIndeterminate) ? '1.5px solid var(--srt-primary-500)' : '1px solid #cbd5e1',
                                                    borderRadius: '3px',
                                                    background: '#fff',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    flexShrink: 0
                                                }}>
                                                    {isParentChecked && <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="var(--srt-primary-500)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: '0.5px' }}><polyline points="20 6 9 17 4 12"></polyline></svg>}
                                                    {isParentIndeterminate && <div style={{ width: '7px', height: '2px', background: 'var(--srt-primary-500)' }} />}
                                                </div>
                                                <span style={{ fontSize: '12px', fontWeight: '700', color: '#1e293b' }}>
                                                    {group.variableLabel}
                                                </span>
                                            </div>

                                            {/* Child Nodes */}
                                            <div style={{ paddingLeft: '28px', display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                                                {group.options.map(opt => {
                                                    const isChildChecked = draftComputedFilterIds.includes(opt.id);

                                                    return (
                                                        <div
                                                            key={opt.id}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                toggleFilter(opt.id);
                                                            }}
                                                            style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                gap: '8px',
                                                                padding: '4px 8px',
                                                                cursor: 'pointer',
                                                                borderRadius: '4px',
                                                                userSelect: 'none'
                                                            }}
                                                        >
                                                            <div style={{
                                                                width: '13px',
                                                                height: '13px',
                                                                border: isChildChecked ? '1.5px solid var(--srt-primary-500)' : '1px solid #cbd5e1',
                                                                borderRadius: '3px',
                                                                background: '#fff',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                flexShrink: 0
                                                            }}>
                                                                {isChildChecked && <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="var(--srt-primary-500)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: '0.5px' }}><polyline points="20 6 9 17 4 12"></polyline></svg>}
                                                            </div>
                                                            <span style={{ fontSize: '12px', color: '#475569', fontWeight: 500 }}>
                                                                {opt.label}
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </Popup>

            {/* 현재 결과 저장 모달 */}
            {isSnapshotModalOpen && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ background: '#fff', borderRadius: '8px', padding: '24px', width: '400px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
                        <h3 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>현재 결과 저장</h3>
                        <div style={{ marginBottom: '16px' }}>
                            <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', fontWeight: 600, color: '#475569' }}>저장본 이름</label>
                            <input
                                type="text"
                                value={snapshotLabel}
                                onChange={e => setSnapshotLabel(e.target.value)}
                                placeholder="저장본 이름을 입력하세요"
                                style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '13px' }}
                            />
                        </div>
                        <div style={{ marginBottom: '24px' }}>
                            <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', fontWeight: 600, color: '#475569' }}>메모</label>
                            <textarea
                                value={snapshotMemo}
                                onChange={e => setSnapshotMemo(e.target.value)}
                                placeholder="메모를 입력하세요 (선택)"
                                style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '13px', height: '80px', resize: 'none' }}
                            />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                            <button
                                onClick={() => setIsSnapshotModalOpen(false)}
                                style={{ padding: '8px 16px', background: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}
                            >
                                취소
                            </button>
                            <button
                                onClick={async () => {
                                    if (!snapshotLabel.trim()) {
                                        modal.showAlert('알림', '저장본 이름을 입력해주세요.');
                                        return;
                                    }

                                    const pageId = sessionStorage.getItem('pageId');
                                    const user = auth?.user?.userId;
                                    if (!pageId || !user) return;

                                    try {
                                        loadingSpinner.show();
                                        const sigPolicy = buildSigPolicy(sigType, sigExcludeUnderN, sigExcludeEtc, sigLevel, sigDiffMin, sigDiffMax, sigExcludeColumnUnderN, sigUpColor, sigShowArrow);

                                        const requestData = {
                                            pageid: pageId,
                                            user: user,
                                            use_recoded: true,
                                            banner_mode: selectedXInfo === '__none__' ? 'stub' : 'override',
                                            hide_zero_base_columns: hideZeroBaseColumns,
                                            zero_base_columns: hideZeroBaseColumns,
                                            zero_banners: hideZeroBaseColumns,
                                            zero_stubs: uiSettings?.hide_zero_stubs ?? false,
                                            start: 0,
                                            limit: 0,
                                            search: bannerSearch,
                                            filter_expression: filterExpression,
                                            include_stats: sigType === 't-test' ? ["t-test"] : (sigType === 'z-test' ? ["z-test"] : []),
                                            display_policy: {
                                                show_n: showN,
                                                show_percent: showPct,
                                                percent_symbol: uiSettings?.percent_symbol ?? showPct,
                                                percent_as_column: uiSettings?.percent_as_column ?? false,
                                                stub_group_layout: uiSettings?.stub_group_layout ?? 'merge',
                                                hide_zero_base_columns: hideZeroBaseColumns,
                                                hide_zero_stubs: uiSettings?.hide_zero_stubs ?? false,
                                                hide_zero_banners: uiSettings?.hide_zero_banners ?? false,
                                                n_digits: Number(decimalN === '' ? 0 : decimalN),
                                                percent_digits: Number(decimalPct === '' ? 1 : decimalPct),
                                                mean_digits: uiSettings?.mean_digits ?? 2,
                                                std_digits: uiSettings?.std_digits ?? 2,
                                                median_digits: uiSettings?.median_digits ?? 2,
                                                min_digits: uiSettings?.min_digits ?? 0,
                                                max_digits: uiSettings?.max_digits ?? 0,
                                                var_digits: uiSettings?.var_digits ?? 2,
                                                zero_display: uiSettings?.zero_display || "0",
                                                empty_display: uiSettings?.empty_display || "blank",
                                                base_prefix: uiSettings?.base_prefix ?? "(",
                                                base_postfix: uiSettings?.base_postfix ?? ")",
                                                ...sigPolicy
                                            },
                                            label: snapshotLabel,
                                            memo: snapshotMemo,
                                            reuse_existing: true,
                                            _config: {
                                                headers: {
                                                    significance: "true"
                                                },
                                                params: {
                                                    significance: true
                                                }
                                            }
                                        };

                                        if (selectedXInfo !== '__none__') {
                                            requestData.banner = [selectedXInfo];
                                        }

                                        const result = await createSnapshot.mutateAsync(requestData);

                                        if (String(result?.success) === "777") {
                                            setIsSnapshotModalOpen(false);
                                            setToast({
                                                show: true,
                                                message: (
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                        <span>{result.resultjson?.reused ? '기존 저장본을 재사용합니다.' : '보관함에 저장되었습니다.'}</span>
                                                        <button
                                                            onClick={() => {
                                                                const url = new URL(window.location);
                                                                url.searchParams.set('tab', 'TableSnapshotTab');
                                                                window.location.href = url.toString();
                                                            }}
                                                            style={{ padding: '4px 8px', background: 'var(--srt-primary-500)', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: 600 }}
                                                        >
                                                            보관함에서 보기
                                                        </button>
                                                    </div>
                                                )
                                            });
                                        } else {
                                            modal.showAlert('오류', '저장에 실패했습니다.');
                                        }
                                    } catch (error) {
                                        console.error('Snapshot Create Error:', error);
                                        modal.showAlert('오류', '저장 중 문제가 발생했습니다.');
                                    } finally {
                                        loadingSpinner.hide();
                                    }
                                }}
                                style={{ padding: '8px 16px', background: '#3b5bdb', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}
                            >
                                저장
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isExcelModalOpen && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0, 0, 0, 0.4)', zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ background: '#fff', borderRadius: '16px', padding: '32px', width: '450px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)', border: '1px solid #f1f5f9' }}>
                        <h3 style={{ margin: '0 0 12px 0', fontSize: '18px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <Download size={22} color="var(--srt-primary-600)" strokeWidth={2.5} />
                            <span style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>엑셀 다운로드</span>
                            <span style={{
                                marginLeft: 'auto',
                                fontSize: '12px',
                                fontWeight: 600,
                                color: 'var(--srt-primary-700, #1d4ed8)',
                                background: 'var(--srt-primary-50, #eff6ff)',
                                border: '1px solid var(--srt-primary-200, #bfdbfe)',
                                borderRadius: '999px',
                                padding: '3px 10px'
                            }}>
                                {excelSheetMode === 'per_question' ? '모든 문항 시트별' : '모든 문항 한시트'}
                            </span>
                        </h3>
                        <p style={{ margin: '0 0 20px 0', fontSize: '14.5px', color: '#475569', fontWeight: 500, lineHeight: '1.5' }}>
                            교차분석표를 엑셀 파일로 다운로드 하시겠습니까?
                        </p>
                        <div style={{ marginBottom: '28px', padding: '16px 20px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '32px' }}>
                                <div
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', userSelect: 'none'
                                    }}
                                    onClick={() => setExcelShowPct(!excelShowPct)}
                                >
                                    <div style={{
                                        width: '20px', height: '20px', borderRadius: '5px',
                                        background: excelShowPct ? 'var(--srt-primary-600)' : '#fff',
                                        border: `1.5px solid ${excelShowPct ? 'var(--srt-primary-600)' : '#cbd5e1'}`,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0,
                                        transition: 'all 0.15s'
                                    }}>
                                        {excelShowPct && (
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                                                <polyline points="20 6 9 17 4 12"></polyline>
                                            </svg>
                                        )}
                                    </div>
                                    <span style={{ fontSize: '14px', fontWeight: 600, color: '#334155' }}>% 표출 여부</span>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ fontSize: '14px', fontWeight: 600, color: '#334155' }}>% 소수점</span>
                                    <div style={{
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        width: '42px', height: '22px', border: '1.5px solid #cbd5e1', borderRadius: '12px',
                                        background: '#ffffff'
                                    }}>
                                        <input
                                            type="text"
                                            value={excelDecimalPct}
                                            onChange={(e) => {
                                                let val = e.target.value.replace(/[^0-9]/g, '');
                                                if (val !== '') {
                                                    let num = parseInt(val);
                                                    if (num > 13) num = 13;
                                                    setExcelDecimalPct(num);
                                                } else {
                                                    setExcelDecimalPct('');
                                                }
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'ArrowUp') {
                                                    e.preventDefault();
                                                    setExcelDecimalPct(prev => Math.min(13, (prev === '' ? 1 : prev) + 1));
                                                } else if (e.key === 'ArrowDown') {
                                                    e.preventDefault();
                                                    setExcelDecimalPct(prev => Math.max(0, (prev === '' ? 1 : prev) - 1));
                                                }
                                            }}
                                            onBlur={() => {
                                                if (excelDecimalPct === '') setExcelDecimalPct(1);
                                            }}
                                            style={{
                                                width: '100%', height: '100%', border: 'none', background: 'transparent',
                                                textAlign: 'center', fontSize: '13px', fontWeight: 800, color: 'var(--srt-primary-900)',
                                                outline: 'none', padding: 0
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', userSelect: 'none'
                                }}
                                onClick={() => setExcelShowBaseParenthesis(!excelShowBaseParenthesis)}
                            >
                                <div style={{
                                    width: '20px', height: '20px', borderRadius: '5px',
                                    background: excelShowBaseParenthesis ? 'var(--srt-primary-600)' : '#fff',
                                    border: `1.5px solid ${excelShowBaseParenthesis ? 'var(--srt-primary-600)' : '#cbd5e1'}`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    flexShrink: 0,
                                    transition: 'all 0.15s'
                                }}>
                                    {excelShowBaseParenthesis && (
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                                            <polyline points="20 6 9 17 4 12"></polyline>
                                        </svg>
                                    )}
                                </div>
                                <span style={{ fontSize: '14px', fontWeight: 600, color: '#334155' }}>Base 기본 (괄호)</span>
                            </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                            <button
                                onClick={() => setIsExcelModalOpen(false)}
                                onMouseOver={(e) => e.target.style.background = '#e2e8f0'}
                                onMouseOut={(e) => e.target.style.background = '#f1f5f9'}
                                style={{ padding: '10px 20px', background: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600, transition: 'background 0.2s' }}
                            >
                                취소
                            </button>
                            <button
                                onClick={async () => {
                                    setIsExcelModalOpen(false);
                                    await handleExcelExport();
                                }}
                                onMouseOver={(e) => e.target.style.background = 'var(--srt-primary-600)'}
                                onMouseOut={(e) => e.target.style.background = 'var(--srt-primary-500)'}
                                style={{ padding: '10px 24px', background: 'var(--srt-primary-500)', color: '#ffffff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600, transition: 'background 0.2s' }}
                            >
                                다운로드
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isHwpxModalOpen && (
                <div
                    onClick={() => setIsHwpxModalOpen(false)}
                    style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.42)', zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#ffffff',
                            borderRadius: '16px',
                            padding: '26px 28px 24px 28px',
                            width: '510px',
                            maxWidth: '94vw',
                            boxShadow: '0 20px 35px -8px rgba(15, 23, 42, 0.18), 0 8px 16px -6px rgba(15, 23, 42, 0.08)',
                            border: '1px solid #e2e8f0',
                            position: 'relative',
                            boxSizing: 'border-box'
                        }}
                    >
                        <button
                            type="button"
                            onClick={() => setIsHwpxModalOpen(false)}
                            aria-label="닫기"
                            style={{
                                position: 'absolute',
                                top: '20px',
                                right: '20px',
                                width: '28px',
                                height: '28px',
                                borderRadius: '6px',
                                border: 'none',
                                background: 'transparent',
                                color: '#64748b',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer'
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.color = '#0f172a'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#64748b'; }}
                        >
                            <X size={18} strokeWidth={2.2} />
                        </button>

                        <h3 style={{ margin: '0 0 8px 0', fontSize: '19.5px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '9px', paddingRight: '28px' }}>
                            <FileText size={22} color="var(--srt-primary-600)" strokeWidth={2.3} style={{ flexShrink: 0 }} />
                            <span style={{ fontSize: '19.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>한글(HWPX) 종합보고서 다운로드</span>
                        </h3>
                        <p style={{ margin: '0 0 22px 0', fontSize: '13px', color: '#64748b', fontWeight: 400, lineHeight: 1.5 }}>
                            모든 문항의 교차표, 시각화 차트, AI 요약을 한글(HWPX) 표준 문서로 일괄 추출합니다.
                        </p>

                        {/* 용지 방향 선택 */}
                        <div style={{ marginBottom: '18px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '9px', fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                                <LayoutGrid size={14} color="#64748b" />
                                <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>용지 방향 선택</span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                {[
                                    {
                                        value: 'landscape',
                                        title: '가로형 (Landscape)',
                                        badge: '권장',
                                        desc: '교차표 열이 많을 때 잘림 없이 넓게 보기에 최적화'
                                    },
                                    {
                                        value: 'portrait',
                                        title: '세로형 (Portrait)',
                                        badge: null,
                                        desc: '문서 인쇄 및 일반적인 수직 보고서 서식'
                                    }
                                ].map((opt) => {
                                    const isSelected = hwpxOrientation === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setHwpxOrientation(opt.value)}
                                            style={{
                                                padding: '13px 14px',
                                                borderRadius: '10px',
                                                border: isSelected ? '1.5px solid var(--srt-primary-500)' : '1px solid #e2e8f0',
                                                background: isSelected ? 'color-mix(in srgb, var(--srt-primary-50, #eff6ff) 55%, #ffffff)' : '#ffffff',
                                                textAlign: 'left',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '6px',
                                                transition: 'all 0.15s ease',
                                                boxSizing: 'border-box'
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', width: '100%' }}>
                                                <span style={{ fontSize: '13.5px', fontWeight: 700, color: isSelected ? 'var(--srt-primary-800, #0f172a)' : '#1e293b' }}>
                                                    {opt.title}
                                                </span>
                                                {opt.badge && (
                                                    <span style={{
                                                        fontSize: '11px',
                                                        fontWeight: 600,
                                                        color: 'var(--srt-primary-700, #1d4ed8)',
                                                        background: 'var(--srt-primary-100, #dbeafe)',
                                                        padding: '2px 7px',
                                                        borderRadius: '5px',
                                                        flexShrink: 0
                                                    }}>
                                                        {opt.badge}
                                                    </span>
                                                )}
                                            </div>
                                            <span style={{ fontSize: '12px', fontWeight: 400, color: '#64748b', lineHeight: 1.45 }}>
                                                {opt.desc}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* 포함 항목 선택 */}
                        <div style={{ marginBottom: '24px' }}>
                            <div style={{ marginBottom: '9px', fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                                포함 항목 선택
                            </div>
                            <div style={{
                                padding: '14px 16px',
                                background: '#f8fafc',
                                borderRadius: '10px',
                                border: '1px solid #e2e8f0',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '11px'
                            }}>
                                {/* 1. 교차표 (필수 고정) */}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', userSelect: 'none', cursor: 'default' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                                        <div style={{
                                            width: '18px', height: '18px', borderRadius: '4px',
                                            background: 'var(--srt-primary-600)',
                                            border: '1.5px solid var(--srt-primary-600)',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <Check size={12} color="#ffffff" strokeWidth={3.2} />
                                        </div>
                                        <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#1e293b' }}>교차표</span>
                                    </div>
                                    <span style={{
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        color: 'var(--srt-primary-700, #1d4ed8)',
                                        background: 'var(--srt-primary-50, #eff6ff)',
                                        border: '1px solid var(--srt-primary-200, #bfdbfe)',
                                        padding: '2px 8px',
                                        borderRadius: '999px',
                                        lineHeight: 1.35
                                    }}>
                                        필수
                                    </span>
                                </div>

                                {/* 2. 차트 */}
                                <div
                                    onClick={() => setHwpxIncludeChart(prev => !prev)}
                                    style={{ display: 'flex', alignItems: 'center', gap: '9px', cursor: 'pointer', userSelect: 'none' }}
                                >
                                    <div style={{
                                        width: '18px', height: '18px', borderRadius: '4px',
                                        background: hwpxIncludeChart ? 'var(--srt-primary-600)' : '#ffffff',
                                        border: `1.5px solid ${hwpxIncludeChart ? 'var(--srt-primary-600)' : '#cbd5e1'}`,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0,
                                        transition: 'all 0.15s ease'
                                    }}>
                                        {hwpxIncludeChart && <Check size={12} color="#ffffff" strokeWidth={3.2} />}
                                    </div>
                                    <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#1e293b' }}>차트</span>
                                </div>

                                {/* 3. AI요약분석 */}
                                <div
                                    onClick={() => setHwpxIncludeAiSummary(prev => !prev)}
                                    style={{ display: 'flex', alignItems: 'center', gap: '9px', cursor: 'pointer', userSelect: 'none' }}
                                >
                                    <div style={{
                                        width: '18px', height: '18px', borderRadius: '4px',
                                        background: hwpxIncludeAiSummary ? 'var(--srt-primary-600)' : '#ffffff',
                                        border: `1.5px solid ${hwpxIncludeAiSummary ? 'var(--srt-primary-600)' : '#cbd5e1'}`,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0,
                                        transition: 'all 0.15s ease'
                                    }}>
                                        {hwpxIncludeAiSummary && <Check size={12} color="#ffffff" strokeWidth={3.2} />}
                                    </div>
                                    <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#1e293b' }}>AI요약분석</span>
                                </div>
                            </div>
                        </div>

                        {/* 하단 버튼 */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                            <button
                                type="button"
                                onClick={() => setIsHwpxModalOpen(false)}
                                onMouseOver={(e) => { e.currentTarget.style.background = '#f8fafc'; }}
                                onMouseOut={(e) => { e.currentTarget.style.background = '#ffffff'; }}
                                style={{
                                    height: '38px',
                                    padding: '0 18px',
                                    background: '#ffffff',
                                    color: '#475569',
                                    border: '1px solid #cbd5e1',
                                    borderRadius: '8px',
                                    cursor: 'pointer',
                                    fontSize: '13.5px',
                                    fontWeight: 600,
                                    transition: 'background 0.15s ease'
                                }}
                            >
                                취소
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    setIsHwpxModalOpen(false);
                                    await handleHwpxExport();
                                }}
                                onMouseOver={(e) => { e.currentTarget.style.background = 'var(--srt-primary-700, var(--srt-primary-600))'; }}
                                onMouseOut={(e) => { e.currentTarget.style.background = 'var(--srt-primary-600)'; }}
                                style={{
                                    height: '38px',
                                    padding: '0 20px',
                                    background: 'var(--srt-primary-600)',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: '8px',
                                    cursor: 'pointer',
                                    fontSize: '13.5px',
                                    fontWeight: 600,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '7px',
                                    transition: 'background 0.15s ease'
                                }}
                            >
                                <FileText size={15} strokeWidth={2.2} />
                                <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#ffffff' }}>다운로드</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* AI 요약 분석 지침 및 대상 배너 설정 모달 (독립 상태 메모이즈드 컴포넌트) */}
            <AiSummaryPromptModal
                isOpen={isAiPromptModalOpen}
                onClose={closeAiPromptModal}
                availableBannerGroups={availableBannerGroups}
                initialPrompt={aiSummaryCustomPrompt}
                initialSelection={aiModalInitialSelection}
                onSaveOnly={handleAiModalSaveOnly}
                onSaveAndRunBatch={handleAiModalSaveAndRunBatch}
                onValidationAlert={handleAiModalValidationAlert}
            />

            <Toast
                show={toast.show}
                message={toast.message}
                onClose={() => setToast({ ...toast, show: false })}
                duration={4000}
            />
        </>
    );
});

export default CrossAnalysisPage;
