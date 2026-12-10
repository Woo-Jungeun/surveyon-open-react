import { useMutation } from "react-query";
import api from "@/common/queries/Api.js";
import { useContext } from "react";
import { loadingSpinnerContext } from "@/components/common/LoadingSpinner.jsx";

/**
 *  프로젝트 목록 > API
 *
 * @author jewoo
 * @since 2025-09-12<br />
 */
export const resolveMenuCodeFromPath = (pathname = "", fromState = "") => {
    const p = String(pathname || "");
    if (p.startsWith("/survey_management") || p.startsWith("/survey_creation") || fromState === "survey_management" || fromState === "survey_creation") return "c";
    if (p.startsWith("/data_management") || fromState === "data_management") return "d";
    if (p.startsWith("/data_status") || fromState === "data_status") return "s";
    if (p.startsWith("/field_management") || fromState === "field_management") return "a";
    if (p.startsWith("/ai_open_analysis") || p.startsWith("/project") || fromState === "ai_open") return "o";
    if (p.startsWith("/board") || p.startsWith("/inquiry")) return "n";
    if (p.startsWith("/manual") || p.startsWith("/excel_guide")) return "m";
    return null;
};

export const logProjectEnter = async ({ projectnum, pof, user }) => {
    if (!projectnum || !user) return null;
    try {
        return await api.post(
            {
                gb: "project_enter",
                projectnum: String(projectnum),
                pof: String(pof || ""),
                user: String(user),
            },
            "/Project/project_enter",
            "API_BASE_URL_PROJECT"
        );
    } catch (e) {
        console.warn("[logProjectEnter] error:", e);
        return null;
    }
};

export const logMenuEnter = async ({ projectnum, menu, user, force = false }) => {
    if (!menu || !user) return null;
    const pn = String(projectnum ?? sessionStorage.getItem("projectnum") ?? "");
    // 프로젝트 기반 메뉴(c, d, s, o, a)는 프로젝트가 선택된 상태에서만 기록
    if (["c", "d", "s", "o", "a"].includes(menu) && !pn) return null;

    const dedupKey = `${user}:${menu}:${pn}`;
    if (!force && typeof window !== "undefined") {
        const lastKey = sessionStorage.getItem("__lastMenuEnterKey");
        if (lastKey === dedupKey) return null;
        sessionStorage.setItem("__lastMenuEnterKey", dedupKey);
    }

    try {
        return await api.post(
            {
                gb: "menu_enter",
                projectnum: pn,
                menu: String(menu),
                user: String(user),
            },
            "/Project/menu_enter",
            "API_BASE_URL_PROJECT"
        );
    } catch (e) {
        console.warn("[logMenuEnter] error:", e);
        return null;
    }
};

export function MainListApi() {

    const loadingSpinner = useContext(loadingSpinnerContext);

    // 데이터 조회 API
    const mainListData = useMutation(
        async (data) => {
            const params = data?.params || {};
            const user = params.user || "";

            if (params.gb === "list") {
                // gb가 "list"일 때 로딩바의 show/hide를 1:1로 매칭시켜 전역 카운터 꼬임 현상을 방지합니다.
                loadingSpinner.show();
                let hasHiddenSpinner = false;

                const safeHideSpinner = () => {
                    if (!hasHiddenSpinner) {
                        hasHiddenSpinner = true;
                        loadingSpinner.hide();
                    }
                };

                try {
                    // 1. Start sync job
                    const startRes = await api.post({
                        gb: "list_start",
                        user: user
                    }, "/project", "API_BASE_URL_PROJECT");

                    if (String(startRes?.success) !== '777') {
                        throw new Error(startRes?.Message || "동기화 시작에 실패했습니다.");
                    }

                    const jobId = startRes.resultjson?.jobId;
                    if (!jobId) {
                        throw new Error("Job ID가 생성되지 않았습니다.");
                    }

                    // 2. 즉시 첫 번째 progress 상태를 한 번 조회하여 동기화 진행 상태 확인
                    const firstProgressRes = await api.post({
                        gb: "list_progress",
                        jobid: jobId,
                        user: user
                    }, "/project", "API_BASE_URL_PROJECT");

                    if (String(firstProgressRes?.success) !== '777') {
                        throw new Error(firstProgressRes?.Message || "동기화 상태 조회에 실패했습니다.");
                    }

                    const resultjson = firstProgressRes.resultjson || {};
                    const status = resultjson.status;

                    // 이미 완료된 상태라면 원래 로딩바만 닫고 바로 조회 결과 표출 (프로그래스바 노출 안 함)
                    if (status === "completed") {
                        safeHideSpinner();
                        let projects = resultjson.resultjson ?? [];
                        return {
                            success: "777",
                            resultjson: projects
                        };
                    }

                    // 3. Poll job progress (나머지 폴링 수행)
                    return new Promise((resolve, reject) => {
                        let pollCount = 1;
                        let showProgressBar = false; // 프로그래스바 노출 여부 플래그

                        const interval = setInterval(async () => {
                            try {
                                pollCount++;

                                const progressRes = await api.post({
                                    gb: "list_progress",
                                    jobid: jobId,
                                    user: user
                                }, "/project", "API_BASE_URL_PROJECT");

                                if (String(progressRes?.success) !== '777') {
                                    clearInterval(interval);
                                    if (window.__onProjectSyncProgress) {
                                        window.__onProjectSyncProgress(null);
                                    }
                                    safeHideSpinner();
                                    reject(new Error(progressRes?.Message || "동기화 진행 중 오류가 발생했습니다."));
                                    return;
                                }

                                const resJson = progressRes.resultjson || {};
                                const curStatus = resJson.status;
                                const curPercent = typeof resJson.percent === "number" ? resJson.percent : 0;
                                const curMessage = resJson.message || "";

                                if (curStatus === "completed") {
                                    clearInterval(interval);
                                    if (window.__onProjectSyncProgress) {
                                        window.__onProjectSyncProgress(null); // 프로그래스바 제거
                                    }
                                    safeHideSpinner();
                                    let projects = resJson.resultjson ?? [];
                                    resolve({
                                        success: "777",
                                        resultjson: projects
                                    });
                                    return;
                                } else if (curStatus === "failed") {
                                    clearInterval(interval);
                                    if (window.__onProjectSyncProgress) {
                                        window.__onProjectSyncProgress(null);
                                    }
                                    safeHideSpinner();
                                    reject(new Error(curMessage || "동기화 처리에 실패했습니다."));
                                    return;
                                }

                                // 1초 경과 및 실질적인 동기화 진행률이 0%를 초과하여 시작되었을 때에만 프로그래스바로 전환
                                if (!showProgressBar && pollCount >= 2 && curPercent > 0) {
                                    showProgressBar = true;
                                    safeHideSpinner(); // 원래 로딩바 숨김
                                }

                                if (showProgressBar) {
                                    if (window.__onProjectSyncProgress) {
                                        window.__onProjectSyncProgress({
                                            percent: curPercent,
                                            message: curMessage,
                                            status: curStatus
                                        });
                                    }
                                }

                                if (pollCount > 180) { // 3분 타임아웃
                                    clearInterval(interval);
                                    safeHideSpinner();
                                    reject(new Error("동기화 작업 시간이 초과되었습니다."));
                                }
                            } catch (e) {
                                clearInterval(interval);
                                if (window.__onProjectSyncProgress) {
                                    window.__onProjectSyncProgress(null);
                                }
                                safeHideSpinner();
                                reject(e);
                            }
                        }, 1000);
                    });

                } catch (err) {
                    safeHideSpinner();
                    throw err;
                }
            } else {
                return await api.post(params, "/project", "API_BASE_URL_PROJECT");
            }
        },
        {
            onMutate: (vars) => {
                if (vars?.params?.gb !== "list") {
                    loadingSpinner.show();
                }
            },
            onSettled: (data, error, vars) => {
                if (vars?.params?.gb !== "list") {
                    loadingSpinner.hide();
                }
            }
        }
    );

    // 상단 고정 토글 API
    const toggleProjectTop = useMutation(
        async ({ user, projectnum, topyn }) => {
            return await api.post({
                gb: "top_toggle",
                user: user,
                projectnum: projectnum,
                topyn: topyn
            }, "/project/top_toggle", "API_BASE_URL_PROJECT");
        }
    );

    return {
        mainListData,
        toggleProjectTop,
        enterProject: useMutation(async ({ projectnum, pof, user }) => await logProjectEnter({ projectnum, pof, user })),
        enterMenu: useMutation(async ({ projectnum, menu, user, force }) => await logMenuEnter({ projectnum, menu, user, force }))
    };
}
