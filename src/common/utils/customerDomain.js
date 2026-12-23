/**
 * H-SRT 고객 전용 도메인 판별 및 리다이렉트 유틸리티
 * - 운영 고객 도메인: https://scs.hrc.kr
 * - 테스트 고객 도메인: https://scstest.hrc.kr
 */
export const CUSTOMER_PROD_HOST = "scs.hrc.kr";
export const CUSTOMER_TEST_HOST = "scstest.hrc.kr";
export const CUSTOMER_HOSTNAMES = [CUSTOMER_PROD_HOST, CUSTOMER_TEST_HOST];

/**
 * 현재 접속한 호스트가 고객 전용 도메인(scs.hrc.kr / scstest.hrc.kr)인지 판별
 */
export function isCustomerDomain() {
    if (typeof window === "undefined") return false;
    const hostname = (window.location.hostname || "").toLowerCase();
    return (
        CUSTOMER_HOSTNAMES.includes(hostname) ||
        hostname.startsWith("scs.") ||
        hostname.startsWith("scstest.")
    );
}

/**
 * 로컬 개발 환경(localhost / 127.0.0.1)에서 /cs 또는 ?cs=1 로 고객 로그인 화면을 테스트하는 경우를 포함한 판별
 */
export function isCustomerPortalMode() {
    if (isCustomerDomain()) return true;
    if (typeof window === "undefined") return false;
    const hostname = (window.location.hostname || "").toLowerCase();
    const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
    if (!isLocal) return false;
    const params = new URLSearchParams(window.location.search || "");
    return window.location.pathname === "/cs" || params.get("cs") === "1";
}

/**
 * 기존 /cs 북마크로 직원 도메인(s.hrc.kr/cs, stest.hrc.kr/cs)에 접근했을 때 이동시킬 신규 고객 도메인 URL 반환
 */
export function getTargetCustomerOrigin() {
    if (typeof window === "undefined") return null;
    const hostname = (window.location.hostname || "").toLowerCase();
    if (hostname === "stest.hrc.kr") {
        return `https://${CUSTOMER_TEST_HOST}`;
    }
    if (hostname === "s.hrc.kr") {
        return `https://${CUSTOMER_PROD_HOST}`;
    }
    return null;
}

/**
 * 로그아웃 또는 세션 만료 시 이동할 로그인 경로 반환
 * - 고객 도메인(scs.hrc.kr / scstest.hrc.kr): "/"
 * - 로컬 개발 환경에서 고객 세션으로 테스트 중인 경우: "/cs"
 * - 일반 직원 도메인(s.hrc.kr / stest.hrc.kr): "/login"
 */
export function getLoginRedirectPath(wasCustomerSession = false) {
    if (isCustomerDomain()) {
        return "/";
    }
    if (typeof window !== "undefined") {
        const hostname = (window.location.hostname || "").toLowerCase();
        const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
        if (isLocal && wasCustomerSession) {
            return "/cs";
        }
    }
    return "/login";
}

/**
 * H-SRT 고객 세션의 showmenu(또는 show_menus) 기준 첫 번째 활성화 메뉴 라우트 반환
 */
export function getFirstCustomerMenuPath(rawShowMenu) {
    const fallback = "/data_status/hsrt/cross_analysis";
    const source =
        rawShowMenu !== undefined
            ? rawShowMenu
            : (typeof sessionStorage !== "undefined" ? sessionStorage.getItem("showmenu") : "");
    if (!source) return fallback;

    const list = Array.isArray(source)
        ? source
        : String(source).split(",");
    const menuPathMap = {
        "문항추가": "/data_status/hsrt/add_question",
        "교차분석": "/data_status/hsrt/cross_analysis",
        "추가분석": "/data_status/hsrt/additional_analysis",
        "dp의뢰서": "/data_status/hsrt/dp_request",
        "ai요약보고서": "/data_status/hsrt/ai_report",
    };

    for (const item of list) {
        const key = String(item || "").replace(/\s+/g, "").toLowerCase();
        if (menuPathMap[key]) {
            return menuPathMap[key];
        }
    }
    return fallback;
}

export const MASTER_USER_ID = "onmaster";
export const MASTER_GROUP_CODE = "12345678";

/**
 * 로그인 후 리다이렉트 경로 검증 (Open Redirect 및 프로토콜 상대경로 //, 백슬래시 \ 우회 차단)
 */
export function sanitizeRedirectPath(rawPath, fallback = "/") {
    if (typeof rawPath !== "string") return fallback;
    const trimmed = rawPath.trim();
    if (
        !trimmed ||
        !trimmed.startsWith("/") ||
        trimmed.startsWith("//") ||
        trimmed.includes("\\") ||
        /[\u0000-\u001F\u007F]/.test(trimmed)
    ) {
        return fallback;
    }
    return trimmed;
}

/**
 * 현재 로그인 사용자가 H-SRT 고객 계정(groupcode 99999999% 또는 userGroup === "H-SRT고객")인지 판별
 */
export function isCustomerAccount(userOrAuth) {
    const userObj = userOrAuth?.user ? userOrAuth.user : userOrAuth;
    const groupCode = String(
        userObj?.groupCode ||
        userObj?.groupcode ||
        (typeof sessionStorage !== "undefined" ? sessionStorage.getItem("groupcode") : "") ||
        ""
    ).trim();
    if (groupCode.startsWith("99999999")) return true;
    if (String(userObj?.userGroup || "").trim() === "H-SRT고객") return true;
    return false;
}

/**
 * 현재 로그인 사용자가 마스터 계정(onmaster / GroupCode === "12345678")인지 판별
 * - 표준 보안 지침(0-2항): DevTools sessionStorage 단독 변조나 단순 showmenu === "ALL"로는 마스터 권한을 부여하지 않음
 */
export function isMasterAccount(userOrAuth) {
    const userObj = userOrAuth?.user ? userOrAuth.user : userOrAuth;
    if (!userObj || typeof userObj !== "object") return false;

    const userId = String(userObj?.userId || "").trim();
    if (userId === MASTER_USER_ID) return true;

    if (userObj?.isMaster === true) return true;

    const groupCode = String(userObj?.groupCode || userObj?.groupcode || "").trim();
    if (groupCode === MASTER_GROUP_CODE) return true;

    return false;
}


