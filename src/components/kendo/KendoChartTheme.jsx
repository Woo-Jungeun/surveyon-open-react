import React, { useState, useEffect, useMemo } from 'react';
import { Chart, ChartArea } from '@progress/kendo-react-charts';

/**
 * 설문온 표준 서체 (차트 SVG 라벨·범례·축 타이틀 공용)
 */
export const SURVEYON_CHART_FONT_FAMILY =
    "'Spoqa Han Sans Neo', 'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif";

/**
 * 설문온 6대 테마별 Kendo Chart 표준 시리즈 팔레트 (12색)
 * - 1순위 색상은 각 대메뉴 시그니처 컬러, 이후 보조·대비 색상으로 다중 시리즈 가독성 보장
 */
export const SURVEYON_CHART_PALETTES = {
    // 0. 설문온 메인 공통 (보라 계열 #5A4BFF)
    base: [
        '#5A4BFF', '#8B5CF6', '#38BDF8', '#10B981', '#F59E0B', '#F43F5E',
        '#6366F1', '#14B8A6', '#EC4899', '#84CC16', '#0EA5E9', '#64748B'
    ],
    // 1. H-SRT 기본 (블루 계열 #2563EB — 고객사 브랜드 미적용 시)
    hsrt: [
        '#2563EB', '#0EA5E9', '#6366F1', '#14B8A6', '#F59E0B', '#EC4899',
        '#3B82F6', '#8B5CF6', '#10B981', '#F97316', '#0284C7', '#64748B'
    ],
    // 2. 데이터관리 (에메랄드 그린 계열 #16A34A)
    dataManagement: [
        '#16A34A', '#0D9488', '#3B82F6', '#F59E0B', '#8B5CF6', '#EC4899',
        '#22C55E', '#06B6D4', '#6366F1', '#F97316', '#84CC16', '#64748B'
    ],
    // 3. 실사관리 (딥 네이비 계열 #1E3A8A)
    fieldManagement: [
        '#1E3A8A', '#3B82F6', '#0EA5E9', '#10B981', '#F59E0B', '#6366F1',
        '#1D4ED8', '#0284C7', '#14B8A6', '#F97316', '#8B5CF6', '#64748B'
    ],
    // 4. AI 오픈분석 (오렌지 계열 #F97316)
    aiOpen: [
        '#F97316', '#F59E0B', '#3B82F6', '#10B981', '#8B5CF6', '#EC4899',
        '#EA580C', '#0EA5E9', '#14B8A6', '#6366F1', '#84CC16', '#64748B'
    ],
    // 5. 설문관리 (로즈 버건디 계열 #A24D66)
    surveyManagement: [
        '#A24D66', '#833A50', '#D4748E', '#3B82F6', '#10B981', '#F59E0B',
        '#6366F1', '#14B8A6', '#8B5CF6', '#0EA5E9', '#E6BAC6', '#64748B'
    ]
};

function parseHexToRgb(hex) {
    const clean = String(hex || '#2563EB').replace('#', '').trim();
    const full = clean.length === 3
        ? clean.split('').map((c) => c + c).join('')
        : clean.padEnd(6, '0').slice(0, 6);
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return [
        Number.isNaN(r) ? 37 : r,
        Number.isNaN(g) ? 99 : g,
        Number.isNaN(b) ? 235 : b
    ];
}

function rgbArrToHex(r, g, b) {
    return (
        '#' +
        [r, g, b]
            .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase()
    );
}

function rgbToHslObj(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case rn:
                h = (gn - bn) / d + (gn < bn ? 6 : 0);
                break;
            case gn:
                h = (bn - rn) / d + 2;
                break;
            default:
                h = (rn - gn) / d + 4;
                break;
        }
        h /= 6;
    }
    return { h: h * 360, s: s * 100, l: l * 100 };
}

function hslToHex(h, s, l) {
    const hn = ((h % 360) + 360) % 360;
    const sn = Math.max(0, Math.min(100, s)) / 100;
    const ln = Math.max(0, Math.min(100, l)) / 100;
    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = ln - c / 2;
    let r = 0;
    let g = 0;
    let b = 0;
    if (hn < 60) [r, g, b] = [c, x, 0];
    else if (hn < 120) [r, g, b] = [x, c, 0];
    else if (hn < 180) [r, g, b] = [0, c, x];
    else if (hn < 240) [r, g, b] = [0, x, c];
    else if (hn < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return rgbArrToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function mixHexColors(hex1, hex2, ratio1 = 0.5) {
    const [r1, g1, b1] = parseHexToRgb(hex1);
    const [r2, g2, b2] = parseHexToRgb(hex2);
    const w1 = Math.max(0, Math.min(1, ratio1));
    const w2 = 1 - w1;
    return rgbArrToHex(r1 * w1 + r2 * w2, g1 * w1 + g2 * w2, b1 * w1 + b2 * w2);
}

/**
 * H-SRT 고객사 브랜드 대표색(primary, secondary)으로부터 20색 차트 팔레트 동적 생성
 */
export function buildBrandChartPalette(primaryHex = '#2563EB', secondaryHex = '') {
    const p = String(primaryHex || '#2563EB').toUpperCase();
    const [pr, pg, pb] = parseHexToRgb(p);
    const { h, s, l } = rgbToHslObj(pr, pg, pb);
    const baseSat = Math.max(24, Math.min(78, s < 12 ? 16 : s));
    const baseLight = Math.max(28, Math.min(56, l));

    const hasDistinctSecondary =
        secondaryHex &&
        /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(secondaryHex) &&
        secondaryHex.toUpperCase() !== p;
    const sec = hasDistinctSecondary
        ? secondaryHex.toUpperCase()
        : hslToHex(h + 24, Math.min(82, baseSat + 6), Math.min(64, baseLight + 12));

    return [
        p,
        sec,
        mixHexColors(p, '#FFFFFF', 0.62),
        hslToHex(h + 155, Math.max(38, baseSat * 0.85), 46),
        hslToHex(h + 38, Math.max(48, baseSat * 0.9), 52),
        mixHexColors(p, '#0F172A', 0.72),
        hslToHex(h - 36, Math.max(42, baseSat * 0.85), 50),
        '#64748B',
        mixHexColors(sec, '#FFFFFF', 0.55),
        hslToHex(h + 195, Math.max(40, baseSat * 0.8), 48),
        hslToHex(h + 75, Math.max(42, baseSat * 0.78), 45),
        '#94A3B8',
        mixHexColors(p, '#FFFFFF', 0.42),
        hslToHex(h + 155, Math.max(35, baseSat * 0.75), 62),
        hslToHex(h + 38, Math.max(45, baseSat * 0.8), 65),
        '#475569',
        hslToHex(h - 36, Math.max(38, baseSat * 0.75), 64),
        hslToHex(h + 195, Math.max(36, baseSat * 0.72), 62),
        mixHexColors(p, '#0F172A', 0.55),
        '#CBD5E1'
    ];
}

/**
 * data-theme / service 문자열을 표준 테마 키로 정규화
 */
export function normalizeSurveyonThemeKey(rawTheme) {
    const t = String(rawTheme || '').trim();
    if (!t) return 'base';
    if (t === 'hsrt' || t === 'data-dashboard') return 'hsrt';
    if (t === 'dataManagement' || t === 'data-management') return 'dataManagement';
    if (t === 'fieldManagement' || t === 'field-management') return 'fieldManagement';
    if (t === 'aiOpen' || t === 'aiOpenAnalysis' || t === 'ai-open-analysis' || t === 'ai-analysis') {
        return 'aiOpen';
    }
    if (
        t === 'surveyManagement' ||
        t === 'survey-management' ||
        t === 'surveyCreation' ||
        t === 'survey-creation'
    ) {
        return 'surveyManagement';
    }
    return 'base';
}

function readActiveDomBrandColors() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;
    try {
        const root = document.documentElement;
        if (root && root.hasAttribute('data-srt-brand') && root.getAttribute('data-srt-brand') !== 'false') {
            const p = root.style.getPropertyValue('--srt-brand')?.trim();
            const s = root.style.getPropertyValue('--srt-brand-secondary')?.trim();
            if (p && /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(p)) {
                return { primary: p.toUpperCase(), secondary: (s || p).toUpperCase() };
            }
        }
    } catch {
        // ignore
    }
    return null;
}

/**
 * 현재 활성화된 대메뉴 테마(또는 지정한 service)에 맞는 Kendo Chart 색상·축·범례·툴팁 표준 옵션 반환
 */
export function getSurveyonChartTheme(serviceOverride) {
    let rawTheme = serviceOverride;
    if (!rawTheme && typeof document !== 'undefined') {
        rawTheme =
            document.documentElement?.getAttribute('data-theme') ||
            document.body?.getAttribute('data-theme') ||
            'base';
    }

    const themeKey = normalizeSurveyonThemeKey(rawTheme);
    const activeBrand = themeKey === 'hsrt' ? readActiveDomBrandColors() : null;
    const seriesColors = activeBrand
        ? buildBrandChartPalette(activeBrand.primary, activeBrand.secondary)
        : (SURVEYON_CHART_PALETTES[themeKey] || SURVEYON_CHART_PALETTES.base);

    const primaryColor = seriesColors[0];
    const labelFont = `500 12px ${SURVEYON_CHART_FONT_FAMILY}`;
    const legendFont = `600 12px ${SURVEYON_CHART_FONT_FAMILY}`;
    const titleFont = `700 14px ${SURVEYON_CHART_FONT_FAMILY}`;

    return {
        themeKey,
        isBrandActive: Boolean(activeBrand),
        primaryColor,
        seriesColors,
        fontFamily: SURVEYON_CHART_FONT_FAMILY,
        chartArea: {
            background: 'transparent'
        },
        titleDefaults: {
            color: '#0f172a',
            font: titleFont
        },
        axisDefaults: {
            line: { color: '#cbd5e1', width: 1 },
            majorGridLines: { color: '#f1f5f9', visible: true },
            minorGridLines: { visible: false },
            labels: { color: '#64748b', font: labelFont }
        },
        legendDefaults: {
            position: 'bottom',
            labels: { color: '#334155', font: legendFont }
        },
        tooltipDefaults: {
            visible: true,
            background: '#1e293b',
            color: '#f8fafc',
            border: { width: 0 }
        }
    };
}

/**
 * 대메뉴 전환(data-theme) 및 H-SRT 고객사 브랜드 테마 변경을 실시간 감지하여
 * Kendo Chart 표준 팔레트와 기본 스타일 옵션을 반환하는 React Hook
 */
export function useSurveyonChartTheme(serviceOverride) {
    const [tick, setTick] = useState(0);

    useEffect(() => {
        if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

        const bump = () => setTick((t) => t + 1);
        window.addEventListener('srtBrandThemeUpdated', bump);
        window.addEventListener('pageSelected', bump);

        let observer = null;
        if (typeof MutationObserver !== 'undefined' && document.documentElement) {
            observer = new MutationObserver(bump);
            observer.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['data-theme', 'data-srt-brand', 'style']
            });
        }

        return () => {
            window.removeEventListener('srtBrandThemeUpdated', bump);
            window.removeEventListener('pageSelected', bump);
            if (observer) observer.disconnect();
        };
    }, []);

    return useMemo(() => getSurveyonChartTheme(serviceOverride), [serviceOverride, tick]);
}

/**
 * 설문온 공통 테마가 자동 적용되는 Kendo React <Chart> 표준 래퍼 컴포넌트
 * - 대메뉴 테마(H-SRT 블루 / 데이터관리 그린 / 실사관리 네이비 / AI오픈 오렌지) 및
 *   H-SRT 고객사 브랜드 화이트라벨 색상이 seriesColors에 자동 주입됩니다.
 * - 내부 자식으로는 Kendo 공식 <ChartSeries>, <ChartCategoryAxis>, <ChartValueAxis>,
 *   <ChartLegend>, <ChartTooltip> 등을 그대로 사용합니다.
 */
export const ThemedKendoChart = ({
    service,
    seriesColors,
    chartAreaBackground = 'transparent',
    className = '',
    style,
    children,
    ...chartProps
}) => {
    const theme = useSurveyonChartTheme(service);
    const resolvedColors = seriesColors || theme.seriesColors;

    return (
        <Chart
            seriesColors={resolvedColors}
            className={`surveyon-themed-chart ${className}`.trim()}
            style={{ width: '100%', height: '100%', ...style }}
            {...chartProps}
        >
            <ChartArea background={chartAreaBackground} />
            {children}
        </Chart>
    );
};

export default ThemedKendoChart;
