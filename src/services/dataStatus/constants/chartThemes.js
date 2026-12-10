export const CHART_PALETTES = {
    // 1. Classic (Original default - 20 colors)
    default: [
        "#60a5fa", "#a78bfa", "#f472b6", "#fb923c", "#34d399", "#2dd4bf", "#facc15", "#fb7185", "#818cf8", "#a3e635", "#ef4444", "#f87171",
        "#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#14b8a6", "#eab308", "#f43f5e", "#6366f1", "#84cc16", "#dc2626", "#ef4444"
    ],

    // 2. Professional (Modern and clean - 20 colors)
    professional: [
        "#6366f1", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#ec4899", "#06b6d4", "#f97316", "#14b8a6", "#3b82f6", "#f43f5e", "#84cc16",
        "#4338ca", "#b45309", "#047857", "#b91c1c", "#6d28d9", "#be185d", "#0e7490", "#c2410c", "#0f766e", "#1d4ed8", "#9f1239", "#4d7c0f"
    ],

    // 3. Tableau 20 (The BI standard - 20 colors)
    tableau: [
        "#4E79A7", "#A0CBE8", "#F28E2B", "#FFBE7D", "#59A14F", "#8CD17D", "#B6992D", "#F1CE63", "#499894", "#86BCB6",
        "#E15759", "#FF9D9A", "#79706E", "#BAB0AC", "#D37295", "#FABFD2", "#B07AA1", "#D4A5A7", "#9D7660", "#D7B5A6"
    ],

    // 4. Soft Pastel (Eye-friendly - 20 colors)
    pastel: [
        "#bae6fd", "#fef08a", "#bbf7d0", "#fecaca", "#ddd6fe", "#fbcfe8", "#cffafe", "#fed7aa", "#d9f99d", "#e9d5ff", "#f5d0fe", "#fce7f3",
        "#7dd3fc", "#fde047", "#86efac", "#fca5a5", "#c4b5fd", "#f9a8d4", "#a5f3fc", "#fdba74", "#bef264", "#d8b4fe", "#f0abfc", "#f9a8d4"
    ],

    // 5. Vivid Bold (High energy - 20 colors)
    vivid: [
        "#003f5c", "#2f4b7c", "#665191", "#a05195", "#d45087", "#f95d6a", "#ff7c43", "#ffa600", "#115f9a", "#1984c5", "#22a7f0", "#48cae4",
        "#004c6a", "#3c5e8b", "#7876a3", "#ae8fb1", "#e0abcf", "#ffcaea", "#ff8a5c", "#ff9e00", "#1a73e8", "#24b1d5", "#48c78e", "#00d1b2"
    ],

    // 6. Ocean Blue (Professional blue tones - 20 colors)
    ocean: [
        "#0ea5e9", "#bae6fd", "#075985", "#0284c7", "#0369a1", "#0c4a6e", "#38bdf8", "#7dd3fc", "#e0f2fe", "#f0f9ff",
        "#1d4ed8", "#1e40af", "#1e3a8a", "#172554", "#2563eb", "#60a5fa", "#93c5fd", "#bfdbfe", "#dbeafe", "#eff6ff"
    ],

    // 7. Forest Green (Calm green tones - 20 colors)
    forest: [
        "#10b981", "#a7f3d0", "#064e3b", "#059669", "#047857", "#065f46", "#34d399", "#6ee7b7", "#d1fae5", "#ecfdf5",
        "#15803d", "#166534", "#14532d", "#052e16", "#16a34a", "#4ade80", "#86efac", "#bbf7d0", "#dcfce7", "#f0fdf4"
    ],

    // 8. Sunset Orange (Warm energetic tones - 20 colors)
    sunset: [
        "#f59e0b", "#fde68a", "#92400e", "#d97706", "#b45309", "#78350f", "#fbbf24", "#fcd34d", "#fef3c7", "#fffbeb",
        "#ea580c", "#c2410c", "#9a3412", "#7c2d12", "#fb923c", "#fdba74", "#fed7aa", "#ffedd5", "#fff7ed", "#9a3412"
    ],

    // 9. Slate Gray (Modern minimalist tones - 20 colors)
    slate: [
        "#475569", "#cbd5e1", "#0f172a", "#334155", "#1e293b", "#020617", "#64748b", "#94a3b8", "#e2e8f0", "#f1f5f9",
        "#374151", "#1f2937", "#111827", "#030712", "#4b5563", "#6b7280", "#9ca3af", "#d1d5db", "#e5e7eb", "#f3f4f6"
    ],

    // 10. Elegant Purple (Premium creative tones - 20 colors)
    premium: [
        "#8b5cf6", "#ddd6fe", "#4c1d95", "#7c3aed", "#6d28d9", "#5b21b6", "#a78bfa", "#c4b5fd", "#ede9fe", "#f5f3ff",
        "#7e22ce", "#6b21a8", "#581c87", "#3b0764", "#9333ea", "#a855f7", "#c084fc", "#d8b4fe", "#e9d5ff", "#f3e8ff"
    ]
};

function parseHexToRgb(hex) {
    const clean = String(hex || "#2563EB").replace("#", "").trim();
    const full = clean.length === 3
        ? clean.split("").map((c) => c + c).join("")
        : clean.padEnd(6, "0").slice(0, 6);
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return [
        Number.isNaN(r) ? 37 : r,
        Number.isNaN(g) ? 99 : g,
        Number.isNaN(b) ? 235 : b,
    ];
}

function rgbArrToHex(r, g, b) {
    return (
        "#" +
        [r, g, b]
            .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
            .join("")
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
 * 프로젝트 브랜드/표 테마 대표색(primary, secondary)을 기반으로
 * 차트 시리즈 구분력이 높은 20색 Hex 팔레트를 동적 생성
 */
export function buildBrandChartPalette(primaryHex = "#2563EB", secondaryHex = "") {
    const p = String(primaryHex || "#2563EB").toUpperCase();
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
        mixHexColors(p, "#FFFFFF", 0.62),
        hslToHex(h + 155, Math.max(38, baseSat * 0.85), 46),
        hslToHex(h + 38, Math.max(48, baseSat * 0.9), 52),
        mixHexColors(p, "#0F172A", 0.72),
        hslToHex(h - 36, Math.max(42, baseSat * 0.85), 50),
        "#64748B",
        mixHexColors(sec, "#FFFFFF", 0.55),
        hslToHex(h + 195, Math.max(40, baseSat * 0.8), 48),
        hslToHex(h + 75, Math.max(42, baseSat * 0.78), 45),
        "#94A3B8",
        mixHexColors(p, "#FFFFFF", 0.42),
        hslToHex(h + 155, Math.max(35, baseSat * 0.75), 62),
        hslToHex(h + 38, Math.max(45, baseSat * 0.8), 65),
        "#475569",
        hslToHex(h - 36, Math.max(38, baseSat * 0.75), 64),
        hslToHex(h + 195, Math.max(36, baseSat * 0.72), 62),
        mixHexColors(p, "#0F172A", 0.55),
        "#CBD5E1",
    ];
}

export function getActiveProjectBrandColors() {
    if (typeof window === "undefined") return null;
    try {
        const root = document.documentElement;
        if (root && root.hasAttribute("data-srt-brand") && root.getAttribute("data-srt-brand") !== "false") {
            const p = root.style.getPropertyValue("--srt-brand")?.trim();
            const s = root.style.getPropertyValue("--srt-brand-secondary")?.trim();
            if (p && /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(p)) {
                return { primary: p.toUpperCase(), secondary: (s || p).toUpperCase() };
            }
        }
        const pn = sessionStorage.getItem("projectnum") || sessionStorage.getItem("merge_pn") || "";
        if (pn) {
            const raw = localStorage.getItem(`srtBrandTheme_${pn}`);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && !parsed.isDefault && parsed.primary) {
                    return {
                        primary: String(parsed.primary).toUpperCase(),
                        secondary: String(parsed.secondary || parsed.primary).toUpperCase(),
                    };
                }
            }
        }
    } catch (e) {
        // ignore
    }
    return null;
}

export function resolveChartPalette(paletteId = "default") {
    if (paletteId === "classic") {
        return CHART_PALETTES.default;
    }
    const activeBrand = getActiveProjectBrandColors();
    if (paletteId === "brand" || (paletteId === "default" && activeBrand)) {
        if (activeBrand) {
            return buildBrandChartPalette(activeBrand.primary, activeBrand.secondary);
        }
    }
    return CHART_PALETTES[paletteId] || CHART_PALETTES.default;
}

export const CHART_THEME_OPTIONS = [
    { id: 'default', name: '통합 테마 (자동)', preview: ["var(--srt-primary-600, #60a5fa)", "var(--srt-secondary-500, #a78bfa)", "var(--srt-primary-300, #f472b6)"] },
    { id: 'classic', name: '클래식 (기본)', preview: ["#60a5fa", "#a78bfa", "#f472b6"] },
    { id: 'professional', name: '프로페셔널', preview: ["#6366f1", "#f59e0b", "#10b981"] },
    { id: 'tableau', name: '태블로 20', preview: ["#4E79A7", "#F28E2B", "#59A14F"] },
    { id: 'pastel', name: '파스텔 드림', preview: ["#bae6fd", "#fef08a", "#bbf7d0"] },
    { id: 'ocean', name: '오션 블루', preview: ["#0ea5e9", "#bae6fd", "#075985"] },
    { id: 'forest', name: '포레스트 그린', preview: ["#10b981", "#a7f3d0", "#064e3b"] },
    { id: 'sunset', name: '선셋 오렌지', preview: ["#f59e0b", "#fde68a", "#92400e"] },
    { id: 'slate', name: '슬레이트 그레이', preview: ["#475569", "#cbd5e1", "#0f172a"] },
    { id: 'premium', name: '엘레강트 퍼플', preview: ["#8b5cf6", "#ddd6fe", "#4c1d95"] },
    { id: 'vivid', name: '비비드 볼드', preview: ["#003f5c", "#2f4b7c", "#665191"] }
];
