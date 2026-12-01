import React, { useCallback, useState, useEffect, useRef, useMemo } from 'react';
import {
    Chart,
    ChartSeries,
    ChartSeriesItem,
    ChartCategoryAxis,
    ChartCategoryAxisItem,
    ChartLegend,
    ChartTooltip,
    ChartValueAxis,
    ChartValueAxisItem,
    ChartXAxis,
    ChartXAxisItem,
    ChartYAxis,
    ChartYAxisItem,
    ChartArea
} from "@progress/kendo-react-charts";
import { ArrowLeftRight, LayoutList } from 'lucide-react';
import { drawing, geometry } from '@progress/kendo-drawing';
import WordCloud from 'react-d3-cloud';
import ChoroplethMap from './ChoroplethMap';

// Kendo 차트 기본 툴팁 박스와 그림자를 강제로 제거하는 스타일
const tooltipGlobalStyle = `
    .k-chart-tooltip-wrapper, 
    .k-chart-tooltip {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        padding: 0 !important;
    }
`;

import { CHART_PALETTES, resolveChartPalette } from '../constants/chartThemes';

// 텍스트 너비 측정을 위한 공용 캔버스 컨텍스트 (성능 최적화)
const measureCanvas = document.createElement("canvas");
const measureCtx = measureCanvas.getContext("2d");

// Legacy support for single constant
const CHART_COLORS = CHART_PALETTES.default;

const WordCloudFixer = ({ wordData, dimensions, activePalette, minVal, maxVal }) => {
    const wordDataStr = JSON.stringify(wordData);
    const seedRef = useRef(1);

    const MemoizedWordCloud = useMemo(() => {
        seedRef.current = 1; // 렌더링 될 때마다 시드 초기화
        const seededRandom = () => {
            const x = Math.sin(seedRef.current++) * 10000;
            return x - Math.floor(x);
        };

        return (
            <WordCloud
                data={wordData}
                width={dimensions.width}
                height={dimensions.height}
                font="Pretendard, sans-serif"
                fontStyle="normal"
                fontWeight="bold"
                fontSize={(word) => {
                    const isFullscreen = dimensions.width > 1200;
                    const scale = Math.min(dimensions.width / 1000, dimensions.height / 600);
                    const clampedScale = Math.max(0.4, Math.min(isFullscreen ? 2.0 : 1.0, scale));

                    const textLen = word.text ? String(word.text).length : 10;
                    const lenPenalty = Math.max(isFullscreen ? 0.6 : 0.5, 1 - (textLen / (isFullscreen ? 120 : 60)));

                    const minFs = Math.max(10, Math.round((isFullscreen ? 18 : 14) * clampedScale * lenPenalty));
                    const maxFs = Math.max(14, Math.round((isFullscreen ? 64 : 48) * clampedScale * lenPenalty));

                    if (maxVal === minVal) return (minFs + maxFs) / 2;
                    return minFs + ((word.value - minVal) / (maxVal - minVal)) * (maxFs - minFs);
                }}
                spiral="archimedean"
                rotate={() => 0}
                padding={4}
                random={seededRandom}
                fill={(d, i) => activePalette[i % activePalette.length]}
            />
        );
    }, [wordDataStr, dimensions.width, dimensions.height, activePalette, maxVal, minVal]);

    return MemoizedWordCloud;
};

const isNonZeroChartValue = (val) => {
    if (val === null || val === undefined || val === '') return false;
    const num = Number(val);
    return !Number.isNaN(num) && num !== 0;
};

const KendoChart = ({ data, seriesNames, allowedTypes, initialType, suffix = "%", labelLimit = 0, paletteId = 'default', hideHeader = false, externalShowLegend = undefined, showLabels = false, decimals = undefined, isPercent = false, allowAggregate = false, excludeZeroValues = false }) => {
    const [brandThemeTick, setBrandThemeTick] = useState(0);
    useEffect(() => {
        const handleBrandChange = () => setBrandThemeTick((t) => t + 1);
        window.addEventListener('srtBrandThemeUpdated', handleBrandChange);
        window.addEventListener('pageSelected', handleBrandChange);
        return () => {
            window.removeEventListener('srtBrandThemeUpdated', handleBrandChange);
            window.removeEventListener('pageSelected', handleBrandChange);
        };
    }, []);
    const activePalette = useMemo(() => resolveChartPalette(paletteId), [paletteId, brandThemeTick]);
    const [chartType, setChartType] = useState(initialType || 'column');
    const [internalShowLegend, setInternalShowLegend] = useState(false);
    const showLegend = externalShowLegend !== undefined ? externalShowLegend : internalShowLegend;
    const containerRef = useRef(null);
    const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

    useEffect(() => {
        if (initialType) {
            setChartType(initialType);
        }
    }, [initialType]);

    const isWordCloud = chartType === 'wordCloud';

    useEffect(() => {
        if (!isWordCloud || !containerRef.current) return;

        const resizeObserver = new ResizeObserver(entries => {
            for (let entry of entries) {
                const { width, height } = entry.contentRect;
                setDimensions({ width, height });
            }
        });

        resizeObserver.observe(containerRef.current);
        return () => resizeObserver.disconnect();
    }, [isWordCloud]);
    const [visibleSeries, setVisibleSeries] = useState({});

    useEffect(() => {
        const names = seriesNames || [{ field: 'total', name: '사례수' }];
        const initialVisible = names.reduce((acc, s) => ({ ...acc, [typeof s === 'string' ? s : s.field]: true }), {});
        setVisibleSeries(initialVisible);
    }, [seriesNames]);

    const allChartTypeOptions = [
        { text: "세로형", value: "column" },
        { text: "가로형", value: "bar" },
        { text: "라인", value: "line" },
        { text: "원형", value: "pie" },
        { text: "도넛", value: "donut" },
        { text: "영역", value: "area" },
        { text: "히트맵", value: "heatmap" },
        { text: "지도", value: "map" },
        { text: "방사형", value: "radarLine" },
        { text: "누적형", value: "stackedColumn" },
        { text: "100% 누적", value: "stacked100Column" },
        { text: "깔때기", value: "funnel" },
        { text: "점 도표", value: "scatterPoint" },
        { text: "방사형 영역", value: "radarArea" },
        { text: "워드클라우드", value: "wordCloud" },
    ];

    const chartTypeOptions = allowedTypes
        ? allChartTypeOptions.filter(opt => allowedTypes.includes(opt.value))
        : allChartTypeOptions;

    const showDropdown = chartTypeOptions.length > 1;

    const toggleChartType = () => {
        const currentIndex = chartTypeOptions.findIndex(opt => opt.value === chartType);
        const nextIndex = (currentIndex + 1) % chartTypeOptions.length;
        setChartType(chartTypeOptions[nextIndex].value);
    };

    const isPieOrDonut = chartType === 'pie' || chartType === 'donut';
    const isHeatmap = chartType === 'heatmap';
    const isMap = chartType === 'map';
    const isRadar = chartType === 'radarLine' || chartType === 'radarArea';
    const isStacked = chartType === 'stackedColumn' || chartType === 'stacked100Column';
    const isScatterPoint = chartType === 'scatterPoint';


    // 전체/합계 집계 행은 모든 차트에서 제외 (차트 왜곡 방지)
    const AGGREGATE_LABELS = new Set(['전체', '합계', 'total', 'Total', '전체(명)']);
    const baseFilteredData = useMemo(() => {
        if (!Array.isArray(data)) return [];
        return data.filter(row => allowAggregate || !AGGREGATE_LABELS.has(row.name));
    }, [data, allowAggregate]);

    const isDisplayNonZero = useCallback((val) => {
        return isNonZeroChartValue(val);
    }, []);

    // 값이 모두 0인 시리즈 제외 (excludeZeroValues 활성 시)
    const effectiveSeriesNames = useMemo(() => {
        const rawSeries = seriesNames || ["완료", "선정탈락", "쿼터오버"];
        if (!excludeZeroValues || isPieOrDonut || chartType === 'funnel' || isMap || isWordCloud) {
            return rawSeries;
        }
        return rawSeries.filter(s => {
            const field = typeof s === 'string' ? s : s.field;
            return baseFilteredData.some(row => isDisplayNonZero(row?.[field]));
        });
    }, [seriesNames, excludeZeroValues, isPieOrDonut, chartType, isMap, isWordCloud, baseFilteredData, isDisplayNonZero]);

    const resolveSingleValueField = useCallback((rows) => {
        const defaultField = (isPercent || suffix === '%') ? 'total_pct' : 'total';
        if (rows.length > 0 && typeof rows[0][defaultField] !== 'undefined') return defaultField;
        if (rows.length > 0 && typeof rows[0]['total'] !== 'undefined') return 'total';
        if (seriesNames && seriesNames.length > 0) {
            return typeof seriesNames[0] === 'string' ? seriesNames[0] : seriesNames[0].field;
        }
        return defaultField;
    }, [isPercent, suffix, seriesNames]);

    // X축(카테고리) 항목의 표시 대상 값이 모두 0인 경우 해당 X축 항목 제외
    const filteredData = useMemo(() => {
        if (!excludeZeroValues) return baseFilteredData;
        if (isMap || isWordCloud) return baseFilteredData;

        if (isPieOrDonut) {
            const targetField = resolveSingleValueField(baseFilteredData);
            return baseFilteredData.filter(row => isDisplayNonZero(row?.[targetField]));
        }

        if (chartType === 'funnel') {
            const targetField = (baseFilteredData.length > 0 && typeof baseFilteredData[0]['total'] !== 'undefined')
                ? 'total'
                : resolveSingleValueField(baseFilteredData);
            return baseFilteredData.filter(row => isDisplayNonZero(row?.[targetField]));
        }

        const activeFields = effectiveSeriesNames
            .map(s => typeof s === 'string' ? s : s.field)
            .filter(f => visibleSeries[f] !== false);

        if (activeFields.length === 0) return [];

        return baseFilteredData.filter(row =>
            activeFields.some(f => isDisplayNonZero(row?.[f]))
        );
    }, [baseFilteredData, excludeZeroValues, isMap, isWordCloud, isPieOrDonut, chartType, resolveSingleValueField, effectiveSeriesNames, visibleSeries, isDisplayNonZero]);

    // 카테고리 라벨 마우스오버 시 말줄임 전 원본 텍스트 툴팁 표출
    const applyCategoryTooltips = useCallback(() => {
        if (!containerRef.current || !Array.isArray(filteredData) || filteredData.length === 0) return;

        const svgTexts = containerRef.current.querySelectorAll('svg text, svg g');
        svgTexts.forEach(el => {
            const textContent = (el.textContent || '').trim();
            if (!textContent || el.getAttribute('data-has-title') === 'true') return;

            const cleanText = textContent.replace(/\.\.\.$/, '').trim();
            if (!cleanText) return;

            const matched = filteredData.find(d => {
                const fullName = String(d.name || '').replace(/\n/g, ' ');
                return fullName.includes(cleanText) || cleanText.includes(fullName.substring(0, Math.min(8, fullName.length)));
            });

            if (matched) {
                const fullText = String(matched.name || '').replace(/\n/g, ' ');
                el.setAttribute('title', fullText);
                el.setAttribute('data-has-title', 'true');
                try {
                    el.style.cursor = 'pointer';
                } catch (e) {}

                if (!el.querySelector('title')) {
                    try {
                        const titleNode = document.createElementNS('http://www.w3.org/2000/svg', 'title');
                        titleNode.textContent = fullText;
                        el.appendChild(titleNode);
                    } catch (e) {}
                }
            }
        });
    }, [filteredData]);

    useEffect(() => {
        const timer = setTimeout(() => {
            applyCategoryTooltips();
        }, 150);
        return () => clearTimeout(timer);
    }, [applyCategoryTooltips, filteredData, chartType]);

    const handleMouseOver = useCallback(() => {
        applyCategoryTooltips();
    }, [applyCategoryTooltips]);

    const renderSeries = () => {
        if (isPieOrDonut) {
            const targetField = resolveSingleValueField(filteredData);

            const pieData = filteredData
                .map((row, index) => ({
                    name: String(row.name).replace(/\n/g, ' '),
                    rawName: row.name,
                    pieValue: Number(row[targetField] || 0),
                    color: activePalette[index % activePalette.length]
                }))
                .filter(item => visibleSeries[item.rawName] !== false && (!excludeZeroValues || isDisplayNonZero(item.pieValue)));
            return (
                <ChartSeriesItem
                    type={chartType}
                    data={pieData}
                    categoryField="name"
                    field="pieValue"
                    colorField="color"
                    labels={{ visible: false }}
                />
            );
        }

        if (isHeatmap) {
            const heatmapData = [];
            const targetSeries = effectiveSeriesNames;

            targetSeries.forEach(s => {
                const field = typeof s === 'string' ? s : s.field;
                const label = typeof s === 'string' ? s : s.name;
                filteredData.forEach(item => {
                    heatmapData.push({
                        x: item.name,
                        y: label,
                        value: item[field]
                    });
                });
            });

            const maxVal = Math.max(...heatmapData.map(d => Number(d.value || 0))) || 1;

            const darkColorsByPalette = {
                default: 'var(--srt-primary-900)',
                professional: '#312e81',
                tableau: '#1f2937',
                pastel: '#0f172a',
                ocean: 'var(--srt-primary-900)',
                forest: '#064e3b',
                sunset: '#7c2d12',
                slate: '#0f172a',
                premium: '#4c1d95',
                vivid: '#0f172a'
            };
            const themeDarkColor = darkColorsByPalette[paletteId] || 'var(--srt-primary-900)';

            return (
                <ChartSeriesItem
                    type="heatmap"
                    data={heatmapData}
                    xField="x"
                    yField="y"
                    field="value"
                    xAxis="xAxis"
                    yAxis="yAxis"
                    labels={{
                        visible: true,
                        content: (e) => {
                            if (!e.value || Number(e.value) === 0) return "";
                            const valStr = decimals !== undefined ? Number(e.value).toFixed(decimals) : e.value;
                            return `${valStr}${suffix}`;
                        },
                        visual: (e) => {
                            const val = Number(e.value || 0);
                            const limit = suffix === '%' ? 50 : (maxVal * 0.5);
                            const textColor = val <= limit ? themeDarkColor : '#ffffff';

                            const defaultVisual = e.createVisual();
                            if (defaultVisual) {
                                if (defaultVisual.nodeType === "Text" || defaultVisual instanceof drawing.Text) {
                                    defaultVisual.options.fill = { color: textColor };
                                }
                                if (defaultVisual.children) {
                                    defaultVisual.children.forEach(child => {
                                        if (child.nodeType === "Text" || child instanceof drawing.Text) {
                                            child.options.fill = { color: textColor };
                                        }
                                        if (child.children) {
                                            child.children.forEach(gc => {
                                                if (gc.nodeType === "Text" || gc instanceof drawing.Text) {
                                                    gc.options.fill = { color: textColor };
                                                }
                                            });
                                        }
                                    });
                                }
                            }
                            return defaultVisual;
                        }
                    }}
                    color={activePalette[0]}
                />
            );
        }

        if (chartType === 'funnel') {
            // 퍼널: 각 행(row)를 단계로, total count를 값으로 사용 (파이/도넛과 동일)
            const funnelTargetField = (filteredData.length > 0 && typeof filteredData[0]['total'] !== 'undefined')
                ? 'total'
                : resolveSingleValueField(filteredData);
            const funnelData = filteredData.map((item, index) => ({
                name: String(item.name).replace(/\n/g, ' '),
                rawName: item.name,
                funnelValue: Number(item[funnelTargetField] || 0),
                color: activePalette[index % activePalette.length]
            })).filter(item => visibleSeries[item.rawName] !== false && (!excludeZeroValues || isDisplayNonZero(item.funnelValue)));

            return (
                <ChartSeriesItem
                    type="funnel"
                    data={funnelData}
                    categoryField="name"
                    field="funnelValue"
                    colorField="color"
                    labels={{
                        visible: false,
                        content: () => "",
                    }}
                />
            );
        }

        const targetSeries = effectiveSeriesNames;

        // Sophisticated, modern palette matching the theme (Blue/Slate/Teal based with accents)
        const colors = activePalette;
        const isClusteredZeroCollapse = excludeZeroValues && (chartType === 'column' || chartType === 'bar');
        const CLUSTER_GAP = 1.5;
        const CLUSTER_SPACING = 0.25;

        const renderedSeries = targetSeries
            .map((s, index) => ({
                field: typeof s === 'string' ? s : s.field,
                label: typeof s === 'string' ? s : s.name,
                color: colors[index % colors.length]
            }))
            .filter(s => visibleSeries[s.field] !== false);

        const visibleActiveFields = renderedSeries.map(s => s.field);

        const getClusterShift = (dataItem, seriesIdx, rect, spacingOpt) => {
            const N = visibleActiveFields.length;
            if (N <= 1 || !dataItem || !rect || seriesIdx < 0) return { dx: 0, dy: 0 };
            const nonZeroIndices = [];
            for (let idx = 0; idx < N; idx++) {
                if (isDisplayNonZero(dataItem[visibleActiveFields[idx]])) {
                    nonZeroIndices.push(idx);
                }
            }
            const K = nonZeroIndices.length;
            const k = nonZeroIndices.indexOf(seriesIdx);
            if (K <= 0 || K === N || k < 0) return { dx: 0, dy: 0 };

            const isHorizontalBar = chartType === 'bar';
            const slotSize = isHorizontalBar ? rect.size.height : rect.size.width;
            const actualSpacing = typeof spacingOpt === 'number' ? spacingOpt : CLUSTER_SPACING;
            const step = slotSize * (1 + actualSpacing);
            const delta = (((N - K) / 2) + (k - seriesIdx)) * step;
            return isHorizontalBar ? { dx: 0, dy: delta } : { dx: delta, dy: 0 };
        };

        return renderedSeries.map(({ field, label, color }, seriesIdx) => {
            return (
                <ChartSeriesItem
                    key={`${field}-${seriesIdx}`}
                    type={isRadar ? (chartType === 'radarArea' ? 'radarArea' : 'radarLine') : (isStacked ? "column" : (isScatterPoint ? "line" : chartType))}
                    stack={chartType === 'stacked100Column' ? { type: '100%' } : (chartType === 'stackedColumn' ? true : undefined)}
                    gap={isClusteredZeroCollapse ? CLUSTER_GAP : undefined}
                    spacing={isClusteredZeroCollapse ? CLUSTER_SPACING : undefined}
                    data={filteredData}
                    field={field}
                    name={label}
                    color={color}
                    style={isRadar ? "smooth" : "normal"}
                    opacity={chartType === 'radarArea' ? 0.3 : undefined}
                    width={isScatterPoint ? 0 : undefined}
                    markers={isScatterPoint ? {
                        visible: true,
                        size: 10,
                        type: "circle",
                        visual: excludeZeroValues ? (me) => (!isDisplayNonZero(me.value) ? new drawing.Group() : me.createVisual()) : undefined
                    } : undefined}
                    visual={isClusteredZeroCollapse ? (e) => {
                        if (!isDisplayNonZero(e.value)) return null;
                        const { dx, dy } = getClusterShift(e.dataItem, seriesIdx, e.rect, e.options?.spacing);
                        const defaultVisual = e.createVisual();
                        if ((dx !== 0 || dy !== 0) && defaultVisual) {
                            defaultVisual.transform(geometry.transform().translate(dx, dy));
                            try {
                                const charts = e.sender?._plotArea?.charts || [];
                                for (const ch of charts) {
                                    const pts = ch?.points || [];
                                    const pt = pts.find(p => p && p.dataItem === e.dataItem && p.series?.field === field && !p._zeroShifted);
                                    if (pt && pt.box && typeof pt.box.translate === 'function') {
                                        pt.box.translate(dx, dy);
                                        pt._zeroShifted = true;
                                        break;
                                    }
                                }
                            } catch (_) {}
                        }
                        return defaultVisual;
                    } : undefined}
                    highlight={isClusteredZeroCollapse ? {
                        toggle: (he) => {
                            he.preventDefault();
                            if (he.visual) {
                                he.visual.opacity(he.show ? 0.8 : 1);
                            }
                        }
                    } : undefined}
                    labels={{
                        visible: showLabels,
                        content: (e) => {
                            if (!isDisplayNonZero(e.value)) return "";
                            if (chartType === 'stacked100Column') {
                                const pct100 = Number(((e.percentage || 0) * 100).toFixed(0));
                                return pct100 === 0 ? "" : `${pct100}${suffix}`;
                            }
                            const valStr = decimals !== undefined ? Number(e.value).toFixed(decimals) : e.value;
                            return `${valStr}${suffix}`;
                        },
                        visual: isClusteredZeroCollapse ? (le) => {
                            if (!isDisplayNonZero(le.value)) return new drawing.Group();
                            const { dx, dy } = getClusterShift(le.dataItem, seriesIdx, le.rect, le.series?.spacing ?? le.options?.spacing);
                            const labelVisual = le.createVisual();
                            if ((dx !== 0 || dy !== 0) && labelVisual) {
                                labelVisual.transform(geometry.transform().translate(dx, dy));
                            }
                            return labelVisual;
                        } : undefined,
                        position: isStacked ? "center" : "outsideEnd",
                        background: "none",
                        color: isStacked ? "#fff" : undefined
                    }}
                />
            );
        });
    };

    const onLegendItemClick = (e) => {
        if (!isPieOrDonut && !isHeatmap && !isWordCloud) {
            const seriesField = e.series.field;
            setVisibleSeries(prev => ({
                ...prev,
                [seriesField]: !prev[seriesField]
            }));
        }
    };



    const activeSeriesCount = useMemo(() => {
        const count = effectiveSeriesNames.filter(s => {
            const f = typeof s === 'string' ? s : s.field;
            return visibleSeries[f] !== false;
        }).length;
        return count || 1;
    }, [effectiveSeriesNames, visibleSeries]);

    // 최대 분류 줄 수 계산
    const maxLines = useMemo(() => {
        if (!Array.isArray(filteredData) || filteredData.length === 0) return 1;
        return Math.max(...filteredData.map(d => String(d.name || '').split('\n').length));
    }, [filteredData]);

    // 최대 값 계산 (y축 여유 공간 확보용)
    const maxValue = useMemo(() => {
        if (!Array.isArray(filteredData) || filteredData.length === 0) return 100;
        const targetFields = effectiveSeriesNames.length > 0
            ? effectiveSeriesNames.map(s => typeof s === 'string' ? s : s.field).filter(f => visibleSeries[f] !== false)
            : ['total'];
        
        let maxVal = 0;
        const isStackedType = chartType === 'stackedColumn';

        filteredData.forEach(row => {
            if (isStackedType) {
                let rowSum = 0;
                targetFields.forEach(field => {
                    rowSum += Number(row[field] || 0);
                });
                if (rowSum > maxVal) {
                    maxVal = rowSum;
                }
            } else {
                targetFields.forEach(field => {
                    const val = Number(row[field] || 0);
                    if (val > maxVal) {
                        maxVal = val;
                    }
                });
            }
        });
        return maxVal;
    }, [filteredData, effectiveSeriesNames, visibleSeries, chartType]);

    // 가로 스크롤이 필요한 차트 타입인지 확인
    const isHorizontalScrollType = ['column', 'stackedColumn', 'stacked100Column', 'line', 'area', 'scatterPoint', 'heatmap'].includes(chartType);
    // 세로 스크롤이 필요한 차트 타입인지 확인 (가로형 막대)
    const isVerticalScrollType = ['bar'].includes(chartType);

    // 최소 너비/높이 계산 (그룹 수 * 항목 수에 비례)
    let calculatedWidth = '100%';
    let calculatedHeight = '100%';
    const categoryCount = Array.isArray(filteredData) ? filteredData.length : 0;

    if (chartType === 'heatmap') {
        calculatedWidth = Math.max(100, categoryCount * 100); // 100px per column to accommodate horizontal labels
    } else if (isHorizontalScrollType) {
        const isStackedOrLine = ['stackedColumn', 'stacked100Column', 'line', 'area'].includes(chartType);
        // Increase base width for stacked types to 180px to safely show long X-axis labels
        const groupWidth = isStackedOrLine ? 180 : Math.max(120, activeSeriesCount * 25);
        calculatedWidth = Math.max(100, categoryCount * groupWidth + 100);
    }

    if (isVerticalScrollType) {
        const baseHeight = 30 + maxLines * 18; 
        const groupHeight = Math.max(baseHeight, activeSeriesCount * 12 + 10);
        calculatedHeight = Math.max(200, categoryCount * groupHeight + 50);
    }

    // --- 그룹 시각화를 위한 PlotBands 및 구분선(Notes) 계산 ---
    const { categoryPlotBands, categoryNotes } = useMemo(() => {
        const bands = [];
        const notes = [];
        let currentGroup = null;
        let startIndex = 0;
        let isAlt = false;

        filteredData.forEach((d, i) => {
            const lines = String(d.name).split('\n');
            const groupName = lines.length > 1 ? lines[lines.length - 1] : d.name; // 줄바꿈이 있으면 맨 마지막 줄이 그룹명

            if (i === 0) {
                currentGroup = groupName;
            } else if (groupName !== currentGroup) {
                if (isAlt) {
                    bands.push({ from: startIndex, to: i, color: 'rgba(0, 0, 0, 0.03)' });
                }

                // 그룹이 변경되는 경계선에 진한 세로선을 긋기 위한 노트 추가
                notes.push({ value: i - 0.5 });

                currentGroup = groupName;
                startIndex = i;
                isAlt = !isAlt;
            }
        });

        // 마지막 그룹 처리
        if (isAlt && filteredData.length > 0) {
            bands.push({ from: startIndex, to: filteredData.length, color: 'rgba(0, 0, 0, 0.03)' });
        }
        return { categoryPlotBands: bands, categoryNotes: notes };
    }, [filteredData]);

    const noteVisual = useCallback((e) => {
        // 기존 Kendo 시각적 객체 추출
        const defaultVisual = e.createVisual();
        const defaultPath = defaultVisual.children.find(c => c.nodeType === "Path");

        if (!defaultPath || !defaultPath.segments || defaultPath.segments.length !== 2) {
            return defaultVisual;
        }

        const p1 = defaultPath.segments[0].anchor();
        const p2 = defaultPath.segments[1].anchor();

        // 핵심: Kendo가 그리려던 선이 가로선인지 세로선인지 수학적으로 판별합니다.
        const isVerticalLine = Math.abs(p1.y - p2.y) > Math.abs(p1.x - p2.x);

        if (isVerticalLine) {
            // [세로선 (Column 차트 등)] 상단 안테나 제거 로직 적용
            const x = p1.x;
            const defaultBottom = Math.max(p1.y, p2.y);

            // ChartArea margin.top이 20이므로, 차트 최상단은 Y=20 입니다.
            // 안테나를 완벽히 제거하기 위해 21로 고정합니다. (테스트하셨던 10 대신 다시 원복)
            const topY = 10;

            const group = new drawing.Group();
            const path = new drawing.Path({
                stroke: { color: "#94a3b8", width: 2 }
            });
            path.moveTo([x, topY]).lineTo([x, defaultBottom]);
            group.append(path);

            return group;
        } else {
            // [가로선 (Bar 차트 등)] 안테나 문제가 없으므로 기본 선을 그대로 유지합니다.
            // 기존에 여기서도 강제로 세로선을 그려버려서 가로형 차트에서 이상하게 보이던 문제를 해결했습니다.
            return defaultVisual;
        }
    }, []);

    // 지도 모드일 때는 ChoroplethMap 렌더링
    if (isMap) {
        return <ChoroplethMap data={data} />;
    }

    // 워드 클라우드 렌더링
    if (isWordCloud) {
        // Transform data for WordCloud: { text: string, value: number }
        let wordData = [];

        // case A: seriesNames가 있는 경우 (추가분석 - 각 열의 데이터를 항목별로 합산하거나 특정 열 기준)
        if (seriesNames && seriesNames.length > 0) {
            // 모든 항목(rows)에 대해 각 시리즈(columns)의 값을 합산하여 중요도 판단
            wordData = filteredData.map(item => {
                let totalVal = 0;
                seriesNames.forEach(s => {
                    const field = typeof s === 'string' ? s : s.field;
                    totalVal += Number(item[field] || 0);
                });
                return {
                    text: item.name,
                    value: totalVal
                };
            });
        } else {
            // case B: 일반적인 name/total 구조
            wordData = filteredData.map(item => ({
                text: item.name,
                value: Number(item.total || 0)
            }));
        }

        // 값이 0인 데이터 제외 및 상위 N개 제한 (너무 많으면 렌더링 지저분함)
        wordData = wordData.filter(d => d.value > 0).sort((a, b) => b.value - a.value).slice(0, 50);

        if (wordData.length === 0) {
            return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#888' }}>표시할 데이터가 없습니다.</div>
        }

        const minVal = Math.min(...wordData.map(d => d.value));
        const maxVal = Math.max(...wordData.map(d => d.value));

        return (
            <div className="agg-chart-wrapper" style={{ display: 'flex', flexDirection: 'column', flex: 1, height: '100%', position: 'relative' }}>
                <div ref={containerRef} style={{ flex: 1, width: '100%', height: '100%', overflow: 'hidden' }}>
                    {dimensions.width > 0 && dimensions.height > 0 && wordData.length > 0 && (
                        <WordCloudFixer
                            wordData={wordData}
                            dimensions={dimensions}
                            activePalette={activePalette}
                            minVal={minVal}
                            maxVal={maxVal}
                        />
                    )}
                </div>
            </div>
        );
    }

    return (
        <div ref={containerRef} onMouseOver={handleMouseOver} className="agg-chart-wrapper" style={{ display: 'flex', flexDirection: 'column', flex: 1, height: '100%', width: '100%' }}>
            <style>{tooltipGlobalStyle}</style>
            {!hideHeader && (
                <div className="chart-header" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginBottom: '10px', flexShrink: 0 }}>
                    {!isHeatmap && externalShowLegend === undefined && (
                        <button
                            onClick={() => setInternalShowLegend(!internalShowLegend)}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '6px 12px',
                                border: '1px solid #e2e8f0',
                                borderRadius: '6px',
                                backgroundColor: showLegend ? 'var(--srt-primary-50)' : 'white',
                                fontSize: '13px',
                                fontWeight: '500',
                                color: showLegend ? 'var(--srt-primary-600)' : '#475569',
                                borderIColor: showLegend ? 'var(--srt-primary-200)' : '#e2e8f0',
                                cursor: 'pointer',
                                transition: 'all 0.2s'
                            }}
                            onMouseEnter={(e) => { if (!showLegend) e.currentTarget.style.backgroundColor = '#f8fafc' }}
                            onMouseLeave={(e) => { if (!showLegend) e.currentTarget.style.backgroundColor = 'white' }}
                        >
                            <span>범례 {showLegend ? '숨기기' : '보기'}</span>
                            <LayoutList size={14} />
                        </button>
                    )}

                    {showDropdown && (
                        <button
                            onClick={toggleChartType}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '6px 12px',
                                border: '1px solid #e2e8f0',
                                borderRadius: '6px',
                                backgroundColor: 'white',
                                fontSize: '13px',
                                fontWeight: '500',
                                color: '#475569',
                                cursor: 'pointer',
                                transition: 'all 0.2s'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8fafc'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}
                        >
                            <span>{chartTypeOptions.find(opt => opt.value === chartType)?.text}</span>
                            <ArrowLeftRight size={14} />
                        </button>
                    )}
                </div>
            )}

            {showLegend && !isHeatmap && (
                <div className="custom-kendo-legend" style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '6px 16px',
                    padding: '12px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '6px',
                    marginBottom: '10px',
                    maxHeight: '120px',
                    overflowY: 'auto',
                    flexShrink: 0
                }}>
                    {(() => {
                        const items = [];
                        if (isPieOrDonut || chartType === 'funnel') {
                            filteredData.forEach((row, index) => {
                                items.push({
                                    name: String(row.name).replace(/\n/g, ' '),
                                    color: activePalette[index % activePalette.length],
                                    field: row.name,
                                    canToggle: true
                                });
                            });
                        } else {
                            const targetSeries = effectiveSeriesNames;
                            targetSeries.forEach((s, index) => {
                                const field = typeof s === 'string' ? s : s.field;
                                const label = typeof s === 'string' ? s : s.name;
                                items.push({
                                    name: String(label).replace(/\n/g, ' '),
                                    color: activePalette[index % activePalette.length],
                                    field: field,
                                    canToggle: true
                                });
                            });
                        }

                        return items.map((item, idx) => {
                            const isHidden = item.canToggle && visibleSeries[item.field] === false;
                            return (
                                <div
                                    key={idx}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: '6px',
                                        fontSize: '12px',
                                        color: '#334155',
                                        cursor: item.canToggle ? 'pointer' : 'default',
                                        opacity: isHidden ? 0.4 : 1,
                                        transition: 'opacity 0.2s',
                                        maxWidth: '100%'
                                    }}
                                    onClick={() => {
                                        if (item.canToggle) {
                                            setVisibleSeries(prev => ({ ...prev, [item.field]: !prev[item.field] }));
                                        }
                                    }}
                                    title={item.name}
                                >
                                    <div style={{ width: '12px', height: '12px', backgroundColor: isHidden ? '#cbd5e1' : item.color, borderRadius: '2px', flexShrink: 0, marginTop: '2px' }}></div>
                                    <span style={{
                                        wordBreak: 'keep-all',
                                        lineHeight: '1.4',
                                        flex: 1
                                    }}>
                                        {item.name}
                                    </span>
                                </div>
                            );
                        });
                    })()}
                </div>
            )}

            {excludeZeroValues && (!Array.isArray(filteredData) || filteredData.length === 0) ? (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#64748b', fontSize: '13px' }}>
                    표시할 차트 데이터가 없습니다.
                </div>
            ) : (
            <div style={{ flex: 1, overflowX: isHorizontalScrollType ? 'auto' : 'hidden', overflowY: isVerticalScrollType ? 'auto' : 'hidden', width: '100%', display: 'flex', flexDirection: 'column' }}>
                <div style={{
                    width: typeof calculatedWidth === 'number' ? `${calculatedWidth}px` : calculatedWidth,
                    minWidth: typeof calculatedWidth === 'number' ? `${calculatedWidth}px` : '100%',
                    height: typeof calculatedHeight === 'number' ? `${calculatedHeight}px` : calculatedHeight,
                    minHeight: typeof calculatedHeight === 'number' ? `${calculatedHeight}px` : '100%',
                    flex: isVerticalScrollType || isHorizontalScrollType ? 'none' : 1,
                    paddingTop: '15px' /* 상단 라벨(예: 600)이 잘리지 않도록 공간 확보 */
                }}>
                    <Chart
                        style={{ width: '100%', height: '100%', overflow: 'visible' }}
                        key={`${chartType}-${JSON.stringify(visibleSeries)}-${filteredData?.length || 0}-${showLabels}-${decimals}-${suffix}`}
                        seriesColors={CHART_COLORS}
                        transitions={false}
                    >
                        {/* 차트 상단 여백을 0으로 설정하여 plotBand(구분선)가 600 라인에서 정확히 멈추도록 함 */}
                        <ChartArea background="none" margin={{ top: 0, bottom: Math.max(20, maxLines * 16 + 5), left: 10, right: 10 }} />
                        <ChartLegend visible={false} />

                        {/* Axes for Standard Charts */}
                        {
                            !isPieOrDonut && !isHeatmap && !isRadar && (
                                <ChartCategoryAxis>
                                    <ChartCategoryAxisItem
                                        categories={filteredData.map(d => d.name)}
                                        plotBands={categoryPlotBands}
                                        notes={{
                                            data: categoryNotes,
                                            position: "top",
                                            line: { width: 2, color: "#94a3b8", length: 3000 },
                                            icon: { visible: false },
                                            label: { visible: false },
                                            visual: noteVisual
                                        }}
                                        labels={{
                                            rotation: 0,
                                            padding: { top: 10 },
                                            content: (e) => {
                                                if (!e.value) return '';
                                                const limit = labelLimit > 0 ? labelLimit : 12;
                                                const text = String(e.value);

                                                // 대/중/소분류 등 계층으로 인해 이미 줄바꿈이 적용되어 있는 경우에도 길면 자동 줄바꿈 처리
                                                if (text.includes('\n')) {
                                                    return text.split('\n').map((l, idx, arr) => {
                                                        const subChunks = [];
                                                        for (let i = 0; i < l.length; i += limit) {
                                                            subChunks.push(l.substring(i, i + limit));
                                                        }
                                                        // 그룹명(마지막 줄)은 좀 더 흐리게 표시하여 시각적 분리
                                                        const isGroupLine = arr.length > 1 && idx === arr.length - 1;
                                                        return subChunks.join('\n');
                                                    }).join('\n');
                                                }

                                                // 소분류만 있어서 한 줄로 길게 오는 경우 (일정 글자수 단위로 줄바꿈 처리하여 가로로 표출)
                                                const chunks = [];
                                                for (let i = 0; i < text.length; i += limit) {
                                                    chunks.push(text.substring(i, i + limit));
                                                }
                                                return chunks.join('\n');
                                            },
                                            visual: (e) => {
                                                const rawText = String(e.value || '');
                                                const originalLines = rawText.split('\n');
                                                const limit = labelLimit > 0 ? labelLimit : 12;
                                                const cleanTooltipText = rawText.replace(/\n/g, ' ');

                                                const chunkStr = (str, maxL) => {
                                                    const chunks = [];
                                                    for (let i = 0; i < str.length; i += limit) {
                                                        chunks.push(str.substring(i, i + limit));
                                                    }
                                                    if (chunks.length > maxL) {
                                                        const sliced = chunks.slice(0, maxL);
                                                        const last = sliced[maxL - 1];
                                                        sliced[maxL - 1] = last.length > limit - 2 ? last.substring(0, limit - 2) + '...' : last + '...';
                                                        return sliced;
                                                    }
                                                    return chunks;
                                                };

                                                const group = new drawing.Group({
                                                    attributes: { title: cleanTooltipText, style: 'cursor: pointer;' }
                                                });
                                                const centerX = e.rect.center().x;
                                                
                                                // 1. 소분류 (bold)
                                                const subLabelLines = originalLines[0] ? chunkStr(originalLines[0], 2) : [];
                                                
                                                // 2. 나머지 대/중분류 등 (regular, grey)
                                                const remainingLinesList = [];
                                                for (let i = 1; i < originalLines.length; i++) {
                                                    remainingLinesList.push(...chunkStr(originalLines[i], 1));
                                                }

                                                // 텍스트 전체 높이 계산 (소분류 각 줄당 16px, 대/중분류 각 줄당 15px)
                                                const totalTextHeight = (subLabelLines.length * 16) + (remainingLinesList.length * 15);
                                                const rectHeight = e.rect.size?.height || e.rect.height?.() || 45;
                                                
                                                // 수직 중앙 정렬을 위한 Y 오프셋 계산
                                                let currentY = e.rect.origin.y + Math.max(0, (rectHeight - totalTextHeight) / 2);

                                                subLabelLines.forEach(lineStr => {
                                                    const fontStr = "bold 12px Pretendard, sans-serif";
                                                    measureCtx.font = fontStr;
                                                    const textWidth = measureCtx.measureText(lineStr).width;

                                                    const textObj = new drawing.Text(lineStr, [centerX - textWidth / 2, currentY], {
                                                        font: fontStr,
                                                        fill: { color: "#334155" },
                                                        attributes: { title: cleanTooltipText, style: 'cursor: pointer;' }
                                                    });
                                                    group.append(textObj);
                                                    currentY += 16; // 줄간격
                                                });

                                                remainingLinesList.forEach(lineStr => {
                                                    const fontStr = "12px Pretendard, sans-serif";
                                                    measureCtx.font = fontStr;
                                                    const textWidth = measureCtx.measureText(lineStr).width;

                                                    const groupObj = new drawing.Text(lineStr, [centerX - textWidth / 2, currentY], {
                                                        font: fontStr,
                                                        fill: { color: "#64748b" }
                                                    });
                                                    group.append(groupObj);
                                                    currentY += 15; // 줄간격
                                                });

                                                return group;
                                            }
                                        }}
                                    />
                                </ChartCategoryAxis>
                            )
                        }
                        {
                            isRadar && (
                                <ChartCategoryAxis>
                                    <ChartCategoryAxisItem
                                        categories={filteredData.map(d => String(d.name).replace(/\n/g, ' '))}
                                        labels={{
                                            visible: filteredData.length <= 30,
                                            font: "11px sans-serif",
                                            content: (e) => {
                                                if (!e.value) return '';
                                                const limit = labelLimit > 0 ? labelLimit : 12;
                                                return String(e.value).length > limit ? String(e.value).substring(0, limit) + '...' : e.value;
                                            }
                                        }}
                                    />
                                </ChartCategoryAxis>
                            )
                        }
                        {
                            !isPieOrDonut && !isHeatmap && !isRadar && (
                                <ChartValueAxis>
                                    <ChartValueAxisItem
                                        labels={{
                                            format: chartType === 'stacked100Column' ? '{0:P0}' : (suffix ? `{0}${suffix}` : '{0}')
                                        }}
                                        min={0}
                                        max={chartType === 'stacked100Column' ? 1 : ((isPercent || suffix === '%') ? 110 : (maxValue > 0 ? (maxValue < 5 ? maxValue + 1 : maxValue * 1.15) : undefined))}
                                        majorUnit={chartType === 'stacked100Column' ? 0.2 : ((isPercent || suffix === '%') ? 20 : undefined)}
                                        reverse={false}
                                    />
                                </ChartValueAxis>
                            )
                        }
                        {
                            isRadar && (
                                <ChartValueAxis>
                                    <ChartValueAxisItem
                                        labels={{ format: suffix ? `{0}${suffix}` : '{0}' }}
                                        min={0}
                                        max={(isPercent || suffix === '%') ? 110 : (maxValue > 0 ? (maxValue < 5 ? maxValue + 1 : maxValue * 1.15) : undefined)}
                                        majorUnit={(isPercent || suffix === '%') ? 20 : undefined}
                                    />
                                </ChartValueAxis>
                            )
                        }

                        {/* Axes for Heatmap */}
                        {
                            isHeatmap && (
                                <>
                                    <ChartXAxis>
                                        <ChartXAxisItem
                                            name="xAxis"
                                            categories={filteredData.map(d => typeof d === 'string' ? d : (d.name || d.category || ''))}
                                            labels={{
                                                rotation: 0,
                                                padding: { top: 10 },
                                                content: (e) => {
                                                    if (!e.value) return '';
                                                    const maxLen = 10;
                                                    return String(e.value).split('\n').map(part => {
                                                        const p = part.trim();
                                                        return p.length > maxLen ? p.substring(0, maxLen) + '...' : p;
                                                    }).join('\n');
                                                }
                                            }}
                                        />
                                    </ChartXAxis>
                                    <ChartYAxis>
                                        <ChartYAxisItem
                                            name="yAxis"
                                            categories={(effectiveSeriesNames || []).map(s => typeof s === 'string' ? s : (s.name || s.label || ''))}
                                            labels={{
                                                content: (e) => {
                                                    if (!e.value) return '';
                                                    const limit = labelLimit > 0 ? labelLimit : 15;
                                                    let text = String(e.value).replace(/\n/g, ' ');
                                                    return text.length > limit ? text.substring(0, limit) + '...' : text;
                                                }
                                            }}
                                        />
                                    </ChartYAxis>
                                </>
                            )
                        }

                        <ChartTooltip
                            visible={true}
                            background="transparent"
                            border={{ width: 0, color: 'transparent' }}
                            shadow={{ visible: false }}
                            padding={0}
                            opacity={1}
                            animation={false}
                            render={(e) => {
                                const category = e.point ? e.point.category : e.category;
                                const rawValue = e.point ? e.point.value : e.value;
                                if (excludeZeroValues && (chartType === 'column' || chartType === 'bar') && !isDisplayNonZero(rawValue)) {
                                    return null;
                                }
                                const value = decimals !== undefined && rawValue !== undefined && rawValue !== null 
                                    ? Number(rawValue).toFixed(decimals) 
                                    : rawValue;

                                const seriesName = e.series?.name || e.point?.series?.name || e.series?.field || "";
                                const seriesColor = e.point?.dataItem?.color || e.point?.options?.color || e.point?.color || e.series?.color || (e.point?.series?.color) || '#334155';

                                // 히트맵용 심플 스타일
                                if (isHeatmap) {
                                    const hmValue = e.point?.dataItem?.value;
                                    const hmFormattedValue = decimals !== undefined && hmValue !== undefined && hmValue !== null 
                                        ? Number(hmValue).toFixed(decimals) 
                                        : hmValue;
                                    
                                    const xName = e.point?.dataItem?.x || "";
                                    const parts = String(xName).split('\n');
                                    const reversedParts = [...parts].reverse();

                                    return (
                                        <div style={{ padding: '8px 12px', backgroundColor: seriesColor || '#334155', color: '#fff', borderRadius: '4px', boxShadow: '0 2px 8px rgba(0,0,0,0.2)', fontSize: '13px', fontWeight: '500', maxWidth: '300px', whiteSpace: 'normal', wordBreak: 'keep-all', textAlign: 'left', lineHeight: '1.4' }}>
                                            <div style={{ fontSize: '12px', fontWeight: 'bold', borderBottom: '1px solid rgba(255,255,255,0.2)', paddingBottom: '4px', marginBottom: '6px' }}>
                                                {String(e.point?.dataItem?.y).replace(/\n/g, ' ')}
                                            </div>
                                            <div style={{ marginBottom: '6px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                                {reversedParts.map((part, idx) => {
                                                    const isLast = idx === reversedParts.length - 1;
                                                    return (
                                                        <div 
                                                            key={idx} 
                                                            style={{ 
                                                                opacity: isLast ? 1 : 0.8, 
                                                                fontSize: isLast ? '13px' : '11px',
                                                                fontWeight: isLast ? 'bold' : 'normal'
                                                            }}
                                                        >
                                                            {part}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                            <strong>{hmFormattedValue}{suffix}</strong>
                                        </div>
                                    );
                                }

                                // 파이/도넛/퍼널용 심플 스타일
                                if (isPieOrDonut || chartType === 'funnel') {
                                    const pctValue = e.point?.percentage 
                                        ? (decimals !== undefined ? (e.point.percentage * 100).toFixed(decimals) : (e.point.percentage * 100).toFixed(1)) 
                                        : value;

                                    const rawName = e.point?.dataItem?.rawName || category || "";
                                    const parts = String(rawName).split('\n');
                                    const reversedParts = [...parts].reverse();

                                    return (
                                        <div style={{ padding: '8px 12px', backgroundColor: seriesColor || '#334155', color: '#fff', borderRadius: '4px', boxShadow: '0 2px 8px rgba(0,0,0,0.2)', fontSize: '13px', fontWeight: '500', maxWidth: '300px', whiteSpace: 'normal', wordBreak: 'keep-all', textAlign: 'left', lineHeight: '1.4' }}>
                                            <div style={{ marginBottom: '6px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                                {reversedParts.map((part, idx) => {
                                                    const isLast = idx === reversedParts.length - 1;
                                                    return (
                                                        <div 
                                                            key={idx} 
                                                            style={{ 
                                                                opacity: isLast ? 1 : 0.8, 
                                                                fontSize: isLast ? '13px' : '11px',
                                                                fontWeight: isLast ? 'bold' : 'normal'
                                                            }}
                                                        >
                                                            {part}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                            <div>
                                                <strong>{value}{suffix}</strong>
                                                {chartType === 'pie' && suffix !== '%' && <span style={{ opacity: 0.9, fontSize: '11px', marginLeft: '4px' }}>({pctValue}%)</span>}
                                            </div>
                                        </div>
                                    );
                                }

                                return (
                                    <div style={{
                                        padding: '8px 12px',
                                        backgroundColor: seriesColor,
                                        color: '#fff',
                                        borderRadius: '4px',
                                        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)',
                                        fontSize: '13px',
                                        fontWeight: '500',
                                        maxWidth: '300px',
                                        whiteSpace: 'normal',
                                        wordBreak: 'keep-all',
                                        textAlign: 'left',
                                        lineHeight: '1.4'
                                    }}>
                                        <div>
                                            {seriesName && `${seriesName}: `}<strong>{value}{suffix}</strong>
                                        </div>
                                    </div>
                                );
                            }} />
                        <ChartSeries>
                            {renderSeries()}
                        </ChartSeries>
                    </Chart >
                </div>
            </div>
            )}
        </div >
    );
};

export default React.memo(KendoChart);
