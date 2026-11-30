import { apiAxios } from "@/config/axios/Axios.jsx";
import moment from "moment";

const isLocalHost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const DEFAULT_API_HOST = isLocalHost
    ? "https://stest.hrc.kr"
    : (typeof window !== 'undefined' && window.location.origin ? window.location.origin : "https://s.hrc.kr");
const DEFAULT_API_CONFIG = {
    EX_API_BASE_URL: "https://son.hrc.kr/o",
    API_BASE_URL_OPENAI: `${DEFAULT_API_HOST}/APIs/o`,
    API_BASE_URL_PROJECT: `${DEFAULT_API_HOST}/APIs/p`,
    API_BASE_URL_BOARD: `${DEFAULT_API_HOST}/APIs/n`,
    API_BASE_URL_DATASTATUS: `${DEFAULT_API_HOST}/APIs/s`,
    API_BASE_URL_DATAMANAGEMENT: `${DEFAULT_API_HOST}/APIs/d`,
    API_BASE_URL_THEME: `${DEFAULT_API_HOST}/APIs/t`,
    SIGNALR_PATH: "signalr",
    DEFAULT_PATH: "/o"
};

const getApiConfig = () => {
    if (typeof window !== 'undefined' && window.API_CONFIG) {
        return { ...DEFAULT_API_CONFIG, ...window.API_CONFIG };
    }
    return DEFAULT_API_CONFIG;
};

// URL이 '/api'로 시작하거나 'http'로 시작하면 그대로 사용
// type이 지정되면 해당 config 값 사용
// 그 외에는 EX_API_BASE_URL (또는 기존 로직) 사용
const join = (p, type) => {
    const rawPath = String(p || '');
    if (rawPath.startsWith("http")) return rawPath;

    // 만약 이미 /APIs 나 APIs/ 로 시작하는 전체 경로라면 그대로 프록시 태움
    if (rawPath.startsWith("/APIs") || rawPath.startsWith("/api")) {
        return rawPath;
    }
    if (rawPath.startsWith("APIs/") || rawPath.startsWith("api/")) {
        return '/' + rawPath;
    }

    const config = getApiConfig();

    // 1. 명시적 type 지정 시
    if (type && config[type]) {
        let base = config[type];
        // DEV 환경이고 base가 http로 시작하면, origin 제거하여 프록시 태움
        if (import.meta.env.DEV && base.startsWith("http")) {
            try {
                const urlObj = new URL(base);
                base = urlObj.pathname;
            } catch (e) {
                // invalid url, ignore
            }
        }
        return base.replace(/\/+$/, '') + '/' + rawPath.replace(/^\/+/, '');
    }

    // 2. 기본 (EX_API_BASE_URL 또는 DEFAULT_PATH)
    let exBase = config.EX_API_BASE_URL;
    if (exBase) {
        // DEV 환경 처리
        if (import.meta.env.DEV && exBase.startsWith("http")) {
            try {
                const urlObj = new URL(exBase);
                exBase = urlObj.pathname;
            } catch (e) {
                // invalid url, ignore
            }
        }
        return exBase.replace(/\/+$/, '') + '/' + rawPath.replace(/^\/+/, '');
    }

    const defaultPath = config.DEFAULT_PATH || "/o";
    return defaultPath.replace(/\/+$/, '') + '/' + rawPath.replace(/^\/+/, '');
};

export default {

    async post(data, url, type, config = {}) {
        const response = await apiAxios.post(join(url, type), data, config);
        return response.data || {};
    },

    async get(data, url, type) {
        const response = await apiAxios.get(join(url, type), data);
        return response.data || {};
    },

    async form(data, url, config = {}, type) {
        const body = (data instanceof FormData)
            ? data
            : (() => {
                const f = new FormData();
                Object.entries(data || {}).forEach(([k, v]) => f.append(k, v ?? ""));
                return f;
            })();

        const response = await apiAxios.post(join(url, type), body, config);
        return response.data ?? response;
    },

    // 파일 다운로드(Blob)용 (POST)
    async file(data, url, type, config = {}) {
        const response = await apiAxios.post(
            join(url, type),
            data,
            {
                headers: { "Content-Type": "application/json" },
                responseType: "blob",
                ...config
            }
        );
        return response;
    },

    // 파일 다운로드(Blob)용 (GET)
    async fileGet(url, params = {}, type, config = {}) {
        const response = await apiAxios.get(
            join(url, type),
            {
                params,
                responseType: "blob",
                ...config
            }
        );
        return response;
    },

    /*signalR 기능 시 사용*/
    /**
     * application/x-www-form-urlencoded 방식으로 POST 요청을 보냅니다.
     *
     * @param {string} url   요청 경로
     * @param {Object} data  전송할 바디 데이터
     * @param {string} type  API_CONFIG 키 (예: "API_BASE_URL_BOARD")
     */
    async urlencoded(url, data, type) {
        const u = new URLSearchParams();
        Object.entries(data || {}).forEach(([k, v]) => u.append(k, v == null ? "" : String(v)));
        const res = await apiAxios.post(join(url, type), u, {
            headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" }
        });
        return res.data || {};
    },

    /**
     * GET 요청에 쿼리 파라미터를 붙여 호출합니다.
     *
     * @param {string} url      요청 경로
     * @param {Object} params   쿼리 파라미터 객체
     * @param {string} type     API_CONFIG 키
     */
    async getWithParams(url, params, type) {
        const res = await apiAxios.get(join(url, type), { params: params || {} });
        return res.data || {};
    }
};
