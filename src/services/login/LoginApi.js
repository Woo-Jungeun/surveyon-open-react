import api from "@/common/queries/Api.js";
import { useDispatch } from "react-redux";
import { useMutation } from "react-query";
import { login } from "@/common/redux/action/AuthAction";
import { useCookies } from 'react-cookie';
import { useContext } from "react";
import { modalContext } from "@/components/common/Modal.jsx";
import { AES256 } from "@/common/utils/AES256"
import { useNavigate, useLocation } from "react-router-dom";
import { persistor } from "@/common/redux/store/StorePersist.jsx";
import { getLoginRedirectPath, getFirstCustomerMenuPath, MASTER_GROUP_CODE, MASTER_USER_ID, sanitizeRedirectPath } from "@/common/utils/customerDomain";

export function LoginApi() {
    const dispatch = useDispatch();
    const [, setCookie, removeCookie] = useCookies();
    const modal = useContext(modalContext);
    const navigate = useNavigate();
    const location = useLocation();

    /**
     * 로그인 api
     * */
    const loginMutation = useMutation(
        async (data) => {
            const payload = {
                user: data?.user ?? "",
                pass: AES256.Crypto.encryptAES256(String(data?.pass ?? "")),    //암호화
            };
            return await api.post(payload, "/Login/check", "API_BASE_URL_PROJECT");
        },
        {
            onSuccess: (res, v) => {
                const parseOutput = (out) => {
                    if (!out) return null;
                    if (typeof out === "string") {
                        try { return JSON.parse(out); } catch { return null; }
                    }
                    return out;
                };
                if (String(res?.success) === '777') {
                    const from = sanitizeRedirectPath(location.state?.from, "/");
                    const originalState = location.state?.originalState;

                    // 성공 처리: 스토어/쿠키/세션 동기화
                    const out = parseOutput(res?.output);
                    const info = Array.isArray(out) ? out[0] : out || {};
                    const { username = "", groupposition = "", loginkey = "", expiration = "" } = info;
                    const resolvedUserId = String(v?.user ?? "").trim();
                    const resolvedGroupCode = String(
                        info?.groupcode ||
                        info?.groupCode ||
                        res?.groupcode ||
                        res?.groupCode ||
                        res?.resultjson?.groupCode ||
                        res?.resultjson?.groupcode ||
                        (resolvedUserId === MASTER_USER_ID ? MASTER_GROUP_CODE : "")
                    ).trim();
                    const rawEmpShowMenu = res?.show_menus ?? res?.showmenu ?? info?.showmenu ?? "";
                    const empShowMenu = Array.isArray(rawEmpShowMenu) ? rawEmpShowMenu.join(",") : String(rawEmpShowMenu || "").trim();
                    const isMaster = Boolean(
                        res?.isMaster === true ||
                        info?.isMaster === true ||
                        resolvedUserId === MASTER_USER_ID ||
                        resolvedGroupCode === MASTER_GROUP_CODE
                    );
                    if (resolvedGroupCode) {
                        sessionStorage.setItem("groupcode", resolvedGroupCode);
                    } else {
                        sessionStorage.removeItem("groupcode");
                    }
                    if (isMaster) {
                        sessionStorage.setItem("showmenu", "ALL");
                    } else if (empShowMenu) {
                        sessionStorage.setItem("showmenu", empShowMenu);
                    } else {
                        sessionStorage.removeItem("showmenu");
                    }

                    // 1) redux 저장
                    dispatch(
                        login({
                            userId: v?.user ?? "",       // mutate 시 넘긴 값
                            userNm: username,
                            userGroup: groupposition,
                            groupCode: resolvedGroupCode,
                            isMaster,
                        })
                    );
                    // 2) 쿠키 저장 (P 서버 CSRF 704 방지를 위해 TOKEN ↔ X-Auth-Token 동일 값 유지, HttpOnly=false + Secure=isHttps + SameSite=Lax)
                    const isHttps = typeof window !== "undefined" && window.location.protocol === "https:";
                    const cookieOptions = { path: "/", sameSite: "Lax", secure: isHttps };
                    const authToken = String(
                        res?.token ||
                        res?.Token ||
                        res?.resultjson?.token ||
                        res?.resultjson?.Token ||
                        info?.token ||
                        info?.Token ||
                        loginkey ||
                        ""
                    ).trim();
                    const finalToken = String(authToken || loginkey || "").trim();
                    if (finalToken) {
                        setCookie("TOKEN", finalToken, cookieOptions);
                        setCookie("X-Auth-Token", finalToken, cookieOptions);
                    }
                    localStorage.removeItem("hsrtCustomerState");

                    // 3) 모든 세팅 완료 후 navigate (isLoggedIn이 true가 된 다음 이동)
                    navigate(from, { replace: true, state: originalState });
                }
            },
            onError: (err, v) => {
                modal?.showErrorAlert?.("NETWORK", "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
            },
            onMutate: () => {
            },
            onSettled: () => {
            },

        }
    );

    const loginCsMutation = useMutation(
        async (data) => {
            const payload = {
                user: data?.user ?? ""
            };
            return await api.post(payload, "/Login/check/cs", "API_BASE_URL_PROJECT");
        },
        {
            onSuccess: (res, v) => {
                // 성공 확인 (success: '777' 이거나 token 값이 존재할 경우)
                if (String(res?.success) === '777' || res?.token || res?.loginkey) {
                    const originalState = location.state?.originalState;

                    // 응답에서 주요 값 추출
                    const tokenStr = res.token || res.loginkey || res.Token;
                    const projectnum = res.projectnum || "";
                    const merge_pn = res.merge_pn || "";
                    const page_id = res.page_id || "";
                    const rawShowMenu = res.show_menus ?? res.showmenu ?? "";
                    const showmenu = Array.isArray(rawShowMenu) ? rawShowMenu.join(",") : String(rawShowMenu || "");
                    const groupcode = res.groupcode || "";
                    const resolvedCsUserId = String(v?.user ?? "").trim();
                    const isCsMaster = Boolean(
                        res?.isMaster === true ||
                        resolvedCsUserId === MASTER_USER_ID ||
                        groupcode === MASTER_GROUP_CODE
                    );
                    const page_title = res.page_title || "";

                    // 프로젝트, 페이지, 권한 메뉴 정보를 세션 스토리지에 저장
                    sessionStorage.setItem("projectnum", projectnum);
                    sessionStorage.setItem("merge_pn", merge_pn);
                    sessionStorage.setItem("pageId", page_id);
                    sessionStorage.setItem("showmenu", showmenu);
                    sessionStorage.setItem("groupcode", groupcode);

                    // 임시로 화면에 보여줄 이름 설정 (응답에 projectname이 없으면 projectnum 사용)
                    const finalProjectname = res.projectname || merge_pn || "";
                    if (finalProjectname) sessionStorage.setItem("projectname", finalProjectname);
                    if (page_title) sessionStorage.setItem("pagetitle", page_title);

                    if (groupcode === "999999991") {
                        sessionStorage.setItem("userName", "H-SRT고객");

                        // 브라우저 닫았다 열어도 유지되도록 localStorage에 H-SRT 고객 상태 백업
                        const hsrtState = {
                            projectnum,
                            merge_pn,
                            pageId: page_id,
                            showmenu,
                            groupcode,
                            projectname: finalProjectname,
                            pagetitle: page_title,
                            userName: "H-SRT고객"
                        };
                        localStorage.setItem("hsrtCustomerState", JSON.stringify(hsrtState));
                        localStorage.removeItem("lastLoginType"); // 직원 로그인 캐시 지우기
                    }

                    // 1) redux 저장 (식별을 위해 userGroup에 H-SRT고객 표기)
                    dispatch(
                        login({
                            userId: v?.user ?? "",
                            userNm: groupcode === "999999991" ? "H-SRT고객" : (res.username || "고객"),
                            userGroup: groupcode === "999999991" ? "H-SRT고객" : (res.groupposition || (isCsMaster ? "관리자" : "고객")),
                            groupCode: groupcode || (isCsMaster ? MASTER_GROUP_CODE : ""),
                            isMaster: isCsMaster,
                        })
                    );

                    // 2) 쿠키(토큰) 저장
                    const isHttps = typeof window !== "undefined" && window.location.protocol === "https:";
                    const cookieOptions = { path: "/", sameSite: "Lax", secure: isHttps };
                    const trimmedCsToken = String(tokenStr || "").trim();
                    if (trimmedCsToken) {
                        setCookie("TOKEN", trimmedCsToken, cookieOptions);
                        setCookie("X-Auth-Token", trimmedCsToken, cookieOptions);
                    }

                    // 3) 이동 처리 (H-SRT고객은 지정된 첫 번째 권한 메뉴로 바로 이동)
                    let targetPath = isCsMaster ? "/" : "/data_status/hsrt/cross_analysis";
                    if (groupcode === "999999991" && showmenu) {
                        const firstMenuLabel = showmenu.split(",")[0].replace(/\s+/g, "").toLowerCase();
                        const menuPathMap = {
                            "교차분석": "/data_status/hsrt/cross_analysis",
                            "추가분석": "/data_status/hsrt/additional_analysis",
                            "dp의뢰서": "/data_status/hsrt/dp_request",
                            "ai요약보고서": "/data_status/hsrt/ai_report",
                            "문항추가": "/data_status/hsrt/add_question",
                        };
                        if (menuPathMap[firstMenuLabel]) {
                            targetPath = menuPathMap[firstMenuLabel];
                        }
                    }

                    let finalPath = targetPath;
                    if (groupcode !== "999999991") {
                        finalPath = sanitizeRedirectPath(location.state?.from, targetPath);
                    }
                    navigate(finalPath, { replace: true, state: originalState });
                } else {
                    modal?.showErrorAlert?.("에러", res?.message || "로그인 정보를 확인할 수 없습니다.");
                }
            },
            onError: (err, v) => {
                modal?.showErrorAlert?.("NETWORK", "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
            },
            onMutate: () => {
            },
            onSettled: () => {
            },

        }
    );

    /**
     * 로그아웃 api
     * */
    const logoutMutation = useMutation(
        async (payload) => await api.post(payload, "/Login/logout", "API_BASE_URL_PROJECT"),
        {
            onSuccess: (res, v) => {
                removeCookie("TOKEN", { path: "/" });
                removeCookie("X-Auth-Token", { path: "/" });
                localStorage.removeItem("X-Auth-Token"); // 혹시 모르니 로컬스토리지도 삭제
                sessionStorage.removeItem("openai_balance");
                localStorage.removeItem("hsrtCustomerState"); // 고객 세션 복원 데이터 삭제
                localStorage.removeItem("dp_preview_payload");
                localStorage.removeItem("manual_preview_data");
                v?.options?.onSuccess?.();
            },
            onError: (_, v) => {
                v?.options?.onError?.();
            },
        }
    );


    /**
     * 토큰 유효성 검사 api
     * */
    const validateToken = useMutation(
        async (data) => {
            const payload = {
                user: data?.user ?? "",
            };
            return await api.post(payload, "/Login/token/validate", "API_BASE_URL_PROJECT");
        },
        {
            onSuccess: async (res) => {
                try {
                    const code = String(res?.errorCode || res?.success || "");
                    const rj = res?.resultjson || res;
                    const explicitValid = rj?.Valid ?? rj?.valid;
                    const isInvalid =
                        code === "704" ||
                        code === "402" ||
                        explicitValid === false ||
                        (res?.success !== undefined && String(res.success) !== "777");

                    if (isInvalid) {
                        // 세션 만료·무효(704) 또는 외부 IP 차단(402) -> 로그아웃 처리
                        const isCustomer = String(sessionStorage.getItem("groupcode") || "").startsWith("99999999");
                        await persistor.purge();
                        removeCookie("TOKEN", { path: "/" });
                        removeCookie("X-Auth-Token", { path: "/" });
                        sessionStorage.clear();
                        navigate(getLoginRedirectPath(isCustomer));
                    }
                } catch (e) {
                    console.error("Token validation error", e);
                }
            },
            onError: async () => {
                // 에러 발생 시에도 로그아웃 처리 (보안상 안전)
                const isCustomer = sessionStorage.getItem("groupcode") === "999999991";
                await persistor.purge();
                removeCookie("TOKEN", { path: "/" });
                removeCookie("X-Auth-Token", { path: "/" });
                sessionStorage.clear();
                navigate(getLoginRedirectPath(isCustomer));
            }
        }
    );

    return { loginMutation, loginCsMutation, logoutMutation, validateToken };
}
