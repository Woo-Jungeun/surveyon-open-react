import DOMPurify from "dompurify";

/**
 * CSS 텍스트 내 위험 구문(expression, javascript: URL, @import, behavior, </style 탈출) 정제
 */
export function sanitizeCssText(rawCss) {
    if (typeof rawCss !== "string" || !rawCss) return "";
    return rawCss
        .replace(/<\/\s*style/gi, "<\\/style")
        .replace(/expression\s*\(/gi, "/*blocked*/(")
        .replace(/url\s*\(\s*['"]?\s*(?:javascript|vbscript|data\s*:\s*text\/html)\s*:[^)]*\)/gi, "url()")
        .replace(/@import\b[^;{}]*(?:;|$)/gi, "")
        .replace(/(?:behavior|-moz-binding)\s*:[^;{}]*(?:;|$)/gi, "");
}

let hooksInstalled = false;
function ensureDomPurifyHooks() {
    if (hooksInstalled || !DOMPurify || typeof DOMPurify.addHook !== "function") return;
    hooksInstalled = true;

    DOMPurify.addHook("uponSanitizeElement", (node, data) => {
        if (data.tagName === "style" && node && typeof node.textContent === "string") {
            node.textContent = sanitizeCssText(node.textContent);
        }
    });

    DOMPurify.addHook("afterSanitizeAttributes", (node) => {
        if (node && typeof node.getAttribute === "function") {
            if (node.getAttribute("target") === "_blank") {
                node.setAttribute("rel", "noopener noreferrer");
            }
        }
    });
}

/**
 * DOMPurify 기반 표준 HTML 소독 유틸리티 (표준 보안 지침 2항 준수)
 * @param {string} dirtyHtml 소독 대상 HTML 문자열
 * @param {{ allowStyleTag?: boolean }} [options] H-SRT/실사 분석표 등 <style> 태그 보존이 필요한 경우 { allowStyleTag: true }
 */
export function sanitizeRichHtml(dirtyHtml, options = {}) {
    if (typeof dirtyHtml !== "string" || !dirtyHtml) return "";
    if (typeof window === "undefined") return "";

    ensureDomPurifyHooks();
    const { allowStyleTag = false } = options;

    const config = {
        USE_PROFILES: { html: true, svg: true, svgFilters: true },
        ALLOW_DATA_ATTR: true,
        ADD_ATTR: [
            "target",
            "rel",
            "colspan",
            "rowspan",
            "cellpadding",
            "cellspacing",
            "border",
            "align",
            "valign",
            "width",
            "height",
            "style",
            "class",
            "id",
        ],
    };

    if (allowStyleTag) {
        config.ADD_TAGS = ["style"];
        config.FORCE_BODY = true;
    }

    return DOMPurify.sanitize(dirtyHtml, config);
}

export default sanitizeRichHtml;

