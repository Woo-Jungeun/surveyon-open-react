import { apiAxios } from "@/config/axios/Axios.jsx";
import axios from "axios";

/**
 * 데이터관리 base URL (/APIs/d) 결합 헬퍼
 */
function resolveDataCleaningUrl(path) {
    const rawPath = String(path || "").replace(/^\/+/, "");
    const cfgBase =
        (typeof window !== "undefined" &&
            window.API_CONFIG?.API_BASE_URL_DATAMANAGEMENT) ||
        "/APIs/d";

    let base = cfgBase;
    if (import.meta.env.DEV && base.startsWith("http")) {
        try {
            base = new URL(base).pathname;
        } catch {
            // ignore invalid URL
        }
    }
    return `${base.replace(/\/+$/, "")}/${rawPath}`;
}

/**
 * 요청 취소(AbortController) 여부 판별
 */
export function isDataCleaningCanceled(err) {
    return (
        axios.isCancel(err) ||
        err?.canceled === true ||
        err?.name === "CanceledError" ||
        err?.name === "AbortError" ||
        err?.code === "ERR_CANCELED"
    );
}

/**
 * 응답 봉투 정규화
 * - 서버 문장(message / resultjson.message / resultjson.fileError / resultjson.errorcontent)을 절대 변형하지 않음
 */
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
        return {
            ok: false,
            code: String(httpStatus || ""),
            message: "",
            errorcontent: trimmed,
            resultjson: { errorcontent: trimmed },
        };
    }
}

/**
 * 공통 JSON POST
 */
async function postDataCleaningJson(endpoint, body, options = {}) {
    try {
        const response = await apiAxios.post(
            resolveDataCleaningUrl(endpoint),
            body,
            {
                headers: { "Content-Type": "application/json;charset=utf-8" },
                responseType: "text",
                transformResponse: [(data) => data],
                signal: options.signal,
                timeout: options.timeout ?? 300000,
            }
        );
        return parseRawEnvelope(response?.data, response?.status ?? 200);
    } catch (err) {
        if (isDataCleaningCanceled(err)) {
            return {
                ok: false,
                canceled: true,
                code: "CANCELED",
                message: "",
                errorcontent: "",
                resultjson: null,
            };
        }
        if (err?.response) {
            return parseRawEnvelope(
                err.response.data,
                err.response.status ?? 500
            );
        }
        return {
            ok: false,
            code: "NETWORK",
            message: "",
            errorcontent:
                err?.message || "네트워크 요청 중 오류가 발생했습니다.",
            resultjson: null,
        };
    }
}

// ============================================================================
// 데이터 클리닝 5개 API (모두 POST · pn + user 필수)
// ============================================================================

/** 1. 맨 위 상태 한 줄 — 화면 열 때 · 확정 뒤 · 되돌리기/모두 지우기 뒤 (로컬 프록시 일시적 빈 500 방어용 1회 자동 재시도 포함) */
export async function postDataCleaningStatus({ pn, user }, signal) {
    const first = await postDataCleaningJson(
        "/datacleaning/status",
        { pn, user },
        { signal }
    );
    if (
        !first.ok &&
        !first.canceled &&
        !signal?.aborted &&
        ["500", "502", "503", "504", "NETWORK"].includes(String(first.code)) &&
        (!first.resultjson ||
            String(first.errorcontent || "").startsWith(
                "서버 응답이 비어 있습니다"
            ))
    ) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        if (signal?.aborted) {
            return {
                ok: false,
                canceled: true,
                code: "CANCELED",
                message: "",
                errorcontent: "",
                resultjson: null,
            };
        }
        return postDataCleaningJson(
            "/datacleaning/status",
            { pn, user },
            { signal }
        );
    }
    return first;
}

/** 2. [SAV 올리기] → 검사(저장하지 않음) — multipart/form-data (최대 300MB) */
export async function postDataCleaningValidate({ pn, user, file }, signal) {
    const formData = new FormData();
    formData.append("pn", pn ?? "");
    formData.append("user", user ?? "");
    formData.append("file", file);

    try {
        const response = await apiAxios.post(
            resolveDataCleaningUrl("/datacleaning/validate"),
            formData,
            {
                responseType: "text",
                transformResponse: [(data) => data],
                signal,
                timeout: 1800000, // 대용량 SAV(최대 300MB) 검사 대비 30분
            }
        );
        return parseRawEnvelope(response?.data, response?.status ?? 200);
    } catch (err) {
        if (isDataCleaningCanceled(err)) {
            return {
                ok: false,
                canceled: true,
                code: "CANCELED",
                message: "",
                errorcontent: "",
                resultjson: null,
            };
        }
        if (err?.response) {
            return parseRawEnvelope(
                err.response.data,
                err.response.status ?? 500
            );
        }
        return {
            ok: false,
            code: "NETWORK",
            message: "",
            errorcontent:
                err?.message || "파일 검사 요청 중 네트워크 오류가 발생했습니다.",
            resultjson: null,
        };
    }
}

/** 3. [확정] — checkId 만 전송(파일 재전송 없음) + allowUnknownCodes */
export function postDataCleaningApply({
    pn,
    user,
    checkId,
    allowUnknownCodes = false,
}) {
    return postDataCleaningJson("/datacleaning/apply", {
        pn,
        user,
        checkId,
        allowUnknownCodes: Boolean(allowUnknownCodes),
    });
}

/** 4. PID [되돌리기] — 그 사람의 고친 값 전체를 원본으로 복구 */
export function postDataCleaningRevert({ pn, user, pids }) {
    return postDataCleaningJson("/datacleaning/revert", {
        pn,
        user,
        pids: Array.isArray(pids) ? pids.map(String) : [],
    });
}

/** 5. [모두 지우기] — 설문의 데이터 클리닝 전체 삭제 (confirm: true 필수) */
export function postDataCleaningClear({ pn, user }) {
    return postDataCleaningJson("/datacleaning/clear", {
        pn,
        user,
        confirm: true,
    });
}

