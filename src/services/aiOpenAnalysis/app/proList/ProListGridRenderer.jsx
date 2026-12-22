import React, { useRef, useMemo, useCallback, useEffect, useLayoutEffect, useState } from "react";
import { Button } from "@progress/kendo-react-buttons";
import { GridColumn as Column } from "@progress/kendo-react-grid";
import KendoGrid from "@/components/kendo/KendoGrid.jsx";
import ExcelColumnMenu from '@/components/common/grid/ExcelColumnMenu';
import ProListPopup from "@/services/aiOpenAnalysis/app/proList/ProListPopup";
import ProRegisterPopup from "@/services/aiOpenAnalysis/app/proList/ProRegisterPopup";
import { ProRegisterApi } from "@/services/proRegister/ProRegisterApi.js";
import ProListBatchMergePopup from "./ProListBatchMergePopup";
import ProListBatchQuestionEditPopup from "./ProListBatchQuestionEditPopup";
import HanqOptionModal from "./HanqOptionModal";
import HanqProgressModal from "./HanqProgressModal";
import GridHeaderBtnPrimary from "@/components/style/button/GridHeaderBtnPrimary.jsx";
import GridHeaderBtnTxt from "@/components/style/button/GridHeaderBtnTxt.jsx";
import AiDataHeader from "@/services/aiOpenAnalysis/components/AiDataHeader.jsx";
import { PERM, hasPerm, addSortProxies, GROUP_MIN_PERM, FIELD_MIN_PERM } from "./ProListUtils";
import GridDataCount from "@/components/common/grid/GridDataCount";
import "./ProList.css";
import { process } from "@progress/kendo-data-query";
import { ChevronDown, ChevronRight, Link, Unlink, Layers, Search, X, Trash2, Plus, Minus, Edit3, Users, List, CheckCircle2, Check, Copy, AlertTriangle, Settings, Zap } from 'lucide-react';

const DropdownMenu = ({ label, items, isPrimary }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    useEffect(() => {
        const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);
    return (
        <div ref={ref} style={{ position: 'relative' }}>
            <button
                type="button"
                onClick={() => setOpen(!open)}
                className={`cmn-btn ai-data-header-btn ${isPrimary ? 'cmn-btn-primary ai-data-header-btn-primary' : 'cmn-btn-secondary ai-data-header-btn-secondary'}`}
                style={{
                    height: '32px',
                    fontSize: '13px',
                    padding: '0 12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                }}
            >
                {label} <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
            </button>
            {open && (
                <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    right: 0,
                    background: '#fff',
                    border: '1px solid #f1f5f9',
                    borderRadius: '8px',
                    boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -2px rgba(0,0,0,0.05)',
                    minWidth: '160px',
                    zIndex: 100,
                    padding: '6px'
                }}>
                    {items.map((it, i) => it.divider ? (
                        <div key={i} style={{ height: '1px', background: '#f1f5f9', margin: '4px 0' }} />
                    ) : (
                        <div
                            key={i}
                            onClick={() => { setOpen(false); it.onClick(); }}
                            style={{
                                padding: '8px 12px',
                                fontSize: '13px',
                                cursor: 'pointer',
                                color: '#475569',
                                transition: 'all 0.2s ease',
                                textAlign: 'left',
                                fontWeight: '400',
                                borderRadius: '4px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '6px',
                                whiteSpace: 'nowrap'
                            }}
                            onMouseOver={e => {
                                e.currentTarget.style.background = '#fff7ed';
                                e.currentTarget.style.color = '#ea580c';
                            }}
                            onMouseOut={e => {
                                e.currentTarget.style.background = 'transparent';
                                e.currentTarget.style.color = '#475569';
                            }}
                        >
                            <span>{it.text}</span>
                            {it.tooltip && (
                                <span
                                    className="info-icon"
                                    style={{ width: '14px', height: '14px', marginLeft: '4px', flexShrink: 0 }}
                                    onClick={(e) => e.stopPropagation()}
                                    data-tooltip={it.tooltip}
                                />
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

const HeaderBtnGroup = ({ buttons, disabled }) => (
    <div onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()} style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
        {buttons.map((b, i) => (
            <Button
                key={i}
                className={b.className ?? 'btnS'}
                onClick={(e) => {
                    e.stopPropagation();
                    if (!disabled && b.onClick) b.onClick(e);
                }}
                onMouseDown={(e) => e.stopPropagation()}
                style={{
                    opacity: disabled ? 0.5 : 1,
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    pointerEvents: disabled ? 'none' : 'auto'
                }}
            >
                {b.text}
            </Button>
        ))}
    </div>
);

const HeaderLabeledBtnGroup = ({ label, buttons, disabled }) => (
    <div
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginBottom: '5px' }}
    >
        <span style={{ fontWeight: 500, fontSize: '12px' }}>{label}</span>
        <HeaderBtnGroup buttons={buttons} disabled={disabled} />
    </div>
);

const WrapCellComponent = (cellProps) => {
    const ctx = React.useContext(ProListGridContext);
    const isQuestionFin = cellProps.field === 'question_fin';
    const row = cellProps.dataItem;

    if (isQuestionFin && row) {
        if (row.__isGroupMaster) {
            const isExpanded = row.__isExpanded;
            const groupKey = row.__groupKey;
            const count = row.__groupCount;
            return (
                <td className="cell-wrap" style={{ padding: '0 10px', verticalAlign: 'middle' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', overflow: 'hidden' }}>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                ctx?.toggleGroupExpand?.(groupKey);
                            }}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                padding: '3px 10px 3px 8px',
                                borderRadius: '14px',
                                border: isExpanded ? '1px solid #ea580c' : '1px solid #fdba74',
                                backgroundColor: isExpanded ? '#ea580c' : '#fff7ed',
                                color: isExpanded ? '#ffffff' : '#c2410c',
                                fontSize: '11px',
                                fontWeight: '700',
                                cursor: 'pointer',
                                flexShrink: 0,
                                boxShadow: isExpanded ? '0 2px 5px rgba(234, 88, 12, 0.25)' : '0 1px 2px rgba(249, 115, 22, 0.08)',
                                transition: 'all 0.18s cubic-bezier(0.4, 0, 0.2, 1)',
                                userSelect: 'none'
                            }}
                            title={isExpanded ? "그룹 접기" : "그룹 펼치기"}
                            onMouseEnter={(e) => {
                                if (!isExpanded) {
                                    e.currentTarget.style.backgroundColor = '#ffedd5';
                                    e.currentTarget.style.borderColor = '#f97316';
                                }
                            }}
                            onMouseLeave={(e) => {
                                if (!isExpanded) {
                                    e.currentTarget.style.backgroundColor = '#fff7ed';
                                    e.currentTarget.style.borderColor = '#fdba74';
                                }
                            }}
                        >
                            <span style={{
                                display: 'inline-flex',
                                transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                                transition: 'transform 0.2s ease',
                                flexShrink: 0
                            }}>
                                <ChevronRight size={13} strokeWidth={2.5} />
                            </span>
                            <span>묶음 {count}</span>
                        </button>

                        <span
                            title={row.question_fin}
                            style={{
                                flex: 1,
                                minWidth: 0,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                fontWeight: '400',
                                color: '#0f172a',
                                fontSize: '12px',
                                textAlign: 'left',
                                cursor: 'default'
                            }}
                        >
                            {row.question_fin}
                        </span>
                    </div>
                </td>
            );
        }

        if (row.__isGroupChild) {
            return (
                <td className="cell-wrap" style={{ padding: '0 10px', verticalAlign: 'middle' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', overflow: 'hidden' }}>
                        <span style={{
                            color: '#ea580c',
                            fontWeight: '800',
                            fontSize: '13px',
                            flexShrink: 0,
                            userSelect: 'none',
                            marginLeft: '12px'
                        }}>
                            └
                        </span>
                        <span
                            title={row.question_fin}
                            style={{
                                flex: 1,
                                minWidth: 0,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                fontWeight: '400',
                                color: '#334155',
                                fontSize: '12px',
                                textAlign: 'left',
                                cursor: 'default'
                            }}
                        >
                            {row.question_fin}
                        </span>
                    </div>
                </td>
            );
        }

        return (
            <td className="cell-wrap" style={{ padding: '0 10px', verticalAlign: 'middle' }}>
                <div style={{ display: 'flex', alignItems: 'center', width: '100%', overflow: 'hidden' }}>
                    <span
                        title={row.question_fin}
                        style={{
                            flex: 1,
                            minWidth: 0,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            fontWeight: '400',
                            color: '#0f172a',
                            fontSize: '12px',
                            textAlign: 'left',
                            cursor: 'default'
                        }}
                    >
                        {row.question_fin}
                    </span>
                </div>
            </td>
        );
    }

    const val = cellProps.dataItem?.[cellProps.field];
    return (
        <td className="cell-wrap" title={val} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {val}
        </td>
    );
};

const StatusTextCell = (cellProps) => {
    const ctx = React.useContext(ProListGridContext);
    const row = cellProps.dataItem;
    if (!row) return <td></td>;

    if (row.__isGroupChild) {
        return <td style={{ textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>통합 기준 처리</td>;
    }
    if (ctx?.isMergeRow(row)) return <td></td>;

    const val = String(row.status_text ?? "").trim();
    if (!val) return <td></td>;

    let badgeStyle = {
        backgroundColor: '#f1f5f9',
        color: '#475569',
        border: '1px solid #cbd5e1'
    };

    if (val.includes("진행") || val.includes("분석중")) {
        badgeStyle = {
            backgroundColor: '#f0f9ff',
            color: '#0284c7',
            border: '1px solid #bae6fd'
        };
    } else if (val.includes("완료") || val.includes("성공")) {
        badgeStyle = {
            backgroundColor: '#f0fdf4',
            color: '#15803d',
            border: '1px solid #bbf7d0'
        };
    } else if (val.includes("오류") || val.includes("실패")) {
        badgeStyle = {
            backgroundColor: '#fef2f2',
            color: '#b91c1c',
            border: '1px solid #fca5a5'
        };
    }

    return (
        <td style={{ textAlign: 'center' }}>
            <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '2px 8px',
                borderRadius: '12px',
                fontSize: '11px',
                fontWeight: '600',
                ...badgeStyle
            }}>
                {val}
            </span>
        </td>
    );
};

const TokensCell = (cellProps) => {
    const ctx = React.useContext(ProListGridContext);
    const row = cellProps.dataItem;
    if (!row || row.__isGroupChild || ctx?.isMergeRow(row)) return <td></td>;

    const rawVal = row.tokens_text ?? row.tokens ?? 0;
    const num = Number(rawVal) || 0;
    const formatted = num.toLocaleString();

    return (
        <td style={{ textAlign: 'center' }}>
            {num > 0 ? `${formatted}` : '0'}
        </td>
    );
};

const StatusCntCell = (cellProps) => {
    const row = cellProps.dataItem;
    if (!row) return <td></td>;

    const rawField = cellProps.field?.replace(/^__sort__/, '') || cellProps.field;
    const val = row[rawField] ?? row[cellProps.field];
    const num = (val !== '' && val != null && !isNaN(val)) ? Number(val).toLocaleString() : (val ?? '');

    return (
        <td
            title={String(val ?? '')}
            style={{
                textAlign: 'center',
                color: '#0f172a',
                fontSize: '12px'
            }}
        >
            {num}
        </td>
    );
};

const TotalStatusCntCell = (cellProps) => {
    const row = cellProps.dataItem;
    if (!row || row.__isGroupChild) return <td></td>;

    const val = row.total_status_cnt ?? row.status_cnt;
    const num = (val !== '' && val != null && !isNaN(val)) ? Number(val).toLocaleString() : (val ?? '');

    return (
        <td
            title={String(val ?? '')}
            style={{
                textAlign: 'center',
                color: '#0f172a',
                fontSize: '12px',
                fontWeight: row.__isGroupMaster ? '700' : '400'
            }}
        >
            {num}
        </td>
    );
};

const TargetFinCell = (cellProps) => {
    const row = cellProps.dataItem;
    if (!row || row.__isGroupChild) return <td></td>;

    const dupVal = row.total_status_cnt_dup ?? row.status_cnt_duplicated ?? 0;
    const finVal = row.total_status_cnt_fin ?? row.status_cnt_fin ?? 0;

    const dupNum = (dupVal !== '' && dupVal != null && !isNaN(dupVal)) ? Number(dupVal).toLocaleString() : (dupVal ?? 0);
    const finNum = (finVal !== '' && finVal != null && !isNaN(finVal)) ? Number(finVal).toLocaleString() : (finVal ?? 0);

    const text = `${dupNum} / ${finNum}`;

    return (
        <td
            title={text}
            style={{
                textAlign: 'center',
                color: '#0f172a',
                fontSize: '12px'
            }}
        >
            {text}
        </td>
    );
};

const StatusCntHeaderCell = () => (
    <div style={{ textAlign: 'center', padding: '2px 0', lineHeight: 1.25, whiteSpace: 'nowrap' }}>
        <div style={{ fontWeight: 600, color: '#334155', fontSize: '12px' }}>응답자수</div>
        <div style={{ fontWeight: 400, color: '#94a3b8', fontSize: '10px', marginTop: '1px' }}>PID · 명</div>
    </div>
);

const TotalStatusCntHeaderCell = () => (
    <div style={{ textAlign: 'center', padding: '2px 0', lineHeight: 1.25, whiteSpace: 'nowrap' }}>
        <div style={{ fontWeight: 600, color: '#334155', fontSize: '12px' }}>총 응답자수</div>
        <div style={{ fontWeight: 400, color: '#94a3b8', fontSize: '10px', marginTop: '1px' }}>합산 · 명</div>
    </div>
);

const TargetFinHeaderCell = () => (
    <div style={{ textAlign: 'center', padding: '2px 0', lineHeight: 1.25, whiteSpace: 'nowrap' }}>
        <div style={{ fontWeight: 600, color: '#334155', fontSize: '12px' }}>분석 대상/완료 수</div>
        <div style={{ fontWeight: 400, color: '#94a3b8', fontSize: '10px', marginTop: '1px' }}>중복제거 · 건</div>
    </div>
);

const BlankWhenMergeCell = (cellProps) => {
    const ctx = React.useContext(ProListGridContext);
    const row = cellProps.dataItem;
    if (row?.__isGroupChild) {
        return <td></td>;
    }
    const rawField = cellProps.field?.replace(/^__sort__/, '') || cellProps.field;
    const val = row?.[rawField] ?? row?.[cellProps.field];
    return <td style={{ textAlign: 'center' }}>{ctx?.isMergeRow(row) ? '' : val}</td>;
};

const DefaultTextCell = (cellProps) => {
    return <td title={cellProps.dataItem?.[cellProps.field]}>{cellProps.dataItem?.[cellProps.field]}</td>;
};

const WrapCellBreakAllComponent = (cellProps) => {
    return <td className="cell-wrap" style={{ wordBreak: 'break-all' }}>{cellProps.dataItem?.[cellProps.field]}</td>;
};

const norm = (s) => String(s ?? "").trim();

export const ProListGridContext = React.createContext(null);

const UseYnCell = (cellProps) => {
    const ctx = React.useContext(ProListGridContext);
    const row = cellProps.dataItem;
    if (!row) return <td></td>;

    if (row.__isGroupChild) {
        return <td></td>;
    }

    const targetItem = row.__isGroupMaster ? (row.__masterItem || row) : row;
    const excluded = ctx.isExcluded(targetItem);
    const locked = ctx.isLocked(targetItem);
    const includeLabel = ctx.isMergeRow(targetItem) ? '머지' : '분석';
    const state = excluded ? 'exclude' : (includeLabel === '머지' ? 'merge' : 'analysis');
    const label = excluded ? '제외' : includeLabel;
    const cls = `chip chip--${state} ${locked ? 'chip--disabled' : ''}`;

    return (
        <td style={{ textAlign: 'center' }} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <Button
                className={cls}
                disabled={locked}
                onClick={() => {
                    if (locked) return;
                    if (row.__isGroupMaster && row.__groupList) {
                        ctx.toggleGroupExcluded?.(row.__groupList, !excluded);
                    } else {
                        ctx.toggleExcluded(targetItem);
                    }
                }}
            >
                <span className="chip-check" aria-hidden>✓</span>
                <span className="chip-label">{label}</span>
            </Button>
        </td>
    );
};

const UseYnHeaderCell = () => {
    const ctx = React.useContext(ProListGridContext);
    return (
        <HeaderLabeledBtnGroup
            buttons={[
                { text: '분석', className: 'btnS', onClick: ctx.actions.onHeaderUseYN },
                { text: '제외', className: 'btnS btnTxt type01', onClick: ctx.actions.onHeaderExclude },
            ]}
            disabled={ctx.dataWithProxiesLength === 0}
        />
    );
};

const ExcludeCell = (cellProps) => {
    const ctx = React.useContext(ProListGridContext);
    const row = cellProps.dataItem;
    if (!row) return <td></td>;

    if (row.__isGroupChild) {
        return <td></td>;
    }

    const targetItem = row.__isGroupMaster ? (row.__masterItem || row) : row;
    const { merge_qnum } = targetItem;
    const excluded = ctx.isExcluded(targetItem);
    return (
        <td style={{ textAlign: 'center' }} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            {!excluded && (
                <Button className="btnM" themeColor="primary" onClick={() => { if (!ctx.blockWhenDirty()) ctx.goOpenSetting(merge_qnum || row.__groupKey, ctx.isLocked(targetItem) ? '수정불가' : '수정'); }}>
                    분석보기
                </Button>
            )}
        </td>
    );
};

const EmptyHeaderCell = () => <></>;

const LockCell = (cellProps) => {
    const ctx = React.useContext(ProListGridContext);
    const { dataItem: row } = cellProps;
    if (!row) return <td></td>;

    if (row.__isGroupChild) {
        return <td></td>;
    }

    const targetItem = row.__isGroupMaster ? (row.__masterItem || row) : row;
    const locked = ctx.isLocked(targetItem);
    const excluded = ctx.isExcluded(targetItem);
    if (excluded) return <td style={{ textAlign: 'center' }}></td>;

    return (
        <td style={{ textAlign: 'center' }} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <div
                className={`lock-icon-btn ${locked ? 'locked' : ''}`}
                onClick={() => {
                    if (row.__isGroupMaster && row.__groupList) {
                        ctx.toggleGroupLock?.(row.__groupList, !locked);
                    } else {
                        ctx.toggleRowLock(targetItem);
                    }
                }}
                title={locked ? '잠금 해제' : '잠금'}
            >
                <span style={{ fontSize: 16, lineHeight: 1 }} aria-hidden="true">
                    {locked ? (
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                        </svg>
                    ) : (
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                            <path d="M7 11V7a5 5 0 0 1 9.9-1"></path>
                        </svg>
                    )}
                </span>
            </div>
        </td>
    );
};

const LockHeaderCell = () => {
    const ctx = React.useContext(ProListGridContext);
    return (
        <HeaderLabeledBtnGroup
            label="수정"
            buttons={[
                { text: 'X', className: 'btnS btnTxt type02', onClick: () => ctx.bulkSetLock(true) },
                { text: 'O', className: 'btnS btnType02', onClick: () => ctx.bulkSetLock(false) },
            ]}
            disabled={ctx.dataWithProxiesLength === 0}
        />
    );
};

const FilterSettingCell = (cellProps) => {
    const ctx = React.useContext(ProListGridContext);
    const row = cellProps.dataItem;
    if (!row || row.__isGroupChild) return <td></td>;

    const targetItem = row.__isGroupMaster ? (row.__masterItem || row) : row;
    const joinCnt = Number(targetItem?.qnum_join_cnt || 0);

    const hasFilter = joinCnt > 0;

    return (
        <td style={{ textAlign: "center", verticalAlign: "middle" }} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    ctx.setPopupMode("single");
                    ctx.setPopupRow(targetItem);
                    ctx.setPopupShow(true);
                }}
                style={{
                    backgroundColor: '#ffffff',
                    border: hasFilter ? '1px solid #f97316' : '1px solid #cbd5e1',
                    color: hasFilter ? '#ea580c' : '#475569',
                    fontSize: '11px',
                    fontWeight: hasFilter ? '600' : '400',
                    padding: '2px 8px',
                    height: '24px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    outline: 'none'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                    <span>설정</span>
                    {hasFilter && (
                        <b style={{
                            backgroundColor: '#f97316',
                            color: '#ffffff',
                            fontSize: '9px',
                            fontWeight: '700',
                            height: '14px',
                            minWidth: '14px',
                            padding: '0 4px',
                            borderRadius: '7px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            lineHeight: '1',
                            letterSpacing: '-0.5px',
                            boxSizing: 'border-box'
                        }}>
                            {joinCnt}
                        </b>
                    )}
                </div>
            </button>
        </td>
    );
};

const FilterSettingHeaderCell = () => {
    const ctx = React.useContext(ProListGridContext);
    return (
        <HeaderLabeledBtnGroup
            label={
                <React.Fragment>
                    필터문항<br />
                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span>설정</span>
                        <span
                            className="info-icon"
                            style={{ width: '13px', height: '13px', marginLeft: '3px', flexShrink: 0 }}
                            onClick={(e) => e.stopPropagation()}
                            data-tooltip={`필터문항 설정|오픈 응답 앞에 기준 문항 응답값을 [필터값]_응답 형태로 붙여 집단별로 구분합니다.\n• 다중 선택(최대 5개): 선택한 조건들이 함께 결합(교차 조합·AND 개념)`}
                        />
                    </span>
                </React.Fragment>
            }
            buttons={[{ text: '전체설정', className: 'btnS', onClick: () => { ctx.setPopupMode("all"); ctx.setPopupRow(null); ctx.setPopupShow(true); } }]}
            disabled={ctx.dataWithProxiesLength === 0}
        />
    );
};

const CustomOrangeCheckbox = ({ checked, onChange, title }) => {
    return (
        <div
            onClick={(e) => {
                e.stopPropagation();
                onChange?.(!checked);
            }}
            style={{
                width: '16px',
                height: '16px',
                borderRadius: '4px',
                border: '1.5px solid #ea580c',
                backgroundColor: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                boxSizing: 'border-box',
                userSelect: 'none'
            }}
            title={title}
        >
            {checked && (
                <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#ea580c"
                    strokeWidth="3.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
            )}
        </div>
    );
};

const CheckboxCell = (cellProps) => {
    const ctx = React.useContext(ProListGridContext);
    const row = cellProps.dataItem;
    if (!row || !ctx || !ctx.selectedRowIds) return <td style={{ textAlign: 'center' }}></td>;

    if (row.__isGroupChild) {
        return (
            <td
                style={{ textAlign: 'center', verticalAlign: 'middle', cursor: 'not-allowed' }}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
            >
                <div
                    style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '4px',
                        backgroundColor: '#f1f5f9',
                        border: '1px solid #cbd5e1',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto',
                        cursor: 'not-allowed'
                    }}
                    title="통합 하위 문항 (대표 문항으로 선택/관리됩니다)"
                >
                    <div style={{ width: '8px', height: '2px', backgroundColor: '#94a3b8', borderRadius: '1px' }} />
                </div>
            </td>
        );
    }

    if (row.__isGroupMaster) {
        const masterId = row.id ?? row.no;
        const isChecked = !!ctx.selectedRowIds.has(masterId);
        return (
            <td
                style={{ textAlign: 'center', verticalAlign: 'middle', cursor: 'pointer' }}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                    e.stopPropagation();
                    ctx.toggleRowSelect(masterId, !isChecked);
                }}
            >
                <CustomOrangeCheckbox
                    checked={isChecked}
                    onChange={(nextChecked) => ctx.toggleRowSelect(masterId, nextChecked)}
                />
            </td>
        );
    }

    const rowId = row.id ?? row.no;
    const isChecked = !!ctx.selectedRowIds.has(rowId);
    return (
        <td
            style={{ textAlign: 'center', verticalAlign: 'middle', cursor: 'pointer' }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
                e.stopPropagation();
                ctx.toggleRowSelect(rowId, !isChecked);
            }}
        >
            <CustomOrangeCheckbox
                checked={isChecked}
                onChange={(nextChecked) => ctx.toggleRowSelect(rowId, nextChecked)}
            />
        </td>
    );
};

const CheckboxHeaderCell = () => {
    const ctx = React.useContext(ProListGridContext);
    if (!ctx) return null;
    return (
        <div
            style={{ textAlign: 'center', padding: '4px 0', display: 'flex', justifyContent: 'center', alignItems: 'center', cursor: 'pointer' }}
            onClick={(e) => {
                e.stopPropagation();
                ctx.toggleAllSelect(!ctx.isAllSelected);
            }}
            onMouseDown={(e) => e.stopPropagation()}
        >
            <CustomOrangeCheckbox
                checked={!!ctx.isAllSelected}
                onChange={(nextChecked) => ctx.toggleAllSelect(nextChecked)}
                title="전체 선택 / 해제"
            />
        </div>
    );
};

const MergeDisplayCell = (cellProps) => {
    const ctx = React.useContext(ProListGridContext);
    const row = cellProps.dataItem;
    if (!row) return <td></td>;

    const norm = ctx?.norm || ((s) => String(s ?? "").trim());
    const original = norm(row?.merge_qnum ?? "");
    const cur = ctx?.getMergeVal ? ctx.getMergeVal(row) : original;
    const tdRef = React.useRef(null);
    const locked = ctx?.isLocked?.(row);
    const excluded = ctx?.isExcluded?.(row);
    const disabled = locked || excluded || !ctx?.hasEditPerm;
    const origQnum = norm(row.qnum_text || row.qnum);

    const isMasterOfGroup = row.__isGroupMaster || ctx?.dupGroups?.firstOfGroup?.has(row.id);
    const isMergedChild = row.__isGroupChild || ctx?.dupGroups?.restOfGroup?.has(row.id);

    if (isMasterOfGroup) {
        const displayQnum = cur || origQnum;
        const fullTitle = `${displayQnum} (대표)\n(클릭하여 통합 문항번호 커스텀 수정 또는 그룹 해제)`;
        return (
            <td ref={tdRef} style={{ textAlign: 'center', padding: '4px 2px', overflow: 'hidden' }} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
                <button
                    disabled={disabled}
                    onClick={(e) => {
                        e.stopPropagation();
                        if (!disabled && ctx?.openMasterEditPopover) {
                            ctx.openMasterEditPopover(row, e.currentTarget);
                        }
                    }}
                    style={{
                        backgroundColor: '#ffedd5',
                        border: '1px solid #f97316',
                        color: '#c2410c',
                        fontSize: '12px',
                        fontWeight: '600',
                        padding: '3px 8px',
                        borderRadius: '12px',
                        display: 'inline-flex',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        whiteSpace: 'nowrap',
                        gap: '3px',
                        height: '26px',
                        maxWidth: '100%',
                        boxSizing: 'border-box',
                        cursor: disabled ? 'not-allowed' : 'pointer',
                        overflow: 'hidden'
                    }}
                    title={fullTitle}
                >
                    <span style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: '85px',
                        display: 'inline-block'
                    }}>
                        {displayQnum} (대표)
                    </span>
                    <span style={{ fontSize: '10px', opacity: 0.8, flexShrink: 0 }}>✏️</span>
                </button>
            </td>
        );
    }

    if (isMergedChild) {
        const masterQnum = row.__masterItem
            ? (ctx?.getMergeVal ? ctx.getMergeVal(row.__masterItem) : (row.__masterItem.merge_qnum || row.__masterItem.qnum_text || row.__masterItem.qnum))
            : (cur || origQnum);
        const fullTitle = `↳ ${masterQnum}로 통합\n(클릭 시 통합 해제)`;
        return (
            <td ref={tdRef} style={{ textAlign: 'center', padding: '4px 2px', overflow: 'hidden' }} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
                <button
                    disabled={disabled}
                    onClick={() => { if (!disabled && ctx?.unmergeRow) ctx.unmergeRow(row); }}
                    style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #cbd5e1',
                        color: '#475569',
                        fontSize: '11px',
                        fontWeight: '500',
                        padding: '2px 6px',
                        borderRadius: '10px',
                        display: 'inline-flex',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        whiteSpace: 'nowrap',
                        gap: '2px',
                        height: '24px',
                        maxWidth: '100%',
                        boxSizing: 'border-box',
                        cursor: disabled ? 'not-allowed' : 'pointer',
                        overflow: 'hidden'
                    }}
                    title={fullTitle}
                >
                    <span style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: '85px',
                        display: 'inline-block'
                    }}>
                        ↳ {masterQnum}로 통합
                    </span>
                    <span style={{ fontSize: '9px', opacity: 0.7, flexShrink: 0 }}>✕</span>
                </button>
            </td>
        );
    }

    const baselineVal = norm(ctx?.mergeSavedBaseline?.get(row.id) ?? row?.merge_qnum ?? origQnum);
    const isDirty = norm(cur) !== baselineVal;

    return (
        <td
            ref={tdRef}
            style={{ textAlign: 'center', padding: '4px 6px', overflow: 'hidden' }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
        >
            <input
                type="text"
                disabled={disabled}
                value={cur !== undefined ? cur : (origQnum ?? "")}
                onChange={(e) => {
                    if (!disabled && ctx?.setMergeVal) {
                        ctx.setMergeVal(row, e.target.value);
                    }
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        e.target.blur();
                    }
                }}
                style={{
                    width: '100%',
                    height: '26px',
                    fontSize: '12px',
                    fontWeight: isDirty ? '600' : '400',
                    textAlign: 'center',
                    color: isDirty ? '#ea580c' : '#334155',
                    backgroundColor: disabled ? '#f1f5f9' : '#ffffff',
                    border: isDirty ? '1px solid #f97316' : '1px solid #cbd5e1',
                    borderRadius: '4px',
                    outline: 'none',
                    boxSizing: 'border-box',
                    padding: '0 6px',
                    cursor: disabled ? 'not-allowed' : 'text',
                    transition: 'all 0.15s ease'
                }}
                onFocus={(e) => {
                    if (!disabled) {
                        e.target.style.borderColor = '#ea580c';
                        e.target.style.boxShadow = '0 0 0 2px rgba(234, 88, 12, 0.15)';
                    }
                }}
                onBlur={(e) => {
                    if (!disabled) {
                        e.target.style.borderColor = isDirty ? '#f97316' : '#cbd5e1';
                        e.target.style.boxShadow = 'none';
                    }
                }}
                title={`통합 문항번호 입력/수정 (저장하려면 상단 [문항통합저장] 클릭)`}
            />
        </td>
    );
};

const MergeHeaderCell = () => {
    const ctx = React.useContext(ProListGridContext);
    const changed = ctx?.getMergeChanges ? ctx.getMergeChanges() : {};
    const count = Object.keys(changed).length;
    const hasChanges = count > 0;

    return (
        <div style={{ textAlign: 'center', padding: '2px 0' }} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <style>{`
                @keyframes subtleBorderPulse {
                    0%, 100% {
                        box-shadow: 0 0 0 0 rgba(249, 115, 22, 0.2);
                        border-color: #f97316;
                    }
                    50% {
                        box-shadow: 0 0 6px 2px rgba(249, 115, 22, 0.35);
                        border-color: #ea580c;
                    }
                }
            `}</style>
            <Button
                className="btnS"
                disabled={!ctx?.hasEditPerm}
                style={{
                    backgroundColor: "#ffffff",
                    borderColor: hasChanges ? "#f97316" : "#cbd5e1",
                    color: hasChanges ? "#ea580c" : "#475569",
                    fontWeight: hasChanges ? "600" : "500",
                    fontSize: "11px",
                    padding: "2px 6px",
                    height: "26px",
                    borderRadius: "4px",
                    animation: hasChanges ? "subtleBorderPulse 2s infinite ease-in-out" : "none",
                    transition: "all 0.2s ease"
                }}
                onClick={() => {
                    if (ctx?.sendMergeAll) ctx.sendMergeAll();
                    else if (ctx?.sendMergeAllRef?.current) ctx.sendMergeAllRef.current();
                }}
                title={hasChanges ? "클릭 시 변경된 문항통합 설정을 저장합니다." : "변경된 설정이 없습니다."}
            >
                {hasChanges ? `문항통합저장 (${count})` : "문항통합저장"}
            </Button>
        </div>
    );
};

const ProListGridRenderer = (props) => {
    const [showRegisterPopup, setShowRegisterPopup] = useState(false);
    const [batchMergePopupShow, setBatchMergePopupShow] = useState(false);
    const [batchMergeRows, setBatchMergeRows] = useState([]);
    const [batchEditQuestionPopupShow, setBatchEditQuestionPopupShow] = useState(false);
    const [batchEditQuestionRows, setBatchEditQuestionRows] = useState([]);
    const [gridSkip, setGridSkip] = useState(0);

    const {
        selectedState, setSelectedState, idGetter, dataState, dataItemKey, selectedField, handleSearch,
        auth, projectnum, userPerm, modal, navigate,
        toggleAnalysis = props.updateSingleYn,
        toggleAllAnalysis,
        toggleRowEdit,
        toggleAllEdit,
        unmergeGroup: unmergeGroupMutation,
        saveMergeQnum,
        allMerge = saveMergeQnum || props.allMerge,
        batchEditQuestionFin,
        bulkUpdate,
        deleteQnums,
        fetchFilterQnums,
        fetchPidDiff,
        proListApiResponse,
        editMutation,
        scrollTopRef,
        mergeEditsById, setMergeEditsById,
        mergeSavedBaseline, setMergeSavedBaseline,
        locksById, setLocksById,
        excludedById, setExcludedById,
        columns, setColumns,
        columnsForPerm,
        filter, setFilter,
        sort, setSort,
        popupShow, setPopupShow,
        popupMode, setPopupMode,
        popupRow, setPopupRow,
        goOpenSetting,
        handleExportExcelDev,
        handleExportExcelDP,
        handleImportExcel,
        handleExportRaw,
        fileInputRef,
        userAuth
    } = props;

    const [selectedRowIds, setSelectedRowIds] = useState(new Set());
    const [linkingMasterRow, setLinkingMasterRow] = useState(null);
    const [showPidDiffModal, setShowPidDiffModal] = useState(false);
    const [pidDiffData, setPidDiffData] = useState(null);
    const [pidDiffTab, setPidDiffTab] = useState(0);
    const [showHanqOptionModal, setShowHanqOptionModal] = useState(false);
    const [showHanqProgressModal, setShowHanqProgressModal] = useState(false);
    const [hanqTargetQuestions, setHanqTargetQuestions] = useState([]);

    const handleOpenPidDiffModal = useCallback(async () => {
        try {
            const payload = {
                user: auth?.user?.userId || "",
                projectnum
            };
            const res = await fetchPidDiff?.mutateAsync(payload);
            if (String(res?.success) === '777' || res?.diff_count !== undefined || res?.unregistered_open || res?.diff_list) {
                setPidDiffData(res);
                setPidDiffTab(0);
                setShowPidDiffModal(true);
            } else {
                modal.showErrorAlert("에러", res?.message || "차이 내역 조회 중 오류가 발생했습니다.");
            }
        } catch (e) {
            console.error(e);
            modal.showErrorAlert("에러", "차이 내역 조회 중 오류가 발생했습니다.");
        }
    }, [auth?.user?.userId, projectnum, fetchPidDiff, modal]);

    // AI오픈대기 PID 등록 (데이터등록 > 문항등록 > DB '등록'과 동일: /pro_register/db_enter)
    const { enterRegisterDb } = ProRegisterApi();
    const handleRegisterAiWait = useCallback(async () => {
        if (enterRegisterDb.isLoading) return;
        try {
            const payload = {
                projectnum: projectnum || sessionStorage.getItem("projectnum") || "",
                server: sessionStorage.getItem("servername") || "rps",
                pof: sessionStorage.getItem("pof") || sessionStorage.getItem("projectpof") || "",
                proname: sessionStorage.getItem("projectname") || "",
                user: auth?.user?.userId || ""
            };
            const res = await enterRegisterDb.mutateAsync(payload);
            const isSuccess = String(res?.success) === '200' || String(res?.success) === '777';
            if (isSuccess) {
                const msg = res?.resultjson?.message || res?.message || "오픈데이터가 성공적으로 등록되었습니다.";
                modal.showConfirm("알림", msg, {
                    btns: [{ title: "확인", click: () => handleSearch?.() }]
                });
            } else {
                modal.showErrorAlert("알림", res?.resultjson?.message || res?.message || "등록 중 오류가 발생했습니다.");
            }
        } catch (e) {
            console.error(e);
            modal.showErrorAlert("알림", "네트워크 오류로 등록에 실패했습니다.");
        }
    }, [enterRegisterDb, projectnum, auth?.user?.userId, modal, handleSearch]);

    const toggleRowSelect = useCallback((id, checked) => {
        setSelectedRowIds(prev => {
            const next = new Set(prev);
            if (checked) next.add(id);
            else next.delete(id);
            return next;
        });
    }, []);

    const pendingFlushRef = useRef(false);
    const sendMergeAllRef = useRef(null);
    const [searchText, setSearchText] = useState("");

    const hasEditPerm = useMemo(() => {
        if ((userAuth || "").includes("고객") || (userAuth || "").includes("일반")) return false;
        if (userPerm === undefined || userPerm === null) return true;
        return hasPerm(userPerm, FIELD_MIN_PERM.merge_qnum ?? PERM.WRITE);
    }, [userAuth, userPerm]);

    const norm = useCallback((s) => String(s ?? "").trim(), []);

    const rememberScroll = useCallback(() => {
        const grid = document.querySelector("#grid_01 .k-grid-content");
        if (grid && grid.scrollTop > 0) {
            scrollTopRef.current = grid.scrollTop;
        }
    }, [scrollTopRef]);

    const getUnmergedQnum = useCallback((row, allRows = []) => {
        if (!row) return "";
        const base = norm(row.qnum_text || row.qnum);
        if (!base) return "";

        const sameBaseRows = (allRows || []).filter(r => norm(r.qnum_text || r.qnum) === base);
        if (sameBaseRows.length <= 1) {
            return base;
        }

        const idx = sameBaseRows.findIndex(r => r.id === row.id);
        const seq = idx >= 0 ? idx + 1 : 1;
        const padSeq = String(seq).padStart(3, '0');
        return `${base}_${padSeq}`;
    }, [norm]);

    const getMergeVal = useCallback((row) =>
        mergeEditsById.has(row?.id) ? mergeEditsById.get(row?.id) : (row?.merge_qnum ?? ""), [mergeEditsById]);
    const setMergeVal = useCallback((row, v) =>
        setMergeEditsById(m => { const n = new Map(m); n.set(row?.id, v); return n; }), []);

    const isExcluded = useCallback((row) => !!excludedById.get(row?.id), [excludedById]);

    const { dataWithProxies, proxyField } = useMemo(
        () => addSortProxies(dataState?.data || []),
        [dataState?.data]
    );

    const dupGroups = useMemo(() => {
        const rows = dataState?.data ?? [];
        const map = new Map();
        rows.forEach(r => {
            const key = norm(getMergeVal(r));
            if (!key) return;
            if (!map.has(key)) map.set(key, []);
            map.get(key).push(r);
        });
        const firstOfGroup = new Set();
        const restOfGroup = new Set();
        for (const [key, arr] of map) {
            if (arr.length >= 2) {
                let master = arr.find(r => norm(getMergeVal(r)) === key || norm(r.merge_qnum) === key);
                if (!master) {
                    master = arr.find(r => norm(r.qnum_text || r.qnum) === key);
                }
                if (!master) {
                    master = arr.find(r => String(r?.useYN ?? '').trim() === '분석');
                }
                if (!master) {
                    master = arr[0];
                }
                firstOfGroup.add(master.id);
                for (const r of arr) {
                    if (r.id !== master.id) restOfGroup.add(r.id);
                }
            }
        }
        return { firstOfGroup, restOfGroup, map };
    }, [dataState?.data, mergeEditsById, getMergeVal, norm]);

    // 4번: 카운트 계산
    const { analysisCount, excludeCount } = useMemo(() => {
        let analysis = 0;
        let exclude = 0;
        (dataWithProxies || []).forEach(r => {
            if (isExcluded(r)) exclude++;
            else analysis++;
        });
        return { analysisCount: analysis, excludeCount: exclude };
    }, [dataWithProxies, isExcluded]);

    const searchFilteredData = useMemo(() => {
        let list = dataWithProxies;
        if (!searchText.trim()) return list;
        const q = norm(searchText).toLowerCase();
        return list.filter(r => {
            const qnum = norm(r.qnum).toLowerCase();
            const qnumText = norm(r.qnum_text).toLowerCase();
            const questionFin = norm(r.question_fin).toLowerCase();
            const mergeQnum = norm(getMergeVal(r)).toLowerCase();
            const model = norm(r.model).toLowerCase();
            return qnum.includes(q) || qnumText.includes(q) || questionFin.includes(q) || mergeQnum.includes(q) || model.includes(q);
        });
    }, [dataWithProxies, searchText, getMergeVal, norm]);

    const mappedSort = useMemo(() => {
        return (sort || []).map(s => ({
            ...s,
            field: proxyField?.[s.field] || s.field
        }));
    }, [sort, proxyField]);

    const sortedRawData = useMemo(() => {
        if (!mappedSort || !mappedSort.length) return searchFilteredData;
        try {
            return process(searchFilteredData, { sort: mappedSort }).data || searchFilteredData;
        } catch (e) {
            return searchFilteredData;
        }
    }, [searchFilteredData, mappedSort]);

    const [expandedGroupKeys, setExpandedGroupKeys] = useState(new Set());

    // 1번: 그룹 모두 펼치기 / 접기 토글
    const expandAllGroups = useCallback(() => {
        rememberScroll();
        if (dupGroups?.map) {
            setExpandedGroupKeys(new Set(dupGroups.map.keys()));
        }
    }, [dupGroups, rememberScroll]);

    const collapseAllGroups = useCallback(() => {
        rememberScroll();
        setExpandedGroupKeys(new Set());
    }, [rememberScroll]);

    const toggleAllGroups = useCallback(() => {
        rememberScroll();
        if (expandedGroupKeys.size > 0) {
            setExpandedGroupKeys(new Set());
        } else if (dupGroups?.map) {
            setExpandedGroupKeys(new Set(dupGroups.map.keys()));
        }
    }, [dupGroups, expandedGroupKeys.size, rememberScroll]);

    const toggleGroupExpand = useCallback((groupKey) => {
        rememberScroll();
        setExpandedGroupKeys(prev => {
            const next = new Set(prev);
            if (next.has(groupKey)) next.delete(groupKey);
            else next.add(groupKey);
            return next;
        });
    }, [rememberScroll]);

    const toggleGroupSelect = useCallback((groupIds, checked) => {
        setSelectedRowIds(prev => {
            const next = new Set(prev);
            groupIds.forEach(id => {
                if (checked) next.add(id);
                else next.delete(id);
            });
            return next;
        });
    }, []);

    const rowRender = useCallback((trElement, props) => {
        const item = props.dataItem;
        if (!item) return trElement;

        let extraClass = "";
        if (item.__isGroupMaster && item.__isExpanded) {
            extraClass = "tr-group-master-expanded";
        } else if (item.__isGroupMaster && !item.__isExpanded) {
            extraClass = "tr-group-master-collapsed";
        } else if (item.__isGroupChild) {
            extraClass = item.__isLastChild ? "tr-group-child tr-group-child-last" : "tr-group-child";
        }

        if (!extraClass) return trElement;

        const existingClass = trElement.props.className || "";
        return React.cloneElement(trElement, {
            className: `${existingClass} ${extraClass}`.trim()
        });
    }, []);

    const displayData = useMemo(() => {
        const rawList = sortedRawData || [];
        if (!rawList.length) return [];

        const groupMap = dupGroups.map;
        const firstOfGroup = dupGroups.firstOfGroup;
        const restOfGroup = dupGroups.restOfGroup;
        const rawIdSet = new Set(rawList.map(r => r.id));

        const visited = new Set();
        const result = [];

        rawList.forEach(item => {
            if (visited.has(item.id)) return;

            if (firstOfGroup.has(item.id)) {
                const groupKey = norm(getMergeVal(item));
                const fullGroup = groupMap.get(groupKey) || [item];
                visited.add(item.id);

                const totalStatusCnt = fullGroup.reduce((sum, r) => sum + (Number(r.status_cnt) || 0), 0);
                const totalStatusCntDup = fullGroup.reduce((sum, r) => sum + (Number(r.status_cnt_duplicated) || 0), 0);
                const totalStatusCntFin = fullGroup.reduce((sum, r) => sum + (Number(r.status_cnt_fin) || 0), 0);
                const isExpanded = expandedGroupKeys.has(groupKey);

                const masterObj = {
                    ...item,
                    __isGroupMaster: true,
                    __groupKey: groupKey,
                    __groupCount: fullGroup.length,
                    __groupList: fullGroup,
                    __isExpanded: isExpanded,
                    total_status_cnt: totalStatusCnt > 0 ? totalStatusCnt : item.status_cnt,
                    total_status_cnt_dup: totalStatusCntDup > 0 ? totalStatusCntDup : item.status_cnt_duplicated,
                    total_status_cnt_fin: totalStatusCntFin > 0 ? totalStatusCntFin : item.status_cnt_fin,
                    __sort__status_cnt_total: totalStatusCnt > 0 ? totalStatusCnt : item.status_cnt,
                    __masterItem: item
                };
                result.push(masterObj);

                const children = fullGroup.filter(c => c.id !== item.id);
                children.forEach((child, cIdx) => {
                    visited.add(child.id);
                    if (isExpanded) {
                        result.push({
                            ...child,
                            __isGroupChild: true,
                            __groupKey: groupKey,
                            __masterItem: item,
                            __isLastChild: cIdx === children.length - 1
                        });
                    }
                });
            } else if (restOfGroup.has(item.id)) {
                const groupKey = norm(getMergeVal(item));
                const fullGroup = groupMap.get(groupKey) || [];
                const master = fullGroup.find(r => firstOfGroup.has(r.id)) || item;
                const masterInRaw = rawIdSet.has(master.id);
                if (!masterInRaw && !visited.has(master.id)) {
                    visited.add(master.id);
                    const totalStatusCnt = fullGroup.reduce((sum, r) => sum + (Number(r.status_cnt) || 0), 0);
                    const isExpanded = expandedGroupKeys.has(groupKey);
                    const masterObj = {
                        ...master,
                        __isGroupMaster: true,
                        __groupKey: groupKey,
                        __groupCount: fullGroup.length,
                        __groupList: fullGroup,
                        __isExpanded: isExpanded,
                        status_cnt: totalStatusCnt > 0 ? totalStatusCnt : master.status_cnt,
                        __masterItem: master
                    };
                    result.push(masterObj);
                    const children = fullGroup.filter(c => c.id !== master.id);
                    children.forEach((child, cIdx) => {
                        visited.add(child.id);
                        if (isExpanded) {
                            result.push({
                                ...child,
                                __isGroupChild: true,
                                __groupKey: groupKey,
                                __masterItem: master,
                                __isLastChild: cIdx === children.length - 1
                            });
                        }
                    });
                }
            } else {
                visited.add(item.id);
                result.push(item);
            }
        });

        return result;
    }, [sortedRawData, dupGroups, getMergeVal, norm, expandedGroupKeys]);

    const toggleAllSelect = useCallback((checked) => {
        const rows = displayData || [];
        if (checked) {
            const topLevel = rows.filter(r => !r.__isGroupChild);
            setSelectedRowIds(new Set(topLevel.map(r => r.id ?? r.no)));
        } else {
            setSelectedRowIds(new Set());
        }
    }, [displayData]);

    const isAllSelected = useMemo(() => {
        const topLevel = (displayData || []).filter(r => !r.__isGroupChild);
        if (!topLevel.length) return false;
        return topLevel.every(r => selectedRowIds.has(r.id ?? r.no));
    }, [displayData, selectedRowIds]);

    const filteredCount = displayData.length;
    const isMergeRow = useCallback((row) => dupGroups.restOfGroup.has(row?.id), [dupGroups.restOfGroup]);

    const handleStartHanqAnalysis = useCallback(() => {
        const rawList = dataState?.data || [];
        if (!rawList.length) {
            modal.showAlert("알림", "분석할 문항이 없습니다.\n문항 목록에서 분석할 문항의 상태를 [분석]으로 설정해 주세요.");
            return;
        }

        const isRowAnalysis = (r) => {
            if (!r) return false;
            if (excludedById && excludedById.has(r.id)) {
                return !excludedById.get(r.id);
            }
            const u = String(r.useYN ?? "").trim();
            return u === "분석";
        };

        const isRowIncluded = (r) => {
            if (!r) return false;
            if (excludedById && excludedById.has(r.id)) {
                return !excludedById.get(r.id);
            }
            const u = String(r.useYN ?? "").trim();
            return u === "분석" || u === "포함" || u === "머지";
        };

        const targets = [];
        const visitedGroups = new Set();

        rawList.forEach((item) => {
            if (!item) return;

            if (dupGroups.firstOfGroup.has(item.id) || dupGroups.restOfGroup.has(item.id)) {
                const groupKey = norm(getMergeVal(item)) || norm(item.merge_qnum) || norm(item.qnum);
                if (!groupKey || visitedGroups.has(groupKey)) return;
                visitedGroups.add(groupKey);

                const fullGroup = dupGroups.map.get(groupKey) || [item];
                const head = fullGroup.find((r) => dupGroups.firstOfGroup.has(r.id)) || item;
                const children = fullGroup.filter((r) => r.id !== head.id);

                const headActive = isRowAnalysis(head);
                const childActive = children.some((c) => isRowIncluded(c));

                if (headActive || childActive) {
                    targets.push({
                        id: head.id,
                        qnum: groupKey,
                        qnum_text: head.qnum_text || groupKey,
                        question_title: head.question_fin || head.question_origin || head.question_orig || groupKey,
                    });
                }
            } else {
                if (isRowAnalysis(item)) {
                    const qnumVal = norm(getMergeVal(item)) || item.merge_qnum || item.qnum;
                    targets.push({
                        id: item.id,
                        qnum: qnumVal,
                        qnum_text: item.qnum_text || qnumVal,
                        question_title: item.question_fin || item.question_origin || item.question_orig || qnumVal,
                    });
                }
            }
        });

        if (targets.length === 0) {
            modal.showAlert("알림", "분석할 문항이 없습니다.\n문항 목록에서 분석할 문항의 상태를 [분석]으로 설정해 주세요.");
            return;
        }

        setHanqTargetQuestions(targets);
        setShowHanqProgressModal(true);
    }, [dataState?.data, excludedById, dupGroups, norm, getMergeVal, modal]);

    const getMergeChanges = useCallback(() => {
        const rows = dataState?.data ?? [];
        const changed = {};
        rows.forEach(r => {
            if (!!locksById.get(r.id)) return;
            const base = norm(mergeSavedBaseline.get(r.id) ?? "");
            const cur = norm(getMergeVal(r));
            if (cur !== base) changed[r.id] = cur;
        });
        return changed;
    }, [dataState?.data, locksById, mergeSavedBaseline, getMergeVal]);

    const blockWhenDirty = useCallback(() => {
        const changed = getMergeChanges();
        const hasChanged = Object.keys(changed).length > 0;
        const gridEl = document.getElementById('grid_01');
        const hasDirtyCell = !!(gridEl && gridEl.querySelector('.cell-merge-diff'));
        if (hasChanged || hasDirtyCell) {
            modal.showErrorAlert("알림", "문항통합 입력에 저장되지 않은 내용이 있습니다.\n[문항통합저장]을 먼저 눌러 저장해 주세요.");
            return true;
        }
        return false;
    }, [getMergeChanges, modal]);

    const handleMergeSelectedFromBar = useCallback(() => {
        if (!hasEditPerm) {
            modal.showErrorAlert("알림", "문항 통합(그룹 묶기) 권한이 없습니다.");
            return;
        }
        const rows = displayData ?? dataState?.data ?? [];
        const selectedRows = rows.filter(r => selectedRowIds.has(r.id ?? r.no));
        if (selectedRows.length < 2) {
            modal.showErrorAlert("알림", "통합할 문항을 2개 이상 선택해 주세요.");
            return;
        }

        const allItemsToMerge = [];
        selectedRows.forEach(r => {
            const list = (r.__isGroupMaster && r.__groupList) ? r.__groupList : [r];
            list.forEach(item => allItemsToMerge.push(item));
        });

        setBatchMergeRows(allItemsToMerge);
        setBatchMergePopupShow(true);
    }, [displayData, dataState?.data, selectedRowIds, hasEditPerm, modal]);

    const handleBatchMergeConfirm = useCallback((targetQnum) => {
        if (!hasEditPerm) {
            modal.showErrorAlert("알림", "문항 통합(그룹 묶기) 권한이 없습니다.");
            return;
        }
        const nextEdits = new Map(mergeEditsById);
        batchMergeRows.forEach(r => nextEdits.set(r.id ?? r.no, targetQnum));

        setBatchMergePopupShow(false);
        setBatchMergeRows([]);
        sendMergeAllRef.current?.(nextEdits);
    }, [batchMergeRows, mergeEditsById, hasEditPerm, modal]);

    const handleBatchEditQuestionFromBar = useCallback(() => {
        const rows = displayData ?? dataState?.data ?? [];
        const selectedRows = rows.filter(r => selectedRowIds.has(r.id ?? r.no));
        if (selectedRows.length === 0) {
            modal.showErrorAlert("알림", "수정할 문항을 선택해 주세요.");
            return;
        }

        const allItemsToEdit = [];
        selectedRows.forEach(r => {
            const list = (r.__isGroupMaster && r.__groupList) ? r.__groupList : [r];
            list.forEach(item => allItemsToEdit.push(item));
        });

        setBatchEditQuestionRows(allItemsToEdit);
        setBatchEditQuestionPopupShow(true);
    }, [displayData, dataState?.data, selectedRowIds, modal]);

    const handleBatchEditQuestionConfirm = useCallback(async (update_list) => {
        try {
            const dataObj = {};
            (update_list || []).forEach(item => {
                if (item?.id != null) {
                    dataObj[String(item.id)] = item.question_fin ?? item.value ?? "";
                }
            });
            const payload = {
                user: auth?.user?.userId || "",
                projectnum,
                data: dataObj,
                update_list
            };
            const res = await batchEditQuestionFin?.mutateAsync(payload);
            if (String(res?.success) === '777') {
                setBatchEditQuestionPopupShow(false);
                setBatchEditQuestionRows([]);
                setSelectedRowIds(new Set());
                handleSearch?.();
            } else {
                modal.showErrorAlert("에러", res?.message || "문항 수정 중 오류가 발생했습니다.");
            }
        } catch (e) {
            console.error(e);
            modal.showErrorAlert("에러", "문항 수정 중 오류가 발생했습니다.");
        }
    }, [auth?.user?.userId, projectnum, batchEditQuestionFin, handleSearch, modal]);

    const handleBulkSetUseYn = useCallback(async (shouldExclude) => {
        const rows = displayData ?? dataState?.data ?? [];
        const targetRows = rows.filter(r => selectedRowIds.has(r.id ?? r.no));
        if (targetRows.length === 0) return;

        try {
            const ids = [];
            targetRows.forEach(r => {
                const list = (r.__isGroupMaster && r.__groupList) ? r.__groupList : [r];
                list.forEach(item => {
                    const rId = item.id ?? item.no;
                    if (!locksById.get(rId)) ids.push(rId);
                });
            });

            if (ids.length > 0) {
                const payload = {
                    user: auth?.user?.userId || "",
                    projectnum,
                    column: "useYN",
                    value: shouldExclude ? "0" : "1",
                    ids
                };
                const res = await bulkUpdate?.mutateAsync(payload);
                if (String(res?.success) === '777') {
                    setSelectedRowIds(new Set());
                    handleSearch?.();
                } else {
                    modal.showErrorAlert("에러", res?.message || "일괄 변경 중 오류가 발생했습니다.");
                }
            }
        } catch (e) {
            console.error(e);
            modal.showErrorAlert("에러", "일괄 변경 중 오류가 발생했습니다.");
        }
    }, [displayData, dataState?.data, selectedRowIds, locksById, auth?.user?.userId, projectnum, bulkUpdate, handleSearch, modal]);

    const handleBulkSetLockSelected = useCallback(async (shouldLock) => {
        const rows = displayData ?? dataState?.data ?? [];
        const targetRows = rows.filter(r => selectedRowIds.has(r.id ?? r.no));
        if (targetRows.length === 0) return;

        try {
            const ids = [];
            targetRows.forEach(r => {
                const list = (r.__isGroupMaster && r.__groupList) ? r.__groupList : [r];
                list.forEach(item => {
                    const rId = item.id ?? item.no;
                    ids.push(rId);
                });
            });

            if (ids.length > 0) {
                const payload = {
                    user: auth?.user?.userId || "",
                    projectnum,
                    column: "project_lock",
                    value: shouldLock ? "0" : "1",
                    ids
                };
                const res = await bulkUpdate?.mutateAsync(payload);
                if (String(res?.success) === '777') {
                    setSelectedRowIds(new Set());
                    handleSearch?.();
                } else {
                    modal.showErrorAlert("에러", res?.message || "일괄 잠금 중 오류가 발생했습니다.");
                }
            }
        } catch (e) {
            console.error(e);
            modal.showErrorAlert("에러", "일괄 잠금 중 오류가 발생했습니다.");
        }
    }, [displayData, dataState?.data, selectedRowIds, auth?.user?.userId, projectnum, bulkUpdate, handleSearch, modal]);

    const handleDeleteSelected = useCallback(async () => {
        const rows = displayData ?? dataState?.data ?? [];
        const targetRows = rows.filter(r => selectedRowIds.has(r.id ?? r.no));
        if (targetRows.length === 0) {
            modal.showErrorAlert("알림", "삭제할 문항을 선택해 주세요.");
            return;
        }

        modal.showConfirm("확인", `선택한 ${targetRows.length}개 문항을 삭제하시겠습니까?\n\n※ 삭제 시 해당 문항의 기본 정보 및 이미 등록된 응답자 오픈 데이터가 영구히 삭제되며 복구할 수 없습니다.`, {
            btns: [
                { title: "취소" },
                {
                    title: "삭제",
                    click: async () => {
                        try {
                            const ids = [];
                            targetRows.forEach(r => {
                                const list = (r.__isGroupMaster && r.__groupList) ? r.__groupList : [r];
                                list.forEach(item => {
                                    const idVal = item.id ?? item.no;
                                    if (idVal != null && !ids.includes(idVal)) {
                                        ids.push(idVal);
                                    }
                                });
                            });

                            const payload = {
                                user: auth?.user?.userId || "",
                                projectnum,
                                ids
                            };
                            const res = await deleteQnums?.mutateAsync(payload);
                            if (String(res?.success) === '777') {
                                setSelectedRowIds(new Set());
                                handleSearch?.();
                            } else {
                                modal.showErrorAlert("에러", res?.message || "삭제 중 오류가 발생했습니다.");
                            }
                        } catch (e) {
                            console.error(e);
                            modal.showErrorAlert("에러", "삭제 중 오류가 발생했습니다.");
                        }
                    }
                }
            ]
        });
    }, [displayData, dataState?.data, selectedRowIds, modal, auth?.user?.userId, projectnum, deleteQnums, handleSearch]);

    const sendMergeAll = async (overrideEditsMap = null) => {
        const activeEdits = overrideEditsMap || mergeEditsById;
        const getVal = (r) => activeEdits.has(r?.id) ? activeEdits.get(r?.id) : (r?.merge_qnum ?? "");

        const beforeEdits = new Map(activeEdits);
        rememberScroll();
        const rows = dataState?.data ?? [];

        const changesObj = {};
        rows.forEach(r => {
            if (!!locksById.get(r.id)) return;
            const base = norm(mergeSavedBaseline.get(r.id) ?? "");
            const cur = norm(getVal(r));
            if (cur !== base) changesObj[r.id] = cur;
        });

        const changedIds = new Set(Object.keys(changesObj).map(n => Number(n)));

        if (changedIds.size === 0) {
            modal.showErrorAlert("알림", "변경된 항목이 없습니다.");
            return;
        }

        try {
            const payload = {
                user: auth?.user?.userId || "",
                projectnum,
                data: changesObj
            };
            const res = await allMerge?.mutateAsync(payload);
            if (String(res?.success) !== '777') {
                throw new Error(res?.message || "문항 통합 저장 실패");
            }

            pendingFlushRef.current = true;
            setLinkingMasterRow(null);
            setMergeSavedBaseline(new Map(rows.map(r => [r.id, getVal(r)])));
            setMergeEditsById(new Map());
            setSelectedRowIds(new Set());
            handleSearch?.();
        } catch (e) {
            console.error(e);
            modal.showErrorAlert("에러", e?.message || "저장 중 오류가 발생했습니다.");
        }
    };
    sendMergeAllRef.current = sendMergeAll;

    const setExcluded = (row, excluded) =>
        setExcludedById(m => { const n = new Map(m); n.set(row.id, excluded); return n; });

    const sendAnalysis = async ({ scope, id, qid, qnum, merge_qnum, excluded }) => {
        rememberScroll();
        try {
            if (scope === "row") {
                const payload = {
                    user: auth?.user?.userId || "",
                    projectnum,
                    ...(qid || id ? { qid: String(qid || id), id: String(qid || id) } : {}),
                    ...(qnum && { qnum }),
                    ...(merge_qnum && { merge_qnum }),
                    column: "useYN",
                    value: excluded ? "0" : "1"
                };
                const res = await toggleAnalysis?.mutateAsync(payload);
                if (String(res?.success) !== '777') {
                    modal.showErrorAlert("에러", res?.message || "오류가 발생했습니다.");
                }
            } else {
                const payload = {
                    user: auth?.user?.userId || "",
                    projectnum,
                    column: "useYN",
                    value: excluded ? "0" : "1"
                };
                const res = await toggleAllAnalysis?.mutateAsync(payload);
                if (String(res?.success) !== '777') {
                    modal.showErrorAlert("에러", res?.message || "오류가 발생했습니다.");
                }
            }
        } catch (e) {
            console.error(e);
            modal.showErrorAlert("에러", "오류가 발생했습니다.");
        }
    };

    const guard = (need, fn) => (...args) => {
        if (!hasPerm(userPerm, need)) return;
        return fn?.(...args);
    };

    const toggleExcluded = guard(PERM.WRITE, async (row) => {
        if (blockWhenDirty()) return;
        const prev = isExcluded(row);
        setExcluded(row, !prev);
        try {
            await sendAnalysis({ scope: "row", excluded: !prev, id: row?.id, qid: row?.id, qnum: row?.qnum });
        } catch (e) {
            setExcluded(row, prev);
            console.error(e);
        }
    });

    const bulkSetExcluded = async (excluded) => {
        const rows = dataState?.data ?? [];
        const prev = new Map(excludedById);
        const next = new Map(
            rows.map((r) => [r?.id, isMergeRow(r) ? isExcluded(r) : excluded])
        );
        setExcludedById(next);

        try {
            await sendAnalysis({ scope: 'all', excluded });
        } catch (e) {
            setExcludedById(prev);
            console.error(e);
        }
    };

    const normalizeUseYN = (row) => {
        const u = String(row?.useYN ?? '').trim();
        if (u === '제외') return '제외';
        if (u === '머지') return '머지';
        return '분석';
    };

    const isLocked = (row) => !!locksById.get(row?.id);
    const setRowLocked = (row, locked) =>
        setLocksById((m) => {
            const next = new Map(m);
            next.set(row?.id, locked);
            return next;
        });


    useLayoutEffect(() => {
        const saved = scrollTopRef.current;
        if (!saved || saved <= 0) return;

        const restore = () => {
            const grid = document.querySelector("#grid_01 .k-grid-content");
            if (grid) {
                grid.scrollTop = saved;
            }
        };

        restore();
        const t1 = setTimeout(restore, 0);
        const t2 = setTimeout(restore, 30);
        const t3 = setTimeout(restore, 80);

        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
            clearTimeout(t3);
        };
    }, [expandedGroupKeys]);

    useEffect(() => {
        if (!dataState?.data?.length) return;
        const saved = scrollTopRef.current;
        const timer = setTimeout(() => {
            const grid = document.querySelector("#grid_01 .k-grid-content");
            if (grid) {
                grid.scrollTop = saved;
            }
        }, 30);
        return () => clearTimeout(timer);
    }, [dataState?.data]);

    const sendLock = async (gbVal, lockVal, id, row) => {
        rememberScroll();
        try {
            if (gbVal === "rowEdit") {
                const payload = {
                    user: auth?.user?.userId || "",
                    projectnum,
                    qid: String(id || row?.id || ""),
                    id: String(id || row?.id || ""),
                    ...(row?.qnum && { qnum: row.qnum }),
                    column: "project_lock",
                    value: lockVal === "수정불가" ? "0" : "1"
                };
                const res = await toggleRowEdit?.mutateAsync(payload);
                if (String(res?.success) !== '777') {
                    modal.showErrorAlert("에러", res?.message || "오류가 발생했습니다.");
                }
            } else {
                const payload = {
                    user: auth?.user?.userId || "",
                    projectnum,
                    column: "project_lock",
                    value: lockVal === "수정불가" ? "0" : "1"
                };
                const res = await toggleAllEdit?.mutateAsync(payload);
                if (String(res?.success) !== '777') {
                    modal.showErrorAlert("에러", res?.message || "오류가 발생했습니다.");
                }
            }
        } catch (e) {
            console.error(e);
            modal.showErrorAlert("에러", "오류가 발생했습니다.");
        }
    };

    const lockApi = {
        lockOne: (id, row) => sendLock("rowEdit", "수정불가", id, row),
        unlockOne: (id, row) => sendLock("rowEdit", "수정", id, row),
        lockAll: () => sendLock("allEdit", "수정불가"),
        unlockAll: () => sendLock("allEdit", "수정"),
    };

    const toggleRowLock = guard(PERM.MANAGE, async (row) => {
        if (blockWhenDirty()) return;
        if (isExcluded(row)) return;
        const prev = isLocked(row);
        setRowLocked(row, !prev);
        try {
            await (prev ? lockApi.unlockOne(row?.id, row) : lockApi.lockOne(row?.id, row));
        } catch (e) {
            setRowLocked(row, prev);
            console.error(e);
        }
    });

    const bulkSetLock = async (locked) => {
        if (blockWhenDirty()) return;
        const ids = (dataState?.data ?? []).map((r) => r.id);
        const prev = new Map(locksById);
        setLocksById(new Map(ids.map((id) => [id, locked])));
        rememberScroll();
        try {
            await (locked ? lockApi.lockAll() : lockApi.unlockAll());
        } catch (e) {
            setLocksById(prev);
            console.error(e);
        }
    };

    const toggleGroupExcluded = useCallback(async (groupList, shouldExclude) => {
        if (blockWhenDirty()) return;
        const targetRows = (groupList || []).filter(r => !isLocked(r));
        const ids = targetRows.map(r => r?.id ?? r?.no).filter(Boolean);
        if (ids.length === 0) return;

        targetRows.forEach(r => setExcluded(r, shouldExclude));
        try {
            const payload = {
                user: auth?.user?.userId || "",
                projectnum,
                column: "useYN",
                value: shouldExclude ? "0" : "1",
                ids
            };
            const res = await bulkUpdate?.mutateAsync(payload);
            if (String(res?.success) !== '777') {
                modal?.showErrorAlert?.("에러", res?.message || "분석문항 설정 변경 중 오류가 발생했습니다.");
                handleSearch?.();
            }
        } catch (e) {
            console.error(e);
            modal?.showErrorAlert?.("에러", "분석문항 설정 변경 중 오류가 발생했습니다.");
            handleSearch?.();
        }
    }, [blockWhenDirty, isLocked, setExcluded, auth?.user?.userId, projectnum, bulkUpdate, modal, handleSearch]);

    const toggleGroupLock = useCallback(async (groupList, shouldLock) => {
        if (blockWhenDirty()) return;
        const targetRows = (groupList || []).filter(r => !isExcluded(r));
        const ids = targetRows.map(r => r?.id ?? r?.no).filter(Boolean);
        if (ids.length === 0) return;

        targetRows.forEach(r => setRowLocked(r, shouldLock));
        try {
            const payload = {
                user: auth?.user?.userId || "",
                projectnum,
                column: "project_lock",
                value: shouldLock ? "0" : "1",
                ids
            };
            const res = await bulkUpdate?.mutateAsync(payload);
            if (String(res?.success) !== '777') {
                modal?.showErrorAlert?.("에러", res?.message || "수정 잠금 변경 중 오류가 발생했습니다.");
                handleSearch?.();
            }
        } catch (e) {
            console.error(e);
            modal?.showErrorAlert?.("에러", "수정 잠금 변경 중 오류가 발생했습니다.");
            handleSearch?.();
        }
    }, [blockWhenDirty, isExcluded, setRowLocked, auth?.user?.userId, projectnum, bulkUpdate, modal, handleSearch]);

    const latestActionsRef = useRef({ sendMergeAll, bulkSetExcluded, bulkSetLock, blockWhenDirty, userPerm });
    latestActionsRef.current = { sendMergeAll, bulkSetExcluded, bulkSetLock, blockWhenDirty, userPerm };

    const actions = useMemo(() => ({
        onHeaderUseYN: () => { if (hasPerm(latestActionsRef.current.userPerm, PERM.WRITE) && !latestActionsRef.current.blockWhenDirty()) latestActionsRef.current.bulkSetExcluded(false); },
        onHeaderExclude: () => { if (hasPerm(latestActionsRef.current.userPerm, PERM.WRITE) && !latestActionsRef.current.blockWhenDirty()) latestActionsRef.current.bulkSetExcluded(true); },
        onHeaderMergeSave: () => { if (hasPerm(latestActionsRef.current.userPerm, PERM.MANAGE)) latestActionsRef.current.sendMergeAll(); },
        onHeaderEditLockAll: () => { if (hasPerm(latestActionsRef.current.userPerm, PERM.MANAGE) && !latestActionsRef.current.blockWhenDirty()) latestActionsRef.current.bulkSetLock(true); },
        onHeaderEditUnlockAll: () => { if (hasPerm(latestActionsRef.current.userPerm, PERM.MANAGE) && !latestActionsRef.current.blockWhenDirty()) latestActionsRef.current.bulkSetLock(false); },
    }), []);

    const columnMenu = useMemo(() => {
        const handleColumnsChange = (updated) => {
            const map = new Map(updated.map(c => [c.field, c]));
            setColumns(prev => prev.map(c => map.get(c.field) ? { ...c, ...map.get(c.field) } : c));
        };
        return (menuProps) => (
            <ExcelColumnMenu
                {...menuProps}
                columns={columnsForPerm}
                onColumnsChange={handleColumnsChange}
                filter={filter}
                onFilterChange={(e) => setFilter(e ?? null)}
                onSortChange={(e) => setSort(e ?? [])}
            />
        );
    }, [columnsForPerm, filter, setColumns, setFilter, setSort]);

    const renderLeafColumn = useCallback((c) => {
        if (c.field === 'chk') {
            return (
                <Column
                    key={c.field}
                    field={c.field}
                    title=""
                    width={c.width ?? '40px'}
                    sortable={false}
                    filterable={false}
                    columnMenu={undefined}
                    headerCell={CheckboxHeaderCell}
                    cell={CheckboxCell}
                />
            );
        }
        if (c.field === 'useYN') {
            return (
                <Column
                    key={c.field}
                    field={c.field}
                    title={c.title}
                    width={c.width ?? '130px'}
                    sortable={false}
                    filterable={false}
                    columnMenu={undefined}
                    headerCell={UseYnHeaderCell}
                    cell={UseYnCell}
                />
            );
        }
        if (c.field === 'exclude') {
            return (
                <Column
                    key={c.field}
                    field={c.field}
                    title={hasEditPerm ? "" : "분석보기"}
                    width={c.width ?? '90px'}
                    sortable={false}
                    filterable={false}
                    columnMenu={undefined}
                    headerCell={hasEditPerm ? EmptyHeaderCell : undefined}
                    cell={ExcludeCell}
                />
            );
        }
        if (c.field === 'project_lock') {
            return (
                <Column
                    key={c.field}
                    field={c.field}
                    width={c.width ?? '90px'}
                    sortable={false}
                    filterable={false}
                    columnMenu={undefined}
                    headerCell={LockHeaderCell}
                    cell={LockCell}
                />
            );
        }
        if (c.field === 'filterSetting') {
            return (
                <Column
                    key={c.field}
                    field={c.field}
                    title={c.title}
                    width={c.width}
                    sortable={false}
                    columnMenu={undefined}
                    headerCell={FilterSettingHeaderCell}
                    cell={FilterSettingCell}
                />
            );
        }
        if (c.noLeafHeader && c.subgroup === "문항최종") {
            return (
                <Column
                    key={c.field}
                    field={c.field}
                    width={c.width}
                    title=""
                    editable={c.editable}
                    sortable={false}
                    filterable={false}
                    columnMenu={undefined}
                    headerCell={EmptyHeaderCell}
                    headerClassName="no-leaf-header"
                    cell={c.wrap ? WrapCellComponent : undefined}
                />
            );
        }
        if (c.field === 'status_text') {
            return (
                <Column
                    key={c.field}
                    field={c.field}
                    title={c.title}
                    width={c.width}
                    columnMenu={undefined}
                    cell={StatusTextCell}
                />
            );
        }
        if (c.field === 'tokens_text') {
            return (
                <Column
                    key={c.field}
                    field={proxyField?.[c.field] ?? `__sort__${c.field}`}
                    title={c.title}
                    width={c.width}
                    sortable
                    columnMenu={undefined}
                    cell={TokensCell}
                />
            );
        }
        if (c.field === 'status_cnt_total') {
            return (
                <Column
                    key={c.field}
                    field={proxyField?.[c.field] ?? `__sort__${c.field}`}
                    title={c.title}
                    width={c.width}
                    sortable
                    columnMenu={undefined}
                    headerCell={TotalStatusCntHeaderCell}
                    cell={TotalStatusCntCell}
                />
            );
        }
        if (c.field === 'status_cnt_target_fin') {
            return (
                <Column
                    key={c.field}
                    field={proxyField?.[c.field] ?? `__sort__${c.field}`}
                    title={c.title}
                    width={c.width}
                    sortable
                    columnMenu={undefined}
                    headerCell={TargetFinHeaderCell}
                    cell={TargetFinCell}
                />
            );
        }
        if (c.field === 'status_cnt') {
            return (
                <Column
                    key={c.field}
                    field={proxyField?.[c.field] ?? `__sort__${c.field}`}
                    title={c.title}
                    width={c.width}
                    sortable
                    columnMenu={undefined}
                    headerCell={StatusCntHeaderCell}
                    cell={StatusCntCell}
                />
            );
        }
        if (c.field === 'qnum_text' && (c.group === 'EDIT' || c.group === '설정')) {
            return (
                <Column
                    key={`${c.group}:${c.field}`}
                    field={c.field}
                    title=""
                    width={c.width}
                    sortable={false}
                    filterable={false}
                    columnMenu={undefined}
                    headerCell={EmptyHeaderCell}
                    cell={c.wrap ? WrapCellComponent : undefined}
                />
            );
        }
        if (c.field === 'qnum_text') {
            return (
                <Column
                    key={`${c.group}:${c.field}`}
                    field={c.field}
                    title={c.title || "문항번호"}
                    width={c.width}
                    sortable={false}
                    filterable={false}
                    columnMenu={undefined}
                    cell={c.wrap ? WrapCellComponent : undefined}
                />
            );
        }
        if (c.field === 'merge_qnum') {
            return (
                <Column
                    key={c.field}
                    field={c.field}
                    title={c.title || "문항통합"}
                    width={c.width ?? '125px'}
                    sortable={false}
                    filterable={false}
                    columnMenu={undefined}
                    headerCell={MergeHeaderCell}
                    cell={MergeDisplayCell}
                />
            );
        }
        if (c.field === 'question_fin' || c.field === 'question_orig' || c.field === 'question') {
            return (
                <Column
                    key={`${c.group}:${c.field}`}
                    field={c.field}
                    title={c.title}
                    width={c.width}
                    sortable={false}
                    filterable={false}
                    columnMenu={undefined}
                    cell={WrapCellComponent}
                />
            );
        }
        return (
            <Column
                key={c.field}
                field={c.field}
                title={c.title}
                width={c.width}
                editable={c.editable}
                columnMenu={undefined}
                cell={c.wrap ? WrapCellBreakAllComponent : undefined}
            />
        );
    }, [columnMenu, proxyField]);

    const { visible, roots, groups } = useMemo(() => {
        const vis = columnsForPerm.filter(c => c.show !== false);
        const rts = vis.filter(c => !c.group);
        const grps = [];
        vis.forEach(c => {
            if (!c.group) return;
            const lastGrp = grps[grps.length - 1];
            if (lastGrp && lastGrp.name === c.group) {
                lastGrp.inGroup.push(c);
                if (c.subgroup && !lastGrp.subgroups.includes(c.subgroup)) {
                    lastGrp.subgroups.push(c.subgroup);
                }
            } else {
                grps.push({
                    key: `${c.group}_${grps.length}`,
                    name: c.group,
                    inGroup: [c],
                    subgroups: c.subgroup ? [c.subgroup] : []
                });
            }
        });
        return { visible: vis, roots: rts, groups: grps };
    }, [columnsForPerm]);

    const startGroupingWithMaster = useCallback((masterRow) => {
        setLinkingMasterRow(masterRow);
    }, []);

    const applyGroupToRow = useCallback((targetRow, masterRow) => {
        if (!targetRow || !masterRow) return;
        const masterVal = norm(getMergeVal(masterRow) || masterRow.qnum_text || masterRow.qnum);
        setMergeEditsById(prev => {
            const next = new Map(prev);
            next.set(targetRow.id, masterVal);
            return next;
        });
    }, [getMergeVal, norm, setMergeEditsById]);

    const unmergeRow = useCallback((row) => {
        if (!row) return;
        if (!hasEditPerm) {
            modal.showErrorAlert("알림", "문항 통합 해제 권한이 없습니다.");
            return;
        }
        const rows = dataState?.data || [];
        const targetQnum = getUnmergedQnum(row, rows);
        setMergeEditsById(prev => {
            const next = new Map(prev);
            next.set(row.id, targetQnum);
            return next;
        });
    }, [dataState?.data, getUnmergedQnum, hasEditPerm, modal, setMergeEditsById]);

    const unmergeGroup = useCallback((groupKey) => {
        if (!hasEditPerm) {
            modal.showErrorAlert("알림", "문항 통합 해제 권한이 없습니다.");
            return;
        }
        const rows = dataState?.data || [];
        const masterKey = norm(groupKey);
        setMergeEditsById(prev => {
            const next = new Map(prev);
            rows.forEach(r => {
                if (norm(getMergeVal(r)) === masterKey) {
                    const targetQnum = getUnmergedQnum(r, rows);
                    next.set(r.id, targetQnum);
                }
            });
            return next;
        });
    }, [dataState?.data, getMergeVal, getUnmergedQnum, hasEditPerm, modal, norm, setMergeEditsById]);

    const [masterEditPopover, setMasterEditPopover] = useState(null);
    const [masterEditInput, setMasterEditInput] = useState("");

    const openMasterEditPopover = useCallback((row, targetEl) => {
        if (!targetEl) return;
        const rect = targetEl.getBoundingClientRect();
        const curVal = norm(getMergeVal(row) || row.qnum_text || row.qnum);
        setMasterEditInput(curVal);

        const popoverWidth = 250;
        const leftPos = Math.max(10, Math.min(rect.left - 20, window.innerWidth - popoverWidth - 20));
        const topPos = rect.bottom + 6;

        setMasterEditPopover({
            row,
            groupKey: curVal,
            top: topPos,
            left: leftPos,
        });
    }, [getMergeVal, norm]);

    const applyMasterCustomQnum = useCallback((targetRow, oldGroupKey, newQnum) => {
        if (!hasEditPerm) {
            modal.showErrorAlert("알림", "통합 문항번호 수정 권한이 없습니다.");
            return;
        }
        const cleanNew = norm(newQnum);
        if (!cleanNew) {
            modal.showErrorAlert("알림", "통합 문항번호를 입력해 주세요.");
            return;
        }
        const rows = dataState?.data || [];
        setMergeEditsById(prev => {
            const next = new Map(prev);
            rows.forEach(r => {
                if (norm(getMergeVal(r)) === oldGroupKey || r.id === targetRow.id) {
                    next.set(r.id, cleanNew);
                }
            });
            return next;
        });
        setMasterEditPopover(null);
    }, [dataState?.data, getMergeVal, hasEditPerm, modal, norm, setMergeEditsById]);

    const unmergeGroupFromPopover = useCallback((groupKey) => {
        unmergeGroup(groupKey);
        setMasterEditPopover(null);
    }, [unmergeGroup]);

    useEffect(() => {
        if (!masterEditPopover) return;
        const handleOutsideClick = () => {
            setMasterEditPopover(null);
        };
        const handleScroll = () => {
            setMasterEditPopover(null);
        };
        const timer = setTimeout(() => {
            document.addEventListener('click', handleOutsideClick);
            window.addEventListener('scroll', handleScroll, true);
        }, 10);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('click', handleOutsideClick);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, [masterEditPopover]);

    const ctxValue = useMemo(() => ({
        isExcluded, isLocked, isMergeRow, toggleExcluded, bulkSetExcluded,
        goOpenSetting, blockWhenDirty, bulkSetLock, toggleRowLock,
        dataWithProxiesLength: dataWithProxies.length,
        actions, getMergeVal, setMergeVal, mergeSavedBaseline, norm,
        hasEditPerm,
        hasManagePerm: hasPerm(userPerm, PERM.MANAGE),
        userAuth, userPerm,
        popupMode, setPopupMode, popupRow, setPopupRow, popupShow, setPopupShow,
        selectedRowIds, toggleRowSelect, toggleAllSelect, isAllSelected,
        linkingMasterRow, setLinkingMasterRow, startGroupingWithMaster, applyGroupToRow, unmergeRow, unmergeGroup, dupGroups,
        openMasterEditPopover,
        toggleGroupExpand, toggleGroupSelect, toggleGroupExcluded, toggleGroupLock,
        getMergeChanges, sendMergeAll: () => sendMergeAllRef.current?.()
    }), [isExcluded, isLocked, isMergeRow, toggleExcluded, bulkSetExcluded, goOpenSetting, blockWhenDirty, bulkSetLock, toggleRowLock, dataWithProxies.length, actions, getMergeVal, setMergeVal, mergeSavedBaseline, norm, hasEditPerm, userAuth, userPerm, popupMode, popupShow, popupRow, selectedRowIds, toggleRowSelect, toggleAllSelect, isAllSelected, linkingMasterRow, setLinkingMasterRow, startGroupingWithMaster, applyGroupToRow, unmergeRow, unmergeGroup, dupGroups, openMasterEditPopover, toggleGroupExpand, toggleGroupSelect, toggleGroupExcluded, toggleGroupLock, getMergeChanges]);

    const hasMergeChanges = useMemo(() => {
        return Object.keys(getMergeChanges()).length > 0 || !!linkingMasterRow;
    }, [getMergeChanges, linkingMasterRow, mergeEditsById]);

    const gridColumns = useMemo(() => {
        return [
            ...roots.map(renderLeafColumn),
            ...groups.map(g => {
                const inGroup = g.inGroup;
                const bySub = new Map();

                inGroup.forEach((c, idx) => {
                    const key = c.subgroup || "__root__";
                    const entry = bySub.get(key) || { cols: [], order: Number.POSITIVE_INFINITY, _idx: idx };
                    entry.cols.push(c);
                    const ord = Number.isFinite(c.order) ? c.order : 1e6;
                    entry.order = Math.min(entry.order, ord);
                    bySub.set(key, entry);
                });

                const items = [];
                const root = bySub.get("__root__");
                if (root) {
                    root.cols.forEach((c, i) => {
                        items.push({ type: "col", order: Number.isFinite(c.order) ? c.order : 1e6, _idx: i, col: c });
                    });
                    bySub.delete("__root__");
                }

                for (const [sub, entry] of bySub.entries()) {
                    const colsSorted = entry.cols.slice().sort((a, b) =>
                        (a.leafOrder ?? 0) - (b.leafOrder ?? 0)
                    );
                    items.push({ type: "sub", order: entry.order, _idx: entry._idx, sub, cols: colsSorted });
                }

                items.sort((a, b) => (a.order - b.order) || (a._idx - b._idx));
                return (
                    <Column
                        key={`grp:${g.key}`}
                        title={g.name}
                        headerCell={() => (
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "4px" }}>
                                {g.name}
                                {g.name === "응답 및 분석 현황" && (
                                    <span
                                        className="info-icon"
                                        data-tooltip={`응답 및 분석 현황|• 응답자수(명): 개별 단일 문항 응답 인원 (묶음 시 대표 문항 기준)\n• 총 응답자수(명): 문항 통합(묶음) 시 하위 문항 응답자 수 단순 합산\n• 분석 대상/완료 수(건): 중복 문구를 합친 고유 응답 건수 / 분류 완료 건수`}
                                    ></span>
                                )}
                                {(g.name === "ADMIN" || g.name === "관리") && (
                                    <span
                                        className="info-icon"
                                        data-tooltip={`관리|• ✓분석: 분석 할 문항만 체크\n• ✓제외: 분석 안 할 문항 체크\n• 분석보기 버튼: 각 문항별 카테고리 자동분류 페이지로 이동`}
                                    ></span>
                                )}
                                {(g.name === "EDIT" || g.name === "설정") && (
                                    <span
                                        className="info-icon"
                                        data-tooltip={`문항통합 · 수정 설정|• 문항통합: 동일 보기로 함께 분류할 문항(1·2·3순위 등)을 하나로 묶음\n  - 체크박스 2개 이상 선택 → 하단 [선택문항 통합]\n  - 또는 문항통합 칸에 같은 번호 입력 → [문항통합저장] 클릭\n• 수정(O/X): 분석 완료 문항의 수정 허용/잠금 설정`}
                                    ></span>
                                )}
                            </div>
                        )}
                    >
                        {items.map(it =>
                            it.type === "col"
                                ? renderLeafColumn(it.col)
                                : (
                                    <Column
                                        key={`sub:${g.name}:${it.sub}`}
                                        title={it.sub === "문항최종" ? "문항최종" : ""}
                                        headerClassName={[
                                            (it.sub === "문항최종" || it.sub === "문항통합저장")
                                                ? "sub-no-bottom-border"
                                                : "",
                                        ].filter(Boolean).join(" ")}
                                        headerCell={
                                            it.sub === "문항통합저장"
                                                ? () => (
                                                    <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", justifyContent: "center" }}>
                                                        <Button
                                                            className={hasMergeChanges ? "btnS btnType04 btn-merge-save-active" : "btnS btnType04"}
                                                            onClick={dataWithProxies.length === 0 ? undefined : actions.onHeaderMergeSave}
                                                            style={hasMergeChanges ? {
                                                                backgroundColor: '#fff7ed',
                                                                border: '1px solid #f97316',
                                                                color: '#ea580c',
                                                                fontWeight: '600',
                                                                fontSize: '12px',
                                                                cursor: 'pointer'
                                                            } : {
                                                                opacity: dataWithProxies.length === 0 ? 0.5 : 1,
                                                                cursor: dataWithProxies.length === 0 ? 'not-allowed' : 'pointer',
                                                                pointerEvents: dataWithProxies.length === 0 ? 'none' : 'auto'
                                                            }}
                                                        >
                                                            문항통합저장
                                                        </Button>
                                                    </div>
                                                )
                                                : undefined
                                        }
                                    >
                                        {it.cols.map(renderLeafColumn)}
                                    </Column>
                                )
                        )}
                    </Column>
                );
            })
        ];
    }, [roots, groups, visible, dataWithProxies.length, actions.onHeaderMergeSave, renderLeafColumn, hasMergeChanges]);

    return (
        <div className="pro-list-page">
            <style>{`
                /* 문항통합 그룹 좌측 세로 바 및 배경 틴트 스타일 */
                .tr-group-master-expanded td {
                    background-color: #fffbf5 !important;
                }
                .tr-group-master-expanded td:first-child {
                    border-left: 4px solid #ea580c !important;
                }

                .tr-group-child td {
                    background-color: #fafaf9 !important;
                }
                .tr-group-child td:first-child {
                    border-left: 4px solid #ea580c !important;
                }
                .tr-group-child:hover td {
                    background-color: #fff7ed !important;
                }

                .btn-merge-save-active {
                    background-color: #fff7ed !important;
                    border: 1px solid #f97316 !important;
                    color: #ea580c !important;
                    font-weight: 600 !important;
                    animation: mergeSaveActivePulse 2s infinite !important;
                    cursor: pointer !important;
                }
                @keyframes mergeSaveActivePulse {
                    0% {
                        box-shadow: 0 0 0 0 rgba(249, 115, 22, 0.5);
                    }
                    70% {
                        box-shadow: 0 0 0 6px rgba(249, 115, 22, 0);
                    }
                    100% {
                        box-shadow: 0 0 0 0 rgba(249, 115, 22, 0);
                    }
                }

                .badge-diff-pulse {
                    animation: badgeDiffPulse 2s ease-in-out infinite !important;
                }
                @keyframes badgeDiffPulse {
                    0%, 100% {
                        box-shadow: 0 0 0 0 rgba(225, 29, 72, 0.35);
                        border-color: #fecdd3;
                    }
                    50% {
                        box-shadow: 0 0 0 4px rgba(225, 29, 72, 0);
                        border-color: #f43f5e;
                    }
                }
            `}</style>
            <AiDataHeader
                title="문항 목록"
                tooltip={`문항 목록|체크박스를 이용한 선택문항 통합 & 통합해제 및 삭제 기능`}
            >
                {(!userAuth.includes("고객") && !userAuth.includes("일반")) && (
                    <>
                        <button
                            type="button"
                            onClick={handleStartHanqAnalysis}
                            style={{
                                height: '32px',
                                padding: '0 14px',
                                borderRadius: '7px',
                                border: 'none',
                                backgroundColor: '#f97316',
                                color: '#ffffff',
                                fontWeight: 700,
                                fontSize: '13px',
                                boxShadow: '0 2px 5px rgba(249, 115, 22, 0.25)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                            }}
                            onMouseEnter={(e) => {
                                e.currentTarget.style.backgroundColor = '#ea580c';
                                e.currentTarget.style.boxShadow = '0 3px 8px rgba(234, 88, 12, 0.35)';
                            }}
                            onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = '#f97316';
                                e.currentTarget.style.boxShadow = '0 2px 5px rgba(249, 115, 22, 0.25)';
                            }}
                        >
                            <Zap size={14} strokeWidth={2.5} />
                            <span>한큐분석</span>
                        </button>
                        <div style={{ width: '1px', height: '20px', backgroundColor: '#cbd5e1', margin: '0 2px', alignSelf: 'center', flexShrink: 0 }} />
                    </>
                )}
                {(!userAuth.includes("고객") && !userAuth.includes("일반") && !userAuth.includes("연구원")) && (
                    <DropdownMenu
                        label="데이터추출"
                        isPrimary={false}
                        items={[
                            {
                                text: '보기추출(개발자용)',
                                tooltip: `보기추출(개발자용)|웹제작·개발 담당자가 전체 문항의 보기 코드·레이블 구조를 확인하거나 일괄 보기등록 양식으로 활용하는 엑셀(open.xlsx) 파일입니다.`,
                                onClick: handleExportExcelDev
                            },
                            {
                                text: '보기추출(DP용)',
                                tooltip: `보기추출(DP용)|DP(데이터 처리/집계) 담당자가 집계 프로그램에 보기 코드·레이블을 반영할 때 사용하는 전용 텍스트(open.txt) 파일입니다.`,
                                onClick: handleExportExcelDP
                            },
                            { divider: true },
                            {
                                text: '응답추출(전체문항)',
                                tooltip: `응답추출(전체문항)|프로젝트 내 전체 오픈 문항의 응답자별(PID) 응답과 분류된 코드·보기 결과를 한 번에 내려받는 엑셀 파일입니다.`,
                                onClick: handleExportRaw
                            }
                        ]}
                    />
                )}
                {(!userAuth.includes("고객") && !userAuth.includes("일반")) && (() => {
                    const registerItems = [
                        { text: '문항등록', onClick: () => setShowRegisterPopup(true) }
                    ];
                    if (!userAuth.includes("연구원")) {
                        registerItems.push({ text: '보기등록(전체문항)', onClick: () => fileInputRef.current?.click() });
                    }
                    return (
                        <DropdownMenu
                            label="데이터등록"
                            isPrimary={false}
                            items={registerItems}
                        />
                    );
                })()}
            </AiDataHeader>

            <div className="pro-list-content" style={{ paddingBottom: selectedRowIds.size > 0 ? '48px' : '20px', transition: 'padding-bottom 0.2s ease' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', padding: '0 4px', flexWrap: 'wrap', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                        {(() => {
                            const parseStatsObj = (res) => {
                                if (!res) return { cStats: {}, sStats: {} };
                                let c = res.completed_stats;
                                let s = res.summary;

                                if (!c && res.resultjson) {
                                    let rj = res.resultjson;
                                    if (typeof rj === 'string') {
                                        try { rj = JSON.parse(rj); } catch (e) { rj = null; }
                                    }
                                    if (rj && typeof rj === 'object' && !Array.isArray(rj)) {
                                        c = rj.completed_stats || (rj.qm_completed !== undefined ? rj : null);
                                        s = rj.summary || s;
                                    }
                                }

                                if (!c && res.data) {
                                    let d = res.data;
                                    c = d.completed_stats || d.resultjson?.completed_stats;
                                    s = d.summary || d.resultjson?.summary;
                                }

                                return { cStats: c || {}, sStats: s || {} };
                            };

                            const { cStats, sStats } = parseStatsObj(proListApiResponse);

                            const qmCount = Number(cStats.qm_completed ?? cStats.survey_count ?? cStats.qm_count ?? 0);
                            const surveyonCount = Number(cStats.surveyon_completed ?? cStats.surveyon_count ?? 0);
                            const openRegisteredCount = Number(cStats.open_registered ?? cStats.open_registered_count ?? 0);
                            const aiWaitCount = Number(cStats.ai_wait_count ?? 0);
                            const diffCount = Number(cStats.diff_count ?? 0);
                            const hasDiff = cStats.has_diff ?? (diffCount > 0);

                            const totalQuestions = Number(sStats.total_questions ?? sStats.total_qnum_count ?? (dataState?.data?.length || 0));
                            const completedQuestions = Number(sStats.completed_questions ?? sStats.completed_qnum_count ?? 0);
                            const progressPct = totalQuestions > 0 ? Math.round((completedQuestions / totalQuestions) * 100) : 0;

                            return (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '13px', flexWrap: 'wrap' }}>
                                    {/* 총 완료자수 현황 */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span style={{ color: '#334155', fontWeight: 700 }}>총 완료자수</span>
                                        <span style={{ color: '#475569' }}>큐마DB <b style={{ color: '#0f172a', fontWeight: 800 }}>{qmCount.toLocaleString()}명</b></span>
                                        <span style={{ color: '#94a3b8' }}>·</span>
                                        <span style={{ color: '#475569' }}>설문온DB <b style={{ color: '#0f172a', fontWeight: 800 }}>{surveyonCount.toLocaleString()}명</b></span>
                                        <span style={{ color: '#94a3b8' }}>·</span>
                                        <span style={{ color: '#475569' }}>AI오픈등록수 <b style={{ color: '#0f172a', fontWeight: 800 }}>{openRegisteredCount.toLocaleString()}명</b></span>
                                        <span style={{ color: '#94a3b8' }}>·</span>
                                        <span style={{ color: aiWaitCount > 0 ? '#ea580c' : '#475569', fontWeight: aiWaitCount > 0 ? 700 : 400 }}>AI오픈대기수 <b style={{ color: aiWaitCount > 0 ? '#ea580c' : '#0f172a', fontWeight: 800 }}>{aiWaitCount.toLocaleString()}명</b></span>
                                        {aiWaitCount > 0 && (!userAuth.includes("고객") && !userAuth.includes("일반")) && (
                                            <button
                                                type="button"
                                                onClick={handleRegisterAiWait}
                                                title="AI오픈 대기 PID 등록하기"
                                                disabled={enterRegisterDb.isLoading}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '3px',
                                                    backgroundColor: '#ea580c',
                                                    border: '1px solid #ea580c',
                                                    color: '#ffffff',
                                                    fontSize: '12px',
                                                    fontWeight: 700,
                                                    padding: '2px 9px',
                                                    borderRadius: '12px',
                                                    cursor: enterRegisterDb.isLoading ? 'wait' : 'pointer',
                                                    boxShadow: '0 1px 3px rgba(234, 88, 12, 0.25)',
                                                    opacity: enterRegisterDb.isLoading ? 0.7 : 1
                                                }}
                                                onMouseOver={e => e.currentTarget.style.backgroundColor = '#c2410c'}
                                                onMouseOut={e => e.currentTarget.style.backgroundColor = '#ea580c'}
                                            >
                                                {enterRegisterDb.isLoading ? '등록 중...' : '등록하기'}
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            onClick={handleOpenPidDiffModal}
                                            className={hasDiff ? "badge-diff-pulse" : ""}
                                            style={hasDiff ? {
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                backgroundColor: '#fff1f2',
                                                border: '1px solid #fecdd3',
                                                color: '#e11d48',
                                                fontSize: '12px',
                                                fontWeight: 700,
                                                padding: '2px 8px',
                                                borderRadius: '12px',
                                                cursor: 'pointer',
                                                boxShadow: '0 1px 3px rgba(225, 29, 72, 0.12)',
                                                marginLeft: '2px'
                                            } : {
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                backgroundColor: '#f0fdf4',
                                                border: '1px solid #bbf7d0',
                                                color: '#15803d',
                                                fontSize: '12px',
                                                fontWeight: 700,
                                                padding: '2px 8px',
                                                borderRadius: '12px',
                                                cursor: 'pointer',
                                                boxShadow: '0 1px 2px rgba(21, 128, 61, 0.08)',
                                                marginLeft: '2px'
                                            }}
                                            title="완료자 PID 비교분석 상세 모달 열기"
                                        >
                                            {hasDiff ? (
                                                <>
                                                    <AlertTriangle size={12} style={{ color: '#e11d48' }} />
                                                    <span>차이</span>
                                                    <ChevronRight size={12} strokeWidth={2.5} style={{ marginRight: '-3px' }} />
                                                </>
                                            ) : (
                                                <>
                                                    <Check size={11} strokeWidth={3} style={{ color: '#16a34a' }} />
                                                    <span>일치</span>
                                                </>
                                            )}
                                        </button>
                                    </div>

                                    <div style={{ width: '1px', height: '14px', backgroundColor: '#94a3b8' }} />

                                    {/* 총 문항수 */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                        <span style={{ color: '#475569', fontWeight: 600 }}>총 문항수</span>
                                        <b style={{ color: '#0f172a', fontWeight: 800 }}>{totalQuestions}개</b>
                                    </div>

                                    <div style={{ width: '1px', height: '14px', backgroundColor: '#94a3b8' }} />

                                    {/* 완료 문항수 및 프로그레스 바 */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span style={{ color: '#475569', fontWeight: 600 }}>완료 문항수</span>
                                        <b style={{ color: '#0f172a', fontWeight: 800 }}>{completedQuestions} / {totalQuestions}개</b>
                                        <div style={{ width: '60px', height: '6px', backgroundColor: '#f1f5f9', borderRadius: '3px', overflow: 'hidden', border: '1px solid #cbd5e1' }}>
                                            <div style={{ width: `${progressPct}%`, backgroundColor: '#ea580c', height: '100%', borderRadius: '3px', transition: 'width 0.3s ease' }} />
                                        </div>
                                        <span style={{ color: '#334155', fontSize: '12px', fontWeight: 700 }}>{progressPct}%</span>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>

                    {/* 오른쪽 컨트롤: 토글 버튼 + 실시간 검색창 */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {/* 1번: 그룹 모두 펼치기 / 접기 토글 버튼 */}
                        {dupGroups.firstOfGroup.size > 0 && (() => {
                            const isExpanded = expandedGroupKeys.size > 0;
                            return (
                                <button
                                    type="button"
                                    onClick={toggleAllGroups}
                                    style={{
                                        height: '32px',
                                        padding: '0 10px',
                                        fontSize: '12px',
                                        fontWeight: isExpanded ? 500 : 600,
                                        borderRadius: '6px',
                                        border: isExpanded ? '1px solid #cbd5e1' : '1px solid #fdba74',
                                        backgroundColor: isExpanded ? '#ffffff' : '#fff7ed',
                                        color: isExpanded ? '#475569' : '#c2410c',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        transition: 'all 0.15s ease',
                                        boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)'
                                    }}
                                    title={isExpanded ? "모든 통합 문항 그룹 접기" : "모든 통합 문항 그룹 펼치기"}
                                >
                                    {isExpanded ? <Minus size={12} strokeWidth={2.5} /> : <Plus size={12} strokeWidth={2.5} />}
                                    <span style={{ fontSize: '12px' }}>{isExpanded ? "묶음 모두 접기" : "묶음 모두 펼치기"}</span>
                                </button>
                            );
                        })()}

                        {/* 실시간 검색창 */}
                        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                            <Search
                                size={14}
                                style={{
                                    position: 'absolute',
                                    left: '10px',
                                    color: '#94a3b8',
                                    pointerEvents: 'none'
                                }}
                            />
                            <input
                                type="text"
                                placeholder="문번호, 문항번호, 문항명 검색"
                                value={searchText}
                                onChange={(e) => setSearchText(e.target.value)}
                                style={{
                                    width: '250px',
                                    height: '32px',
                                    padding: '0 30px 0 30px',
                                    border: '1px solid #cbd5e1',
                                    borderRadius: '6px',
                                    fontSize: '12px',
                                    color: '#1e293b',
                                    backgroundColor: '#ffffff',
                                    outline: 'none',
                                    transition: 'all 0.2s ease',
                                    boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)'
                                }}
                                onFocus={(e) => e.target.style.borderColor = '#f97316'}
                                onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
                            />
                            {searchText && (
                                <button
                                    onClick={() => setSearchText("")}
                                    style={{
                                        position: 'absolute',
                                        right: '8px',
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        color: '#94a3b8',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        padding: '2px'
                                    }}
                                    title="검색어 지우기"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                <div className="pro-list-card">
                    <div className="cmn_gird_wrap">
                        <div id="grid_01" className="cmn_grid multihead">
                            <ProListGridContext.Provider value={ctxValue}>
                                <KendoGrid
                                    parentProps={{
                                        height: "100%",
                                        data: displayData,
                                        disableInternalSort: true,
                                        dataItemKey: dataItemKey,
                                        selectedState,
                                        setSelectedState,
                                        selectedField,
                                        idGetter,
                                        multiSelect: false,
                                        sortable: { mode: "multiple", allowUnsort: true },
                                        filterable: false,
                                        sortChange: ({ sort: next }) => {
                                            const nextRaw = (next || []).map(d => {
                                                const orig = Object.keys(proxyField).find(k => proxyField[k] === d.field);
                                                return { ...d, field: orig || d.field };
                                            });
                                            setSort(nextRaw ?? []);
                                            setGridSkip(0);
                                        },
                                        filterChange: ({ filter }) => {
                                            setFilter(filter ?? null);
                                            setGridSkip(0);
                                        },
                                        sort: mappedSort,
                                        filter: filter,
                                        columnVirtualization: false,
                                        scrollable: "virtual",
                                        rowHeight: 45,
                                        pageSize: 50,
                                        skip: gridSkip,
                                        onPageChange: (e) => setGridSkip(e.page.skip),
                                        rowRender: rowRender,
                                    }}
                                >
                                    {gridColumns}
                                </KendoGrid>
                            </ProListGridContext.Provider>
                        </div>
                    </div>
                </div>
            </div>

            {masterEditPopover && (
                <div
                    style={{
                        position: 'fixed',
                        top: `${masterEditPopover.top}px`,
                        left: `${masterEditPopover.left}px`,
                        zIndex: 999999,
                        backgroundColor: '#ffffff',
                        border: '1px solid #f97316',
                        borderRadius: '10px',
                        padding: '12px 14px',
                        boxShadow: '0 10px 25px -5px rgba(249, 115, 22, 0.25), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                        width: '250px',
                        boxSizing: 'border-box'
                    }}
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span style={{ fontSize: '12px', fontWeight: '700', color: '#ea580c' }}>✏️ 통합 문항번호 수정</span>
                        <button
                            onClick={() => setMasterEditPopover(null)}
                            style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '14px', cursor: 'pointer', padding: '0 2px' }}
                        >
                            ✕
                        </button>
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '8px', lineHeight: '1.4' }}>
                        통합 문항번호를 커스텀 수정하거나 그룹을 해제합니다.
                    </div>
                    <input
                        autoFocus
                        type="text"
                        value={masterEditInput}
                        onChange={(e) => setMasterEditInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') applyMasterCustomQnum(masterEditPopover.row, masterEditPopover.groupKey, masterEditInput);
                            if (e.key === 'Escape') setMasterEditPopover(null);
                        }}
                        style={{
                            width: '100%',
                            height: '30px',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            padding: '0 8px',
                            fontSize: '12px',
                            fontWeight: '600',
                            color: '#1e293b',
                            outline: 'none',
                            boxSizing: 'border-box',
                            marginBottom: '10px'
                        }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <button
                            onClick={() => unmergeGroupFromPopover(masterEditPopover.groupKey)}
                            style={{
                                backgroundColor: '#fef2f2',
                                border: '1px solid #fca5a5',
                                color: '#dc2626',
                                fontSize: '11px',
                                fontWeight: '600',
                                padding: '4px 8px',
                                borderRadius: '6px',
                                cursor: 'pointer'
                            }}
                        >
                            ↶ 전체 풀기
                        </button>
                        <div style={{ display: 'flex', gap: '4px' }}>
                            <button
                                onClick={() => setMasterEditPopover(null)}
                                style={{
                                    backgroundColor: '#f1f5f9',
                                    border: '1px solid #cbd5e1',
                                    color: '#475569',
                                    fontSize: '11px',
                                    fontWeight: '500',
                                    padding: '4px 10px',
                                    borderRadius: '6px',
                                    cursor: 'pointer'
                                }}
                            >
                                취소
                            </button>
                            <button
                                onClick={() => applyMasterCustomQnum(masterEditPopover.row, masterEditPopover.groupKey, masterEditInput)}
                                style={{
                                    backgroundColor: '#f97316',
                                    border: '1px solid #ea580c',
                                    color: '#ffffff',
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    padding: '4px 12px',
                                    borderRadius: '6px',
                                    cursor: 'pointer'
                                }}
                            >
                                적용
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {popupShow && (
                <ProListPopup
                    popupShow={popupShow}
                    setPopupShow={setPopupShow}
                    popupMode={popupMode}
                    popupRow={popupRow}
                    firstQnum={dataState?.data?.[0]?.merge_qnum}
                    onRefresh={handleSearch}
                />
            )}

            {showRegisterPopup && (
                <ProRegisterPopup
                    popupShow={showRegisterPopup}
                    setPopupShow={setShowRegisterPopup}
                    onRefresh={handleSearch}
                />
            )}

            {batchMergePopupShow && (
                <ProListBatchMergePopup
                    show={batchMergePopupShow}
                    onClose={() => setBatchMergePopupShow(false)}
                    selectedRows={batchMergeRows}
                    onConfirm={handleBatchMergeConfirm}
                />
            )}

            {batchEditQuestionPopupShow && (
                <ProListBatchQuestionEditPopup
                    show={batchEditQuestionPopupShow}
                    onClose={() => setBatchEditQuestionPopupShow(false)}
                    selectedRows={batchEditQuestionRows}
                    onConfirm={handleBatchEditQuestionConfirm}
                />
            )}

            {/* 한큐분석 공통 옵션 설정 모달 */}
            {showHanqOptionModal && (
                <HanqOptionModal
                    show={showHanqOptionModal}
                    onClose={() => setShowHanqOptionModal(false)}
                    projectnum={projectnum}
                    user={auth?.user?.userId || ""}
                    targetCount={hanqTargetQuestions.length}
                    onStartAnalysis={() => {
                        setShowHanqOptionModal(false);
                        setShowHanqProgressModal(true);
                    }}
                    sampleQnum={
                        dataState?.data?.[0]?.merge_qnum ||
                        dataState?.data?.[0]?.qnum ||
                        sessionStorage.getItem("qnum") ||
                        ""
                    }
                />
            )}

            {/* 한큐분석 통합 모달 (좌측: 공통 옵션 설정 / 우측: 자동 실행 큐 & 실시간 로그) */}
            {showHanqProgressModal && (
                <HanqProgressModal
                    show={showHanqProgressModal}
                    onClose={() => setShowHanqProgressModal(false)}
                    targetQuestions={hanqTargetQuestions}
                    projectnum={projectnum}
                    user={auth?.user?.userId || ""}
                    authToken={auth?.token}
                    onRefresh={handleSearch}
                    sampleQnum={
                        dataState?.data?.[0]?.merge_qnum ||
                        dataState?.data?.[0]?.qnum ||
                        sessionStorage.getItem("qnum") ||
                        ""
                    }
                />
            )}

            {/* 완료자 PID 비교분석 모달 */}
            {showPidDiffModal && (() => {
                const parsePidDiff = (res) => {
                    if (!res) return {};
                    let target = res;
                    if (res.resultjson) {
                        let rj = res.resultjson;
                        if (typeof rj === 'string') {
                            try { rj = JSON.parse(rj); } catch (e) { rj = null; }
                        }
                        if (rj && typeof rj === 'object' && !Array.isArray(rj)) {
                            target = { ...res, ...rj };
                        }
                    }
                    if (res.data) {
                        let d = res.data;
                        let rj = d.resultjson;
                        if (typeof rj === 'string') {
                            try { rj = JSON.parse(rj); } catch (e) { rj = null; }
                        }
                        if (rj && typeof rj === 'object' && !Array.isArray(rj)) {
                            target = { ...res, ...d, ...rj };
                        } else {
                            target = { ...res, ...d };
                        }
                    }
                    return target;
                };

                const dObj = parsePidDiff(pidDiffData);

                const surveyCount = Number(dObj?.survey_count ?? dObj?.qm_completed ?? 0);
                const surveyonCount = Number(dObj?.surveyon_count ?? dObj?.surveyon_completed ?? 0);
                const openRegisteredCount = Number(dObj?.open_registered_count ?? dObj?.open_registered ?? 0);
                const diffCount = Number(dObj?.diff_count ?? 0);

                const unregisteredOpen = dObj?.unregistered_open || dObj?.diff_list || [];
                const onlyInSurvey = dObj?.only_in_survey || [];
                const onlyInSurveyon = dObj?.only_in_surveyon || [];
                const onlyInOpen = dObj?.only_in_open || [];

                const tabs = [
                    { label: "AI오픈 대기 PID", list: unregisteredOpen, emptyMsg: "AI오픈 대기 PID가 없습니다. (등록 완료)" },
                    { label: "큐마DB 전용", list: onlyInSurvey, emptyMsg: "큐마DB 전용 PID가 없습니다. (설문온DB와 일치)" },
                    { label: "설문온DB 전용", list: onlyInSurveyon, emptyMsg: "설문온DB 전용 PID가 없습니다." },
                    { label: "오픈 전용", list: onlyInOpen, emptyMsg: "오픈 전용 PID가 없습니다." }
                ];
                const currentTab = tabs[pidDiffTab] || tabs[0];

                return (
                    <div
                        style={{
                            position: 'fixed',
                            top: 0, left: 0, right: 0, bottom: 0,
                            backgroundColor: 'rgba(0, 0, 0, 0.4)',
                            zIndex: 999999,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '20px'
                        }}
                        onClick={() => setShowPidDiffModal(false)}
                    >
                        <div
                            style={{
                                backgroundColor: '#ffffff',
                                borderRadius: '16px',
                                width: '640px',
                                maxWidth: '95vw',
                                display: 'flex',
                                flexDirection: 'column',
                                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.18)',
                                overflow: 'hidden'
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* 모달 헤더 */}
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '16px 24px 14px 24px',
                                borderBottom: '1px solid #e2e8f0'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <i
                                        aria-hidden="true"
                                        style={{
                                            display: "inline-block",
                                            width: "4px",
                                            height: "20px",
                                            borderRadius: "2px",
                                            background: "linear-gradient(135deg, #ff6b35 0%, #ff8c42 100%)",
                                            boxShadow: "0 2px 4px rgba(255, 107, 53, 0.28)",
                                            flexShrink: 0,
                                        }}
                                    />
                                    <span style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', lineHeight: 1.3 }}>완료자 PID 비교분석</span>
                                    {projectnum && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', padding: '2px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, backgroundColor: '#fff7ed', color: '#ea580c', border: '1px solid #fdba74' }}>
                                            {projectnum}
                                        </span>
                                    )}
                                </div>
                                <button
                                    onClick={() => setShowPidDiffModal(false)}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', padding: '4px', borderRadius: '4px' }}
                                    onMouseOver={e => e.currentTarget.style.color = '#0f172a'}
                                    onMouseOut={e => e.currentTarget.style.color = '#94a3b8'}
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            {/* 상단 완료자수 통계 요약 박스 */}
                            <div style={{
                                backgroundColor: '#f8fafc',
                                border: '1px solid #f1f5f9',
                                borderRadius: '10px',
                                padding: '12px 18px',
                                margin: '16px 24px 0 24px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                fontSize: '13px',
                                color: '#334155'
                            }}>
                                <span>큐마DB 완료: <b style={{ color: '#0f172a', fontWeight: 800 }}>{surveyCount.toLocaleString()}명</b></span>
                                <span style={{ color: '#cbd5e1' }}>|</span>
                                <span>설문온DB 완료: <b style={{ color: '#0f172a', fontWeight: 800 }}>{surveyonCount.toLocaleString()}명</b></span>
                                <span style={{ color: '#cbd5e1' }}>|</span>
                                <span>AI오픈등록수: <b style={{ color: '#0f172a', fontWeight: 800 }}>{openRegisteredCount.toLocaleString()}명</b></span>
                                <span style={{ color: '#cbd5e1' }}>|</span>
                                <span>차이 건수: <b style={{ color: diffCount > 0 ? '#dc2626' : '#16a34a', fontWeight: 800 }}>{diffCount.toLocaleString()}건</b></span>
                            </div>

                            {/* 탭 바 */}
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                padding: '0 24px',
                                marginTop: '16px',
                                borderBottom: '1px solid #e2e8f0',
                                gap: '20px'
                            }}>
                                {tabs.map((t, idx) => {
                                    const isActive = pidDiffTab === idx;
                                    return (
                                        <button
                                            key={idx}
                                            type="button"
                                            onClick={() => setPidDiffTab(idx)}
                                            style={{
                                                background: 'none',
                                                border: 'none',
                                                padding: '10px 4px',
                                                fontSize: '13.5px',
                                                fontWeight: isActive ? 700 : 500,
                                                color: isActive ? '#ea580c' : '#64748b',
                                                borderBottom: isActive ? '2.5px solid #ea580c' : '2.5px solid transparent',
                                                cursor: 'pointer',
                                                transition: 'all 0.15s ease',
                                                marginBottom: '-1px'
                                            }}
                                        >
                                            {t.label} ({t.list.length})
                                        </button>
                                    );
                                })}
                            </div>

                            {/* 탭 내 콘텐츠 박스 */}
                            <div style={{ padding: '20px 24px', flex: 1, minHeight: '200px', maxHeight: '300px', overflowY: 'auto' }}>
                                {currentTab.list.length === 0 ? (
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        height: '160px',
                                        color: '#94a3b8',
                                        fontSize: '13.5px',
                                        fontWeight: 500
                                    }}>
                                        {currentTab.emptyMsg}
                                    </div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                            <span style={{ fontSize: '12.5px', color: '#64748b', fontWeight: 600 }}>
                                                총 {currentTab.list.length}개의 PID 항목이 발견되었습니다.
                                            </span>
                                        </div>
                                        <div style={{
                                            display: 'flex',
                                            flexWrap: 'wrap',
                                            gap: '8px',
                                            padding: '14px',
                                            backgroundColor: '#f8fafc',
                                            borderRadius: '8px',
                                            border: '1px solid #f1f5f9',
                                            maxHeight: '220px',
                                            overflowY: 'auto'
                                        }}>
                                            {currentTab.list.map((pid, pIdx) => (
                                                <span
                                                    key={pIdx}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        padding: '4px 10px',
                                                        backgroundColor: '#ffffff',
                                                        border: '1px solid #e2e8f0',
                                                        borderRadius: '6px',
                                                        fontSize: '12px',
                                                        fontFamily: 'monospace',
                                                        fontWeight: 600,
                                                        color: '#1e293b',
                                                        boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                                                    }}
                                                >
                                                    {pid}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* 모달 하단 푸터 */}
                            <div style={{
                                padding: '14px 24px',
                                borderTop: '1px solid #f1f5f9',
                                backgroundColor: '#ffffff',
                                display: 'flex',
                                justifyContent: 'flex-end'
                            }}>
                                <button
                                    type="button"
                                    onClick={() => setShowPidDiffModal(false)}
                                    style={{
                                        backgroundColor: '#ea580c',
                                        color: '#ffffff',
                                        border: 'none',
                                        borderRadius: '8px',
                                        padding: '8px 24px',
                                        fontSize: '13px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        boxShadow: '0 2px 6px rgba(234, 88, 12, 0.3)',
                                        transition: 'all 0.15s ease'
                                    }}
                                    onMouseOver={e => e.currentTarget.style.backgroundColor = '#c2410c'}
                                    onMouseOut={e => e.currentTarget.style.backgroundColor = '#ea580c'}
                                >
                                    닫기
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* 하단 마우스 오버 / 누름(Active) 절제된 미세 피드백 스타일 */}
            <style>{`
                .bulk-dock-btn {
                    transition: all 0.15s ease !important;
                }
                .bulk-dock-btn:not(:disabled):hover {
                    transform: translateY(-1px) !important;
                }
                .bulk-dock-btn:not(:disabled):active {
                    transform: scale(0.98) !important;
                }

                .bulk-dock-btn-edit:not(:disabled):hover {
                    background-color: #c2410c !important;
                    color: #ffffff !important;
                    box-shadow: 0 4px 12px rgba(234, 88, 12, 0.4) !important;
                }
                .bulk-dock-btn-analysis:hover {
                    background-color: #f0f9ff !important;
                    border-color: #0284c7 !important;
                    box-shadow: 0 3px 8px rgba(2, 132, 199, 0.2) !important;
                }
                .bulk-dock-btn-exclude:hover {
                    background-color: #fef2f2 !important;
                    border-color: #dc2626 !important;
                    box-shadow: 0 3px 8px rgba(220, 38, 38, 0.2) !important;
                }
                .bulk-dock-btn-merge:not(:disabled):hover {
                    background-color: #ffedd5 !important;
                    border-color: #ea580c !important;
                    box-shadow: 0 3px 10px rgba(249, 115, 22, 0.25) !important;
                }
                .bulk-dock-btn-lock:hover {
                    background-color: #f8fafc !important;
                    border-color: #334155 !important;
                    box-shadow: 0 3px 8px rgba(51, 65, 85, 0.15) !important;
                }
                .bulk-dock-btn-close:hover {
                    background-color: #e2e8f0 !important;
                    color: #0f172a !important;
                }
            `}</style>

            {/* 하단 기능 그룹별 세로 구분선 적용 일괄 처리 닥 */}
            {selectedRowIds.size > 0 && (() => {
                const canWrite = hasPerm(userPerm, PERM.WRITE);
                const canManage = hasPerm(userPerm, PERM.MANAGE);

                return (
                    <div
                        className="floating-bulk-dock-container"
                        style={{
                            position: 'fixed',
                            bottom: '48px',
                            left: '50%',
                            transform: 'translateX(-50%)',
                            zIndex: 100,
                            backgroundColor: '#ffffff',
                            border: '1.5px solid #ea580c',
                            color: '#0f172a',
                            padding: '8px 18px',
                            borderRadius: '20px',
                            boxShadow: '0 16px 36px -4px rgba(234, 88, 12, 0.28), 0 4px 14px rgba(0, 0, 0, 0.06)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            fontSize: '13px',
                            fontWeight: 600,
                            animation: 'fadeInUp 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                            backdropFilter: 'blur(12px)'
                        }}
                    >
                        {/* 0. 선택 갯수 안내 */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', paddingRight: '10px', borderRight: (canWrite || canManage) ? '1.5px solid #cbd5e1' : 'none', height: '32px' }}>
                            <span style={{ backgroundColor: '#ea580c', color: '#ffffff', borderRadius: '12px', padding: '3px 9px', fontSize: '12px', fontWeight: 800, boxShadow: '0 2px 6px rgba(234, 88, 12, 0.35)' }}>
                                {selectedRowIds.size}
                            </span>
                            <span style={{ color: '#0f172a', fontWeight: 800, fontSize: '13px', letterSpacing: '-0.3px' }}>개 선택됨</span>
                        </div>

                        {/* 1. 핵심 편집 그룹: 문항수정 & 문항통합 (MANAGE 이상) */}
                        {canManage && (
                            <>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    {/* ✏️ 문항 수정 (Primary Filled Accent) */}
                                    <button
                                        type="button"
                                        className="bulk-dock-btn bulk-dock-btn-edit"
                                        onClick={handleBatchEditQuestionFromBar}
                                        disabled={selectedRowIds.size < 1}
                                        style={{
                                            height: '32px',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '6px',
                                            backgroundColor: selectedRowIds.size >= 1 ? '#ea580c' : '#f1f5f9',
                                            color: selectedRowIds.size >= 1 ? '#ffffff' : '#94a3b8',
                                            border: selectedRowIds.size >= 1 ? 'none' : '1.5px solid #cbd5e1',
                                            padding: '0 14px',
                                            borderRadius: '10px',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            cursor: selectedRowIds.size >= 1 ? 'pointer' : 'not-allowed',
                                            boxShadow: selectedRowIds.size >= 1 ? '0 3px 10px rgba(234, 88, 12, 0.35)' : 'none',
                                            boxSizing: 'border-box'
                                        }}
                                        title={selectedRowIds.size < 1 ? '수정할 문항을 선택해 주세요.' : '선택한 문항의 문항최종 일괄 수정'}
                                    >
                                        <Edit3 size={13} style={{ color: selectedRowIds.size >= 1 ? '#ffffff' : '#94a3b8' }} />
                                        <span>문항 수정</span>
                                    </button>

                                    {/* 🔗 선택문항 통합 (Soft Warm Tint + Accent Border) */}
                                    <button
                                        type="button"
                                        className="bulk-dock-btn bulk-dock-btn-merge"
                                        onClick={handleMergeSelectedFromBar}
                                        disabled={selectedRowIds.size < 2}
                                        style={{
                                            height: '32px',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '6px',
                                            backgroundColor: selectedRowIds.size >= 2 ? '#fff7ed' : '#f1f5f9',
                                            color: selectedRowIds.size >= 2 ? '#c2410c' : '#94a3b8',
                                            border: selectedRowIds.size >= 2 ? '1.5px solid #fdba74' : '1.5px solid #cbd5e1',
                                            padding: '0 14px',
                                            borderRadius: '10px',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            cursor: selectedRowIds.size >= 2 ? 'pointer' : 'not-allowed',
                                            boxShadow: selectedRowIds.size >= 2 ? '0 2px 6px rgba(234, 88, 12, 0.12)' : 'none',
                                            boxSizing: 'border-box'
                                        }}
                                        title={selectedRowIds.size < 2 ? '2개 이상의 문항을 선택하면 통합할 수 있습니다.' : '선택한 문항들을 하나의 그룹으로 통합'}
                                    >
                                        <Link size={13} style={{ color: selectedRowIds.size >= 2 ? '#ea580c' : '#94a3b8' }} />
                                        <span>선택문항 통합</span>
                                    </button>
                                </div>

                                {/* 구분 세로선 1 */}
                                <div style={{ width: '1px', height: '16px', backgroundColor: '#cbd5e1', margin: '0 3px' }} />
                            </>
                        )}

                        {/* 2. 상태 지정 그룹: 분석 지정 & 제외 지정 (WRITE 이상) */}
                        {canWrite && (
                            <>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    {/* ✓ 분석 지정 */}
                                    <button
                                        type="button"
                                        className="bulk-dock-btn bulk-dock-btn-analysis"
                                        onClick={() => handleBulkSetUseYn(false)}
                                        style={{
                                            height: '32px',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '5px',
                                            backgroundColor: '#f0f9ff',
                                            border: '1.5px solid #38bdf8',
                                            color: '#0284c7',
                                            padding: '0 13px',
                                            borderRadius: '10px',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            boxSizing: 'border-box'
                                        }}
                                        title="선택한 문항을 분석 대상으로 지정"
                                    >
                                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                            <circle cx="12" cy="12" r="10"></circle>
                                            <polyline points="9 12 11.5 14.5 15.5 9.5"></polyline>
                                        </svg>
                                        <span>분석 지정</span>
                                    </button>

                                    {/* 🚫 제외 지정 */}
                                    <button
                                        type="button"
                                        className="bulk-dock-btn bulk-dock-btn-exclude"
                                        onClick={() => handleBulkSetUseYn(true)}
                                        style={{
                                            height: '32px',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '5px',
                                            backgroundColor: '#fef2f2',
                                            border: '1.5px solid #fca5a5',
                                            color: '#dc2626',
                                            padding: '0 13px',
                                            borderRadius: '10px',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            boxSizing: 'border-box'
                                        }}
                                        title="선택한 문항을 분석 제외 대상으로 지정"
                                    >
                                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                            <circle cx="12" cy="12" r="10"></circle>
                                            <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line>
                                        </svg>
                                        <span>제외 지정</span>
                                    </button>
                                </div>

                                {/* 구분 세로선 2 */}
                                <div style={{ width: '1px', height: '16px', backgroundColor: '#cbd5e1', margin: '0 3px' }} />
                            </>
                        )}

                        {/* 3. 유틸리티 그룹: 잠금 & 해제 (MANAGE 이상) */}
                        {canManage && (
                            <>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    {/* 🔒 잠금 */}
                                    <button
                                        type="button"
                                        className="bulk-dock-btn bulk-dock-btn-lock"
                                        onClick={() => handleBulkSetLockSelected(true)}
                                        style={{
                                            height: '32px',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '5px',
                                            backgroundColor: '#f8fafc',
                                            border: '1.5px solid #94a3b8',
                                            color: '#1e293b',
                                            padding: '0 12px',
                                            borderRadius: '10px',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            boxSizing: 'border-box'
                                        }}
                                        title="선택한 문항 잠금"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                                            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                                        </svg>
                                        <span>잠금</span>
                                    </button>

                                    {/* 🔓 해제 */}
                                    <button
                                        type="button"
                                        className="bulk-dock-btn bulk-dock-btn-lock"
                                        onClick={() => handleBulkSetLockSelected(false)}
                                        style={{
                                            height: '32px',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '5px',
                                            backgroundColor: '#f8fafc',
                                            border: '1.5px solid #94a3b8',
                                            color: '#1e293b',
                                            padding: '0 12px',
                                            borderRadius: '10px',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            boxSizing: 'border-box'
                                        }}
                                        title="선택한 문항 잠금 해제"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                                            <path d="M7 11V7a5 5 0 0 1 9.9-1"></path>
                                        </svg>
                                        <span>해제</span>
                                    </button>
                                </div>

                                {/* 구분 세로선 3 */}
                                <div style={{ width: '1px', height: '16px', backgroundColor: '#cbd5e1', margin: '0 3px' }} />
                            </>
                        )}

                        {/* 4. 위험 그룹: 삭제 (MANAGE 이상) */}
                        {canManage && (
                            <>
                                <button
                                    type="button"
                                    className="bulk-dock-btn bulk-dock-btn-delete"
                                    onClick={handleDeleteSelected}
                                    style={{
                                        height: '32px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '5px',
                                        backgroundColor: '#fff1f2',
                                        border: '1.5px solid #fda4af',
                                        color: '#e11d48',
                                        padding: '0 12px',
                                        borderRadius: '10px',
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        boxSizing: 'border-box'
                                    }}
                                    title="선택한 문항 삭제"
                                >
                                    <Trash2 size={13} style={{ color: '#e11d48' }} />
                                    <span>삭제</span>
                                </button>

                                {/* 구분 세로선 4 */}
                                <div style={{ width: '1px', height: '16px', backgroundColor: '#cbd5e1', margin: '0 3px' }} />
                            </>
                        )}

                        {/* 5. 선택 해제 / 닫기 */}
                        <button
                            type="button"
                            className="bulk-dock-btn bulk-dock-btn-close"
                            onClick={() => setSelectedRowIds(new Set())}
                            style={{
                                height: '32px',
                                width: '32px',
                                background: '#f1f5f9',
                                border: '1.5px solid #94a3b8',
                                color: '#0f172a',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: 0,
                                borderRadius: '50%',
                                boxSizing: 'border-box'
                            }}
                            title="선택 초기화"
                        >
                            <X size={14} />
                        </button>
                    </div>
                );
            })()}
        </div>
    );
};

export default React.memo(ProListGridRenderer);
