import React, { useMemo, useState, useRef, useEffect } from 'react';
import { DropDownList } from '@progress/kendo-react-dropdowns';
import { Check, ChevronDown, ChevronUp, AlertTriangle, Search, X } from 'lucide-react';

const MERGE_MODE_OPTIONS = [
    { value: 'response_base', text: '중복응답 포함 응답수 Base (행 합계 100%)' },
    { value: 'respondent_sum', text: '응답자 Base · 중복응답 합산 (%)' },
    { value: 'respondent_net', text: '응답자 Base · 중복제거 Net (%)' },
];

export const FAMILY_META = {
    scale: { label: '척도', cls: 'scale', badgeBg: '#f0fdf4', badgeBorder: '#dcfce7', badgeText: '#15803d' },
    rank: { label: '순위', cls: 'rank', badgeBg: '#fdf4ff', badgeBorder: '#fae8ff', badgeText: '#a21caf' },
    numeric: { label: '숫자오픈', cls: 'open-num', badgeBg: '#ecfeff', badgeBorder: '#bae6fd', badgeText: '#0e7490' },
    choice: { label: '단일·복수', cls: 'single', badgeBg: '#fff7ed', badgeBorder: '#ffedd5', badgeText: '#c2410c' }
};

export function getComboVarBadgeProps(v) {
    const fam = v?.question_family || 'choice';
    if (fam === 'scale') {
        return {
            cls: 'scale',
            text: v?.scale_max ? `${v.scale_max}점척도` : '척도',
        };
    }
    if (fam === 'rank') {
        return {
            cls: 'rank',
            text: v?.max_rank ? `순위(${v.max_rank})` : '순위',
        };
    }
    if (fam === 'numeric') {
        return {
            cls: 'open-num',
            text: '숫자오픈',
        };
    }
    return {
        cls: 'single',
        text: '단일·복수',
    };
}

const SPLIT_METRIC_NAME_MAP = {
    top: 'Top',
    mid: 'Mid',
    bot: 'Bot',
    mean: '평균',
    top_bot_diff: 'Top-Bot 차이',
    nps: 'NPS',
    sd: '표준편차',
    std: '표준편차',
    median: '중앙값',
    mode: '최빈값',
    min: '최솟값',
    max: '최댓값',
    valid_n: '사례수(N)',
    n: '사례수(N)',
    merge: '비교합산',
    col_merge: '비교합산',
    diff: '비교차이',
    ratio: '전환비율',
    conversion_ratio: '전환비율',
    base_responses: '기본응답',
    base: '기본응답',
    wscore: '가중점수',
    weighted_score: '가중점수',
};

export function formatSplitMetricLabel(splitKey, tbl, sourceVarMap) {
    const raw = String(splitKey || '').trim();
    if (!raw) {
        return tbl?.title || tbl?.entry?.table_name || '표';
    }
    if (SPLIT_METRIC_NAME_MAP[raw]) return SPLIT_METRIC_NAME_MAP[raw];

    if (raw.startsWith('var_')) {
        const vid = raw.slice(4);
        const v = sourceVarMap?.get?.(vid);
        if (v) return v.spss_name || v.label || vid;
    }
    const directVar = sourceVarMap?.get?.(raw);
    if (directVar) return directVar.spss_name || directVar.label || raw;

    const cumMatch = raw.match(/^cum_(\d+)$/);
    if (cumMatch) {
        return cumMatch[1] === '1' ? '1순위' : `1~${cumMatch[1]}순위`;
    }
    const singleMatch = raw.match(/^single_(\d+)$/);
    if (singleMatch) {
        return `단독 ${singleMatch[1]}순위`;
    }

    if (raw.startsWith('zero_excluded_')) {
        const sub = raw.replace('zero_excluded_', '');
        return `0제외 ${SPLIT_METRIC_NAME_MAP[sub] || sub}`;
    }
    if (raw.startsWith('zero_included_')) {
        const sub = raw.replace('zero_included_', '');
        return `0포함 ${SPLIT_METRIC_NAME_MAP[sub] || sub}`;
    }

    const titleStr = String(tbl?.title || tbl?.entry?.table_name || '');
    const parenMatch = titleStr.match(/\(([^()]+)\)\s*$/);
    if (parenMatch) {
        const inner = parenMatch[1].trim();
        const innerVar = sourceVarMap?.get?.(inner);
        if (innerVar) return innerVar.spss_name || innerVar.label || inner;
        return inner;
    }

    return raw;
}

export function extractBaseMismatchInfo(rawMismatch) {
    if (!rawMismatch) return null;
    if (rawMismatch === true) {
        return {
            hasMismatch: true,
            tooltip: '조합된 문항 간 응답 모수(Base)가 서로 다릅니다.',
        };
    }
    if (typeof rawMismatch === 'string' && rawMismatch.trim() !== '') {
        return {
            hasMismatch: true,
            tooltip: rawMismatch.trim(),
        };
    }
    if (typeof rawMismatch === 'object') {
        if (rawMismatch.mismatch === false || rawMismatch.is_mismatch === false) return null;
        const msg = rawMismatch.summary || rawMismatch.message || rawMismatch.detail || '조합된 문항 간 응답 모수(Base)가 서로 다릅니다.';
        return {
            hasMismatch: true,
            tooltip: String(msg),
        };
    }
    return null;
}

export const COMBO_SHARED_CSS = `
.srt-combo-pane-card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
    display: flex;
    flex-direction: column;
    overflow: hidden;
}
.srt-combo-pane-header {
    height: 44px;
    padding: 0 14px;
    border-bottom: 1px solid #e2e8f0;
    background: #ffffff;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-shrink: 0;
}
.srt-combo-step-badge {
    width: 20px;
    height: 20px;
    border-radius: 5px;
    background: var(--srt-primary-50, #eff6ff);
    border: 1px solid var(--srt-primary-200, #bfdbfe);
    color: var(--srt-primary-700, #1d4ed8);
    font-size: 11.5px;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}
.srt-combo-seg-btn {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 8px 10px;
    border-radius: 7px;
    border: 1px solid #e2e8f0;
    background: #ffffff;
    cursor: pointer;
    text-align: left;
    transition: border-color 0.15s, background-color 0.15s;
}
.srt-combo-seg-btn:hover:not(:disabled) {
    border-color: var(--srt-primary-200, #bfdbfe);
    background: color-mix(in srgb, var(--srt-primary-50, #eff6ff) 45%, #ffffff);
}
.srt-combo-seg-btn.active {
    border: 1px solid var(--srt-primary-400, #60a5fa);
    background: color-mix(in srgb, var(--srt-primary-50, #eff6ff) 55%, #ffffff);
}
.srt-combo-family-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 3px;
    background: #f1f5f9;
    padding: 3px;
    border-radius: 7px;
}
.srt-combo-family-tab {
    height: 28px;
    border-radius: 5px;
    border: 1px solid transparent;
    background: transparent;
    color: #64748b;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0 6px;
}
.srt-combo-family-tab:hover:not(.active) {
    color: #1e293b;
    background: rgba(255, 255, 255, 0.65);
}
.srt-combo-family-tab.active {
    background: #ffffff;
    border-color: var(--srt-primary-200, #bfdbfe);
    color: var(--srt-primary-700, #1d4ed8);
    font-weight: 700;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
}
.srt-combo-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 4px 10px;
    border-radius: 999px;
    border: 1px solid #e2e8f0;
    background: #ffffff;
    color: #64748b;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    line-height: 1.3;
}
.srt-combo-pill:hover:not(:disabled) {
    border-color: var(--srt-primary-200, #bfdbfe);
    background: color-mix(in srgb, var(--srt-primary-50, #eff6ff) 50%, #ffffff);
    color: var(--srt-primary-700, #1d4ed8);
}
.srt-combo-pill.active {
    border-color: var(--srt-primary-300, #93c5fd);
    background: var(--srt-primary-50, #eff6ff);
    color: var(--srt-primary-700, #1d4ed8);
    font-weight: 700;
}
.srt-combo-primary-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 0 16px;
    height: 36px;
    border-radius: 7px;
    border: 1px solid var(--srt-primary-500, #3b82f6);
    background: var(--srt-primary-500, #3b82f6);
    color: var(--srt-on-primary, #ffffff);
    font-size: 13px;
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;
}
.srt-combo-primary-btn:hover:not(:disabled) {
    background: var(--srt-primary-600, #2563eb);
    border-color: var(--srt-primary-600, #2563eb);
}
.srt-combo-primary-btn:disabled {
    background: #f1f5f9;
    border-color: #e2e8f0;
    color: #94a3b8;
    opacity: 1;
    cursor: not-allowed;
}
.srt-combo-outline-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 0 12px;
    height: 32px;
    border-radius: 6px;
    border: 1px solid #cbd5e1;
    background: #ffffff;
    color: #334155;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
}
.srt-combo-outline-btn:hover:not(:disabled) {
    border-color: var(--srt-primary-400, #60a5fa);
    color: var(--srt-primary-700, #1d4ed8);
    background: var(--srt-primary-50, #eff6ff);
}
.srt-combo-section-box {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 12px;
}
.srt-combo-pane-card .question-type-badge.open-num,
.srt-combo-modal-root .question-type-badge.open-num {
    background: #ecfeff;
    color: #0e7490;
    border: 1px solid #bae6fd;
}
.srt-combo-num-input {
    text-align: center;
    padding: 0 4px;
    border: 1px solid #cbd5e1;
    border-radius: 5px;
    font-size: 12px;
    font-weight: 600;
    color: #0f172a;
    background: #ffffff;
    box-sizing: border-box;
    outline: none;
    -moz-appearance: textfield;
}
.srt-combo-num-input:focus:not(:disabled) {
    border-color: var(--srt-primary-400, #60a5fa);
}
.srt-combo-num-input::-webkit-outer-spin-button,
.srt-combo-num-input::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
}
.srt-combo-preview-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
    background: #ffffff;
}
.srt-combo-preview-table th {
    background: color-mix(in srgb, var(--srt-primary-50, #eff6ff) 55%, #f8fafc);
    color: #0f172a;
    font-weight: 700;
    padding: 7px 10px;
    border: 1px solid #cbd5e1;
    text-align: center;
    white-space: nowrap;
}
.srt-combo-preview-table td {
    padding: 6px 10px;
    border: 1px solid #e2e8f0;
    color: #1e293b;
    vertical-align: middle;
}
.srt-combo-preview-table tr.is-base-row td {
    background: #f8fafc;
    font-weight: 700;
}
.srt-combo-preview-table tr.is-stat-row td {
    background: color-mix(in srgb, var(--srt-primary-50, #eff6ff) 35%, #ffffff);
    font-weight: 600;
}
.srt-combo-preview-table tr.is-group-tier1 td {
    background: #f1f5f9;
    font-weight: 700;
    color: #0f172a;
}
.srt-combo-preview-table tr.is-group-tier2 td {
    background: #f8fafc;
    font-weight: 700;
    color: #1e293b;
}
.srt-combo-preview-table tr.has-thick-top td {
    border-top: 1.5px solid #94a3b8;
}
.srt-combo-ddl.k-dropdownlist {
    width: 100% !important;
    height: 30px !important;
    min-height: 30px !important;
    border-radius: 6px !important;
    border: 1px solid #cbd5e1 !important;
    background: #ffffff !important;
    font-size: 12px !important;
    font-weight: 500 !important;
    color: #0f172a !important;
    box-shadow: none !important;
    outline: none !important;
    cursor: pointer !important;
    user-select: none !important;
    -webkit-user-select: none !important;
    caret-color: transparent !important;
}
.srt-combo-ddl.k-dropdownlist *,
.srt-combo-ddl-popup * {
    user-select: none !important;
    -webkit-user-select: none !important;
    caret-color: transparent !important;
    outline: none !important;
    cursor: pointer !important;
}
.srt-combo-ddl.k-dropdownlist:hover,
.srt-combo-ddl.k-dropdownlist.k-focus,
.srt-combo-ddl.k-dropdownlist:focus-within {
    border-color: var(--srt-primary-400, #60a5fa) !important;
}
.srt-combo-ddl.k-dropdownlist > .k-input-inner,
.srt-combo-ddl.k-dropdownlist .k-input-inner {
    padding: 0 2px 0 9px !important;
    font-size: 12px !important;
}
.srt-combo-ddl.k-dropdownlist > .k-input-inner > .k-input-value-text,
.srt-combo-ddl.k-dropdownlist .k-input-value-text {
    font-size: 12px !important;
    font-weight: 500 !important;
    color: #0f172a !important;
}
html body .srt-combo-ddl.k-dropdownlist.k-picker > button,
html body .srt-combo-ddl.k-dropdownlist .k-input-button,
html[data-srt-brand] body .srt-combo-ddl.k-dropdownlist.k-picker > button,
html[data-srt-brand] body .srt-combo-ddl.k-dropdownlist .k-input-button {
    width: 28px !important;
    min-width: 28px !important;
    height: 100% !important;
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat center !important;
    -webkit-mask: none !important;
    mask: none !important;
    border: none !important;
    box-shadow: none !important;
    opacity: 1 !important;
    visibility: visible !important;
    flex-shrink: 0 !important;
}
html body .srt-combo-ddl.k-dropdownlist .k-input-button > * {
    display: none !important;
}
.k-animation-container.srt-combo-ddl-popup,
.k-animation-container:has(.srt-combo-ddl-popup) {
    z-index: 10060 !important;
    border: none !important;
    box-shadow: none !important;
    background: transparent !important;
}
.k-animation-container > .srt-combo-ddl-popup.k-popup,
.srt-combo-ddl-popup.k-popup {
    border-radius: 7px !important;
    border: 1px solid var(--srt-primary-300, #93c5fd) !important;
    background: #ffffff !important;
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.05) !important;
    padding: 3px !important;
    overflow: hidden !important;
}
.srt-combo-ddl-popup .k-list,
.srt-combo-ddl-popup .k-list-content,
.srt-combo-ddl-popup .k-list-ul {
    border: none !important;
    background: transparent !important;
    box-shadow: none !important;
}
.srt-combo-ddl-popup .k-list-item {
    font-size: 12px !important;
    min-height: 28px !important;
    padding: 5px 9px !important;
    border-radius: 5px !important;
    color: #1e293b !important;
}
.srt-combo-ddl-popup .k-list-item:hover,
.srt-combo-ddl-popup .k-item.k-state-hover {
    background: var(--srt-primary-50, #eff6ff) !important;
    color: var(--srt-primary-700, #1d4ed8) !important;
}
.srt-combo-ddl-popup .k-list-item.k-selected,
.srt-combo-ddl-popup .k-item.k-state-selected {
    background: var(--srt-primary-100, #dbeafe) !important;
    color: var(--srt-primary-800, #1e40af) !important;
    font-weight: 700 !important;
}
`;

/** 전역 common.css의 input[type=checkbox] 숨김 규칙 영향을 받지 않는 브랜드 테마 체크박스 */
export const ComboCheckbox = ({ checked, onChange, label, subColor = '#1e293b', fontWeight = 600, disabled = false, wrap = false }) => (
    <div
        role="checkbox"
        aria-checked={Boolean(checked)}
        onClick={(e) => {
            e.stopPropagation();
            if (!disabled) onChange?.(!checked);
        }}
        style={{
            display: wrap ? 'flex' : 'inline-flex',
            width: wrap ? '100%' : undefined,
            alignItems: 'center',
            gap: '8px',
            cursor: disabled ? 'not-allowed' : 'pointer',
            userSelect: 'none',
            opacity: disabled ? 0.5 : 1,
            whiteSpace: wrap ? 'normal' : 'nowrap',
            minWidth: 0,
        }}
    >
        <span style={{
            width: '16px',
            height: '16px',
            borderRadius: '4px',
            border: checked ? '1.5px solid var(--srt-primary-500, #3b82f6)' : '1.5px solid #cbd5e1',
            background: checked ? 'var(--srt-primary-500, #3b82f6)' : '#ffffff',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            transition: 'background-color 0.12s, border-color 0.12s',
        }}>
            {checked && <Check size={11} color="var(--srt-on-primary, #ffffff)" strokeWidth={3.2} />}
        </span>
        {label && (
            <span style={{
                fontSize: '12.5px',
                fontWeight,
                color: subColor,
                lineHeight: wrap ? 1.38 : 1.3,
                ...(wrap ? { flex: 1, minWidth: 0, wordBreak: 'keep-all', overflowWrap: 'anywhere' } : {}),
            }}>
                {label}
            </span>
        )}
    </div>
);

export function computeDefaultScaleBands(scaleMin = 1, scaleMax = 5, reverse = false) {
    const min = Number.isFinite(Number(scaleMin)) ? Number(scaleMin) : 1;
    const max = Number.isFinite(Number(scaleMax)) && Number(scaleMax) >= min ? Number(scaleMax) : Math.max(5, min + 4);
    const span = max - min + 1;

    let lowBandMax = min + 1;
    let highBandMin = max - 1;

    if (span <= 3) {
        lowBandMax = min;
        highBandMin = max;
    } else if (span === 4) {
        lowBandMax = min + 1;
        highBandMin = max - 1;
    } else if (span >= 10) {
        lowBandMax = min + 2;
        highBandMin = max - 2;
    }

    const midMin = Math.min(max, lowBandMax + 1);
    const midMax = Math.max(min, highBandMin - 1);
    const hasValidMid = midMin <= midMax;

    if (reverse) {
        return {
            include_mid: hasValidMid,
            scale_min: min,
            scale_max: max,
            reverse: true,
            top_min: min,
            top_max: lowBandMax,
            mid_min: hasValidMid ? midMin : min,
            mid_max: hasValidMid ? midMax : min,
            bot_min: highBandMin,
            bot_max: max,
        };
    }

    return {
        include_mid: hasValidMid,
        scale_min: min,
        scale_max: max,
        reverse: false,
        top_min: highBandMin,
        top_max: max,
        mid_min: hasValidMid ? midMin : Math.ceil((min + max) / 2),
        mid_max: hasValidMid ? midMax : Math.ceil((min + max) / 2),
        bot_min: min,
        bot_max: lowBandMax,
    };
}

export function buildDefaultRankWeights(maxRank = 3) {
    const m = Math.max(1, Math.min(20, Number(maxRank) || 3));
    const weights = {};
    for (let r = 1; r <= m; r++) {
        weights[String(r)] = m - r + 1;
    }
    return weights;
}

function isDefaultRankWeights(weightsObj, expectedMaxRank) {
    if (!weightsObj || typeof weightsObj !== 'object') return true;
    const keys = Object.keys(weightsObj);
    if (keys.length === 0) return true;
    const m = Math.max(1, Number(expectedMaxRank) || keys.length);
    if (keys.length !== m) return false;
    for (let r = 1; r <= m; r++) {
        if (Number(weightsObj[String(r)]) !== m - r + 1) return false;
    }
    return true;
}

export function createDefaultComboSpec(defaultBannerId = '') {
    const scaleBands = computeDefaultScaleBands(1, 5, false);
    return {
        id: '',
        name: '',
        question_family: 'choice',
        source_var_ids: [],
        layout_mode: 'by_banner',
        output_mode: 'combined',
        banners: defaultBannerId ? [defaultBannerId] : [],
        stub_label_overrides: {},
        banner_label_overrides: {},
        split_title_overrides: {},
        placement_mode: 'auto',
        scale_options: {
            include_top: true,
            include_mid: true,
            include_bot: true,
            include_mean: true,
            include_top_bot_diff: false,
            include_nps: false,
            ...scaleBands,
            side_by_side_axis: 'vars_in_rows',
            column_group_order: 'by_question',
        },
        rank_options: {
            cumulative_ranks: [1, 2, 3],
            single_ranks: [],
            include_weighted_score: true,
            rank_weights: buildDefaultRankWeights(3),
            preserve_group_subtotals: true,
            multi_var_mode: 'auto',
            column_group_order: 'by_question',
            include_diff: false,
            reverse_diff_order: false,
        },
        numeric_options: {
            include_mean: true,
            include_sd: false,
            include_median: false,
            include_mode: false,
            include_min: false,
            include_max: false,
            include_valid_n: false,
            side_by_side_axis: 'vars_in_rows',
            exclude_zero: false,
            show_zero_included_alongside: false,
        },
        choice_options: {
            include_base_responses: true,
            preserve_group_subtotals: true,
            include_merge: false,
            merge_mode: 'response_base',
            include_diff: false,
            reverse_diff_order: false,
            diff_compare_mode: 'sequential',
            diff_reference_var_id: null,
            include_conversion_ratio: false,
        },
        sort_options: {
            sort_by: 'code',
            direction: 'asc',
            target_column_key: 'auto',
            section_mode: 'per_section',
            anchor_section_key: 'auto',
        },
        updated_at: null,
    };
}

export function normalizeComboSpec(rawSpec, defaultBannerId = '') {
    const base = createDefaultComboSpec(defaultBannerId);
    if (!rawSpec || typeof rawSpec !== 'object') return base;

    const layoutMode = rawSpec.layout_mode === 'side_by_side' ? 'side_by_side' : 'by_banner';
    const outputMode = layoutMode === 'side_by_side'
        ? 'combined'
        : (rawSpec.output_mode === 'split' ? 'split' : 'combined');

    return {
        ...base,
        ...rawSpec,
        id: String(rawSpec.id ?? ''),
        name: String(rawSpec.name ?? ''),
        question_family: ['scale', 'rank', 'numeric', 'choice'].includes(rawSpec.question_family)
            ? rawSpec.question_family
            : base.question_family,
        source_var_ids: Array.isArray(rawSpec.source_var_ids) ? [...rawSpec.source_var_ids] : [],
        layout_mode: layoutMode,
        output_mode: outputMode,
        banners: Array.isArray(rawSpec.banners)
            ? [...rawSpec.banners]
            : (defaultBannerId ? [defaultBannerId] : []),
        stub_label_overrides: rawSpec.stub_label_overrides && typeof rawSpec.stub_label_overrides === 'object'
            ? { ...rawSpec.stub_label_overrides }
            : {},
        banner_label_overrides: rawSpec.banner_label_overrides && typeof rawSpec.banner_label_overrides === 'object'
            ? { ...rawSpec.banner_label_overrides }
            : {},
        split_title_overrides: rawSpec.split_title_overrides && typeof rawSpec.split_title_overrides === 'object'
            ? { ...rawSpec.split_title_overrides }
            : {},
        placement_mode: rawSpec.placement_mode || 'auto',
        scale_options: {
            ...base.scale_options,
            ...(rawSpec.scale_options || {}),
        },
        rank_options: {
            ...base.rank_options,
            ...(rawSpec.rank_options || {}),
            preserve_group_subtotals: rawSpec.rank_options?.preserve_group_subtotals !== false,
            cumulative_ranks: Array.isArray(rawSpec.rank_options?.cumulative_ranks)
                ? [...rawSpec.rank_options.cumulative_ranks]
                : base.rank_options.cumulative_ranks,
            single_ranks: Array.isArray(rawSpec.rank_options?.single_ranks)
                ? [...rawSpec.rank_options.single_ranks]
                : base.rank_options.single_ranks,
            rank_weights: rawSpec.rank_options?.rank_weights && typeof rawSpec.rank_options.rank_weights === 'object'
                ? { ...rawSpec.rank_options.rank_weights }
                : base.rank_options.rank_weights,
        },
        numeric_options: {
            ...base.numeric_options,
            ...(rawSpec.numeric_options || {}),
        },
        choice_options: {
            ...base.choice_options,
            ...(rawSpec.choice_options || {}),
            preserve_group_subtotals: rawSpec.choice_options?.preserve_group_subtotals !== false,
            include_merge: Boolean(rawSpec.choice_options?.include_merge),
            merge_mode: ['response_base', 'respondent_sum', 'respondent_net'].includes(rawSpec.choice_options?.merge_mode)
                ? rawSpec.choice_options.merge_mode
                : 'response_base',
        },
        sort_options: (() => {
            const rs = rawSpec.sort_options && typeof rawSpec.sort_options === 'object' ? rawSpec.sort_options : {};
            const sb = ['code', 'value', 'label'].includes(rs.sort_by) ? rs.sort_by : 'code';
            const dir = ['asc', 'desc'].includes(rs.direction) ? rs.direction : (sb === 'value' ? 'desc' : 'asc');
            return {
                sort_by: sb,
                direction: dir,
                target_column_key: rs.target_column_key ? String(rs.target_column_key) : 'auto',
                section_mode: rs.section_mode === 'anchor_section' ? 'anchor_section' : 'per_section',
                anchor_section_key: rs.anchor_section_key ? String(rs.anchor_section_key) : 'auto',
            };
        })(),
    };
}

export function applySourceVarSelectionToSpec(prevSpec, nextVarIds, sourceVarMap, defaultBannerId = '', opts = {}) {
    const cleanIds = Array.from(new Set((nextVarIds || []).filter(Boolean)));
    const prevIds = prevSpec?.source_var_ids || [];
    const selectedVars = cleanIds.map(id => sourceVarMap.get(id)).filter(Boolean);

    if (selectedVars.length === 0) {
        return {
            ...prevSpec,
            source_var_ids: [],
        };
    }

    const firstVar = selectedVars[0];
    const inferDetectedFamily = () => {
        if (opts.forcedFamily) return opts.forcedFamily;
        if (selectedVars.every(v => v.question_family === 'rank')) return 'rank';
        if (selectedVars.every(v => v.question_family === 'numeric')) return 'numeric';
        if (selectedVars.every(v => v.question_family === 'scale')) return 'scale';
        return 'choice';
    };
    const detectedFamily = inferDetectedFamily();
    const familyChanged = detectedFamily !== prevSpec.question_family || prevIds.length === 0;

    let nextLayoutMode = prevSpec.layout_mode || 'by_banner';
    if (opts.fromRecommendedBundle && detectedFamily === 'rank' && cleanIds.length >= 2) {
        nextLayoutMode = 'side_by_side';
    }
    const nextOutputMode = nextLayoutMode === 'side_by_side' ? 'combined' : (prevSpec.output_mode || 'combined');

    let nextScaleOptions = { ...prevSpec.scale_options };
    let nextRankOptions = { ...prevSpec.rank_options };
    let nextNumericOptions = { ...prevSpec.numeric_options };
    let nextChoiceOptions = { ...prevSpec.choice_options };

    if (detectedFamily === 'scale') {
        const numericScaleOpts = Array.isArray(firstVar.options)
            ? firstVar.options.filter(o => o && o.value !== null && o.value !== undefined && !String(o.key ?? '').startsWith('grp:') && !String(o.key ?? '').startsWith('grp_'))
            : [];
        const sMin = firstVar.scale_min ?? (numericScaleOpts.length > 0 ? Number(numericScaleOpts[0]?.value ?? 1) : 1);
        const sMax = firstVar.scale_max ?? (numericScaleOpts.length > 0 ? Number(numericScaleOpts[numericScaleOpts.length - 1]?.value ?? numericScaleOpts.length) : 5);
        const isRev = Boolean(firstVar.reverse);

        if (familyChanged || nextScaleOptions.scale_min !== sMin || nextScaleOptions.scale_max !== sMax) {
            const bands = computeDefaultScaleBands(sMin, sMax, isRev);
            nextScaleOptions = {
                ...nextScaleOptions,
                ...bands,
            };
        }
    } else if (detectedFamily === 'rank') {
        const maxRank = Math.max(
            1,
            ...selectedVars.map(v => Number(v.max_rank) || 3)
        );
        const prevSelectedVars = prevIds.map(id => sourceVarMap?.get?.(id)).filter(Boolean);
        const prevMaxRank = prevSelectedVars.length > 0
            ? Math.max(1, ...prevSelectedVars.map(v => Number(v.max_rank) || 3))
            : (Object.keys(nextRankOptions.rank_weights || {}).length || 3);
        const shouldResetWeights = familyChanged
            || prevIds.length === 0
            || (maxRank !== prevMaxRank && isDefaultRankWeights(nextRankOptions.rank_weights, prevMaxRank));

        if (familyChanged || prevIds.length === 0) {
            const defaultCumCount = Math.min(3, maxRank);
            const defaultCum = Array.from({ length: defaultCumCount }, (_, idx) => idx + 1);
            nextRankOptions = {
                ...nextRankOptions,
                cumulative_ranks: defaultCum,
                single_ranks: [],
                rank_weights: buildDefaultRankWeights(maxRank),
            };
        } else {
            let nextWeights;
            if (shouldResetWeights) {
                nextWeights = buildDefaultRankWeights(maxRank);
            } else {
                nextWeights = {};
                for (let r = 1; r <= maxRank; r++) {
                    nextWeights[String(r)] = nextRankOptions.rank_weights?.[String(r)] !== undefined
                        ? Number(nextRankOptions.rank_weights[String(r)])
                        : Math.max(1, maxRank - r + 1);
                }
            }
            nextRankOptions = {
                ...nextRankOptions,
                cumulative_ranks: (nextRankOptions.cumulative_ranks || []).filter(r => r <= maxRank),
                single_ranks: (nextRankOptions.single_ranks || []).filter(r => r <= maxRank),
                rank_weights: nextWeights,
            };
        }
    } else if (detectedFamily === 'choice') {
        if (cleanIds.length >= 2 && prevIds.length < 2) {
            nextChoiceOptions.include_diff = true;
        } else if (cleanIds.length < 2) {
            nextChoiceOptions.include_merge = false;
            nextChoiceOptions.include_diff = false;
            nextChoiceOptions.include_conversion_ratio = false;
            if (!nextChoiceOptions.include_base_responses) {
                nextChoiceOptions.include_base_responses = true;
            }
        }
        if (!nextChoiceOptions.diff_reference_var_id || !cleanIds.includes(nextChoiceOptions.diff_reference_var_id)) {
            nextChoiceOptions.diff_reference_var_id = cleanIds[0] || null;
        }
    }

    const nextBanners = Array.isArray(prevSpec.banners) && prevSpec.banners.length > 0
        ? prevSpec.banners
        : (defaultBannerId ? [defaultBannerId] : []);

    const prevSortOptions = prevSpec.sort_options || {
        sort_by: 'code',
        direction: 'asc',
        target_column_key: 'auto',
        section_mode: 'per_section',
        anchor_section_key: 'auto',
    };
    const nextSortOptions = (familyChanged || nextLayoutMode !== prevSpec.layout_mode)
        ? {
            ...prevSortOptions,
            target_column_key: 'auto',
            anchor_section_key: 'auto',
        }
        : { ...prevSortOptions };

    return {
        ...prevSpec,
        question_family: detectedFamily,
        source_var_ids: cleanIds,
        layout_mode: nextLayoutMode,
        output_mode: nextOutputMode,
        banners: nextBanners,
        scale_options: nextScaleOptions,
        rank_options: nextRankOptions,
        numeric_options: nextNumericOptions,
        choice_options: nextChoiceOptions,
        sort_options: nextSortOptions,
    };
}

export function validateComboSpec(spec) {
    if (!spec || !Array.isArray(spec.source_var_ids) || spec.source_var_ids.length === 0) {
        return {
            valid: false,
            scaleOverlapError: null,
            message: '요약표를 구성할 원천 문항을 최소 1개 이상 선택해주세요.',
        };
    }

    const fam = spec.question_family;
    if (fam === 'scale') {
        const so = spec.scale_options || {};
        if (!so.include_top && !so.include_mid && !so.include_bot && !so.include_mean && !so.include_top_bot_diff && !so.include_nps) {
            return {
                valid: false,
                scaleOverlapError: null,
                message: '척도 요약 지표를 최소 1개 이상 선택해주세요.',
            };
        }

        const activeBands = [];
        if (so.include_top) activeBands.push({ key: 'top', label: 'Top', min: Number(so.top_min), max: Number(so.top_max) });
        if (so.include_mid) activeBands.push({ key: 'mid', label: 'Mid', min: Number(so.mid_min), max: Number(so.mid_max) });
        if (so.include_bot) activeBands.push({ key: 'bot', label: 'Bot', min: Number(so.bot_min), max: Number(so.bot_max) });

        for (const band of activeBands) {
            if (!Number.isFinite(band.min) || !Number.isFinite(band.max)) {
                const msg = `${band.label} 구간의 최소/최대 점수를 숫자로 입력해주세요.`;
                return { valid: false, scaleOverlapError: msg, message: msg };
            }
            if (band.min > band.max) {
                const msg = `${band.label} 구간의 시작 점수(${band.min})가 끝 점수(${band.max})보다 큽니다.`;
                return { valid: false, scaleOverlapError: msg, message: msg };
            }
        }

        for (let i = 0; i < activeBands.length; i++) {
            for (let j = i + 1; j < activeBands.length; j++) {
                const a = activeBands[i];
                const b = activeBands[j];
                if (a.min <= b.max && b.min <= a.max) {
                    const msg = `${a.label}(${a.min}~${a.max}점) 구간과 ${b.label}(${b.min}~${b.max}점) 구간이 겹칩니다. 겹치지 않도록 조정해주세요.`;
                    return { valid: false, scaleOverlapError: msg, message: msg };
                }
            }
        }
    } else if (fam === 'rank') {
        const ro = spec.rank_options || {};
        const hasCum = Array.isArray(ro.cumulative_ranks) && ro.cumulative_ranks.length > 0;
        const hasSingle = Array.isArray(ro.single_ranks) && ro.single_ranks.length > 0;
        if (!hasCum && !hasSingle && !ro.include_weighted_score) {
            return {
                valid: false,
                scaleOverlapError: null,
                message: '순위 요약 지표(누적 순위, 단독 순위, 가중점수 중 하나)를 최소 1개 이상 선택해주세요.',
            };
        }
    } else if (fam === 'numeric') {
        const no = spec.numeric_options || {};
        if (!no.include_mean && !no.include_sd && !no.include_median && !no.include_mode && !no.include_min && !no.include_max && !no.include_valid_n) {
            return {
                valid: false,
                scaleOverlapError: null,
                message: '숫자 요약 통계 지표를 최소 1개 이상 선택해주세요.',
            };
        }
    } else if (fam === 'choice') {
        const co = spec.choice_options || {};
        if (!co.include_base_responses && !co.include_merge && !co.include_diff && !co.include_conversion_ratio) {
            return {
                valid: false,
                scaleOverlapError: null,
                message: '선택형 요약 출력 항목(기본 응답, 비교합산, 비교차이, 전환비율 중 하나)을 최소 1개 이상 선택해주세요.',
            };
        }
    }

    return { valid: true, scaleOverlapError: null, message: '' };
}

function buildMergedHeaderRuns(columns, field, parentFields = []) {
    const runs = [];
    let i = 0;
    while (i < columns.length) {
        const val = columns[i]?.[field] ?? null;
        let j = i + 1;
        while (j < columns.length) {
            const sameVal = (columns[j]?.[field] ?? null) === val;
            const sameParents = parentFields.every(pf => (columns[j]?.[pf] ?? null) === (columns[i]?.[pf] ?? null));
            if (!sameVal || !sameParents) break;
            j++;
        }
        runs.push({
            label: val,
            colSpan: j - i,
            startIndex: i,
        });
        i = j;
    }
    return runs;
}

export const ComboPreviewTable = React.memo(({ tableResult, displayPolicy = { show_n: true, show_percent: true } }) => {
    const columns = tableResult?.columns || [];
    const rows = tableResult?.rows || [];

    const hasLabel3 = useMemo(() => columns.some(c => c?.label3 !== null && c?.label3 !== undefined && String(c.label3).trim() !== ''), [columns]);
    const hasLabel2 = useMemo(() => columns.some(c => c?.label2 !== null && c?.label2 !== undefined && String(c.label2).trim() !== ''), [columns]);

    const label3Runs = useMemo(() => (hasLabel3 ? buildMergedHeaderRuns(columns, 'label3', []) : []), [columns, hasLabel3]);
    const label2Runs = useMemo(() => (hasLabel2 ? buildMergedHeaderRuns(columns, 'label2', hasLabel3 ? ['label3'] : []) : []), [columns, hasLabel2, hasLabel3]);

    const showRowL3 = useMemo(() => rows.some(r => r?.label3 !== null && r?.label3 !== undefined && String(r.label3).trim() !== ''), [rows]);
    const showRowL2 = useMemo(() => rows.some(r => r?.label2 !== null && r?.label2 !== undefined && String(r.label2).trim() !== ''), [rows]);

    const { rowSpansL3, rowSpansL2 } = useMemo(() => {
        const spans3 = {};
        const spans2 = {};
        if (showRowL3) {
            let i = 0;
            while (i < rows.length) {
                let j = i + 1;
                while (j < rows.length && (rows[j]?.label3 ?? '') === (rows[i]?.label3 ?? '')) j++;
                spans3[i] = j - i;
                i = j;
            }
        }
        if (showRowL2) {
            let i = 0;
            while (i < rows.length) {
                let j = i + 1;
                while (
                    j < rows.length &&
                    (rows[j]?.label3 ?? '') === (rows[i]?.label3 ?? '') &&
                    (rows[j]?.label2 ?? '') === (rows[i]?.label2 ?? '')
                ) {
                    j++;
                }
                spans2[i] = j - i;
                i = j;
            }
        }
        return { rowSpansL3: spans3, rowSpansL2: spans2 };
    }, [rows, showRowL3, showRowL2]);

    if (columns.length === 0 && rows.length === 0) {
        return (
            <div style={{
                height: '100%',
                minHeight: '220px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                border: '1px dashed #cbd5e1',
                borderRadius: '8px',
                background: '#f8fafc',
                color: '#64748b',
                padding: '24px'
            }}>
                <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#334155' }}>
                    실시간 교차표 미리보기 대기 중
                </span>
                <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                    좌측에서 추천 문항 묶음 또는 원천 문항을 선택하면 즉시 계산됩니다.
                </span>
            </div>
        );
    }

    const headerRowCount = 1 + (hasLabel3 ? 1 : 0) + (hasLabel2 ? 1 : 0);
    const stubColCount = 1 + (showRowL3 ? 1 : 0) + (showRowL2 ? 1 : 0);

    const renderCellContent = (row, cell) => {
        if (!cell || cell.is_na === true || cell.cell_type === 'na') {
            return <span style={{ fontSize: '12px', color: '#94a3b8' }}>-</span>;
        }

        const isBase = row.row_role === 'base' || row.type === 'base' || cell.is_base === true;
        if (isBase) {
            const cnt = Number(cell.count ?? cell.n ?? 0);
            return (
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                    ({Number.isFinite(cnt) ? cnt.toLocaleString() : '0'})
                </span>
            );
        }

        const isStat = cell.cell_type === 'stat' || row.row_role === 'stat';
        if (isStat) {
            if (cell.value === null || cell.value === undefined || Number.isNaN(Number(cell.value))) {
                return <span style={{ fontSize: '12px', color: '#94a3b8' }}>-</span>;
            }
            const statType = String(cell.stat_type || row.stat_type || '').toLowerCase();
            if (statType === 'n') {
                return (
                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#0f172a' }}>
                        {Math.round(Number(cell.value)).toLocaleString()}
                    </span>
                );
            }
            const numVal = Number(cell.value);
            const digits = (statType === 'nps' || statType === 'diff' || statType === 'ratio') ? 1 : 2;
            const formatted = numVal.toLocaleString(undefined, {
                minimumFractionDigits: digits,
                maximumFractionDigits: digits,
            });
            const postfix = cell.postfix ?? '';
            return (
                <span style={{
                    fontSize: '12px',
                    fontWeight: 600,
                    color: (statType === 'diff' && numVal < 0) ? '#dc2626' : ((statType === 'diff' && numVal > 0) ? 'var(--srt-primary-700, #1d4ed8)' : '#0f172a')
                }}>
                    {statType === 'diff' && numVal > 0 ? `+${formatted}` : formatted}{postfix}
                </span>
            );
        }

        const pct = cell.percent ?? cell.pct;
        const cnt = cell.count ?? cell.n;
        const showPct = displayPolicy.show_percent !== false && pct !== null && pct !== undefined;
        const showN = displayPolicy.show_n !== false && cnt !== null && cnt !== undefined;

        if (!showPct && !showN) {
            return <span style={{ fontSize: '12px', color: '#94a3b8' }}>-</span>;
        }

        const isGroup = row.row_role === 'group';

        return (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', lineHeight: 1.25 }}>
                {showPct && (
                    <span style={{ fontSize: '12px', fontWeight: isGroup ? 700 : 600, color: isGroup ? '#0f172a' : '#1e293b' }}>
                        {Number(pct).toFixed(1)}%
                    </span>
                )}
                {showN && (
                    <span style={{ fontSize: '11px', fontWeight: isGroup ? 600 : 400, color: '#64748b' }}>
                        ({Math.round(Number(cnt)).toLocaleString()})
                    </span>
                )}
            </div>
        );
    };

    return (
        <div style={{ display: 'inline-block', minWidth: '100%' }}>
            <table className="srt-combo-preview-table" style={{ width: 'max-content', minWidth: '100%' }}>
                <thead>
                    <tr>
                        <th rowSpan={headerRowCount} colSpan={stubColCount} style={{ minWidth: '140px', textAlign: 'left', paddingLeft: '12px' }}>
                            항목
                        </th>
                        {hasLabel3 ? (
                            label3Runs.map((run, idx) => (
                                <th key={`l3_${idx}`} colSpan={run.colSpan}>
                                    {run.label || '-'}
                                </th>
                            ))
                        ) : hasLabel2 ? (
                            label2Runs.map((run, idx) => (
                                <th key={`l2_top_${idx}`} colSpan={run.colSpan}>
                                    {run.label || '-'}
                                </th>
                            ))
                        ) : (
                            columns.map((col) => (
                                <th key={col.key}>{col.label || col.key}</th>
                            ))
                        )}
                    </tr>
                    {hasLabel3 && hasLabel2 && (
                        <tr>
                            {label2Runs.map((run, idx) => (
                                <th key={`l2_${idx}`} colSpan={run.colSpan}>
                                    {run.label || '-'}
                                </th>
                            ))}
                        </tr>
                    )}
                    {(hasLabel3 || hasLabel2) && (
                        <tr>
                            {columns.map((col) => (
                                <th key={col.key}>{col.label || col.key}</th>
                            ))}
                        </tr>
                    )}
                </thead>
                <tbody>
                    {rows.map((row, rIdx) => {
                        const isBase = row.row_role === 'base' || row.type === 'base';
                        const isStat = row.row_role === 'stat';
                        const isGroup = row.row_role === 'group';
                        const groupCls = isGroup ? (Number(row.tier) === 2 ? 'is-group-tier2' : 'is-group-tier1') : '';
                        const thickTopCls = (row.line === 'thick' || row.line === 'double') ? 'has-thick-top' : '';
                        const trClass = [
                            isBase ? 'is-base-row' : (isStat ? 'is-stat-row' : groupCls),
                            thickTopCls,
                        ].filter(Boolean).join(' ');
                        return (
                            <tr key={row.key || `r_${rIdx}`} className={trClass}>
                                {showRowL3 && rowSpansL3[rIdx] && (
                                    <td rowSpan={rowSpansL3[rIdx]} style={{ fontWeight: 600, background: '#f8fafc', whiteSpace: 'nowrap' }}>
                                        {row.label3 || ''}
                                    </td>
                                )}
                                {showRowL2 && rowSpansL2[rIdx] && (
                                    <td rowSpan={rowSpansL2[rIdx]} style={{ fontWeight: 600, background: '#f8fafc', whiteSpace: 'nowrap' }}>
                                        {row.label2 || ''}
                                    </td>
                                )}
                                <td style={{
                                    fontWeight: (isBase || isStat || isGroup) ? 700 : 500,
                                    whiteSpace: 'nowrap',
                                    background: isBase ? '#f8fafc' : undefined
                                }}>
                                    {row.label}
                                </td>
                                {columns.map((col) => {
                                    const cell = row.cells?.[col.key];
                                    return (
                                        <td key={col.key} style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                            {renderCellContent(row, cell)}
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

export const ComboConfigCenterPanel = ({
    spec,
    onChangeSpec,
    bannerCandidates = [],
    sourceVariables = [],
    previewTables = [],
    validation,
}) => {
    const [bannerSearch, setBannerSearch] = useState('');
    const [isBannerDropdownOpen, setIsBannerDropdownOpen] = useState(false);
    const [isSplitTitleOpen, setIsSplitTitleOpen] = useState(false);
    const [isBannerOverrideOpen, setIsBannerOverrideOpen] = useState(false);
    const [isStubOverrideOpen, setIsStubOverrideOpen] = useState(false);
    const bannerDropdownRef = useRef(null);

    useEffect(() => {
        if (!isBannerDropdownOpen) return;
        const handleOutside = (e) => {
            if (bannerDropdownRef.current && !bannerDropdownRef.current.contains(e.target)) {
                setIsBannerDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [isBannerDropdownOpen]);

    const sourceVarMap = useMemo(() => {
        const m = new Map();
        (sourceVariables || []).forEach(v => {
            if (v?.id) m.set(v.id, v);
        });
        return m;
    }, [sourceVariables]);

    const selectedVars = useMemo(
        () => (spec.source_var_ids || []).map(id => sourceVarMap.get(id)).filter(Boolean),
        [spec.source_var_ids, sourceVarMap]
    );

    const maxDetectedRank = useMemo(() => {
        if (selectedVars.length === 0) return 3;
        return Math.max(1, ...selectedVars.map(v => Number(v.max_rank) || 3));
    }, [selectedVars]);

    const { bannerGroupItems, questionGroupItems } = useMemo(() => {
        const kw = bannerSearch.trim().toLowerCase();
        const bList = [];
        const qList = [];
        (bannerCandidates || []).forEach(c => {
            if (!c || !c.id) return;
            if (kw) {
                const text = `${c.spss_name || ''} ${c.label || ''} ${c.id || ''}`.toLowerCase();
                if (!text.includes(kw)) return;
            }
            if (c.group === 'banner') bList.push(c);
            else qList.push(c);
        });
        return { bannerGroupItems: bList, questionGroupItems: qList };
    }, [bannerCandidates, bannerSearch]);

    const bannerOverrideFields = useMemo(() => {
        const seen = new Map();
        (previewTables || []).forEach(tbl => {
            const cols = tbl?.entry?.result?.columns || [];
            cols.forEach(col => {
                if (col.label3_override_key && !seen.has(col.label3_override_key)) {
                    seen.set(col.label3_override_key, {
                        key: col.label3_override_key,
                        tier: '3단 헤더',
                        original: col.original_label3 || col.label3 || col.label3_override_key,
                    });
                }
                if (col.label2_override_key && !seen.has(col.label2_override_key)) {
                    seen.set(col.label2_override_key, {
                        key: col.label2_override_key,
                        tier: '2단 헤더',
                        original: col.original_label2 || col.label2 || col.label2_override_key,
                    });
                }
                if (col.override_key && !seen.has(col.override_key)) {
                    seen.set(col.override_key, {
                        key: col.override_key,
                        tier: '열 라벨',
                        original: col.original_label || col.label || col.override_key,
                    });
                }
            });
        });
        return Array.from(seen.values());
    }, [previewTables]);

    const so = spec.scale_options || {};
    const ro = spec.rank_options || {};
    const no = spec.numeric_options || {};
    const co = spec.choice_options || {};

    const { mergeFormulaText, diffFormulaText, reverseDiffFormulaText } = useMemo(() => {
        const codes = selectedVars.map(v => v.spss_name || v.id);
        let mergeText = 'A + B';
        if (codes.length === 2 || codes.length === 3) {
            mergeText = codes.join(' + ');
        } else if (codes.length >= 4) {
            mergeText = `${codes[0]} + ${codes[1]} 외 ${codes.length - 2}`;
        }

        let fwdDiff = 'B - A';
        let revDiff = 'A - B';
        if (codes.length === 2) {
            fwdDiff = `${codes[1]} - ${codes[0]}`;
            revDiff = `${codes[0]} - ${codes[1]}`;
        } else if (codes.length >= 3) {
            fwdDiff = `${codes[1]} - ${codes[0]} 외`;
            revDiff = `${codes[0]} - ${codes[1]} 외`;
        }
        return {
            mergeFormulaText: mergeText,
            diffFormulaText: co.reverse_diff_order ? revDiff : fwdDiff,
            reverseDiffFormulaText: revDiff,
        };
    }, [selectedVars, co.reverse_diff_order]);

    const stubOverrideFields = useMemo(() => {
        const items = [];
        const seen = new Set();

        const showGroupSubtotals = spec.question_family === 'choice'
            ? co.preserve_group_subtotals !== false
            : (spec.question_family === 'rank' ? ro.preserve_group_subtotals !== false : false);

        selectedVars.forEach(v => {
            if (!seen.has(v.id)) {
                seen.add(v.id);
                items.push({
                    key: v.id,
                    badge: v.spss_name || v.id,
                    original: v.label || v.spss_name || v.id,
                });
            }
            if (Array.isArray(v.options)) {
                v.options.forEach(opt => {
                    const rawOptKey = String(opt.key ?? opt.value ?? '');
                    const isGroupOpt = rawOptKey.startsWith('grp:') || rawOptKey.startsWith('grp_');
                    if (isGroupOpt && !showGroupSubtotals) {
                        return;
                    }
                    const optKey = `opt:${opt.key ?? opt.value}`;
                    if (!seen.has(optKey)) {
                        seen.add(optKey);
                        items.push({
                            key: optKey,
                            badge: isGroupOpt ? '그룹소계' : `보기 ${opt.key ?? opt.value}`,
                            original: opt.label || String(opt.value ?? ''),
                        });
                    }
                });
            }
        });

        if (spec.question_family === 'choice' && spec.layout_mode === 'by_banner' && selectedVars.length >= 2) {
            if (co.include_merge && !seen.has('metric:merge')) {
                seen.add('metric:merge');
                items.push({
                    key: 'metric:merge',
                    badge: '구분',
                    original: `비교합산 (${mergeFormulaText})`,
                });
            }
            if (co.include_diff && !seen.has('metric:diff')) {
                seen.add('metric:diff');
                items.push({
                    key: 'metric:diff',
                    badge: '구분',
                    original: `비교차이 (${diffFormulaText})`,
                });
            }
            if (co.include_conversion_ratio && !seen.has('metric:ratio')) {
                seen.add('metric:ratio');
                items.push({
                    key: 'metric:ratio',
                    badge: '구분',
                    original: '전환비율 (B ÷ A %)',
                });
            }
        }

        (previewTables || []).forEach(tbl => {
            const rows = tbl?.entry?.result?.rows || [];
            rows.forEach(r => {
                if (!r || r.row_role === 'base' || r.type === 'base') return;
                if (r.row_role === 'group' && !showGroupSubtotals) return;
                const candKey = r.override_key || (r.row_role === 'stat' && r.stat_type ? `metric:${r.stat_type}` : null);
                if (candKey && !seen.has(candKey)) {
                    seen.add(candKey);
                    items.push({
                        key: candKey,
                        badge: r.row_role === 'group' ? '그룹소계' : (r.row_role === 'stat' ? '지표' : '행'),
                        original: r.original_label || r.label || candKey,
                    });
                }
            });
        });

        return items;
    }, [
        selectedVars,
        previewTables,
        spec.question_family,
        spec.layout_mode,
        co.preserve_group_subtotals,
        co.include_merge,
        co.include_diff,
        co.include_conversion_ratio,
        ro.preserve_group_subtotals,
        mergeFormulaText,
        diffFormulaText,
    ]);

    const splitMetricKeys = useMemo(() => {
        const list = [];
        (previewTables || []).forEach(tbl => {
            if (tbl?.split_metric_key) {
                list.push({
                    key: tbl.split_metric_key,
                    shortLabel: formatSplitMetricLabel(tbl.split_metric_key, tbl, sourceVarMap),
                    defaultTitle: tbl.title || tbl.entry?.table_name || tbl.split_metric_key,
                });
            }
        });
        return list;
    }, [previewTables, sourceVarMap]);

    const selectedBannerItems = useMemo(() => {
        const candMap = new Map();
        (bannerCandidates || []).forEach(c => {
            if (c?.id) candMap.set(c.id, c);
        });
        return (spec.banners || []).map(id => {
            const c = candMap.get(id);
            if (!c) return { id, text: id };
            const text = c.group === 'question' && c.spss_name && c.label && !String(c.label).startsWith(c.spss_name)
                ? `${c.spss_name}. ${c.label}`
                : (c.label || c.spss_name || c.id);
            return { id, text };
        });
    }, [spec.banners, bannerCandidates]);

    const updateSpec = (patch) => {
        onChangeSpec(prev => {
            const merged = { ...prev, ...patch };
            if (merged.layout_mode === 'side_by_side') {
                merged.output_mode = 'combined';
            }
            if (
                (patch.layout_mode && patch.layout_mode !== prev.layout_mode) ||
                (patch.question_family && patch.question_family !== prev.question_family)
            ) {
                merged.sort_options = {
                    ...(prev.sort_options || {
                        sort_by: 'code',
                        direction: 'asc',
                        target_column_key: 'auto',
                        section_mode: 'per_section',
                        anchor_section_key: 'auto',
                    }),
                    target_column_key: 'auto',
                    anchor_section_key: 'auto',
                };
            }
            return merged;
        });
    };

    const updateSortOption = (patch) => {
        onChangeSpec(prev => ({
            ...prev,
            sort_options: {
                sort_by: 'code',
                direction: 'asc',
                target_column_key: 'auto',
                section_mode: 'per_section',
                anchor_section_key: 'auto',
                ...(prev.sort_options || {}),
                ...patch,
            },
        }));
    };

    const updateFamilyOption = (familyField, patch) => {
        onChangeSpec(prev => ({
            ...prev,
            [familyField]: {
                ...(prev[familyField] || {}),
                ...patch,
            },
        }));
    };

    const toggleBanner = (bannerId) => {
        const cur = Array.isArray(spec.banners) ? spec.banners : [];
        const next = cur.includes(bannerId)
            ? cur.filter(x => x !== bannerId)
            : [...cur, bannerId];
        updateSpec({ banners: next });
    };

    const toggleRankNumber = (field, rankNum) => {
        const cur = Array.isArray(spec.rank_options?.[field]) ? spec.rank_options[field] : [];
        const next = cur.includes(rankNum)
            ? cur.filter(n => n !== rankNum)
            : [...cur, rankNum].sort((a, b) => a - b);
        updateFamilyOption('rank_options', { [field]: next });
    };

    const updateChoiceOption = (patch) => {
        onChangeSpec(prev => {
            const nextCo = {
                ...(prev.choice_options || {}),
                ...patch,
            };
            if (!nextCo.include_base_responses && !nextCo.include_merge && !nextCo.include_diff && !nextCo.include_conversion_ratio) {
                nextCo.include_base_responses = true;
            }
            return {
                ...prev,
                choice_options: nextCo,
            };
        });
    };

    const blurComboDdlOnClose = () => {
        setTimeout(() => {
            if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.srt-combo-ddl')) {
                document.activeElement.blur();
            }
        }, 0);
    };

    const sortOpts = spec.sort_options || {
        sort_by: 'code',
        direction: 'asc',
        target_column_key: 'auto',
        section_mode: 'per_section',
        anchor_section_key: 'auto',
    };
    const isNonDefaultSort = sortOpts.sort_by !== 'code' || sortOpts.direction !== 'asc';

    const activeSideBySideAxis = spec.question_family === 'scale'
        ? (so.side_by_side_axis || 'vars_in_rows')
        : (no.side_by_side_axis || 'vars_in_rows');
    const isFixedMetricRowsLayout =
        (spec.question_family === 'scale' || spec.question_family === 'numeric') &&
        (selectedVars.length <= 1 || (spec.layout_mode === 'side_by_side' && activeSideBySideAxis === 'vars_in_columns'));

    const sortColumnOptions = useMemo(() => {
        const opts = [{
            value: 'auto',
            text: spec.layout_mode === 'side_by_side'
                ? '자동 (유형별 대표 비교열 기준)'
                : '자동 (전체 / 첫 배너열 기준)',
        }];
        const seenCols = new Set(['auto']);
        (previewTables || []).forEach(tbl => {
            const cols = tbl?.entry?.result?.columns || [];
            cols.forEach(col => {
                if (!col?.key || seenCols.has(col.key)) return;
                seenCols.add(col.key);
                const parts = [];
                [col.label3, col.label2, col.label].forEach(p => {
                    const t = String(p ?? '').trim();
                    if (t && parts[parts.length - 1] !== t) parts.push(t);
                });
                opts.push({
                    value: col.key,
                    text: parts.join(' › ') || col.key,
                });
            });
        });
        return opts;
    }, [previewTables, spec.layout_mode]);

    const anchorSectionOptions = useMemo(() => {
        if (spec.layout_mode !== 'by_banner') return [];
        const list = [];
        const addSec = (val, txt) => {
            if (val && !list.some(x => x.value === val)) {
                list.push({ value: val, text: txt });
            }
        };

        if (spec.question_family === 'choice') {
            if (co.include_base_responses) {
                selectedVars.forEach(v => addSec(`var_${v.id}`, `${v.spss_name || v.id} 기본응답`));
            }
            if (selectedVars.length >= 2) {
                if (co.include_merge) addSec('merge', `비교합산 (${mergeFormulaText})`);
                if (co.include_diff) addSec('diff', `비교차이 (${diffFormulaText})`);
                if (co.include_conversion_ratio) addSec('ratio', '전환비율 (B ÷ A %)');
            }
        } else if (spec.question_family === 'rank') {
            if (selectedVars.length >= 2 && (ro.multi_var_mode || 'auto') !== 'combine_columns') {
                selectedVars.forEach(v => addSec(`var_${v.id}`, `${v.spss_name || v.id}`));
            }
            (ro.cumulative_ranks || []).forEach(r => {
                addSec(`cum_${r}`, r === 1 ? '1순위' : (r === 2 ? '1+2순위' : `1~${r}순위`));
            });
            (ro.single_ranks || []).forEach(r => {
                if (r > 1) addSec(`single_${r}`, `단독 ${r}순위`);
            });
            if (ro.include_weighted_score) addSec('wscore', '가중점수');
            if (selectedVars.length >= 2 && ro.include_diff) addSec('diff', '비교차이');
        } else if (spec.question_family === 'scale') {
            if (so.include_top) addSec('top', 'Top (긍정)');
            if (so.include_mid) addSec('mid', 'Mid (중립)');
            if (so.include_bot) addSec('bot', 'Bot (부정)');
            if (so.include_mean) addSec('mean', '평균 (Mean)');
            if (so.include_top_bot_diff) addSec('top_bot_diff', 'Top-Bot 차이');
            if (so.include_nps) addSec('nps', 'NPS 환산');
        } else if (spec.question_family === 'numeric') {
            if (no.include_mean) addSec('mean', '평균 (Mean)');
            if (no.include_sd) addSec('sd', '표준편차 (SD)');
            if (no.include_median) addSec('median', '중앙값 (Median)');
            if (no.include_mode) addSec('mode', '최빈값 (Mode)');
            if (no.include_min) addSec('min', '최솟값 (Min)');
            if (no.include_max) addSec('max', '최댓값 (Max)');
        }

        splitMetricKeys.forEach(sm => {
            addSec(sm.key, sm.shortLabel || sm.defaultTitle || sm.key);
        });
        return list;
    }, [
        spec.layout_mode,
        spec.question_family,
        selectedVars,
        co.include_base_responses,
        co.include_merge,
        co.include_diff,
        co.include_conversion_ratio,
        ro.multi_var_mode,
        ro.cumulative_ranks,
        ro.single_ranks,
        ro.include_weighted_score,
        ro.include_diff,
        so.include_top,
        so.include_mid,
        so.include_bot,
        so.include_mean,
        so.include_top_bot_diff,
        so.include_nps,
        no.include_mean,
        no.include_sd,
        no.include_median,
        no.include_mode,
        no.include_min,
        no.include_max,
        mergeFormulaText,
        diffFormulaText,
        splitMetricKeys,
    ]);

    const autoTitleHint = previewTables?.[0]?.title || previewTables?.[0]?.entry?.table_name || '';

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* 1. 교차표 배치 방식 (layout_mode & output_mode & 2단 배너 드롭다운) */}
            <div className="srt-combo-section-box" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                    교차표 배치 방식
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                        type="button"
                        className={`srt-combo-seg-btn ${spec.layout_mode === 'by_banner' ? 'active' : ''}`}
                        onClick={() => updateSpec({ layout_mode: 'by_banner' })}
                    >
                        <span style={{ fontSize: '12.5px', fontWeight: 700, whiteSpace: 'nowrap', color: spec.layout_mode === 'by_banner' ? 'var(--srt-primary-700, #1d4ed8)' : '#1e293b' }}>
                            배너별 보기
                        </span>
                        <span style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap' }}>
                            통합 1개 / 분리 선택
                        </span>
                    </button>
                    <button
                        type="button"
                        className={`srt-combo-seg-btn ${spec.layout_mode === 'side_by_side' ? 'active' : ''}`}
                        onClick={() => updateSpec({ layout_mode: 'side_by_side', output_mode: 'combined' })}
                    >
                        <span style={{ fontSize: '12.5px', fontWeight: 700, whiteSpace: 'nowrap', color: spec.layout_mode === 'side_by_side' ? 'var(--srt-primary-700, #1d4ed8)' : '#1e293b' }}>
                            항목열 나란히
                        </span>
                        <span style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap' }}>
                            항상 통합 1표 생성
                        </span>
                    </button>
                </div>

                {spec.layout_mode === 'by_banner' && (
                    <>
                        <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>스터브 출력 방식</span>
                            <div style={{ display: 'flex', gap: '5px' }}>
                                <button
                                    type="button"
                                    className={`srt-combo-pill ${spec.output_mode === 'combined' ? 'active' : ''}`}
                                    onClick={() => updateSpec({ output_mode: 'combined' })}
                                >
                                    통합 1개
                                </button>
                                <button
                                    type="button"
                                    className={`srt-combo-pill ${spec.output_mode === 'split' ? 'active' : ''}`}
                                    onClick={() => updateSpec({ output_mode: 'split' })}
                                >
                                    지표별 분리 (N개)
                                </button>
                            </div>
                        </div>

                        {/* 2단 그룹 배너 드롭다운 (기획서 §3.1: 지정 배너 / 설문 문항 2단 그룹핑 드롭다운) */}
                        <div ref={bannerDropdownRef} style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '10px', position: 'relative' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>
                                    적용 배너
                                </span>
                                {selectedBannerItems.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => updateSpec({ banners: [] })}
                                        style={{ fontSize: '11px', color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                                    >
                                        전체 해제
                                    </button>
                                )}
                            </div>

                            <div style={{ position: 'relative' }}>
                                <button
                                    type="button"
                                    onClick={() => setIsBannerDropdownOpen(prev => !prev)}
                                    style={{
                                        width: '100%',
                                        height: '32px',
                                        padding: '0 10px',
                                        borderRadius: '6px',
                                        border: isBannerDropdownOpen ? '1px solid var(--srt-primary-400, #60a5fa)' : '1px solid #cbd5e1',
                                        background: '#ffffff',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '8px',
                                        cursor: 'pointer',
                                        boxSizing: 'border-box',
                                    }}
                                >
                                    <span style={{
                                        fontSize: '12px',
                                        fontWeight: selectedBannerItems.length > 0 ? 600 : 400,
                                        color: selectedBannerItems.length > 0 ? '#0f172a' : '#94a3b8',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                        textAlign: 'left',
                                        flex: 1,
                                    }}>
                                        {selectedBannerItems.length === 0
                                            ? '배너 선택 (미선택 시 전체 열만 표시)'
                                            : selectedBannerItems.length === 1
                                                ? selectedBannerItems[0].text
                                                : `${selectedBannerItems[0].text} 외 ${selectedBannerItems.length - 1}개`}
                                    </span>
                                    <div style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                                        {isBannerDropdownOpen ? <ChevronUp size={14} color="#64748b" /> : <ChevronDown size={14} color="#64748b" />}
                                    </div>
                                </button>

                                {isBannerDropdownOpen && (
                                    <div style={{
                                        position: 'absolute',
                                        top: 'calc(100% + 4px)',
                                        left: 0,
                                        right: 0,
                                        zIndex: 50,
                                        background: '#ffffff',
                                        border: '1px solid #cbd5e1',
                                        borderRadius: '8px',
                                        boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.14)',
                                        padding: '8px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '7px',
                                    }}>
                                        <div style={{ position: 'relative' }}>
                                            <Search size={13} color="#94a3b8" style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)' }} />
                                            <input
                                                type="text"
                                                value={bannerSearch}
                                                onChange={(e) => setBannerSearch(e.target.value)}
                                                placeholder="배너 또는 문항 검색..."
                                                style={{ width: '100%', height: '28px', padding: '0 8px 0 26px', border: '1px solid #cbd5e1', borderRadius: '5px', fontSize: '12px', boxSizing: 'border-box', outline: 'none' }}
                                            />
                                        </div>
                                        <div style={{ maxHeight: '230px', overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column', gap: '8px', paddingRight: '2px' }}>
                                            {bannerGroupItems.length > 0 && (
                                                <div>
                                                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--srt-primary-700, #1d4ed8)', padding: '2px 4px 5px 4px', borderBottom: '1px solid #e2e8f0' }}>
                                                        지정 배너 ({bannerGroupItems.length})
                                                    </div>
                                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                        {bannerGroupItems.map((b, idx) => {
                                                            const checked = (spec.banners || []).includes(b.id);
                                                            const text = b.label || b.spss_name || b.id;
                                                            const isLast = idx === bannerGroupItems.length - 1;
                                                            return (
                                                                <div
                                                                    key={b.id}
                                                                    onClick={() => toggleBanner(b.id)}
                                                                    style={{
                                                                        padding: '7px 6px',
                                                                        borderBottom: isLast ? 'none' : '1px solid #f1f5f9',
                                                                        background: checked ? 'color-mix(in srgb, var(--srt-primary-50, #eff6ff) 65%, #ffffff)' : 'transparent',
                                                                        cursor: 'pointer',
                                                                    }}
                                                                >
                                                                    <ComboCheckbox
                                                                        checked={checked}
                                                                        onChange={() => toggleBanner(b.id)}
                                                                        label={text}
                                                                        fontWeight={checked ? 700 : 500}
                                                                        wrap
                                                                    />
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                            {questionGroupItems.length > 0 && (
                                                <div>
                                                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', padding: '4px 4px 5px 4px', borderBottom: '1px solid #e2e8f0' }}>
                                                        설문 문항 ({questionGroupItems.length})
                                                    </div>
                                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                        {questionGroupItems.map((q, idx) => {
                                                            const checked = (spec.banners || []).includes(q.id);
                                                            const text = q.spss_name && q.label && !String(q.label).startsWith(q.spss_name)
                                                                ? `${q.spss_name}. ${q.label}`
                                                                : (q.label || q.spss_name || q.id);
                                                            const isLast = idx === questionGroupItems.length - 1;
                                                            return (
                                                                <div
                                                                    key={q.id}
                                                                    onClick={() => toggleBanner(q.id)}
                                                                    style={{
                                                                        padding: '7px 6px',
                                                                        borderBottom: isLast ? 'none' : '1px solid #f1f5f9',
                                                                        background: checked ? 'color-mix(in srgb, var(--srt-primary-50, #eff6ff) 65%, #ffffff)' : 'transparent',
                                                                        cursor: 'pointer',
                                                                    }}
                                                                >
                                                                    <ComboCheckbox
                                                                        checked={checked}
                                                                        onChange={() => toggleBanner(q.id)}
                                                                        label={text}
                                                                        fontWeight={checked ? 700 : 500}
                                                                        wrap
                                                                    />
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                            {bannerGroupItems.length === 0 && questionGroupItems.length === 0 && (
                                                <div style={{ fontSize: '11.5px', color: '#94a3b8', textAlign: 'center', padding: '10px 0' }}>
                                                    일치하는 배너 후보가 없습니다.
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {selectedBannerItems.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '7px' }}>
                                    {selectedBannerItems.map(item => (
                                        <span
                                            key={item.id}
                                            title={item.text}
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '5px',
                                                maxWidth: '100%',
                                                padding: '3px 8px 3px 10px',
                                                borderRadius: '999px',
                                                background: 'var(--srt-primary-50, #eff6ff)',
                                                border: '1px solid var(--srt-primary-200, #bfdbfe)',
                                                color: 'var(--srt-primary-700, #1d4ed8)',
                                                fontSize: '11.5px',
                                                fontWeight: 600,
                                                lineHeight: 1.35,
                                                boxSizing: 'border-box',
                                            }}
                                        >
                                            <span style={{
                                                fontSize: '11.5px',
                                                lineHeight: 1.35,
                                                ...(String(item.text || '').length > 26
                                                    ? { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '230px', paddingRight: '3px' }
                                                    : { whiteSpace: 'nowrap', paddingRight: '1px' }),
                                            }}>
                                                {item.text}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => toggleBanner(item.id)}
                                                style={{ background: 'none', border: 'none', padding: '1px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: 'pointer', color: 'var(--srt-primary-600, #2563eb)' }}
                                            >
                                                <X size={11} />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>

            {/* 2. 유형별 요약 옵션 (question_family) */}
            <div className="srt-combo-section-box" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                    유형별 요약 옵션
                </div>

                {/* 4등분 세그먼트 탭 (줄바꿈 방지) */}
                <div className="srt-combo-family-grid">
                    {Object.entries(FAMILY_META).map(([fKey, meta]) => (
                        <button
                            key={fKey}
                            type="button"
                            className={`srt-combo-family-tab ${spec.question_family === fKey ? 'active' : ''}`}
                            onClick={() => {
                                if (fKey === 'rank') {
                                    const curLen = Object.keys(ro.rank_weights || {}).length;
                                    const needSync = curLen !== maxDetectedRank && isDefaultRankWeights(ro.rank_weights, curLen);
                                    onChangeSpec(prev => ({
                                        ...prev,
                                        question_family: 'rank',
                                        ...(prev.question_family !== 'rank' ? {
                                            sort_options: {
                                                ...(prev.sort_options || {}),
                                                sort_by: prev.sort_options?.sort_by || 'code',
                                                direction: prev.sort_options?.direction || 'asc',
                                                section_mode: prev.sort_options?.section_mode || 'per_section',
                                                target_column_key: 'auto',
                                                anchor_section_key: 'auto',
                                            },
                                        } : {}),
                                        ...(needSync ? {
                                            rank_options: {
                                                ...(prev.rank_options || {}),
                                                rank_weights: buildDefaultRankWeights(maxDetectedRank),
                                            },
                                        } : {}),
                                    }));
                                } else {
                                    updateSpec({ question_family: fKey });
                                }
                            }}
                        >
                            {meta.label}
                        </button>
                    ))}
                </div>

                {/* 척도 (scale) 옵션 */}
                {spec.question_family === 'scale' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: '#f8fafc', padding: '8px 10px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>척도 범위</span>
                                <input
                                    type="number"
                                    className="srt-combo-num-input"
                                    value={so.scale_min ?? 1}
                                    onChange={(e) => updateFamilyOption('scale_options', { scale_min: e.target.value === '' ? null : Number(e.target.value) })}
                                    style={{ width: '46px', height: '26px' }}
                                />
                                <span style={{ fontSize: '12px', color: '#64748b' }}>~</span>
                                <input
                                    type="number"
                                    className="srt-combo-num-input"
                                    value={so.scale_max ?? 5}
                                    onChange={(e) => updateFamilyOption('scale_options', { scale_max: e.target.value === '' ? null : Number(e.target.value) })}
                                    style={{ width: '46px', height: '26px' }}
                                />
                            </div>
                            <ComboCheckbox
                                checked={Boolean(so.reverse)}
                                onChange={(rev) => {
                                    const bands = computeDefaultScaleBands(so.scale_min ?? 1, so.scale_max ?? 5, rev);
                                    updateFamilyOption('scale_options', bands);
                                }}
                                label="역코딩"
                            />
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                            {[
                                { flag: 'include_top', label: 'Top (긍정)', minField: 'top_min', maxField: 'top_max' },
                                { flag: 'include_mid', label: 'Mid (중립)', minField: 'mid_min', maxField: 'mid_max' },
                                { flag: 'include_bot', label: 'Bot (부정)', minField: 'bot_min', maxField: 'bot_max' },
                            ].map(row => (
                                <div key={row.flag} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                    <ComboCheckbox
                                        checked={Boolean(so[row.flag])}
                                        onChange={(checked) => updateFamilyOption('scale_options', { [row.flag]: checked })}
                                        label={row.label}
                                    />
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', opacity: so[row.flag] ? 1 : 0.4 }}>
                                        <input
                                            type="number"
                                            className="srt-combo-num-input"
                                            disabled={!so[row.flag]}
                                            value={so[row.minField] ?? ''}
                                            onChange={(e) => updateFamilyOption('scale_options', { [row.minField]: e.target.value === '' ? null : Number(e.target.value) })}
                                            style={{ width: '48px', height: '26px' }}
                                        />
                                        <span style={{ fontSize: '12px', color: '#64748b' }}>~</span>
                                        <input
                                            type="number"
                                            className="srt-combo-num-input"
                                            disabled={!so[row.flag]}
                                            value={so[row.maxField] ?? ''}
                                            onChange={(e) => updateFamilyOption('scale_options', { [row.maxField]: e.target.value === '' ? null : Number(e.target.value) })}
                                            style={{ width: '48px', height: '26px' }}
                                        />
                                        <span style={{ fontSize: '11.5px', color: '#64748b', whiteSpace: 'nowrap' }}>점</span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {validation?.scaleOverlapError && (
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', padding: '8px 10px', borderRadius: '6px', background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', fontSize: '11.5px', fontWeight: 600, lineHeight: 1.4 }}>
                                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: '1px' }} />
                                <span style={{ fontSize: '11.5px' }}>{validation.scaleOverlapError}</span>
                            </div>
                        )}

                        <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '9px', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px' }}>
                            {[
                                { key: 'include_mean', label: '평균 (Mean)' },
                                { key: 'include_top_bot_diff', label: 'Top-Bot 차이' },
                                { key: 'include_nps', label: 'NPS 환산' },
                            ].map(item => (
                                <button
                                    key={item.key}
                                    type="button"
                                    className={`srt-combo-pill ${so[item.key] ? 'active' : ''}`}
                                    onClick={() => updateFamilyOption('scale_options', { [item.key]: !so[item.key] })}
                                    style={{ width: '100%', padding: '5px 4px' }}
                                >
                                    <span style={{ fontSize: '11.5px' }}>{item.label}</span>
                                </button>
                            ))}
                        </div>

                        {spec.layout_mode === 'side_by_side' && (
                            <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>문항 배치 축</span>
                                    <div style={{ display: 'flex', gap: '4px' }}>
                                        <button
                                            type="button"
                                            className={`srt-combo-pill ${(so.side_by_side_axis || 'vars_in_rows') === 'vars_in_rows' ? 'active' : ''}`}
                                            onClick={() => updateFamilyOption('scale_options', { side_by_side_axis: 'vars_in_rows' })}
                                        >
                                            행에 문항 배치
                                        </button>
                                        <button
                                            type="button"
                                            className={`srt-combo-pill ${so.side_by_side_axis === 'vars_in_columns' ? 'active' : ''}`}
                                            onClick={() => updateFamilyOption('scale_options', { side_by_side_axis: 'vars_in_columns' })}
                                        >
                                            열에 문항 배치
                                        </button>
                                    </div>
                                </div>
                                {so.side_by_side_axis === 'vars_in_columns' && (
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                        <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>열 묶음 기준</span>
                                        <div style={{ display: 'flex', gap: '4px' }}>
                                            <button
                                                type="button"
                                                className={`srt-combo-pill ${(so.column_group_order || 'by_question') === 'by_question' ? 'active' : ''}`}
                                                onClick={() => updateFamilyOption('scale_options', { column_group_order: 'by_question' })}
                                            >
                                                문항별 묶기
                                            </button>
                                            <button
                                                type="button"
                                                className={`srt-combo-pill ${so.column_group_order === 'by_metric' ? 'active' : ''}`}
                                                onClick={() => updateFamilyOption('scale_options', { column_group_order: 'by_metric' })}
                                            >
                                                지표별 묶기
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* 순위 (rank) 옵션 */}
                {spec.question_family === 'rank' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div>
                            <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', marginBottom: '5px' }}>
                                누적 순위
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                {Array.from({ length: maxDetectedRank }, (_, idx) => idx + 1).map(r => {
                                    const active = (ro.cumulative_ranks || []).includes(r);
                                    const label = r === 1 ? '1순위' : (r === 2 ? '1+2순위' : `1~${r}순위`);
                                    return (
                                        <button
                                            key={`cum_${r}`}
                                            type="button"
                                            className={`srt-combo-pill ${active ? 'active' : ''}`}
                                            onClick={() => toggleRankNumber('cumulative_ranks', r)}
                                        >
                                            <span style={{ fontSize: '11.5px' }}>{label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div>
                            <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', marginBottom: '5px' }}>
                                단독 순위
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                {Array.from({ length: maxDetectedRank }, (_, idx) => idx + 1).map(r => {
                                    if (r === 1) return null;
                                    const active = (ro.single_ranks || []).includes(r);
                                    return (
                                        <button
                                            key={`single_${r}`}
                                            type="button"
                                            className={`srt-combo-pill ${active ? 'active' : ''}`}
                                            onClick={() => toggleRankNumber('single_ranks', r)}
                                        >
                                            <span style={{ fontSize: '11.5px' }}>{r}순위</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '9px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <ComboCheckbox
                                    checked={Boolean(ro.include_weighted_score)}
                                    onChange={(checked) => updateFamilyOption('rank_options', { include_weighted_score: checked })}
                                    label="가중점수 포함"
                                />
                                {ro.include_weighted_score && !isDefaultRankWeights(ro.rank_weights, maxDetectedRank) && (
                                    <button
                                        type="button"
                                        onClick={() => updateFamilyOption('rank_options', { rank_weights: buildDefaultRankWeights(maxDetectedRank) })}
                                        style={{ fontSize: '11px', color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                                    >
                                        기본 배점 복원
                                    </button>
                                )}
                            </div>
                            {ro.include_weighted_score && (
                                <div style={{
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '6px',
                                    padding: '8px 10px',
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                                    gap: '7px 10px',
                                }}>
                                    {Array.from({ length: maxDetectedRank }, (_, idx) => idx + 1).map(r => (
                                        <div key={`w_${r}`} style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                                            <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap', minWidth: '30px' }}>
                                                {r}순위
                                            </span>
                                            <input
                                                type="number"
                                                step="0.5"
                                                className="srt-combo-num-input"
                                                value={ro.rank_weights?.[String(r)] ?? Math.max(1, maxDetectedRank - r + 1)}
                                                onChange={(e) => {
                                                    const nextW = { ...(ro.rank_weights || {}), [String(r)]: Number(e.target.value || 0) };
                                                    updateFamilyOption('rank_options', { rank_weights: nextW });
                                                }}
                                                style={{ width: '42px', height: '25px', fontSize: '11.5px' }}
                                            />
                                            <span style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap' }}>점</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '9px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <ComboCheckbox
                                checked={ro.preserve_group_subtotals !== false}
                                onChange={(checked) => updateFamilyOption('rank_options', { preserve_group_subtotals: checked })}
                                label="그룹소계 유지"
                            />
                            <div style={{ paddingLeft: '24px', fontSize: '11px', color: '#64748b', lineHeight: 1.4 }}>
                                원천 순위 문항 스터브에 보기그룹이 설정된 경우, 그룹소계 행(단일·중복 제거 누적 순위·가중점수)을 함께 표시합니다.
                            </div>
                        </div>

                        {(spec.source_var_ids || []).length >= 2 && (
                            <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>복수 문항 처리</span>
                                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                        {[
                                            { key: 'auto', label: '자동' },
                                            { key: 'compare', label: '문항별 분리' },
                                            { key: 'combine_columns', label: '열 통합' },
                                        ].map(mOpt => (
                                            <button
                                                key={mOpt.key}
                                                type="button"
                                                className={`srt-combo-pill ${(ro.multi_var_mode || 'auto') === mOpt.key ? 'active' : ''}`}
                                                onClick={() => updateFamilyOption('rank_options', { multi_var_mode: mOpt.key })}
                                            >
                                                {mOpt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>열 묶음 순서</span>
                                    <div style={{ display: 'flex', gap: '4px' }}>
                                        <button
                                            type="button"
                                            className={`srt-combo-pill ${(ro.column_group_order || 'by_question') === 'by_question' ? 'active' : ''}`}
                                            onClick={() => updateFamilyOption('rank_options', { column_group_order: 'by_question' })}
                                        >
                                            문항별 묶기
                                        </button>
                                        <button
                                            type="button"
                                            className={`srt-combo-pill ${ro.column_group_order === 'by_metric' ? 'active' : ''}`}
                                            onClick={() => updateFamilyOption('rank_options', { column_group_order: 'by_metric' })}
                                        >
                                            지표별 묶기
                                        </button>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                                    <ComboCheckbox
                                        checked={Boolean(ro.include_diff)}
                                        onChange={(checked) => updateFamilyOption('rank_options', { include_diff: checked })}
                                        label="비교차이 (B - A)"
                                    />
                                    {ro.include_diff && (
                                        <ComboCheckbox
                                            checked={Boolean(ro.reverse_diff_order)}
                                            onChange={(checked) => updateFamilyOption('rank_options', { reverse_diff_order: checked })}
                                            label="순서 반전 (A - B)"
                                            subColor="#475569"
                                            fontWeight={500}
                                        />
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* 숫자오픈 (numeric) 옵션 */}
                {spec.question_family === 'numeric' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px' }}>
                            {[
                                { key: 'include_mean', label: '평균 (Mean)' },
                                { key: 'include_sd', label: '표준편차 (SD)' },
                                { key: 'include_median', label: '중앙값 (Median)' },
                                { key: 'include_mode', label: '최빈값 (Mode)' },
                                { key: 'include_min', label: '최솟값 (Min)' },
                                { key: 'include_max', label: '최댓값 (Max)' },
                                ...(spec.layout_mode === 'side_by_side' ? [{ key: 'include_valid_n', label: '사례수 (N)' }] : []),
                            ].map(item => (
                                <button
                                    key={item.key}
                                    type="button"
                                    className={`srt-combo-pill ${no[item.key] ? 'active' : ''}`}
                                    onClick={() => updateFamilyOption('numeric_options', { [item.key]: !no[item.key] })}
                                    style={{ width: '100%', padding: '5px 4px' }}
                                >
                                    <span style={{ fontSize: '11.5px' }}>{item.label}</span>
                                </button>
                            ))}
                        </div>

                        <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '9px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <ComboCheckbox
                                checked={Boolean(no.exclude_zero)}
                                onChange={(checked) => updateFamilyOption('numeric_options', {
                                    exclude_zero: checked,
                                    ...(checked ? {} : { show_zero_included_alongside: false })
                                })}
                                label="0 응답 제외하고 계산"
                            />
                            {no.exclude_zero && (
                                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '7px 10px' }}>
                                    <ComboCheckbox
                                        checked={Boolean(no.show_zero_included_alongside)}
                                        onChange={(checked) => updateFamilyOption('numeric_options', { show_zero_included_alongside: checked })}
                                        label="전체(0 포함) 결과도 나란히 표시"
                                        subColor="#475569"
                                        fontWeight={500}
                                    />
                                </div>
                            )}
                        </div>

                        {spec.layout_mode === 'side_by_side' && (
                            <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>문항 배치 축</span>
                                <div style={{ display: 'flex', gap: '4px' }}>
                                    <button
                                        type="button"
                                        className={`srt-combo-pill ${(no.side_by_side_axis || 'vars_in_rows') === 'vars_in_rows' ? 'active' : ''}`}
                                        onClick={() => updateFamilyOption('numeric_options', { side_by_side_axis: 'vars_in_rows' })}
                                    >
                                        행에 문항 배치
                                    </button>
                                    <button
                                        type="button"
                                        className={`srt-combo-pill ${no.side_by_side_axis === 'vars_in_columns' ? 'active' : ''}`}
                                        onClick={() => updateFamilyOption('numeric_options', { side_by_side_axis: 'vars_in_columns' })}
                                    >
                                        열에 문항 배치
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* 선택형 단일·복수 (choice) 옵션 */}
                {spec.question_family === 'choice' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                        <ComboCheckbox
                            checked={Boolean(co.include_base_responses)}
                            onChange={(checked) => updateChoiceOption({ include_base_responses: checked })}
                            label="기본 응답 결과 (N, %) 포함"
                        />
                        <ComboCheckbox
                            checked={co.preserve_group_subtotals !== false}
                            onChange={(checked) => updateChoiceOption({ preserve_group_subtotals: checked })}
                            label="그룹소계 유지"
                        />

                        {(spec.source_var_ids || []).length >= 2 && (
                            <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
                                {/* 비교합산 (A2 + A2_n2) — 비교차이 바로 상단 배치 */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    <ComboCheckbox
                                        checked={Boolean(co.include_merge)}
                                        onChange={(checked) => updateChoiceOption({
                                            include_merge: checked,
                                            merge_mode: co.merge_mode || 'response_base',
                                        })}
                                        label={`비교합산 (${mergeFormulaText})`}
                                    />
                                    {co.include_merge && (
                                        <div style={{ paddingLeft: '24px' }}>
                                            <DropDownList
                                                className="k-dropdown-solid srt-combo-ddl"
                                                popupSettings={{ className: 'srt-combo-ddl-popup', animate: false }}
                                                data={MERGE_MODE_OPTIONS}
                                                textField="text"
                                                dataItemKey="value"
                                                value={MERGE_MODE_OPTIONS.find(o => o.value === (co.merge_mode || 'response_base')) || MERGE_MODE_OPTIONS[0]}
                                                onClose={() => {
                                                    setTimeout(() => {
                                                        if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.srt-combo-ddl')) {
                                                            document.activeElement.blur();
                                                        }
                                                    }, 0);
                                                }}
                                                onChange={(e) => {
                                                    const nextVal = e?.value?.value;
                                                    if (nextVal) updateChoiceOption({ merge_mode: nextVal });
                                                }}
                                            />
                                        </div>
                                    )}
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                                    <ComboCheckbox
                                        checked={Boolean(co.include_diff)}
                                        onChange={(checked) => updateChoiceOption({ include_diff: checked })}
                                        label={`비교차이 (${diffFormulaText})`}
                                    />
                                    {co.include_diff && (
                                        <ComboCheckbox
                                            checked={Boolean(co.reverse_diff_order)}
                                            onChange={(checked) => updateChoiceOption({ reverse_diff_order: checked })}
                                            label={`순서 반전 (${reverseDiffFormulaText})`}
                                            subColor="#475569"
                                            fontWeight={500}
                                        />
                                    )}
                                </div>

                                {co.include_diff && (spec.source_var_ids || []).length >= 3 && (
                                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        <div style={{ display: 'flex', gap: '6px' }}>
                                            <button
                                                type="button"
                                                className={`srt-combo-pill ${(co.diff_compare_mode || 'sequential') === 'sequential' ? 'active' : ''}`}
                                                onClick={() => updateChoiceOption({ diff_compare_mode: 'sequential' })}
                                            >
                                                앞 문항 대비 순차 비교
                                            </button>
                                            <button
                                                type="button"
                                                className={`srt-combo-pill ${co.diff_compare_mode === 'reference' ? 'active' : ''}`}
                                                onClick={() => updateChoiceOption({
                                                    diff_compare_mode: 'reference',
                                                    diff_reference_var_id: co.diff_reference_var_id || spec.source_var_ids[0]
                                                })}
                                            >
                                                기준 문항 고정
                                            </button>
                                        </div>
                                        {co.diff_compare_mode === 'reference' && (() => {
                                            const refVarOptions = selectedVars.map(v => ({
                                                value: v.id,
                                                text: `기준: ${v.spss_name || v.id} (${v.label})`,
                                            }));
                                            const activeRefVal = co.diff_reference_var_id || spec.source_var_ids[0] || '';
                                            const selectedRefItem = refVarOptions.find(o => o.value === activeRefVal) || refVarOptions[0] || null;
                                            return (
                                                <DropDownList
                                                    className="k-dropdown-solid srt-combo-ddl"
                                                    popupSettings={{ className: 'srt-combo-ddl-popup', animate: false }}
                                                    data={refVarOptions}
                                                    textField="text"
                                                    dataItemKey="value"
                                                    value={selectedRefItem}
                                                    onClose={() => {
                                                        setTimeout(() => {
                                                            if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.srt-combo-ddl')) {
                                                                document.activeElement.blur();
                                                            }
                                                        }, 0);
                                                    }}
                                                    onChange={(e) => {
                                                        const nextVal = e?.value?.value;
                                                        if (nextVal) updateChoiceOption({ diff_reference_var_id: nextVal });
                                                    }}
                                                />
                                            );
                                        })()}
                                    </div>
                                )}

                                <ComboCheckbox
                                    checked={Boolean(co.include_conversion_ratio)}
                                    onChange={(checked) => updateChoiceOption({ include_conversion_ratio: checked })}
                                    label="전환비율 (B ÷ A %)"
                                />
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* 2-2. 문항조합 전용 범용 행 정렬 기준 (sort_options — 일반 스터브 sort_mode와 분리) */}
            <div className="srt-combo-section-box" style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                        행 정렬 기준
                    </span>
                    {!isFixedMetricRowsLayout && isNonDefaultSort && (
                        <button
                            type="button"
                            onClick={() => updateSortOption({
                                sort_by: 'code',
                                direction: 'asc',
                                target_column_key: 'auto',
                                section_mode: 'per_section',
                                anchor_section_key: 'auto',
                            })}
                            style={{ fontSize: '11px', color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                        >
                            기본값으로
                        </button>
                    )}
                </div>

                {isFixedMetricRowsLayout ? (
                    <div style={{
                        fontSize: '11.5px',
                        color: '#64748b',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '6px',
                        padding: '8px 10px',
                        lineHeight: 1.45,
                    }}>
                        현재 구성은 행이 고정 요약 지표이므로 표준 지표 순서로 유지됩니다.
                    </div>
                ) : (
                    <>
                        {/* 정렬 축 (sort_by) 3등분 세그먼트 */}
                        <div className="srt-combo-family-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                            {[
                                {
                                    key: 'code',
                                    label: (spec.question_family === 'scale' || spec.question_family === 'numeric') ? '문항 순서' : '보기코드순',
                                },
                                { key: 'value', label: '집계 수치순' },
                                { key: 'label', label: '가나다순' },
                            ].map(sTab => {
                                const active = (sortOpts.sort_by || 'code') === sTab.key;
                                return (
                                    <button
                                        key={sTab.key}
                                        type="button"
                                        className={`srt-combo-family-tab ${active ? 'active' : ''}`}
                                        onClick={() => {
                                            if (active) return;
                                            updateSortOption({
                                                sort_by: sTab.key,
                                                direction: sTab.key === 'value' ? 'desc' : 'asc',
                                            });
                                        }}
                                    >
                                        {sTab.label}
                                    </button>
                                );
                            })}
                        </div>

                        {/* 정렬 방향 (direction) */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
                                정렬 방향
                            </span>
                            <div style={{ display: 'flex', gap: '5px' }}>
                                {(sortOpts.sort_by === 'value'
                                    ? [
                                        { key: 'desc', label: '높은순 (↓)' },
                                        { key: 'asc', label: '낮은순 (↑)' },
                                    ]
                                    : sortOpts.sort_by === 'label'
                                        ? [
                                            { key: 'asc', label: '가나다순 (↑)' },
                                            { key: 'desc', label: '역순 (↓)' },
                                        ]
                                        : [
                                            { key: 'asc', label: '오름차순 (↑)' },
                                            { key: 'desc', label: '내림차순 (↓)' },
                                        ]
                                ).map(dOpt => (
                                    <button
                                        key={dOpt.key}
                                        type="button"
                                        className={`srt-combo-pill ${(sortOpts.direction || 'asc') === dOpt.key ? 'active' : ''}`}
                                        onClick={() => updateSortOption({ direction: dOpt.key })}
                                    >
                                        {dOpt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* 집계 수치순(value)일 때: 기준 열 선택 & by_banner 다중 섹션 범위 */}
                        {sortOpts.sort_by === 'value' && (
                            <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569' }}>
                                        {spec.layout_mode === 'side_by_side' ? '정렬 기준 열' : '정렬 기준 배너 열'}
                                    </span>
                                    <DropDownList
                                        className="k-dropdown-solid srt-combo-ddl"
                                        popupSettings={{ className: 'srt-combo-ddl-popup', animate: false }}
                                        data={sortColumnOptions}
                                        textField="text"
                                        dataItemKey="value"
                                        value={sortColumnOptions.find(o => o.value === (sortOpts.target_column_key || 'auto')) || sortColumnOptions[0]}
                                        onClose={blurComboDdlOnClose}
                                        onChange={(e) => {
                                            const nextVal = e?.value?.value;
                                            if (nextVal) updateSortOption({ target_column_key: nextVal });
                                        }}
                                    />
                                </div>

                                {/* by_banner 다중 섹션 / 다중 통계 처리 */}
                                {spec.layout_mode === 'by_banner' && anchorSectionOptions.length >= 2 && (
                                    spec.question_family === 'numeric' ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                            <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569' }}>
                                                문항 정렬 기준 통계
                                            </span>
                                            {(() => {
                                                const numAnchorOpts = [
                                                    { value: 'auto', text: '자동 (대표 통계 기준)' },
                                                    ...anchorSectionOptions,
                                                ];
                                                return (
                                                    <DropDownList
                                                        className="k-dropdown-solid srt-combo-ddl"
                                                        popupSettings={{ className: 'srt-combo-ddl-popup', animate: false }}
                                                        data={numAnchorOpts}
                                                        textField="text"
                                                        dataItemKey="value"
                                                        value={numAnchorOpts.find(o => o.value === (sortOpts.anchor_section_key || 'auto')) || numAnchorOpts[0]}
                                                        onClose={blurComboDdlOnClose}
                                                        onChange={(e) => {
                                                            const nextVal = e?.value?.value;
                                                            if (nextVal) updateSortOption({ anchor_section_key: nextVal });
                                                        }}
                                                    />
                                                );
                                            })()}
                                        </div>
                                    ) : (
                                        <>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                                <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
                                                    섹션 정렬 범위
                                                </span>
                                                <div style={{ display: 'flex', gap: '5px' }}>
                                                    <button
                                                        type="button"
                                                        className={`srt-combo-pill ${(sortOpts.section_mode || 'per_section') === 'per_section' ? 'active' : ''}`}
                                                        onClick={() => updateSortOption({ section_mode: 'per_section' })}
                                                    >
                                                        섹션별 각자
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className={`srt-combo-pill ${sortOpts.section_mode === 'anchor_section' ? 'active' : ''}`}
                                                        onClick={() => updateSortOption({ section_mode: 'anchor_section' })}
                                                    >
                                                        기준 섹션 통일
                                                    </button>
                                                </div>
                                            </div>

                                            {sortOpts.section_mode === 'anchor_section' && (() => {
                                                const secOpts = [
                                                    { value: 'auto', text: '자동 (대표 섹션 우선)' },
                                                    ...anchorSectionOptions,
                                                ];
                                                return (
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                                        <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569' }}>
                                                            기준 섹션 선택
                                                        </span>
                                                        <DropDownList
                                                            className="k-dropdown-solid srt-combo-ddl"
                                                            popupSettings={{ className: 'srt-combo-ddl-popup', animate: false }}
                                                            data={secOpts}
                                                            textField="text"
                                                            dataItemKey="value"
                                                            value={secOpts.find(o => o.value === (sortOpts.anchor_section_key || 'auto')) || secOpts[0]}
                                                            onClose={blurComboDdlOnClose}
                                                            onChange={(e) => {
                                                                const nextVal = e?.value?.value;
                                                                if (nextVal) updateSortOption({ anchor_section_key: nextVal });
                                                            }}
                                                        />
                                                    </div>
                                                );
                                            })()}
                                        </>
                                    )
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* 3. 제목 · 배너 레이블 & 스터브 문구 수정 (와이어프레임 3번 카드에 통합) */}
            <div className="srt-combo-section-box" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
                {/* 요약표 제목 (spec.name) */}
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                            요약표 제목
                        </span>
                        {spec.name && (
                            <button
                                type="button"
                                onClick={() => updateSpec({ name: '' })}
                                style={{ fontSize: '11px', color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                            >
                                자동 제목으로
                            </button>
                        )}
                    </div>
                    <input
                        type="text"
                        value={spec.name || ''}
                        onChange={(e) => updateSpec({ name: e.target.value })}
                        placeholder={autoTitleHint ? `${autoTitleHint}` : '비워두면 문항코드 + 유형으로 자동 생성'}
                        style={{
                            width: '100%',
                            height: '29px',
                            padding: '0 9px',
                            borderRadius: '5px',
                            border: '1px solid #cbd5e1',
                            fontSize: '12px',
                            color: '#0f172a',
                            boxSizing: 'border-box',
                            outline: 'none',
                        }}
                    />
                </div>

                {/* 분리(split) 시 각 스터브 제목 오버라이드 (split_title_overrides) */}
                {spec.layout_mode === 'by_banner' && spec.output_mode === 'split' && splitMetricKeys.length > 0 && (
                    <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '8px' }}>
                        <div
                            onClick={() => setIsSplitTitleOpen(!isSplitTitleOpen)}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', userSelect: 'none' }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                                    분리 스터브별 제목 수정
                                </span>
                                <span style={{
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    padding: '1px 6px',
                                    borderRadius: '999px',
                                    background: Object.keys(spec.split_title_overrides || {}).length > 0 ? 'var(--srt-primary-50)' : '#f1f5f9',
                                    color: Object.keys(spec.split_title_overrides || {}).length > 0 ? 'var(--srt-primary-700)' : '#64748b',
                                    border: Object.keys(spec.split_title_overrides || {}).length > 0 ? '1px solid var(--srt-primary-200)' : '1px solid #e2e8f0',
                                }}>
                                    {Object.keys(spec.split_title_overrides || {}).length > 0
                                        ? `${Object.keys(spec.split_title_overrides).length}건 수정`
                                        : `${splitMetricKeys.length}개 표`}
                                </span>
                            </div>
                            {isSplitTitleOpen ? <ChevronUp size={15} color="#64748b" /> : <ChevronDown size={15} color="#64748b" />}
                        </div>
                        {isSplitTitleOpen && (
                            <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {Object.keys(spec.split_title_overrides || {}).length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => updateSpec({ split_title_overrides: {} })}
                                        style={{ alignSelf: 'flex-end', fontSize: '11px', color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                                    >
                                        전체 초기화
                                    </button>
                                )}
                                {splitMetricKeys.map(item => (
                                    <div key={item.key} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span
                                            title={item.key}
                                            style={{
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                color: '#475569',
                                                background: '#f1f5f9',
                                                border: '1px solid #e2e8f0',
                                                borderRadius: '4px',
                                                padding: '2px 6px',
                                                minWidth: '54px',
                                                textAlign: 'center',
                                                whiteSpace: 'nowrap',
                                            }}
                                        >
                                            {item.shortLabel}
                                        </span>
                                        <input
                                            type="text"
                                            value={spec.split_title_overrides?.[item.key] ?? ''}
                                            placeholder={item.defaultTitle}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                onChangeSpec(prev => {
                                                    const nextMap = { ...(prev.split_title_overrides || {}) };
                                                    if (!val) delete nextMap[item.key];
                                                    else nextMap[item.key] = val;
                                                    return { ...prev, split_title_overrides: nextMap };
                                                });
                                            }}
                                            style={{ flex: 1, height: '27px', padding: '0 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px', boxSizing: 'border-box' }}
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* 배너(열) 레이블 수정 (banner_label_overrides) */}
                <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '8px' }}>
                    <div
                        onClick={() => setIsBannerOverrideOpen(!isBannerOverrideOpen)}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', userSelect: 'none' }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                            <span style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>배너(열) 레이블 수정</span>
                            {Object.keys(spec.banner_label_overrides || {}).length > 0 && (
                                <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '999px', background: 'var(--srt-primary-50)', color: 'var(--srt-primary-700)', border: '1px solid var(--srt-primary-200)' }}>
                                    {Object.keys(spec.banner_label_overrides).length}건
                                </span>
                            )}
                        </div>
                        {isBannerOverrideOpen ? <ChevronUp size={15} color="#64748b" /> : <ChevronDown size={15} color="#64748b" />}
                    </div>
                    {isBannerOverrideOpen && (
                        <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '190px', overflowY: 'auto' }}>
                            {bannerOverrideFields.length === 0 ? (
                                <div style={{ fontSize: '11.5px', color: '#94a3b8', padding: '4px 0' }}>
                                    미리보기 열이 생성되면 열/그룹 헤더 문구를 수정할 수 있습니다.
                                </div>
                            ) : (
                                <>
                                    {Object.keys(spec.banner_label_overrides || {}).length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => updateSpec({ banner_label_overrides: {} })}
                                            style={{ alignSelf: 'flex-end', fontSize: '11px', color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                                        >
                                            전체 초기화
                                        </button>
                                    )}
                                    {bannerOverrideFields.map(item => (
                                        <div key={item.key} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                            <span style={{ fontSize: '11px', color: '#64748b' }}>
                                                [{item.tier}] 원본: {item.original}
                                            </span>
                                            <input
                                                type="text"
                                                value={spec.banner_label_overrides?.[item.key] ?? ''}
                                                placeholder={item.original}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    onChangeSpec(prev => {
                                                        const next = { ...(prev.banner_label_overrides || {}) };
                                                        if (!val) delete next[item.key];
                                                        else next[item.key] = val;
                                                        return { ...prev, banner_label_overrides: next };
                                                    });
                                                }}
                                                style={{ width: '100%', height: '27px', padding: '0 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px', boxSizing: 'border-box' }}
                                            />
                                        </div>
                                    ))}
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* 스터브(행) 문구 수정 (stub_label_overrides) */}
                <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '8px' }}>
                    <div
                        onClick={() => setIsStubOverrideOpen(!isStubOverrideOpen)}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', userSelect: 'none' }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                            <span style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>스터브(행) 문구 수정</span>
                            {Object.keys(spec.stub_label_overrides || {}).length > 0 && (
                                <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '999px', background: 'var(--srt-primary-50)', color: 'var(--srt-primary-700)', border: '1px solid var(--srt-primary-200)' }}>
                                    {Object.keys(spec.stub_label_overrides).length}건
                                </span>
                            )}
                        </div>
                        {isStubOverrideOpen ? <ChevronUp size={15} color="#64748b" /> : <ChevronDown size={15} color="#64748b" />}
                    </div>
                    {isStubOverrideOpen && (
                        <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '190px', overflowY: 'auto' }}>
                            {stubOverrideFields.length === 0 ? (
                                <div style={{ fontSize: '11.5px', color: '#94a3b8', padding: '4px 0' }}>
                                    문항을 선택하면 행/보기 문구를 개별 수정할 수 있습니다.
                                </div>
                            ) : (
                                <>
                                    {Object.keys(spec.stub_label_overrides || {}).length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => updateSpec({ stub_label_overrides: {} })}
                                            style={{ alignSelf: 'flex-end', fontSize: '11px', color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                                        >
                                            전체 초기화
                                        </button>
                                    )}
                                    {stubOverrideFields.map(item => (
                                        <div key={item.key} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                            <span style={{ fontSize: '11px', color: '#64748b' }}>
                                                [{item.badge}] {item.original}
                                            </span>
                                            <input
                                                type="text"
                                                value={spec.stub_label_overrides?.[item.key] ?? ''}
                                                placeholder={item.original}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    onChangeSpec(prev => {
                                                        const next = { ...(prev.stub_label_overrides || {}) };
                                                        if (!val) delete next[item.key];
                                                        else next[item.key] = val;
                                                        return { ...prev, stub_label_overrides: next };
                                                    });
                                                }}
                                                style={{ width: '100%', height: '27px', padding: '0 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px', boxSizing: 'border-box' }}
                                            />
                                        </div>
                                    ))}
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
