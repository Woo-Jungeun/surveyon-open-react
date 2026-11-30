(function () {
    // 접속한 브라우저의 도메인(IP 등 호스트네임) 확인
    var hostname = window.location.hostname;
    var currentOrigin = window.location.origin;
    var isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
    // 현재 위치가 테스트 서버(stest.hrc.kr / scstest.hrc.kr)이거나 로컬 테스트 환경(localhost/127)인지 판별
    var isTestServer = hostname.includes('stest') || hostname.includes('scstest') || isLocal;

    if (isLocal) {
        // === [로컬 개발 환경 자동 적용 - Vite Proxy 경유 (Module Federation 원격 빌드 모듈 CORS 방지)] ===
        window.API_CONFIG = {
            EX_API_BASE_URL: "/o",
            API_BASE_URL_OPENAI: "/APIs/o",
            API_BASE_URL_PROJECT: "/APIs/p",
            API_BASE_URL_BOARD: "/APIs/n",
            API_BASE_URL_DATASTATUS: "/APIs/s",
            API_BASE_URL_DATAMANAGEMENT: "/APIs/d",
            API_BASE_URL_THEME: "/APIs/t",
            SIGNALR_PATH: "signalr",
        };
    } else if (isTestServer) {
        // === [테스트 서버 자동 적용: stest.hrc.kr / scstest.hrc.kr 동일 오리진 호출로 CORS 방지] ===
        window.API_CONFIG = {
            EX_API_BASE_URL: currentOrigin + "/APIx",
            API_BASE_URL_OPENAI: currentOrigin + "/APIs/o",
            API_BASE_URL_PROJECT: currentOrigin + "/APIs/p",
            API_BASE_URL_BOARD: currentOrigin + "/APIs/n",
            API_BASE_URL_DATASTATUS: currentOrigin + "/APIs/s",
            API_BASE_URL_DATAMANAGEMENT: currentOrigin + "/APIs/d",
            API_BASE_URL_THEME: currentOrigin + "/APIs/t",
            SIGNALR_PATH: "signalr",
            // DEFAULT_PATH: "/o"
        };
    } else {
        // === [운영 서버 자동 적용: s.hrc.kr / scs.hrc.kr 동일 오리진 호출로 CORS 방지] ===
        window.API_CONFIG = {
            EX_API_BASE_URL: "https://son.hrc.kr/o",
            API_BASE_URL_OPENAI: currentOrigin + "/APIs/o",
            API_BASE_URL_PROJECT: currentOrigin + "/APIs/p",
            API_BASE_URL_BOARD: currentOrigin + "/APIs/n",
            API_BASE_URL_DATASTATUS: currentOrigin + "/APIs/s",
            API_BASE_URL_DATAMANAGEMENT: currentOrigin + "/APIs/d",
            API_BASE_URL_THEME: currentOrigin + "/APIs/t",
            SIGNALR_PATH: "signalr",
            // DEFAULT_PATH: "/o"
        };
    }
})();
