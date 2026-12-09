import { apiAxios } from "@/config/axios/Axios.jsx";
import * as signalR from "@microsoft/signalr";
import axios from "axios";

/**
 * 데이터관리 base URL (/APIs/d) 결합 헬퍼
 */
function resolveCleaningUrl(path) {
    const rawPath = String(path || "").replace(/^\/+/, "");
    const cfgBase =
        (typeof window !== "undefined" && window.API_CONFIG?.API_BASE_URL_DATAMANAGEMENT) ||
        "/APIs/d";

    let base = cfgBase;
    if (import.meta.env.DEV && base.startsWith("http")) {
        try {
            base = new URL(base).pathname;
        } catch {
            // ignore
        }
    }
    return `${base.replace(/\/+$/, "")}/${rawPath}`;
}

/**
 * 요청 취소 여부 판별
 */
export function isCleaningCanceled(err) {
    return (
        axios.isCancel(err) ||
        err?.canceled === true ||
        err?.name === "CanceledError" ||
        err?.name === "AbortError" ||
        err?.code === "ERR_CANCELED"
    );
}

/**
 * 평문/JSON 혼재 응답 안전 파서
 * - 서버 문장(message / resultjson.errorcontent)을 절대 변형하지 않고 그대로 반환
 */
function parseRawEnvelope(rawText, httpStatus = 200) {
    if (rawText && typeof rawText === "object") {
        return normalizeEnvelope(rawText, httpStatus);
    }
    const text = typeof rawText === "string" ? rawText : String(rawText ?? "");
    const trimmed = text.trim();
    if (!trimmed) {
        return {
            ok: false,
            code: String(httpStatus || ""),
            message: "",
            errorcontent: `서버 응답이 비어 있습니다 (HTTP ${httpStatus})`,
            resultjson: null,
        };
    }
    try {
        const parsed = JSON.parse(trimmed);
        return normalizeEnvelope(parsed, httpStatus);
    } catch {
        // 인증 실패 평문 또는 HTTP 500 평문
        return {
            ok: false,
            code: String(httpStatus || ""),
            message: "",
            errorcontent: trimmed,
            resultjson: { errorcontent: trimmed },
        };
    }
}

function normalizeEnvelope(obj, httpStatus = 200) {
    const code = String(obj?.success ?? obj?.resultjson?.errorcode ?? "");
    const ok = code === "777" && httpStatus >= 200 && httpStatus < 300;
    const rj = obj?.resultjson ?? null;
    const errorcontent =
        rj?.errorcontent ??
        obj?.errorcontent ??
        (!ok ? obj?.message : "") ??
        "";
    return {
        ok,
        code,
        success: obj?.success,
        message: obj?.message ?? "",
        errorcontent,
        resultjson: rj,
        raw: obj,
    };
}

/**
 * 공통 JSON POST (응답은 text로 받아 try JSON.parse)
 */
async function postCleaningJson(endpoint, body, options = {}) {
    try {
        const response = await apiAxios.post(resolveCleaningUrl(endpoint), body, {
            headers: { "Content-Type": "application/json;charset=utf-8" },
            responseType: "text",
            transformResponse: [(data) => data],
            signal: options.signal,
            timeout: options.timeout ?? 1800000,
        });
        return parseRawEnvelope(response?.data, response?.status ?? 200);
    } catch (err) {
        if (isCleaningCanceled(err)) {
            return { ok: false, canceled: true, code: "CANCELED", message: "", errorcontent: "" };
        }
        if (err?.response) {
            return parseRawEnvelope(err.response.data, err.response.status ?? 500);
        }
        return {
            ok: false,
            code: "NETWORK",
            message: "",
            errorcontent: err?.message || "네트워크 요청 중 오류가 발생했습니다.",
            resultjson: null,
        };
    }
}

/**
 * Content-Disposition 에서 파일명 추출 (filename*=UTF-8'' 우선)
 */
function extractFilenameFromHeaders(headers, fallbackName) {
    const cd =
        headers?.["content-disposition"] ||
        headers?.["Content-Disposition"] ||
        "";
    if (cd) {
        const starMatch = cd.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;\r\n]+)/);
        if (starMatch && starMatch[1]) {
            try {
                return decodeURIComponent(starMatch[1].trim().replace(/^["']|["']$/g, ""));
            } catch {
                return starMatch[1].trim().replace(/^["']|["']$/g, "");
            }
        }
        const plainMatch = cd.match(/filename\s*=\s*"?([^";\r\n]+)"?/i);
        if (plainMatch && plainMatch[1]) {
            try {
                return decodeURIComponent(plainMatch[1].trim());
            } catch {
                return plainMatch[1].trim();
            }
        }
    }
    return fallbackName;
}

/**
 * 브라우저 파일 저장 트리거
 */
function triggerBlobDownload(blob, filename) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "download.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

/**
 * SignalR /hubs/task-progress 연결 생성
 * - 이벤트: "ReceiveProgress" { message, percent }
 */
export async function connectCleaningProgressHub(onProgress, signal) {
    if (signal?.aborted) return null;
    let connection = null;
    try {
        const baseUrl =
            (typeof window !== "undefined" &&
                (window.API_CONFIG?.API_BASE_URL_DATAMANAGEMENT ||
                    window.API_CONFIG?.API_BASE_URL)) ||
            window.location.origin;
        let hubUrl = `${baseUrl.replace(/\/+$/, "")}/hubs/task-progress`;
        if (!hubUrl.startsWith("http")) {
            hubUrl = `${window.location.origin}${hubUrl}`;
        }

        connection = new signalR.HubConnectionBuilder()
            .withUrl(hubUrl)
            .withAutomaticReconnect()
            .configureLogging(signalR.LogLevel.None)
            .build();

        connection.on("ReceiveProgress", (...args) => {
            if (signal?.aborted || typeof onProgress !== "function") return;
            let message = "";
            let percent = 0;
            if (args.length === 1 && args[0] && typeof args[0] === "object") {
                message = args[0].message ?? args[0].Message ?? "";
                percent = Number(
                    args[0].percent ?? args[0].Percent ?? args[0].percentage ?? args[0].Percentage ?? 0
                );
            } else if (args.length >= 2 && typeof args[1] === "number") {
                message = String(args[0] ?? "");
                percent = Number(args[1] ?? 0);
            } else if (args.length >= 2 && typeof args[0] === "number") {
                percent = Number(args[0] ?? 0);
                message = String(args[1] ?? "");
            }
            onProgress({
                message,
                percent: Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0,
            });
        });

        let abortHandler = null;
        const abortPromise = new Promise((resolve) => {
            if (!signal) return;
            if (signal.aborted) {
                resolve("aborted");
                return;
            }
            abortHandler = () => resolve("aborted");
            signal.addEventListener("abort", abortHandler, { once: true });
        });

        const timeoutPromise = new Promise((resolve) => {
            setTimeout(() => resolve("timeout"), 4000);
        });

        const startResult = await Promise.race([
            connection.start().then(() => "started"),
            abortPromise,
            timeoutPromise,
        ]);

        if (abortHandler && signal) {
            signal.removeEventListener("abort", abortHandler);
        }

        if (startResult !== "started" || signal?.aborted) {
            connection.stop().catch(() => { });
            return null;
        }

        return connection;
    } catch (e) {
        connection?.stop?.().catch(() => { });
        if (!signal?.aborted) {
            console.warn("[Cleaning SignalR] 연결 실패 (진행률 없이 계속 진행):", e);
        }
        return null;
    }
}

// ============================================================================
// 화면이 부르는 10개 API (모두 POST · JSON 본문에 pn + user 포함)
// ※ /cleaning/settings · /cleaning/summary · GET /cleaning/test 는 호출하지 않음
// ============================================================================

/** 1. 탭 열 때 · [검사] 앞 · 저장 뒤 */
export function postCleaningStatus({ pn, user }, signal) {
    return postCleaningJson("/cleaning/status", { pn, user }, { signal });
}

/** 2. [검사] · 정하기 뒤 새로 그릴 때 */
export function postCleaningRun(payload, signal) {
    return postCleaningJson("/cleaning", payload, { signal, timeout: 1800000 });
}

/** 3. PID 누를 때 (「왜」 창) */
export function postCleaningDetail({ pn, user, pid }, signal) {
    return postCleaningJson("/cleaning/detail", { pn, user, pid }, { signal });
}

/** 4. [제외] · [유지] (reason 은 보내지 않음) */
export function postCleaningDecide({ pn, user, items }) {
    return postCleaningJson("/cleaning/decide", { pn, user, items });
}

/** 5. 기준 탭 [저장] ① */
export function postCleaningSettingsSave({ pn, user, excludeBelow, checkBelow, off = [] }) {
    return postCleaningJson("/cleaning/settings/save", {
        pn,
        user,
        excludeBelow,
        checkBelow,
        oneEnough: [],
        off,
        skip: [],
    });
}

/** 6. 기준 탭 [짝 보기] 또는 [저장] ② (enabled 배열이 있을 때만 포함) */
export function postCleaningPairs({ pn, user, enabled }) {
    const body = { pn, user };
    if (Array.isArray(enabled)) {
        body.enabled = enabled;
    }
    return postCleaningJson("/cleaning/pairs", body);
}

/** 7. 기록 탭 */
export function postCleaningHistory({ pn, user, limit = 100 }) {
    return postCleaningJson("/cleaning/history", { pn, user, limit });
}

/** 8. 「요약 1장」 탭을 누를 때 (성공: text/html, 실패: JSON resultjson.errorcontent) */
export async function postCleaningSummaryPrint({ pn, user }) {
    try {
        const response = await apiAxios.post(
            resolveCleaningUrl("/cleaning/summary/print"),
            { pn, user },
            {
                headers: { "Content-Type": "application/json;charset=utf-8" },
                responseType: "blob",
            }
        );
        const blob = response?.data;
        const ct = String(
            response?.headers?.["content-type"] || blob?.type || ""
        ).toLowerCase();
        const text = blob ? await blob.text() : "";

        if (ct.includes("json")) {
            const parsed = parseRawEnvelope(text, response?.status ?? 200);
            return {
                ok: false,
                code: parsed.code,
                errorcontent: parsed.errorcontent || parsed.message,
            };
        }

        // Content-Type이 html이거나 HTML 문서로 시작하면 성공
        if (ct.includes("html") || text.trim().startsWith("<")) {
            return { ok: true, html: text };
        }

        // 평문 인증 오류 또는 JSON일 가능성 점검
        const fallback = parseRawEnvelope(text, response?.status ?? 200);
        if (fallback.ok) {
            return { ok: true, html: text };
        }
        return {
            ok: false,
            code: fallback.code,
            errorcontent: fallback.errorcontent || text,
        };
    } catch (err) {
        if (err?.response?.data instanceof Blob) {
            const errText = await err.response.data.text();
            const parsed = parseRawEnvelope(errText, err.response.status ?? 500);
            return {
                ok: false,
                code: parsed.code,
                errorcontent: parsed.errorcontent || errText,
            };
        }
        if (err?.response) {
            const parsed = parseRawEnvelope(err.response.data, err.response.status ?? 500);
            return {
                ok: false,
                code: parsed.code,
                errorcontent: parsed.errorcontent,
            };
        }
        return {
            ok: false,
            code: "NETWORK",
            errorcontent: err?.message || "요약 문서를 불러오지 못했습니다.",
        };
    }
}

/**
 * 공통 엑셀 다운로드 헬퍼 (성공: spreadsheet/octet-stream, 실패: JSON resultjson.errorcontent)
 */
async function postCleaningExcelDownload(endpoint, { pn, user }, defaultFilename) {
    try {
        const response = await apiAxios.post(
            resolveCleaningUrl(endpoint),
            { pn, user },
            {
                headers: { "Content-Type": "application/json;charset=utf-8" },
                responseType: "blob",
            }
        );
        const blob = response?.data;
        const ct = String(
            response?.headers?.["content-type"] || blob?.type || ""
        ).toLowerCase();

        if (
            ct.includes("json") ||
            ct.includes("text/plain") ||
            (!ct.includes("spreadsheet") &&
                !ct.includes("excel") &&
                !ct.includes("octet-stream") &&
                !ct.includes("zip"))
        ) {
            const text = blob ? await blob.text() : "";
            const parsed = parseRawEnvelope(text, response?.status ?? 200);
            return {
                ok: false,
                code: parsed.code,
                errorcontent: parsed.errorcontent || parsed.message || text,
            };
        }

        const filename = extractFilenameFromHeaders(response?.headers, defaultFilename);
        triggerBlobDownload(blob, filename);
        return { ok: true, filename };
    } catch (err) {
        if (err?.response?.data instanceof Blob) {
            const errText = await err.response.data.text();
            const parsed = parseRawEnvelope(errText, err.response.status ?? 500);
            return {
                ok: false,
                code: parsed.code,
                errorcontent: parsed.errorcontent || errText,
            };
        }
        if (err?.response) {
            const parsed = parseRawEnvelope(err.response.data, err.response.status ?? 500);
            return {
                ok: false,
                code: parsed.code,
                errorcontent: parsed.errorcontent,
            };
        }
        return {
            ok: false,
            code: "NETWORK",
            errorcontent: err?.message || "엑셀 파일을 내려받지 못했습니다.",
        };
    }
}

/** 9. 요약 1장 탭 [요약 엑셀 받기] */
export function postCleaningSummaryExcel({ pn, user }) {
    return postCleaningExcelDownload(
        "/cleaning/summary/excel",
        { pn, user },
        `${pn || "survey"}_클리닝요약.xlsx`
    );
}

/** 10. 머리 줄 [오탈자 엑셀] */
export function postCleaningTypoExcel({ pn, user }) {
    return postCleaningExcelDownload(
        "/cleaning/excel",
        { pn, user },
        `${pn || "survey"}_오탈자.xlsx`
    );
}

