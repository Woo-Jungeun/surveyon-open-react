/* eslint-disable react-hooks/exhaustive-deps */
import React, {
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import { useSelector } from "react-redux";
import { DropDownList } from "@progress/kendo-react-dropdowns";
import DataHeader from "@/services/dataStatus/components/DataHeader";
import { modalContext } from "@/components/common/Modal.jsx";
import {
    AlertCircle,
    AlertTriangle,
    ArrowLeftRight,
    BarChart3,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    ChevronUp,
    Download,
    HelpCircle,
    Info,
    LayoutGrid,
    List,
    Loader2,
    Lock,
    Printer,
    Save,
    Search,
    ShieldAlert,
    SlidersHorizontal,
    Square,
    X,
} from "lucide-react";
import {
    connectCleaningProgressHub,
    postCleaningDecide,
    postCleaningDetail,
    postCleaningHistory,
    postCleaningPairs,
    postCleaningRun,
    postCleaningSettingsSave,
    postCleaningStatus,
    postCleaningSummaryExcel,
    postCleaningSummaryPrint,
    postCleaningTypoExcel,
} from "./CleaningApi";
import {
    BRANCH_DEFAULT_NAMES,
    BRANCH_ORDER,
    buildBranchNameMap,
    extractPersonDeductions,
    formatHistoryDetail,
    getDecisionDisplayName,
    getPersonQuotaCellKeys,
    getPersonQuotaWarn,
    getVerdictDisplayName,
    isCheckPerson,
    normalizeQuotaCells,
    stripLeadingQuestionCode,
} from "./cleaningUtils";
import CleaningDetailDrawer from "./CleaningDetailDrawer";
import CleaningQuotaConfirmModal from "./CleaningQuotaConfirmModal";
import "./CleaningPage.css";

function getActivePn() {
    return (
        sessionStorage.getItem("merge_pn") ||
        sessionStorage.getItem("projectnum") ||
        ""
    );
}

function parseOffBranchesSet(offArr) {
    const s = new Set();
    if (!Array.isArray(offArr)) return s;
    offArr.forEach((item) => {
        if (typeof item === "string" && item) {
            s.add(item);
        } else if (item && typeof item === "object") {
            const k = item.branch || item.key;
            if (k) s.add(String(k));
        }
    });
    return s;
}

function setsEqual(a, b) {
    if (a.size !== b.size) return false;
    for (const v of a) {
        if (!b.has(v)) return false;
    }
    return true;
}

const DEFAULT_FALLBACK_STATE_CODES = [
    { code: 50, name: "데이터에러" },
    { code: 51, name: "오픈에러" },
    { code: 52, name: "사용안함" },
    { code: 55, name: "불량패널" },
];

const CleaningPage = () => {
    const auth = useSelector((store) => store.auth);
    const modal = useContext(modalContext);

    const userId = auth?.user?.userId || sessionStorage.getItem("userId") || "";
    const [currentPn, setCurrentPn] = useState(() => getActivePn());

    // 상단 카드 탭: 'result' | 'criteria' | 'summary' | 'history'
    const [activeTab, setActiveTab] = useState("result");

    // 「처음이세요?」 말풍선
    const [introOpen, setIntroOpen] = useState(false);
    const introRef = useRef(null);

    // ① /cleaning/status 상태 (잠금 904 · 없음 909 · 정상 777)
    const [statusLoading, setStatusLoading] = useState(false);
    const [lockState, setLockState] = useState(null); // { code: '904'|'909'|..., message: string }
    const [statusData, setStatusData] = useState(null);

    // 상단 한 줄 상태 문구 (경고/오류 또는 일시적 결정 완료 알림)
    const [topBanner, setTopBanner] = useState(null); // { tone: 'ok'|'warn'|'err', text: string }

    useEffect(() => {
        if (topBanner?.tone !== "ok" && topBanner?.tone !== "neutral") {
            return undefined;
        }
        const delayMs = topBanner.tone === "neutral" ? 2500 : 3500;
        const timer = setTimeout(() => setTopBanner(null), delayMs);
        return () => clearTimeout(timer);
    }, [topBanner]);

    // ② [검사] /cleaning 실행 상태 + SignalR 진행률
    const [isRunning, setIsRunning] = useState(false);
    const [runProgress, setRunProgress] = useState({ percent: 0, message: "" });
    const runAbortRef = useRef(null);
    const runHubRef = useRef(null);
    const runSeqRef = useRef(0);
    const [runData, setRunData] = useState(null);
    const [runDataPn, setRunDataPn] = useState("");

    // 검사 결과 탭 내부 UI 상태
    const [expandedChipKey, setExpandedChipKey] = useState(null);
    const [hoveredChipKey, setHoveredChipKey] = useState(null);
    const chipHoverTimerRef = useRef(null);
    const chipsWrapRef = useRef(null);
    const pairsCardRef = useRef(null);
    const [distOpen, setDistOpen] = useState(true); // 처음부터 펼쳐 둠
    const [listSubTab, setListSubTab] = useState("check"); // 'check' | 'exclude' | 'done' | 'all'
    const [pidSearch, setPidSearch] = useState("");
    const [quotaPanelOpen, setQuotaPanelOpen] = useState(false);
    const [quotaPopoverPos, setQuotaPopoverPos] = useState(null);
    const quotaBtnRef = useRef(null);
    const quotaPopoverRef = useRef(null);
    const shellCardRef = useRef(null);
    const [quotaFilterKey, setQuotaFilterKey] = useState("");
    const [selectedPids, setSelectedPids] = useState([]);
    const [bulkCode, setBulkCode] = useState("");

    // [쿼터 현황] 말풍선 위치 계산 (좌측 버튼 정렬 · Portal + 외곽 카드/하단 푸터 안쪽으로 maxHeight 자동 제한)
    const updateQuotaPopoverPos = useCallback(() => {
        if (!quotaPanelOpen || !quotaBtnRef.current) return;
        const rect = quotaBtnRef.current.getBoundingClientRect();
        const shellRect = shellCardRef.current?.getBoundingClientRect();
        const popoverW = Math.min(468, window.innerWidth - 32);
        const left = Math.max(
            16,
            Math.min(rect.left, window.innerWidth - popoverW - 16)
        );

        const bottomLimit = Math.min(
            window.innerHeight - 16,
            shellRect ? shellRect.bottom - 12 : window.innerHeight - 56
        );
        const topLimit = Math.max(
            16,
            shellRect ? shellRect.top + 12 : 76
        );

        const availBelow = bottomLimit - (rect.bottom + 10);
        const availAbove = rect.top - 10 - topLimit;

        if (availBelow < 245 && availAbove > availBelow) {
            setQuotaPopoverPos({
                placement: "top",
                bottom: window.innerHeight - rect.top + 10,
                left,
                maxHeight: Math.max(180, Math.min(400, Math.floor(availAbove))),
            });
        } else {
            setQuotaPopoverPos({
                placement: "bottom",
                top: rect.bottom + 10,
                left,
                maxHeight: Math.max(180, Math.min(400, Math.floor(availBelow))),
            });
        }
    }, [quotaPanelOpen]);

    useLayoutEffect(() => {
        if (!quotaPanelOpen || activeTab !== "result") return undefined;
        updateQuotaPopoverPos();
        const handleScroll = (e) => {
            if (e?.target && quotaPopoverRef.current?.contains(e.target)) return;
            updateQuotaPopoverPos();
        };
        window.addEventListener("resize", updateQuotaPopoverPos);
        window.addEventListener("scroll", handleScroll, true);
        return () => {
            window.removeEventListener("resize", updateQuotaPopoverPos);
            window.removeEventListener("scroll", handleScroll, true);
        };
    }, [quotaPanelOpen, activeTab, distOpen, expandedChipKey, topBanner, updateQuotaPopoverPos]);

    // ④ 우측 인라인 상세 사유 패널(2단 뷰 · 처음엔 닫혀 있다가 PID/행 클릭 시 열림) 상태
    const [drawerState, setDrawerState] = useState({
        open: false,
        pid: "",
        loading: false,
        data: null,
        error: "",
    });
    const drawerAbortRef = useRef(null);
    const pendingNextPidRef = useRef("");
    const tableBodyScrollRef = useRef(null);
    const visiblePeopleRef = useRef([]);
    const listSubTabRef = useRef("check");
    const distOpenRef = useRef(true);
    const distAutoCollapsedRef = useRef(false);
    distOpenRef.current = distOpen;

    // ⑤ 제외 / 유지 결정 및 쿼터 확인 모달 상태
    const [isDeciding, setIsDeciding] = useState(false);
    const [quotaModalState, setQuotaModalState] = useState({
        open: false,
        pids: [],
        code: "",
    });

    // ⑥ 기준 탭 상태
    const [excludeInput, setExcludeInput] = useState("");
    const [checkInput, setCheckInput] = useState("");
    const [offBranches, setOffBranches] = useState(() => new Set());
    const [baselineCriteria, setBaselineCriteria] = useState({
        excludeBelow: 50,
        checkBelow: 80,
        offSet: new Set(),
    });
    const [isSavingCriteria, setIsSavingCriteria] = useState(false);

    // 신뢰도 문항 짝 상태 (설문 번호가 바뀌면 반드시 초기화)
    const [pairsState, setPairsState] = useState({
        loading: false,
        loaded: false,
        pn: "",
        message: "",
        error: "",
        pairs: [],
        baselineEnabledKeys: new Set(),
    });
    const [enabledPairKeys, setEnabledPairKeys] = useState(() => new Set());
    const [pairsExpanded, setPairsExpanded] = useState(false);
    const [showDroppedPairs, setShowDroppedPairs] = useState(false);

    // ⑧ 요약 1장 탭 상태 (탭 누를 때마다 호출 · 설문 바뀌면 초기화)
    const [summaryState, setSummaryState] = useState({
        loading: false,
        pn: "",
        html: "",
        error: "",
    });
    const [iframeHeight, setIframeHeight] = useState(1160);
    const iframeRef = useRef(null);
    const [downloadingTypoExcel, setDownloadingTypoExcel] = useState(false);
    const [downloadingSummaryExcel, setDownloadingSummaryExcel] = useState(false);

    // ⑦ 기록 탭 상태
    const [historyState, setHistoryState] = useState({
        loading: false,
        loaded: false,
        message: "",
        error: "",
        rows: [],
    });

    // 말풍선 / 드롭다운 바깥 클릭 및 Esc 닫기 (처음이세요? · 상단 알림 칩 · 쿼터 현황 드롭다운)
    useEffect(() => {
        if (!introOpen && !expandedChipKey && !quotaPanelOpen) return undefined;
        const onDocDown = (e) => {
            if (introOpen && introRef.current && !introRef.current.contains(e.target)) {
                setIntroOpen(false);
            }
            if (
                expandedChipKey &&
                chipsWrapRef.current &&
                !chipsWrapRef.current.contains(e.target)
            ) {
                setExpandedChipKey(null);
            }
            if (
                quotaPanelOpen &&
                !quotaBtnRef.current?.contains(e.target) &&
                !quotaPopoverRef.current?.contains(e.target)
            ) {
                setQuotaPanelOpen(false);
            }
        };
        const onKeyDown = (e) => {
            if (e.key === "Escape" && quotaPanelOpen) {
                setQuotaPanelOpen(false);
            }
        };
        document.addEventListener("mousedown", onDocDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("mousedown", onDocDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [introOpen, expandedChipKey, quotaPanelOpen]);

    // 사이드바에서 설문(프로젝트) 변경 감지
    useEffect(() => {
        const handleProjectChange = () => {
            const nextPn = getActivePn();
            setCurrentPn(nextPn);
        };
        window.addEventListener("pageSelected", handleProjectChange);
        return () => window.removeEventListener("pageSelected", handleProjectChange);
    }, []);

    // 언마운트 시 진행 중인 요청 및 SignalR 정리
    useEffect(() => {
        return () => {
            clearTimeout(chipHoverTimerRef.current);
            runAbortRef.current?.abort?.();
            drawerAbortRef.current?.abort?.();
            runHubRef.current?.stop?.().catch(() => { });
        };
    }, []);

    /**
     * /cleaning/status 응답 반영 및 기준 탭 초기값 동기화
     */
    const applyStatusResult = useCallback((res, syncInputs = false) => {
        if (!res.ok) {
            setLockState({
                code: res.code || "ERROR",
                message:
                    res.errorcontent ||
                    res.message ||
                    "클리닝 상태를 확인하지 못했습니다.",
            });
            return false;
        }
        setLockState(null);
        const rj = res.resultjson || {};
        setStatusData(rj);

        const ex = Number(rj?.criteria?.excludeBelow ?? 50);
        const ck = Number(rj?.criteria?.checkBelow ?? 80);
        const nextOff = parseOffBranchesSet(rj?.criteria?.off);

        setBaselineCriteria({
            excludeBelow: ex,
            checkBelow: ck,
            offSet: new Set(nextOff),
        });

        if (syncInputs) {
            setExcludeInput("");
            setCheckInput("");
            setOffBranches(new Set(nextOff));
        }
        return true;
    }, []);

    /**
     * 설문 번호가 바뀌거나 화면에 처음 진입할 때마다 이전 설문 상태를 비우고 자동으로 status → 검사(/cleaning) 실행
     */
    const executeCleaningRunRef = useRef(null);

    useEffect(() => {
        // 진행 중인 요청 정리
        runSeqRef.current += 1;
        runAbortRef.current?.abort?.();
        runAbortRef.current = null;
        runHubRef.current?.stop?.().catch(() => { });
        runHubRef.current = null;
        setIsRunning(false);
        setStatusLoading(false);
        drawerAbortRef.current?.abort?.();

        setStatusData(null);
        setLockState(null);
        setRunData(null);
        setRunDataPn("");
        setTopBanner(null);
        clearTimeout(chipHoverTimerRef.current);
        setExpandedChipKey(null);
        setHoveredChipKey(null);
        setDistOpen(true);
        distAutoCollapsedRef.current = false;
        setListSubTab("check");
        setPidSearch("");
        setQuotaPanelOpen(false);
        setQuotaFilterKey("");
        setSelectedPids([]);
        setBulkCode("");
        pendingNextPidRef.current = "";
        setDrawerState({ open: false, pid: "", loading: false, data: null, error: "" });
        // 설문 변경 시 이전 설문의 펼친 짝 · 요약 1장 문서 · 기록 상태 초기화
        setPairsState({
            loading: false,
            loaded: false,
            pn: "",
            message: "",
            error: "",
            pairs: [],
            baselineEnabledKeys: new Set(),
        });
        setEnabledPairKeys(new Set());
        setPairsExpanded(false);
        setShowDroppedPairs(false);

        setSummaryState({
            loading: false,
            pn: "",
            html: "",
            error: "",
        });
        setHistoryState({
            loading: false,
            loaded: false,
            message: "",
            error: "",
            rows: [],
        });

        if (!currentPn || !userId) {
            return undefined;
        }

        // 진입 및 설문 변경 시 자동으로 검사 API(/cleaning/status → /cleaning) 실행
        executeCleaningRunRef.current?.({ isAutoEntry: true });

        return () => {
            runSeqRef.current += 1;
            runAbortRef.current?.abort?.();
            runAbortRef.current = null;
            runHubRef.current?.stop?.().catch(() => { });
            runHubRef.current = null;
        };
    }, [currentPn, userId]);

    // ─── 기준 탭 계산값 ────────────────────────────────────────────
    const settingsEnabled = statusData?.settings?.enabled !== false;
    const placeholderExclude = Number(
        statusData?.criteria?.excludeBelow ?? baselineCriteria.excludeBelow ?? 50
    );
    const placeholderCheck = Number(
        statusData?.criteria?.checkBelow ?? baselineCriteria.checkBelow ?? 80
    );

    const parsedExcludeInput =
        excludeInput.trim() === "" ? null : Number(excludeInput.trim());
    const parsedCheckInput =
        checkInput.trim() === "" ? null : Number(checkInput.trim());

    const effectiveExclude = Number.isFinite(parsedExcludeInput)
        ? Math.max(0, Math.min(100, parsedExcludeInput))
        : placeholderExclude;
    const effectiveCheck = Number.isFinite(parsedCheckInput)
        ? Math.max(effectiveExclude, Math.min(100, parsedCheckInput))
        : Math.max(effectiveExclude, placeholderCheck);

    // 바꾼 것 N개 계산 (점수 칸 2 + 검사 항목 5 + 펼친 짝 최대 1)
    const dirtyCount = useMemo(() => {
        let count = 0;
        const curEx =
            excludeInput.trim() === ""
                ? baselineCriteria.excludeBelow
                : Number(excludeInput.trim());
        const curCk =
            checkInput.trim() === ""
                ? baselineCriteria.checkBelow
                : Number(checkInput.trim());

        if (Number.isFinite(curEx) && curEx !== baselineCriteria.excludeBelow) count += 1;
        if (Number.isFinite(curCk) && curCk !== baselineCriteria.checkBelow) count += 1;

        if (settingsEnabled) {
            BRANCH_ORDER.forEach((key) => {
                if (offBranches.has(key) !== baselineCriteria.offSet.has(key)) {
                    count += 1;
                }
            });
        }

        if (pairsState.loaded && pairsState.pn === currentPn) {
            if (!setsEqual(enabledPairKeys, pairsState.baselineEnabledKeys)) {
                count += 1;
            }
        }
        return count;
    }, [
        excludeInput,
        checkInput,
        baselineCriteria,
        settingsEnabled,
        offBranches,
        pairsState.loaded,
        pairsState.pn,
        pairsState.baselineEnabledKeys,
        enabledPairKeys,
        currentPn,
    ]);

    // ─── ② [검사] 실행 및 [중지] ─────────────────────────────────
    const executeCleaningRun = useCallback(
        async ({ skipPreStatus = false, preserveBanner = false, isAutoEntry = false } = {}) => {
            if (!currentPn || !userId) {
                if (!isAutoEntry) {
                    modal.showAlert("알림", "설문 프로젝트 또는 사용자 정보가 없습니다.");
                }
                return;
            }

            // 이전 실행이 남아 있으면 먼저 중단하고 새 AbortController 를 0% 시작 시점부터 즉시 등록
            runAbortRef.current?.abort?.();
            runHubRef.current?.stop?.().catch(() => { });
            runHubRef.current = null;

            const runId = ++runSeqRef.current;
            const abortController = new AbortController();
            runAbortRef.current = abortController;

            setIsRunning(true);
            setRunProgress({ percent: 0, message: "" });

            let connection = null;
            let freshStatusJson = null;

            try {
                // 1) [검사] 전 status 확인 (904 면 멈춤 · 중지 시 즉시 종료 · 자동 진입 시 기준값도 함께 초기화)
                if (!skipPreStatus) {
                    const stRes = await postCleaningStatus(
                        { pn: currentPn, user: userId },
                        abortController.signal
                    );
                    if (stRes.canceled || abortController.signal.aborted || runSeqRef.current !== runId) {
                        return;
                    }
                    if (!applyStatusResult(stRes, isAutoEntry)) {
                        return;
                    }
                    freshStatusJson = stRes.resultjson || {};
                }

                // 2) SignalR 연결 (중지 신호 및 4초 타임아웃과 경합해 0% 단계에서도 즉시 중지 가능)
                let connectionId = "";
                try {
                    connection = await connectCleaningProgressHub(
                        ({ message, percent }) => {
                            if (abortController.signal.aborted || runSeqRef.current !== runId) return;
                            setRunProgress({
                                percent,
                                message: message || "",
                            });
                        },
                        abortController.signal
                    );
                    if (abortController.signal.aborted || runSeqRef.current !== runId) {
                        connection?.stop?.().catch(() => { });
                        return;
                    }
                    runHubRef.current = connection;
                    connectionId = connection?.connectionId || "";
                } catch {
                    // SignalR 실패 시에도 검사 API는 정상 진행
                }

                // 3) 요청 본문 조립 (빈 점수 칸은 보내지 않음 · 자동 진입 시 방금 받은 status의 저장된 off 기준을 그대로 사용)
                const payload = {
                    pn: currentPn,
                    user: userId,
                    connectionId,
                    oneEnough: [],
                    skip: [],
                };

                if (!isAutoEntry) {
                    if (excludeInput.trim() !== "" && Number.isFinite(Number(excludeInput.trim()))) {
                        payload.excludeBelow = Number(excludeInput.trim());
                    }
                    if (checkInput.trim() !== "" && Number.isFinite(Number(checkInput.trim()))) {
                        payload.checkBelow = Number(checkInput.trim());
                    }
                }

                const resolvedSettingsEnabled = isAutoEntry
                    ? freshStatusJson?.settings?.enabled !== false
                    : settingsEnabled;
                const resolvedOffBranches = isAutoEntry
                    ? parseOffBranchesSet(freshStatusJson?.criteria?.off)
                    : offBranches;

                if (resolvedSettingsEnabled) {
                    payload.off = Array.from(resolvedOffBranches).map((branch) => ({
                        branch,
                        reason: "",
                    }));
                }

                const res = await postCleaningRun(payload, abortController.signal);
                if (res.canceled || abortController.signal.aborted || runSeqRef.current !== runId) {
                    return;
                }

                if (!res.ok) {
                    if (res.code === "904" || res.code === "909") {
                        setLockState({
                            code: res.code,
                            message: res.errorcontent || res.message,
                        });
                    } else {
                        setTopBanner({
                            tone: "err",
                            text: res.errorcontent || res.message,
                        });
                    }
                    return;
                }

                const rj = res.resultjson || {};
                setRunData(rj);
                setRunDataPn(currentPn);
                setSelectedPids([]);

                // 사용자가 상단 [검사] 버튼을 직접 눌러 새로 검사한 경우 처음에는 전체 폭 표(패널 닫힘)로 시작
                if (!skipPreStatus) {
                    drawerAbortRef.current?.abort?.();
                    pendingNextPidRef.current = "";
                    distAutoCollapsedRef.current = false;
                    setDrawerState({
                        open: false,
                        pid: "",
                        loading: false,
                        data: null,
                        error: "",
                    });
                }

                if (!preserveBanner) {
                    setTopBanner(null);
                }

                // 기준을 바꾼 채 [검사] 한 경우 서버가 기준을 저장함 (검사 = 저장 → dirty 0 동기화)
                const savedEx = Number(
                    rj?.criteria?.excludeBelow ?? effectiveExclude
                );
                const savedCk = Number(
                    rj?.criteria?.checkBelow ?? effectiveCheck
                );
                const savedOff = rj?.criteria?.off
                    ? parseOffBranchesSet(rj.criteria.off)
                    : new Set(offBranches);

                setBaselineCriteria({
                    excludeBelow: savedEx,
                    checkBelow: savedCk,
                    offSet: savedOff,
                });
                setExcludeInput("");
                setCheckInput("");
                setOffBranches(new Set(savedOff));
                setHistoryState((prev) =>
                    prev.loaded ? { ...prev, loaded: false } : prev
                );

                if (rj?.criteriaSaved) {
                    postCleaningStatus({ pn: currentPn, user: userId }).then((st) => {
                        if (st.ok && runSeqRef.current === runId) applyStatusResult(st, false);
                    });
                }
            } finally {
                if (connection) {
                    connection.stop().catch(() => { });
                    if (runHubRef.current === connection) {
                        runHubRef.current = null;
                    }
                }
                if (runAbortRef.current === abortController) {
                    runAbortRef.current = null;
                }
                if (runSeqRef.current === runId) {
                    setIsRunning(false);
                }
            }
        },
        [
            currentPn,
            userId,
            excludeInput,
            checkInput,
            settingsEnabled,
            offBranches,
            effectiveExclude,
            effectiveCheck,
            applyStatusResult,
        ]
    );
    executeCleaningRunRef.current = executeCleaningRun;

    const handleAbortRun = () => {
        runSeqRef.current += 1;
        const activeAbort = runAbortRef.current;
        runAbortRef.current = null;
        activeAbort?.abort?.();

        const activeHub = runHubRef.current;
        runHubRef.current = null;
        activeHub?.stop?.().catch(() => { });

        setIsRunning(false);
        setTopBanner({
            tone: "neutral",
            text: "검사를 중지했습니다",
        });
    };

    // ─── [오탈자 엑셀] (머리 줄) ─────────────────────────────────
    const handleDownloadTypoExcel = async () => {
        if (!currentPn || !userId || downloadingTypoExcel) return;
        setDownloadingTypoExcel(true);
        try {
            const res = await postCleaningTypoExcel({ pn: currentPn, user: userId });
            if (!res.ok) {
                modal.showErrorAlert("알림", res.errorcontent || "오탈자 엑셀을 내려받지 못했습니다.");
            }
        } finally {
            setDownloadingTypoExcel(false);
        }
    };

    // ─── ④ PID 클릭 / 행 선택 → 우측 상세 사유 패널 열기 및 로드 ───
    const closeDetailDrawer = useCallback(() => {
        drawerAbortRef.current?.abort?.();
        pendingNextPidRef.current = "";
        setDrawerState({
            open: false,
            pid: "",
            loading: false,
            data: null,
            error: "",
        });
        if (distAutoCollapsedRef.current) {
            distAutoCollapsedRef.current = false;
            setDistOpen(true);
        }
    }, []);

    const openDetailDrawer = useCallback(
        async (pid, { force = false } = {}) => {
            if (!pid || !currentPn || !userId) return;
            const pidStr = String(pid);

            // 우측 상세 패널이 처음 열리는 시점에 상단 「항목별 · 점수 분포」가 펼쳐져 있으면 자동으로 접어 세로 공간 확보
            if (!drawerState.open && distOpenRef.current) {
                distAutoCollapsedRef.current = true;
                setDistOpen(false);
            }

            if (
                !force &&
                drawerState.open &&
                drawerState.pid === pidStr &&
                drawerState.data &&
                !drawerState.loading &&
                !drawerState.error
            ) {
                return;
            }

            drawerAbortRef.current?.abort?.();
            const ac = new AbortController();
            drawerAbortRef.current = ac;

            setDrawerState({
                open: true,
                pid: pidStr,
                loading: true,
                data: null,
                error: "",
            });

            const res = await postCleaningDetail(
                { pn: currentPn, user: userId, pid: pidStr },
                ac.signal
            );
            if (res.canceled) return;
            if (!res.ok) {
                setDrawerState({
                    open: true,
                    pid: pidStr,
                    loading: false,
                    data: null,
                    error: res.errorcontent || res.message,
                });
                return;
            }
            setDrawerState({
                open: true,
                pid: pidStr,
                loading: false,
                data: res.resultjson || null,
                error: "",
            });
        },
        [
            currentPn,
            userId,
            drawerState.open,
            drawerState.pid,
            drawerState.data,
            drawerState.loading,
            drawerState.error,
        ]
    );

    // ─── ⑤ 제외 / 유지 실행 (/cleaning/decide) ───────────────────
    const commitDecision = useCallback(
        async ({ pids, decision, code = "" }) => {
            if (!pids?.length || !currentPn || !userId) return;

            const decidedStrList = pids.map(String);
            const decidedSet = new Set(decidedStrList);
            const activePid = drawerState.open
                ? String(drawerState.pid || "")
                : "";

            // 우측 상세 패널이 열려 있고 현재 보고 있던 PID를 결정하는 경우 다음 응답자 후보 미리 계산
            if (activePid && decidedSet.has(activePid)) {
                const curList = visiblePeopleRef.current || [];
                const subTab = listSubTabRef.current;
                const curIdx = curList.findIndex(
                    (p) => String(p.pid) === activePid
                );
                if (curIdx >= 0) {
                    if (subTab === "check" || subTab === "exclude") {
                        const after = curList
                            .slice(curIdx + 1)
                            .find((p) => !decidedSet.has(String(p.pid)));
                        const before = [...curList.slice(0, curIdx)]
                            .reverse()
                            .find((p) => !decidedSet.has(String(p.pid)));
                        const nextTarget = after || before;
                        pendingNextPidRef.current = nextTarget
                            ? String(nextTarget.pid)
                            : "";
                    } else if (subTab === "all") {
                        const afterUndecided = curList
                            .slice(curIdx + 1)
                            .find(
                                (p) =>
                                    !p.decision &&
                                    !decidedSet.has(String(p.pid))
                            );
                        const beforeUndecided = [...curList.slice(0, curIdx)]
                            .reverse()
                            .find(
                                (p) =>
                                    !p.decision &&
                                    !decidedSet.has(String(p.pid))
                            );
                        const nextUndecided =
                            afterUndecided || beforeUndecided;
                        pendingNextPidRef.current = nextUndecided
                            ? String(nextUndecided.pid)
                            : "";
                    } else {
                        pendingNextPidRef.current = "";
                    }
                }
            }

            setIsDeciding(true);
            try {
                const items = pids.map((pid) => {
                    const entry = {
                        pid: String(pid),
                        decision,
                    };
                    if (decision === "exclude" && code) {
                        entry.code = Number.isFinite(Number(code)) ? Number(code) : code;
                    }
                    return entry;
                });

                const res = await postCleaningDecide({
                    pn: currentPn,
                    user: userId,
                    items,
                });

                if (!res.ok) {
                    pendingNextPidRef.current = "";
                    modal.showErrorAlert("알림", res.errorcontent || res.message);
                    return;
                }

                const stateApplied = res.resultjson?.stateApplied;
                const msgText =
                    stateApplied === false
                        ? `⚠ ${res.message}`
                        : res.message;

                setTopBanner({
                    tone: stateApplied === false ? "warn" : "ok",
                    text: msgText,
                });
                setQuotaModalState({ open: false, pids: [], code: "" });

                // 성공하면 [검사] 를 다시 불러 목록 · 숫자를 새로 그림 (상단 방금 결정 메시지는 유지)
                await executeCleaningRun({ skipPreStatus: true, preserveBanner: true });

                // 다음 이동 후보가 없고(전부/확인 완료 탭 등) 우측 패널이 그대로 열려 있으면 상세 패널만 최신화
                if (
                    !pendingNextPidRef.current &&
                    drawerState.open &&
                    activePid &&
                    decidedSet.has(activePid)
                ) {
                    openDetailDrawer(activePid, { force: true });
                }
            } finally {
                setIsDeciding(false);
            }
        },
        [
            currentPn,
            userId,
            executeCleaningRun,
            drawerState.open,
            drawerState.pid,
            openDetailDrawer,
        ]
    );

    // 쿼터 목표 유무
    const quotaInfo = useMemo(
        () => normalizeQuotaCells(runData?.quota),
        [runData?.quota]
    );
    const hasQuotaCells = quotaInfo.list.length > 0;

    /**
     * [제외] / [유지] 버튼 클릭 시 확인 창 분기
     */
    const requestDecision = useCallback(
        ({ pids, decision, code = "" }) => {
            const cleanPids = (pids || []).map(String).filter(Boolean);
            if (cleanPids.length === 0) return;

            if (decision === "exclude") {
                if (hasQuotaCells) {
                    setQuotaModalState({
                        open: true,
                        pids: cleanPids,
                        code: code ? String(code) : "",
                    });
                    return;
                }
                const codeInfo = code
                    ? ` (코드 ${code})`
                    : " (감점이 가장 큰 항목 코드 자동 적용)";
                modal.showConfirm(
                    "제외 확인",
                    `선택한 ${cleanPids.length}명을 제외로 정합니다${codeInfo}.\n큐마와 설문온의 컨택상황이 클리닝 코드로 바로 바뀝니다.`,
                    {
                        btns: [
                            { title: "취소", click: () => { } },
                            {
                                title: "제외",
                                click: () =>
                                    commitDecision({
                                        pids: cleanPids,
                                        decision: "exclude",
                                        code,
                                    }),
                            },
                        ],
                    }
                );
                return;
            }

            // [유지] 한 줄 확인
            modal.showConfirm(
                "유지 확인",
                `선택한 ${cleanPids.length}명을 유지로 정합니다.\n클리닝 코드였던 사람은 완료(4)로 되돌립니다.`,
                {
                    btns: [
                        { title: "취소", click: () => { } },
                        {
                            title: "유지",
                            click: () =>
                                commitDecision({
                                    pids: cleanPids,
                                    decision: "keep",
                                    code: "",
                                }),
                        },
                    ],
                }
            );
        },
        [hasQuotaCells, commitDecision]
    );

    // ─── ⑥ 기준 탭: [짝 보기] 및 [저장] ──────────────────────────
    const handleLoadPairs = async () => {
        if (!currentPn || !userId || pairsState.loading) return;
        setPairsState((prev) => ({ ...prev, loading: true, error: "" }));
        const res = await postCleaningPairs({ pn: currentPn, user: userId });
        if (!res.ok) {
            setPairsState({
                loading: false,
                loaded: false,
                pn: currentPn,
                message: "",
                error: res.errorcontent || res.message,
                pairs: [],
                baselineEnabledKeys: new Set(),
            });
            return;
        }
        const list = Array.isArray(res.resultjson?.pairs)
            ? res.resultjson.pairs
            : [];
        const initKeys = new Set(
            list
                .filter((p) => p?.status === "kept" && Boolean(p?.enabled))
                .map((p) => String(p.key))
        );
        setEnabledPairKeys(new Set(initKeys));
        setPairsExpanded(true);
        setShowDroppedPairs(false);
        setPairsState({
            loading: false,
            loaded: true,
            pn: currentPn,
            message: res.message || "",
            error: "",
            pairs: list,
            baselineEnabledKeys: new Set(initKeys),
        });
    };

    const handleTogglePairsPanel = () => {
        if (pairsState.loading) return;
        if (pairsState.loaded && pairsState.pn === currentPn) {
            setPairsExpanded((v) => !v);
            return;
        }
        handleLoadPairs();
    };

    const toggleBranchSwitch = (key) => {
        setOffBranches((prev) => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            return next;
        });
    };

    const handleSaveCriteriaAndPairs = async () => {
        if (!currentPn || !userId || isSavingCriteria) return;
        setIsSavingCriteria(true);

        try {
            // ① POST /cleaning/settings/save (빈 점수 칸은 placeholder 값으로 채워 보냄)
            const offPayload = settingsEnabled
                ? Array.from(offBranches).map((branch) => ({ branch, reason: "" }))
                : [];
            const res1 = await postCleaningSettingsSave({
                pn: currentPn,
                user: userId,
                excludeBelow: effectiveExclude,
                checkBelow: effectiveCheck,
                off: offPayload,
            });

            // ① 이 실패하면 ② 는 보내지 않는다
            if (!res1.ok) {
                modal.showErrorAlert(
                    "알림",
                    res1.errorcontent || res1.message || "기준을 저장하지 못했습니다."
                );
                return;
            }

            let combinedMsg = res1.message || "기준을 저장했습니다.";
            let hasPairError = false;

            // ② 짝을 펼쳤고(그 목록의 pn 이 지금 pn 과 같고) kept 짝이 있으면 /cleaning/pairs 저장
            const keptPairs =
                pairsState.loaded && pairsState.pn === currentPn
                    ? pairsState.pairs.filter((p) => p?.status === "kept")
                    : [];

            if (keptPairs.length > 0) {
                const res2 = await postCleaningPairs({
                    pn: currentPn,
                    user: userId,
                    enabled: Array.from(enabledPairKeys),
                });
                if (res2.ok) {
                    combinedMsg += "\n신뢰도 문항 짝도 함께 저장했습니다.";
                    setPairsState((prev) => ({
                        ...prev,
                        baselineEnabledKeys: new Set(enabledPairKeys),
                    }));
                } else {
                    hasPairError = true;
                    combinedMsg += `\n신뢰도 문항 짝은 저장하지 못했습니다: ${res2.errorcontent || res2.message
                        }`;
                }
            }

            // 저장 뒤 status 를 다시 불러 「지금 기준」 줄 갱신 & 바꾼 것 0 으로 초기화
            const stRes = await postCleaningStatus({ pn: currentPn, user: userId });
            if (stRes.ok) {
                applyStatusResult(stRes, true);
            } else {
                setBaselineCriteria({
                    excludeBelow: effectiveExclude,
                    checkBelow: effectiveCheck,
                    offSet: new Set(offBranches),
                });
                setExcludeInput("");
                setCheckInput("");
            }

            if (hasPairError) {
                modal.showErrorAlert("알림", combinedMsg);
            } else {
                modal.showAlert("알림", combinedMsg);
            }
        } finally {
            setIsSavingCriteria(false);
        }
    };

    // ─── ⑧ 요약 1장 탭 로드 (탭 누를 때마다 호출) ────────────────
    const loadSummaryPrint = useCallback(async () => {
        if (!currentPn || !userId) return;
        setSummaryState({
            loading: true,
            pn: currentPn,
            html: "",
            error: "",
        });
        const res = await postCleaningSummaryPrint({ pn: currentPn, user: userId });
        if (!res.ok) {
            setSummaryState({
                loading: false,
                pn: currentPn,
                html: "",
                error: res.errorcontent || "요약 문서를 불러오지 못했습니다.",
            });
            return;
        }
        setSummaryState({
            loading: false,
            pn: currentPn,
            html: res.html || "",
            error: "",
        });
    }, [currentPn, userId]);

    const syncIframeHeight = useCallback(() => {
        try {
            const doc = iframeRef.current?.contentDocument;
            if (!doc?.documentElement) return;
            const h = Math.max(
                doc.documentElement.scrollHeight || 0,
                doc.body?.scrollHeight || 0
            );
            if (h > 200) {
                setIframeHeight(h + 24);
            }
        } catch {
            // sandbox cross-check fallback
        }
    }, []);

    const handleDownloadSummaryExcel = async () => {
        if (!currentPn || !userId || downloadingSummaryExcel) return;
        setDownloadingSummaryExcel(true);
        try {
            const res = await postCleaningSummaryExcel({
                pn: currentPn,
                user: userId,
            });
            if (!res.ok) {
                modal.showErrorAlert(
                    "알림",
                    res.errorcontent || "요약 엑셀을 내려받지 못했습니다."
                );
            }
        } finally {
            setDownloadingSummaryExcel(false);
        }
    };

    const handlePrintSummary = () => {
        try {
            iframeRef.current?.contentWindow?.focus?.();
            iframeRef.current?.contentWindow?.print?.();
        } catch {
            modal.showAlert("알림", "인쇄 창을 열지 못했습니다.");
        }
    };

    // ─── ⑦ 기록 탭 로드 ──────────────────────────────────────────
    const loadHistory = useCallback(async () => {
        if (!currentPn || !userId) return;
        setHistoryState((prev) => ({ ...prev, loading: true, error: "" }));
        const res = await postCleaningHistory({
            pn: currentPn,
            user: userId,
            limit: 100,
        });
        if (!res.ok) {
            setHistoryState({
                loading: false,
                loaded: false,
                message: "",
                error: res.errorcontent || res.message,
                rows: [],
            });
            return;
        }
        setHistoryState({
            loading: false,
            loaded: true,
            message: res.message || "",
            error: "",
            rows: Array.isArray(res.resultjson?.rows) ? res.resultjson.rows : [],
        });
    }, [currentPn, userId]);

    // 상단 탭 전환 핸들러 (「요약 1장」 · 「기록」 탭은 진입할 때마다 최신 데이터 조회)
    const handleSelectMainTab = (nextTab) => {
        setActiveTab(nextTab);
        if (nextTab === "summary") {
            loadSummaryPrint();
        } else if (nextTab === "history") {
            loadHistory();
        }
    };

    // 「요약 1장」 탭이 열린 상태에서 설문이 바뀐 경우 자동 갱신
    useEffect(() => {
        if (
            activeTab === "summary" &&
            currentPn &&
            userId &&
            !statusLoading &&
            !lockState &&
            summaryState.pn !== currentPn &&
            !summaryState.loading &&
            !summaryState.error
        ) {
            loadSummaryPrint();
        }
    }, [
        activeTab,
        currentPn,
        userId,
        statusLoading,
        lockState,
        summaryState.pn,
        summaryState.loading,
        summaryState.error,
        loadSummaryPrint,
    ]);

    // 「기록」 탭이 열린 상태에서 설문이 바뀌거나 재검사가 끝난 경우 자동 갱신
    useEffect(() => {
        if (
            activeTab === "history" &&
            currentPn &&
            userId &&
            !statusLoading &&
            !lockState &&
            !historyState.loaded &&
            !historyState.loading &&
            !historyState.error
        ) {
            loadHistory();
        }
    }, [
        activeTab,
        currentPn,
        userId,
        statusLoading,
        lockState,
        historyState.loaded,
        historyState.loading,
        historyState.error,
        loadHistory,
    ]);

    // ─── 검사 결과 파생 데이터 ───────────────────────────────────
    const hasCurrentRun = Boolean(runData && runDataPn === currentPn);
    const people = useMemo(
        () => (hasCurrentRun && Array.isArray(runData?.people) ? runData.people : []),
        [hasCurrentRun, runData?.people]
    );
    const counts = hasCurrentRun ? runData?.counts || {} : {};
    const branchNameMap = useMemo(
        () => buildBranchNameMap(hasCurrentRun ? runData?.branches : []),
        [hasCurrentRun, runData?.branches]
    );
    const stateCodes = useMemo(() => {
        if (hasCurrentRun && Array.isArray(runData?.stateCodes) && runData.stateCodes.length > 0) {
            return runData.stateCodes;
        }
        return DEFAULT_FALLBACK_STATE_CODES;
    }, [hasCurrentRun, runData?.stateCodes]);

    const runExcludeBelow = Number(
        (hasCurrentRun ? runData?.criteria?.excludeBelow : null) ??
        statusData?.criteria?.excludeBelow ??
        50
    );
    const runCheckBelow = Number(
        (hasCurrentRun ? runData?.criteria?.checkBelow : null) ??
        statusData?.criteria?.checkBelow ??
        80
    );

    const listGroups = useMemo(() => {
        const checkList = [];
        const excludeList = [];
        const doneList = [];
        let profaneOnlyUndecided = 0;

        people.forEach((p) => {
            if (p.decision) {
                doneList.push(p);
                return;
            }
            if (p.verdict === "exclude") {
                excludeList.push(p);
            } else if (isCheckPerson(p, counts)) {
                checkList.push(p);
                if (p.verdict === "normal" && Number(p.profane) > 0) {
                    profaneOnlyUndecided += 1;
                }
            }
        });

        return {
            checkList,
            excludeList,
            doneList,
            allList: people,
            profaneOnlyUndecided,
        };
    }, [people, counts]);

    // 전체 검사 인원 계산 (people 배열에 flags>0 인 정상 응답자가 함께 포함된 경우도 중복 합산 방지)
    const totalCheckedCount = useMemo(() => {
        if (!hasCurrentRun) return 0;
        if (Number(counts.total) > 0) return Number(counts.total);
        if (Number(counts.checked) > 0) return Number(counts.checked);
        if (Number(runData?.total) > 0) return Number(runData.total);
        const nonNormalInPeople = people.filter(
            (p) => isCheckPerson(p, counts) || p.verdict === "exclude"
        ).length;
        const derived = Number(counts.normal ?? 0) + nonNormalInPeople;
        return derived > 0 ? derived : people.length;
    }, [hasCurrentRun, counts, runData?.total, people]);

    // 결론 한 문장 (사양서 §②.1)
    const headlineSentence = useMemo(() => {
        if (!hasCurrentRun) return "";
        const total = totalCheckedCount;
        const M = listGroups.checkList.length + listGroups.excludeList.length;
        if (M > 0) {
            return `${total}명 중 ${M}명을 확인해 주세요`;
        }
        const rawIssueSum =
            Number(counts.exclude ?? 0) +
            Number(counts.check ?? 0) +
            Number(counts.profaneCheck ?? 0);
        if (rawIssueSum === 0 && listGroups.doneList.length === 0) {
            return `${total}명 모두 정상입니다`;
        }
        return "확인할 사람을 모두 확인했습니다";
    }, [hasCurrentRun, totalCheckedCount, counts, listGroups]);

    // 알림 칩 목록 (사양서 §②.4 — 상세 본문은 서버 문장 그대로 유지)
    const alertChips = useMemo(() => {
        const chips = [];
        const cmp = (hasCurrentRun && runData?.compare) || statusData?.compare;
        if (
            cmp?.available &&
            (Number(cmp.staleInSurveyon) > 0 || Number(cmp.notYetInSurveyon) > 0) &&
            cmp.message
        ) {
            chips.push({
                key: "compare",
                tone: Number(cmp.staleInSurveyon) > 0 ? "red" : "amber",
                label: "완료 수 불일치",
                detail: cmp.message,
            });
        }

        if (hasCurrentRun) {
            const rf = runData?.reflect;
            if (
                rf?.available &&
                Number(rf.exclude) > 0 &&
                (Number(rf.pending) > 0 ||
                    Number(rf.otherState) > 0 ||
                    Number(rf.staleInOurs) > 0) &&
                rf.message
            ) {
                chips.push({
                    key: "reflect",
                    tone: "amber",
                    label: "컨택상태 반영 확인",
                    detail: rf.message,
                });
            }

            if (runData?.warning) {
                chips.push({
                    key: "warning",
                    tone: "red",
                    label: "제외 후보 비율 주의",
                    detail: runData.warning,
                });
            }

            if (Number(counts.profane) > 0) {
                chips.push({
                    key: "profane",
                    tone: "amber",
                    label: `비속어 감지 ${counts.profane}명`,
                    detail:
                        runData?.profaneNotice ||
                        "점수에는 넣지 않으며, 목록 [확인 필요] · [제외 후보] 에 함께 나옵니다. 실제 글은 PID 를 누르면 참고 카드에서 보입니다.",
                });
            }

            if (runData?.orphanNotice) {
                chips.push({
                    key: "orphan",
                    tone: "amber",
                    label: "미등록 보기 코드",
                    detail: runData.orphanNotice,
                });
            }

            const notCheckedArr = Array.isArray(runData?.notChecked)
                ? runData.notChecked.filter(Boolean)
                : runData?.notChecked
                    ? [runData.notChecked]
                    : [];
            if (notCheckedArr.length > 0) {
                chips.push({
                    key: "notChecked",
                    tone: "gray",
                    label: `미검사 안내 ${notCheckedArr.length}건`,
                    detail: notCheckedArr.join("\n"),
                    items: notCheckedArr,
                });
            }

            if (
                runData?.answerMarks?.status === "failed" &&
                runData?.answerMarks?.message
            ) {
                chips.push({
                    key: "answerMarks",
                    tone: "red",
                    label: "성실도 기록 실패",
                    detail: runData.answerMarks.message,
                });
            }
        }
        return chips.map((c) => {
            const items =
                Array.isArray(c.items) && c.items.length > 0
                    ? c.items
                    : String(c.detail || "")
                        .split("\n")
                        .map((line) => line.trim())
                        .filter(Boolean);
            return {
                ...c,
                items,
                hasPairsJump: String(c.detail || "").includes("신뢰도 문항 짝"),
            };
        });
    }, [hasCurrentRun, runData, statusData?.compare, counts.profane]);

    // 목록 탭 + PID 검색 + 쿼터 칸 필터 적용
    const visiblePeople = useMemo(() => {
        let base =
            listSubTab === "check"
                ? listGroups.checkList
                : listSubTab === "exclude"
                    ? listGroups.excludeList
                    : listSubTab === "done"
                        ? listGroups.doneList
                        : listGroups.allList;

        // 쿼터 칸 필터가 켜진 경우 해당 칸 소속 응답자만(점수 낮은 순)
        if (quotaFilterKey) {
            base = [...base]
                .filter((p) =>
                    getPersonQuotaCellKeys(runData?.quota, p.pid).includes(
                        quotaFilterKey
                    )
                )
                .sort((a, b) => Number(a.score ?? 0) - Number(b.score ?? 0));
        }

        const q = pidSearch.trim().toLowerCase();
        if (q) {
            base = base.filter((p) =>
                String(p.pid ?? "")
                    .toLowerCase()
                    .includes(q)
            );
        }
        return base;
    }, [listSubTab, listGroups, quotaFilterKey, runData?.quota, pidSearch]);

    visiblePeopleRef.current = visiblePeople;
    listSubTabRef.current = listSubTab;

    // 2단 마스터-디테일 분할 뷰 파생 상태 (처음에는 닫혀 있고 PID/행 클릭 시에만 열림)
    const isSplitOpen = hasCurrentRun && drawerState.open;
    const showDecisionCol =
        !isSplitOpen || listSubTab === "done" || listSubTab === "all";
    const showQuickCol = !isSplitOpen;
    const tableColCount =
        4 +
        (hasQuotaCells ? 1 : 0) +
        (showDecisionCol ? 1 : 0) +
        (showQuickCol ? 1 : 0);

    const activeDetailIndex = useMemo(() => {
        if (!drawerState.pid) return -1;
        return visiblePeople.findIndex(
            (p) => String(p.pid) === String(drawerState.pid)
        );
    }, [visiblePeople, drawerState.pid]);

    const handlePrevDetailPid = useCallback(() => {
        if (visiblePeople.length === 0) return;
        if (activeDetailIndex > 0) {
            openDetailDrawer(String(visiblePeople[activeDetailIndex - 1].pid));
        }
    }, [visiblePeople, activeDetailIndex, openDetailDrawer]);

    const handleNextDetailPid = useCallback(() => {
        if (visiblePeople.length === 0) return;
        if (activeDetailIndex === -1) {
            openDetailDrawer(String(visiblePeople[0].pid));
        } else if (activeDetailIndex < visiblePeople.length - 1) {
            openDetailDrawer(String(visiblePeople[activeDetailIndex + 1].pid));
        }
    }, [visiblePeople, activeDetailIndex, openDetailDrawer]);

    // 목록 탭 전환 · 검사 완료 · 제외/유지 후 다음 PID 자동 선택
    useEffect(() => {
        if (!isSplitOpen) return;

        if (visiblePeople.length === 0) {
            pendingNextPidRef.current = "";
            if (drawerState.pid || drawerState.data || drawerState.loading) {
                drawerAbortRef.current?.abort?.();
                setDrawerState({
                    open: true,
                    pid: "",
                    loading: false,
                    data: null,
                    error: "",
                });
            }
            return;
        }

        const pendingPid = pendingNextPidRef.current;
        if (pendingPid) {
            pendingNextPidRef.current = "";
            if (visiblePeople.some((p) => String(p.pid) === String(pendingPid))) {
                openDetailDrawer(pendingPid, { force: true });
                return;
            }
        }

        const currentExists =
            drawerState.pid &&
            visiblePeople.some(
                (p) => String(p.pid) === String(drawerState.pid)
            );

        if (!currentExists) {
            openDetailDrawer(String(visiblePeople[0].pid), { force: true });
        }
    }, [isSplitOpen, visiblePeople, drawerState.pid]);

    // 우측 상세 패널에서 이전/다음 이동 시 좌측 목록 활성 행 자동 스크롤
    useEffect(() => {
        if (!isSplitOpen || !drawerState.pid || !tableBodyScrollRef.current) {
            return;
        }
        const safePid = String(drawerState.pid).replace(/"/g, '\\"');
        const rowEl = tableBodyScrollRef.current.querySelector(
            `tr[data-pid-row="${safePid}"]`
        );
        rowEl?.scrollIntoView?.({ block: "nearest" });
    }, [isSplitOpen, drawerState.pid]);

    // 키보드 ↑ / ↓ 방향키로 응답자(PID) 빠른 이동 · ESC로 우측 패널 닫기
    useEffect(() => {
        if (
            activeTab !== "result" ||
            !isSplitOpen ||
            isRunning ||
            isDeciding ||
            quotaModalState.open ||
            quotaPanelOpen
        ) {
            return undefined;
        }

        const onKeyDown = (e) => {
            if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) {
                return;
            }
            const target = e.target;
            if (
                target &&
                typeof target.closest === "function" &&
                target.closest(
                    'input, textarea, select, [contenteditable="true"], .k-dropdownlist, .k-picker, .k-animation-container, .cl-modal-backdrop, .modal-overlay, [role="dialog"]'
                )
            ) {
                return;
            }
            if (e.key === "Escape") {
                e.preventDefault();
                closeDetailDrawer();
                return;
            }
            if (visiblePeople.length === 0) {
                return;
            }
            if (e.key === "ArrowDown") {
                e.preventDefault();
                handleNextDetailPid();
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                handlePrevDetailPid();
            }
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [
        activeTab,
        isSplitOpen,
        isRunning,
        isDeciding,
        quotaModalState.open,
        quotaPanelOpen,
        visiblePeople.length,
        handleNextDetailPid,
        handlePrevDetailPid,
        closeDetailDrawer,
    ]);

    const selectedPidSet = useMemo(
        () => new Set(selectedPids.map(String)),
        [selectedPids]
    );
    const allVisibleSelected =
        visiblePeople.length > 0 &&
        visiblePeople.every((p) => selectedPidSet.has(String(p.pid)));

    const toggleSelectPid = (pid) => {
        const key = String(pid);
        setSelectedPids((prev) =>
            prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
        );
    };

    const toggleSelectAllVisible = () => {
        if (allVisibleSelected) {
            const visibleSet = new Set(visiblePeople.map((p) => String(p.pid)));
            setSelectedPids((prev) => prev.filter((id) => !visibleSet.has(id)));
        } else {
            const merged = new Set(selectedPids.map(String));
            visiblePeople.forEach((p) => merged.add(String(p.pid)));
            setSelectedPids(Array.from(merged));
        }
    };

    // 기준 탭 "지금 기준" 문구 (사양서 §① · §⑥)
    const basisSubtitle = useMemo(() => {
        const st = statusData?.settings;
        if (st?.saved) {
            const who = String(st.saved.by || "").trim();
            const rawAt = String(st.saved.at || "").trim();
            const when = rawAt ? rawAt.replace("T", " ").slice(0, 16) : "";
            const tail = [who, when].filter(Boolean).join(" · ");
            return `지금 기준: ${st.basisName || "저장된 기준"}${tail ? ` — ${tail}` : ""
                }`;
        }
        const defEx = st?.companyDefault?.excludeBelow ?? 50;
        const defCk = st?.companyDefault?.checkBelow ?? 80;
        return `지금 기준: 회사 기본(${defEx} · ${defCk})`;
    }, [statusData?.settings]);

    // 눈금 경계 숫자 숨김 규칙: 0 · 100 이나 서로 4 안쪽이면 숨김
    const hideExcludeTick =
        effectiveExclude <= 4 ||
        effectiveExclude >= 96 ||
        Math.abs(effectiveCheck - effectiveExclude) <= 4;
    const hideCheckTick =
        effectiveCheck <= 4 ||
        effectiveCheck >= 96 ||
        Math.abs(effectiveCheck - effectiveExclude) <= 4;

    const isLocked = Boolean(lockState);
    const isCenteredHeroRunning = isRunning && !isDeciding && activeTab === "result";
    const showTypoExcelBtn = activeTab === "result";
    const showCriteriaHeaderArea = activeTab === "criteria" && !isLocked && Boolean(currentPn);
    const showCriteriaSaveBtn = showCriteriaHeaderArea && (dirtyCount > 0 || isSavingCriteria);
    const hideHeaderRunBtn =
        !isRunning &&
        !isLocked &&
        Boolean(currentPn) &&
        !hasCurrentRun &&
        activeTab === "result";
    const showHeaderStopBtn = isRunning && !isDeciding && activeTab !== "result";
    const showHeaderBusyBtn = isCenteredHeroRunning && hasCurrentRun;
    const showHeaderRunBtn = activeTab === "result" && !isRunning && !hideHeaderRunBtn;
    const showHeaderDivider =
        (showTypoExcelBtn && (showHeaderStopBtn || showHeaderBusyBtn || showHeaderRunBtn)) ||
        (showCriteriaSaveBtn && showHeaderStopBtn);

    const handleJumpToPairsFromChip = () => {
        clearTimeout(chipHoverTimerRef.current);
        setExpandedChipKey(null);
        setHoveredChipKey(null);
        setActiveTab("criteria");
        if (pairsState.loaded && pairsState.pn === currentPn) {
            setPairsExpanded(true);
        } else if (!pairsState.loading) {
            handleLoadPairs();
        }
        setTimeout(() => {
            pairsCardRef.current?.scrollIntoView?.({
                behavior: "smooth",
                block: "nearest",
            });
        }, 80);
    };

    const renderAlertChip = (chip) => {
        const isPinned = expandedChipKey === chip.key;
        const isOpen = isPinned || hoveredChipKey === chip.key;
        const multiItems = Array.isArray(chip.items) && chip.items.length > 1;

        return (
            <div
                key={chip.key}
                className="cl-chip-item-wrap"
                onMouseEnter={() => {
                    clearTimeout(chipHoverTimerRef.current);
                    setHoveredChipKey(chip.key);
                }}
                onMouseLeave={() => {
                    clearTimeout(chipHoverTimerRef.current);
                    chipHoverTimerRef.current = setTimeout(() => {
                        setHoveredChipKey((prev) =>
                            prev === chip.key ? null : prev
                        );
                    }, 130);
                }}
            >
                <button
                    type="button"
                    className={`cl-alert-chip is-${chip.tone} ${isOpen ? "is-open" : ""}`}
                    onClick={() => {
                        clearTimeout(chipHoverTimerRef.current);
                        if (isPinned) {
                            setExpandedChipKey(null);
                            setHoveredChipKey(null);
                        } else {
                            setExpandedChipKey(chip.key);
                        }
                    }}
                >
                    {chip.tone === "gray" ? (
                        <Info size={12.5} />
                    ) : (
                        <AlertTriangle size={12.5} />
                    )}
                    <span>{chip.label}</span>
                    <ChevronDown
                        size={12.5}
                        className={`cl-chip-chevron ${isOpen ? "is-rot" : ""}`}
                    />
                </button>
                {isOpen && (
                    <div
                        className={`cl-chip-popover is-${chip.tone}`}
                        role="tooltip"
                    >
                        {multiItems ? (
                            <ul className="cl-chip-popover-list">
                                {chip.items.map((itemText, idx) => (
                                    <li
                                        key={idx}
                                        className="cl-chip-popover-item"
                                    >
                                        {itemText}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <div>{chip.detail}</div>
                        )}
                        {chip.hasPairsJump && (
                            <div className="cl-chip-popover-footer">
                                <button
                                    type="button"
                                    className="cl-chip-jump-btn"
                                    onClick={handleJumpToPairsFromChip}
                                >
                                    <span>기준 탭 · 신뢰도 문항 짝 열기</span>
                                    <ChevronRight size={13} />
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    };

    const renderRunHeroCard = () => (
        <div className="cl-run-hero-card">
            <div className="cl-run-hero-icon">
                <Loader2 size={22} className="cl-spin" />
            </div>
            <div className="cl-run-hero-title">
                응답 신뢰도 검사를 진행하고 있습니다
            </div>
            <div className="cl-run-hero-progress-box">
                <div className="cl-run-hero-meta">
                    <span className="cl-run-hero-step">
                        {runProgress.message ||
                            "응답 데이터를 불러와 항목별 점수를 계산하고 있습니다..."}
                    </span>
                    <span className="cl-run-hero-pct">
                        {Math.round(runProgress.percent)}%
                    </span>
                </div>
                <div className="cl-progress-track">
                    {runProgress.percent <= 2 ? (
                        <div className="cl-progress-indeterminate" />
                    ) : (
                        <div
                            className="cl-progress-fill"
                            style={{
                                width: `${runProgress.percent}%`,
                            }}
                        />
                    )}
                </div>
            </div>
            <div className="cl-run-hero-chips">
                {[
                    "응답 시간",
                    "응답 패턴",
                    "주관식 응답",
                    "응답 일관성",
                    "복사 · 중복",
                ].map((item) => (
                    <span key={item} className="cl-run-hero-chip">
                        {item}
                    </span>
                ))}
            </div>
            <button
                type="button"
                className="cl-btn cl-btn-stop cl-run-hero-stop"
                onClick={handleAbortRun}
            >
                <Square size={13} />
                <span>검사 중지</span>
            </button>
        </div>
    );

    return (
        <div className="cl-page">
            {/* 머리 줄: 제목 「클리닝」 + 탭별 상단 액션(검사 결과: [오탈자 엑셀] | [검사], 기준: 변경 상태 + [기준 저장]) */}
            <DataHeader title="클리닝">
                {showCriteriaSaveBtn && (
                    <>
                        {dirtyCount > 0 && (
                            <span
                                className="cl-header-criteria-pill is-dirty"
                                title="저장 후 [검사 결과] 탭에서 검사를 실행하면 새 기준이 반영됩니다."
                            >
                                <AlertCircle size={13} />
                                <span>변경 {dirtyCount}건 · 미저장</span>
                            </span>
                        )}

                        <button
                            type="button"
                            className="cl-btn cl-btn-primary cl-header-btn"
                            onClick={handleSaveCriteriaAndPairs}
                            disabled={isSavingCriteria || statusLoading}
                            title="점수 기준·검사 항목과 펼친 신뢰도 문항 짝을 이 설문의 기준으로 한 번에 저장합니다(저장 뒤 [검사 결과] 탭에서 검사를 실행하면 새 기준으로 다시 계산합니다)."
                        >
                            {isSavingCriteria ? (
                                <>
                                    <Loader2 size={14} className="cl-spin" />
                                    <span>저장 중...</span>
                                </>
                            ) : (
                                <>
                                    <Save size={14} />
                                    <span>기준 저장</span>
                                </>
                            )}
                        </button>
                    </>
                )}

                {showTypoExcelBtn && (
                    <button
                        type="button"
                        className="cl-btn cl-btn-header-outline cl-header-btn"
                        onClick={handleDownloadTypoExcel}
                        disabled={isLocked || !currentPn || downloadingTypoExcel || isCenteredHeroRunning}
                        title="PID마다 한 줄로 오탈자 및 한/영 전환 후보를 엑셀로 내려받습니다(응답은 바뀌지 않음)"
                    >
                        {downloadingTypoExcel ? (
                            <Loader2 size={16} className="cl-spin" />
                        ) : (
                            <Download size={16} />
                        )}
                        <span>오탈자 엑셀</span>
                    </button>
                )}

                {showHeaderDivider && (
                    <div className="cl-header-vdivider" aria-hidden="true" />
                )}

                {showHeaderStopBtn ? (
                    <button
                        type="button"
                        className="cl-btn cl-btn-stop cl-header-btn"
                        onClick={handleAbortRun}
                    >
                        <Square size={14} />
                        <span>중지</span>
                    </button>
                ) : showHeaderBusyBtn ? (
                    <button
                        type="button"
                        className="cl-btn cl-btn-primary cl-header-btn"
                        disabled
                    >
                        <Loader2 size={14} className="cl-spin" />
                        <span>검사 중...</span>
                    </button>
                ) : showHeaderRunBtn ? (
                    <button
                        type="button"
                        className="cl-btn cl-btn-primary cl-header-btn"
                        onClick={() => executeCleaningRun()}
                        disabled={isLocked || !currentPn || statusLoading}
                    >
                        <Search size={15} />
                        <span>검사</span>
                    </button>
                ) : null}
            </DataHeader>

            {/* 본문 스크롤 영역 (맵 관리와 동일한 16px 외곽 여백 + 내부 스크롤) */}
            <div className="cl-page-scroll">
                {/* 본문 래퍼 카드 */}
                <div className="cl-shell-card" ref={shellCardRef}>
                    {/* 카드 상단 탭 바: 검사 결과 · 기준 · 요약 1장 · 기록 + 오른쪽 끝 「처음이세요?」 */}
                    <div className={`cl-tabs-bar ${isLocked ? "is-locked" : ""}`}>
                        <div className="cl-tabs-left" role="tablist">
                            {[
                                { key: "result", label: "검사 결과" },
                                { key: "criteria", label: "기준" },
                                { key: "summary", label: "요약 1장" },
                                { key: "history", label: "기록" },
                            ].map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={!isLocked && activeTab === tab.key}
                                    className={`cl-main-tab ${!isLocked && activeTab === tab.key ? "is-active" : ""
                                        }`}
                                    onClick={() => handleSelectMainTab(tab.key)}
                                    disabled={isLocked}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        <div className="cl-tabs-right">
                            {/* 정상 완료 / 사용자 중지 1줄 메시지는 탭 바 우측 여백에 인라인 표시해 화면 밀림 방지 */}
                            {!isLocked &&
                                topBanner?.text &&
                                (topBanner.tone === "ok" || topBanner.tone === "neutral") &&
                                !topBanner.text.includes("\n") && (
                                    <div
                                        className={`cl-tabbar-status ${topBanner.tone === "neutral" ? "is-neutral" : ""}`}
                                        title={topBanner.text}
                                    >
                                        {topBanner.tone === "neutral" ? (
                                            <Info size={13.5} className="cl-tabbar-status-icon" />
                                        ) : (
                                            <CheckCircle2 size={14} className="cl-tabbar-status-icon" />
                                        )}
                                        <span>{topBanner.text}</span>
                                    </div>
                                )}

                            <div className="cl-intro-wrap" ref={introRef}>
                                <button
                                    type="button"
                                    className={`cl-intro-trigger ${introOpen ? "is-open" : ""}`}
                                    onClick={() => setIntroOpen((v) => !v)}
                                >
                                    <HelpCircle size={14} />
                                    <span>처음이세요?</span>
                                </button>
                                {introOpen && (
                                    <div className="cl-intro-popover">
                                        <div className="cl-intro-head">
                                            <div className="cl-intro-title">클리닝 빠른 시작 가이드</div>
                                            <div className="cl-intro-sub">
                                                불성실 응답자를 점수로 골라내고 제외 · 유지를 확정합니다.
                                            </div>
                                        </div>
                                        <ol className="cl-intro-steps">
                                            <li className="cl-intro-step-item">
                                                <span className="cl-intro-num">1</span>
                                                <div className="cl-intro-body">
                                                    <strong>검사 실행</strong>
                                                    <span>
                                                        <span className="cl-nowrap">
                                                            <kbd>신뢰도 검사 시작</kbd>
                                                        </span>{" "}
                                                        (재검사 시 우측 상단{" "}
                                                        <span className="cl-nowrap">
                                                            <kbd>검사</kbd>)을
                                                        </span>{" "}
                                                        눌러 완료 응답자의 점수(100점 만점)를 계산합니다.
                                                    </span>
                                                </div>
                                            </li>
                                            <li className="cl-intro-step-item">
                                                <span className="cl-intro-num">2</span>
                                                <div className="cl-intro-body">
                                                    <strong>감점 사유 확인</strong>
                                                    <span>
                                                        <b>확인 필요 · 제외 후보</b> 목록에서 <b>PID</b>를 클릭해 상세 사유를 확인합니다.
                                                    </span>
                                                </div>
                                            </li>
                                            <li className="cl-intro-step-item">
                                                <span className="cl-intro-num">3</span>
                                                <div className="cl-intro-body">
                                                    <strong>제외 · 유지 결정</strong>
                                                    <span>
                                                        <kbd>제외</kbd> 시 큐마 · 설문온에 즉시 반영되며, 언제든{" "}
                                                        <span className="cl-nowrap">
                                                            <kbd>유지</kbd>로
                                                        </span>{" "}
                                                        되돌릴 수 있습니다.
                                                    </span>
                                                </div>
                                            </li>
                                            <li className="cl-intro-step-item">
                                                <span className="cl-intro-num">4</span>
                                                <div className="cl-intro-body">
                                                    <strong>요약 보고서 저장</strong>
                                                    <span>
                                                        <b>요약 1장</b> 탭에서 최종 표본 요약과 제외 명단을 PDF · 엑셀로 내려받습니다.
                                                    </span>
                                                </div>
                                            </li>
                                        </ol>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 제외/유지 직후 백그라운드 갱신 시에는 화면 밀림 없는 3px 상단 엣지 라인만 표시 */}
                    {isRunning && isDeciding && (
                        <div className="cl-deciding-edge-bar" aria-hidden="true">
                            <div className="cl-progress-indeterminate" />
                        </div>
                    )}

                    {/* 검사 중 다른 탭(기준/요약/기록)을 보고 있을 때만 상단 슬림 진행 바 노출 (중지 버튼은 헤더 1곳만 유지) */}
                    {isRunning && !isDeciding && activeTab !== "result" && (
                        <div className="cl-progress-strip">
                            <div className="cl-progress-meta">
                                <span className="cl-progress-msg">
                                    <Loader2 size={14} className="cl-spin" />
                                    <span>
                                        {runProgress.message || "응답 데이터를 검사하고 있습니다..."}
                                    </span>
                                </span>
                                <span className="cl-progress-pct">
                                    {Math.round(runProgress.percent)}%
                                </span>
                            </div>
                            <div className="cl-progress-track">
                                {runProgress.percent <= 2 ? (
                                    <div className="cl-progress-indeterminate" />
                                ) : (
                                    <div
                                        className="cl-progress-fill"
                                        style={{ width: `${runProgress.percent}%` }}
                                    />
                                )}
                            </div>
                        </div>
                    )}

                    {/* 경고/오류 또는 여러 줄 상태 문구일 때만 별도 배너 줄 노출 */}
                    {!isLocked &&
                        topBanner?.text &&
                        ((topBanner.tone !== "ok" && topBanner.tone !== "neutral") ||
                            topBanner.text.includes("\n")) && (
                            <div className={`cl-status-line is-${topBanner.tone}`}>
                                {topBanner.tone === "ok" ? (
                                    <CheckCircle2 size={16} className="cl-status-icon" />
                                ) : (
                                    <AlertTriangle size={16} className="cl-status-icon" />
                                )}
                                <span>{topBanner.text}</span>
                            </div>
                        )}

                    {/* 설문 미선택 / 초기 로딩 / 904 잠금 / 909 설문 없음 */}
                    {!currentPn ? (
                        <div className="cl-empty-box">
                            왼쪽 상단에서 설문 프로젝트를 먼저 선택해 주세요.
                        </div>
                    ) : statusLoading && !statusData && !isLocked ? (
                        <div className="cl-empty-box">
                            <Loader2 size={22} className="cl-spin" />
                            <span>설문 상태를 확인하고 있습니다...</span>
                        </div>
                    ) : isLocked ? (
                        <div
                            className={`cl-lock-box ${lockState.code === "904" ? "is-904" : "is-error"
                                }`}
                        >
                            <div className="cl-lock-icon">
                                {lockState.code === "904" ? (
                                    <Lock size={24} />
                                ) : (
                                    <AlertCircle size={24} />
                                )}
                            </div>
                            <div className="cl-lock-message">{lockState.message}</div>
                        </div>
                    ) : (
                        <div
                            className={`cl-tab-body ${activeTab === "criteria"
                                ? "is-scrollable"
                                : "is-grid-locked"
                                }`}
                        >
                            {/* =====================================================
                            탭 1: 검사 결과
                           ===================================================== */}
                            {activeTab === "result" && (
                                <div className="cl-result-tab">
                                    {!hasCurrentRun ? (
                                        <div className="cl-before-run-card">
                                            {alertChips.length > 0 && (
                                                <div className="cl-chips-block" ref={chipsWrapRef}>
                                                    <div className="cl-chips-row">
                                                        {alertChips.map((chip) => renderAlertChip(chip))}
                                                    </div>
                                                </div>
                                            )}
                                            <div className="cl-before-run-inner">
                                                {isRunning ? (
                                                    renderRunHeroCard()
                                                ) : (
                                                    <>
                                                        <div className="cl-before-run-icon">
                                                            <Search size={20} />
                                                        </div>
                                                        <div className="cl-before-run-title">
                                                            응답 신뢰도 검사를 시작해 보세요
                                                        </div>
                                                        <div className="cl-before-run-sub">
                                                            설문을 마친 완료 응답자를 대상으로 아래 5가지 항목을 점검해 신뢰도 점수(100점 만점)를 계산합니다.
                                                        </div>
                                                        <div className="cl-before-run-chips">
                                                            {[
                                                                "응답 시간",
                                                                "응답 패턴",
                                                                "주관식 응답",
                                                                "응답 일관성",
                                                                "복사 · 중복",
                                                            ].map((item) => (
                                                                <span
                                                                    key={item}
                                                                    className="cl-before-run-chip"
                                                                >
                                                                    {item}
                                                                </span>
                                                            ))}
                                                        </div>
                                                        <button
                                                            type="button"
                                                            className="cl-btn cl-btn-primary cl-before-run-cta"
                                                            onClick={() => executeCleaningRun()}
                                                            disabled={isRunning || statusLoading}
                                                        >
                                                            <Search size={15} />
                                                            <span>신뢰도 검사 시작</span>
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            {isCenteredHeroRunning && (
                                                <div className="cl-run-overlay">
                                                    {renderRunHeroCard()}
                                                </div>
                                            )}

                                            {/* 상단 요약 (중첩 카드 테두리 제거 · 설문&스크립트 교차검증과 동일한 플랫 화이트 캔버스 위 여유로운 배치) */}
                                            <div className="cl-summary-flat">
                                                <div className="cl-headline-row">
                                                    <div className="cl-headline-left">
                                                        <h3 className="cl-headline">{headlineSentence}</h3>

                                                        {alertChips.length > 0 && (
                                                            <div className="cl-chips-row" ref={chipsWrapRef}>
                                                                {alertChips.map((chip) => renderAlertChip(chip))}
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="cl-headline-right">
                                                        <button
                                                            type="button"
                                                            className={`cl-dist-toggle-pill ${distOpen ? "is-open" : ""}`}
                                                            onClick={() => {
                                                                distAutoCollapsedRef.current = false;
                                                                setDistOpen((v) => !v);
                                                            }}
                                                        >
                                                            <BarChart3 size={14} className="cl-dist-toggle-icon" />
                                                            <span>항목별 · 점수 분포</span>
                                                            <ChevronDown
                                                                size={13}
                                                                className={`cl-chip-chevron ${distOpen ? "is-rot" : ""}`}
                                                            />
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* AI 줄 (ai.blocked 또는 아직 읽는 중일 때만) */}
                                                {runData?.ai?.blocked && (
                                                    <div className="cl-ai-blocked-line">
                                                        {runData.ai.blocked}
                                                    </div>
                                                )}
                                                {typeof runData?.ai?.openRead === "number" &&
                                                    typeof runData?.ai?.openNeeded === "number" &&
                                                    runData.ai.openNeeded > 0 &&
                                                    runData.ai.openRead < runData.ai.openNeeded && (
                                                        <div className="cl-ai-reading-box">
                                                            <div className="cl-ai-reading-top">
                                                                <span>
                                                                    AI 오픈 답 읽는 중 ({runData.ai.openRead.toLocaleString()} /{" "}
                                                                    {runData.ai.openNeeded.toLocaleString()})
                                                                </span>
                                                                <span className="cl-ai-reading-hint">
                                                                    다 읽으면 [검사] 를 다시 누르세요
                                                                </span>
                                                            </div>
                                                            <div className="cl-ai-reading-track">
                                                                <div
                                                                    className="cl-ai-reading-fill"
                                                                    style={{
                                                                        width: `${Math.min(
                                                                            100,
                                                                            Math.round(
                                                                                (runData.ai.openRead /
                                                                                    runData.ai.openNeeded) *
                                                                                100
                                                                            )
                                                                        )}%`,
                                                                    }}
                                                                />
                                                            </div>
                                                        </div>
                                                    )}

                                                {/* 항목별 · 점수 분포 (필터 카드 위에 단일 소프트 패널로 배치 — 하단 ▼ 화살표가 그리드와 직접 이어지도록 분리) */}
                                                {distOpen && (
                                                    <div className="cl-dist-panel">
                                                        <div className="cl-dist-grid">
                                                            {/* 좌: 항목별 감점 (감점 인원) */}
                                                            <div className="cl-dist-col cl-branches-col">
                                                                <div className="cl-subcard-head">
                                                                    <div className="cl-subcard-title">
                                                                        항목별 감점{" "}
                                                                        <span className="cl-subcard-muted">
                                                                            (감점 인원)
                                                                        </span>
                                                                    </div>
                                                                    {runData?.ai &&
                                                                        (runData.ai.message ||
                                                                            typeof runData.ai.openNeeded ===
                                                                            "number" ||
                                                                            typeof runData.ai.pairsKept ===
                                                                            "number") && (
                                                                            <div className="cl-dist-ai-caption">
                                                                                <Info size={12} className="cl-dist-ai-icon" />
                                                                                <span>
                                                                                    {runData.ai.message ? (
                                                                                        runData.ai.message
                                                                                    ) : (
                                                                                        <>
                                                                                            {typeof runData.ai
                                                                                                .openNeeded ===
                                                                                                "number" &&
                                                                                                `AI 가 오픈 답 ${runData.ai.openNeeded}개 중 ${runData.ai
                                                                                                    .openRead ??
                                                                                                0
                                                                                                }개를 읽었습니다`}
                                                                                            {typeof runData.ai
                                                                                                .openNeeded ===
                                                                                                "number" &&
                                                                                                typeof runData.ai
                                                                                                    .pairsKept ===
                                                                                                "number" &&
                                                                                                " · "}
                                                                                            {typeof runData.ai
                                                                                                .pairsKept ===
                                                                                                "number" &&
                                                                                                `쓸 수 있는 신뢰도 문항 짝 ${runData.ai
                                                                                                    .pairsKept
                                                                                                }개(켬 ${runData.ai
                                                                                                    .pairsEnabled ??
                                                                                                0
                                                                                                }개)`}
                                                                                        </>
                                                                                    )}
                                                                                </span>
                                                                            </div>
                                                                        )}
                                                                </div>
                                                                <div className="cl-branch-bars">
                                                                    {(
                                                                        runData?.branches || []
                                                                    ).map((b) => {
                                                                        const checked = Number(
                                                                            b.checked ?? 0
                                                                        );
                                                                        const hit = Number(
                                                                            b.hit ?? 0
                                                                        );
                                                                        const pct =
                                                                            checked > 0
                                                                                ? Math.min(
                                                                                    100,
                                                                                    (hit /
                                                                                        checked) *
                                                                                    100
                                                                                )
                                                                                : 0;
                                                                        return (
                                                                            <div
                                                                                key={b.key}
                                                                                className={`cl-branch-bar-row ${checked ===
                                                                                    0
                                                                                    ? "is-unchecked"
                                                                                    : ""
                                                                                    }`}
                                                                            >
                                                                                <span className="cl-branch-bar-name">
                                                                                    {b.name}
                                                                                </span>
                                                                                <div className="cl-branch-bar-track">
                                                                                    {checked >
                                                                                        0 && (
                                                                                            <div
                                                                                                className={`cl-branch-bar-fill ${hit > 0 ? "has-hit" : ""
                                                                                                    }`}
                                                                                                style={{
                                                                                                    width: `${hit >
                                                                                                        0
                                                                                                        ? Math.max(
                                                                                                            4,
                                                                                                            pct
                                                                                                        )
                                                                                                        : 0
                                                                                                        }%`,
                                                                                                }}
                                                                                            />
                                                                                        )}
                                                                                </div>
                                                                                <span className="cl-branch-bar-val">
                                                                                    {checked ===
                                                                                        0 ? (
                                                                                        <span className="cl-branch-uncheck-tag">
                                                                                            검사 안 함
                                                                                        </span>
                                                                                    ) : (
                                                                                        <>
                                                                                            <strong className={hit === 0 ? "is-zero" : ""}>
                                                                                                {hit.toLocaleString()}명
                                                                                            </strong>
                                                                                            <em className={`cl-branch-pct ${hit === 0 ? "is-zero" : ""}`}>
                                                                                                {pct.toFixed(1)}%
                                                                                            </em>
                                                                                        </>
                                                                                    )}
                                                                                </span>
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </div>

                                                            <div className="cl-dist-vdivider" aria-hidden="true" />

                                                            {/* 우: 점수 분포 */}
                                                            <div className="cl-dist-col cl-hist-col">
                                                                <div className="cl-subcard-head">
                                                                    <div className="cl-subcard-title">
                                                                        점수 분포
                                                                    </div>
                                                                    <div className="cl-hist-legend">
                                                                        <span className="cl-legend-item">
                                                                            <i className="cl-legend-dot is-red" />
                                                                            제외 후보
                                                                        </span>
                                                                        <span className="cl-legend-item">
                                                                            <i className="cl-legend-dot is-amber" />
                                                                            확인 필요
                                                                        </span>
                                                                        <span className="cl-legend-item">
                                                                            <i className="cl-legend-dot is-green" />
                                                                            정상
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                                {(() => {
                                                                    const bins = Array.isArray(
                                                                        runData?.distribution
                                                                    )
                                                                        ? runData.distribution
                                                                        : [];
                                                                    const maxCnt = Math.max(
                                                                        1,
                                                                        ...bins.map((d) =>
                                                                            Number(d.count ?? 0)
                                                                        )
                                                                    );
                                                                    return (
                                                                        <div className="cl-hist-chart">
                                                                            {bins.map(
                                                                                (bin, idx) => {
                                                                                    const cnt =
                                                                                        Number(
                                                                                            bin.count ??
                                                                                            0
                                                                                        );
                                                                                    const hPct =
                                                                                        cnt > 0
                                                                                            ? Math.max(
                                                                                                8,
                                                                                                Math.round(
                                                                                                    Math.sqrt(
                                                                                                        cnt /
                                                                                                        maxCnt
                                                                                                    ) *
                                                                                                    78
                                                                                                )
                                                                                            )
                                                                                            : 2;
                                                                                    const tone =
                                                                                        Number(
                                                                                            bin.to
                                                                                        ) <
                                                                                            runExcludeBelow
                                                                                            ? "red"
                                                                                            : Number(
                                                                                                bin.from
                                                                                            ) >=
                                                                                                runCheckBelow
                                                                                                ? "green"
                                                                                                : "amber";
                                                                                    return (
                                                                                        <div
                                                                                            key={
                                                                                                idx
                                                                                            }
                                                                                            className="cl-hist-bin"
                                                                                            title={`${bin.from}~${bin.to}점: ${cnt.toLocaleString()}명`}
                                                                                        >
                                                                                            <div className="cl-hist-bar-area">
                                                                                                {cnt >
                                                                                                    0 && (
                                                                                                        <span className="cl-hist-cnt">
                                                                                                            {cnt.toLocaleString()}
                                                                                                        </span>
                                                                                                    )}
                                                                                                <div
                                                                                                    className={`cl-hist-bar is-${tone} ${cnt ===
                                                                                                        0
                                                                                                        ? "is-zero"
                                                                                                        : ""
                                                                                                        }`}
                                                                                                    style={{
                                                                                                        height: `${hPct}%`,
                                                                                                    }}
                                                                                                />
                                                                                            </div>
                                                                                            <span className="cl-hist-tick">
                                                                                                {
                                                                                                    bin.from
                                                                                                }
                                                                                            </span>
                                                                                        </div>
                                                                                    );
                                                                                }
                                                                            )}
                                                                        </div>
                                                                    );
                                                                })()}
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                {/* 설문&스크립트 교차검증(WordingCompareView) 동일 구조: 선택형 필터 카드 4개(▼ 포인터 노치) + 구분선 + 참고 통계(정상) */}
                                                <div className="cl-summary-cards-row" role="tablist">
                                                    <div className="cl-filter-cards-group">
                                                        <button
                                                            type="button"
                                                            role="tab"
                                                            aria-selected={listSubTab === "check"}
                                                            className={`cl-big-card is-check is-clickable ${listSubTab === "check"
                                                                ? "is-selected"
                                                                : ""
                                                                }`}
                                                            onClick={() => setListSubTab("check")}
                                                            title={`점수 확인 구간(${runExcludeBelow}~${Math.max(runExcludeBelow, runCheckBelow - 1)}점) 또는 비속어 응답자 중 아직 결정하지 않은 목록입니다.`}
                                                        >
                                                            <div className="cl-big-texts">
                                                                <span className="cl-big-label">확인 필요</span>
                                                                <span className="cl-big-sub">
                                                                    {runExcludeBelow}~
                                                                    {Math.max(
                                                                        runExcludeBelow,
                                                                        runCheckBelow - 1
                                                                    )}
                                                                    점
                                                                    {listGroups.profaneOnlyUndecided > 0
                                                                        ? ` + 비속어 ${listGroups.profaneOnlyUndecided}명`
                                                                        : ""}
                                                                </span>
                                                            </div>
                                                            <span className="cl-big-num is-amber">
                                                                {listGroups.checkList.length.toLocaleString()}
                                                            </span>
                                                        </button>

                                                        <button
                                                            type="button"
                                                            role="tab"
                                                            aria-selected={listSubTab === "exclude"}
                                                            className={`cl-big-card is-exclude is-clickable ${listSubTab === "exclude"
                                                                ? "is-selected"
                                                                : ""
                                                                }`}
                                                            onClick={() => setListSubTab("exclude")}
                                                            title={`제외 기준(${runExcludeBelow}점 미만) 응답자 중 아직 결정하지 않은 목록입니다.`}
                                                        >
                                                            <div className="cl-big-texts">
                                                                <span className="cl-big-label">제외 후보</span>
                                                                <span className="cl-big-sub">
                                                                    {runExcludeBelow}점 미만
                                                                </span>
                                                            </div>
                                                            <span className="cl-big-num is-rose">
                                                                {listGroups.excludeList.length.toLocaleString()}
                                                            </span>
                                                        </button>

                                                        <button
                                                            type="button"
                                                            role="tab"
                                                            aria-selected={listSubTab === "done"}
                                                            className={`cl-big-card is-done is-clickable ${listSubTab === "done"
                                                                ? "is-selected"
                                                                : ""
                                                                }`}
                                                            onClick={() => setListSubTab("done")}
                                                            title="제외 또는 유지 결정을 마친 응답자 목록입니다."
                                                        >
                                                            <div className="cl-big-texts">
                                                                <span className="cl-big-label">확인 완료</span>
                                                                <span className="cl-big-sub">
                                                                    제외 · 유지 결정됨
                                                                </span>
                                                            </div>
                                                            <span className="cl-big-num is-green">
                                                                {listGroups.doneList.length.toLocaleString()}
                                                            </span>
                                                        </button>

                                                        <button
                                                            type="button"
                                                            role="tab"
                                                            aria-selected={listSubTab === "all"}
                                                            className={`cl-big-card is-all is-clickable ${listSubTab === "all"
                                                                ? "is-selected"
                                                                : ""
                                                                }`}
                                                            onClick={() => setListSubTab("all")}
                                                            title="이번 검사에서 조회된 전체 응답자 목록입니다."
                                                        >
                                                            <div className="cl-big-texts">
                                                                <span className="cl-big-label">전체</span>
                                                                <span className="cl-big-sub">
                                                                    점검 대상 응답자
                                                                </span>
                                                            </div>
                                                            <span className="cl-big-num is-slate">
                                                                {listGroups.allList.length.toLocaleString()}
                                                            </span>
                                                        </button>
                                                    </div>

                                                    <div className="cl-big3-divider" aria-hidden="true" />

                                                    {/* 참고 통계: 정상 (비클릭 점선 통계 박스) */}
                                                    <div
                                                        className="cl-normal-stat-box"
                                                        title={`신뢰도 기준(${runCheckBelow}점 이상)을 충족한 정상 완료 응답자 수입니다.`}
                                                    >
                                                        <div className="cl-big-texts">
                                                            <span className="cl-big-label cl-stat-label">
                                                                <span className="cl-info-tag-pill">참고 통계</span>
                                                                정상
                                                            </span>
                                                            <span className="cl-big-sub">
                                                                {runCheckBelow}점 이상
                                                                {Number(counts.profaneCheck) > 0
                                                                    ? " · 비속어 없음"
                                                                    : ""}
                                                            </span>
                                                        </div>
                                                        <div className="cl-big-right">
                                                            <span className="cl-big-num is-green">
                                                                {(counts.normal ?? 0).toLocaleString()}
                                                            </span>
                                                            {totalCheckedCount > 0 && (
                                                                <span className="cl-big-pct">
                                                                    {(
                                                                        (Number(counts.normal ?? 0) /
                                                                            totalCheckedCount) *
                                                                        100
                                                                    ).toFixed(1)}
                                                                    %
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* 하단 목록 영역 (▼ 화살표 바로 아래 이어지는 슬림 툴바 + 내부 스크롤 그리드) */}
                                            <div className="cl-list-flat">
                                                <div className="cl-sub-toolbar">
                                                    <div className="cl-sub-toolbar-left">
                                                        {hasQuotaCells && (
                                                            <div className="cl-quota-popover-wrap">
                                                                <button
                                                                    ref={quotaBtnRef}
                                                                    type="button"
                                                                    aria-expanded={quotaPanelOpen}
                                                                    aria-haspopup="listbox"
                                                                    className={`cl-btn cl-btn-outline cl-quota-btn ${quotaPanelOpen ? "is-active" : ""
                                                                        }`}
                                                                    onClick={() =>
                                                                        setQuotaPanelOpen((v) => !v)
                                                                    }
                                                                >
                                                                    <LayoutGrid size={14} />
                                                                    <span>쿼터 현황</span>
                                                                    <ChevronDown
                                                                        size={13.5}
                                                                        className={`cl-quota-btn-chevron ${quotaPanelOpen ? "is-open" : ""}`}
                                                                    />
                                                                </button>

                                                                {quotaPanelOpen &&
                                                                    quotaPopoverPos &&
                                                                    createPortal(
                                                                        <div
                                                                            ref={quotaPopoverRef}
                                                                            className={`cl-quota-popover ${quotaPopoverPos.placement === "top"
                                                                                ? "is-top"
                                                                                : "is-bottom"
                                                                                }`}
                                                                            style={{
                                                                                top: quotaPopoverPos.top,
                                                                                bottom: quotaPopoverPos.bottom,
                                                                                left: quotaPopoverPos.left,
                                                                                maxHeight: `${quotaPopoverPos.maxHeight}px`,
                                                                            }}
                                                                            role="dialog"
                                                                            aria-label="쿼터 현황"
                                                                        >
                                                                            <div className="cl-quota-popover-head">
                                                                                <div className="cl-quota-popover-titles">
                                                                                    <strong className="cl-quota-popover-title">
                                                                                        쿼터 현황
                                                                                    </strong>
                                                                                    <span className="cl-quota-popover-sub">
                                                                                        칸을 선택하면 해당 쿼터 응답자만 점수 낮은 순으로 모아 봅니다.
                                                                                    </span>
                                                                                </div>
                                                                                <div className="cl-quota-head-actions">
                                                                                    {quotaFilterKey && (
                                                                                        <button
                                                                                            type="button"
                                                                                            className="cl-quota-reset-link"
                                                                                            onClick={() => {
                                                                                                setQuotaFilterKey("");
                                                                                                setQuotaPanelOpen(false);
                                                                                            }}
                                                                                        >
                                                                                            선택 해제
                                                                                        </button>
                                                                                    )}
                                                                                    <button
                                                                                        type="button"
                                                                                        className="cl-quota-close-btn"
                                                                                        onClick={() =>
                                                                                            setQuotaPanelOpen(false)
                                                                                        }
                                                                                        aria-label="쿼터 현황 닫기"
                                                                                        title="닫기"
                                                                                    >
                                                                                        <X size={16} />
                                                                                    </button>
                                                                                </div>
                                                                            </div>

                                                                            <div className="cl-quota-table-frame">
                                                                                <div className="cl-quota-head-box">
                                                                                    <table className="cl-quota-table">
                                                                                        <colgroup>
                                                                                            <col />
                                                                                            <col className="cl-qcol-num" />
                                                                                            <col className="cl-qcol-num" />
                                                                                            <col className="cl-qcol-clean" />
                                                                                        </colgroup>
                                                                                        <thead>
                                                                                            <tr>
                                                                                                <th>쿼터 칸</th>
                                                                                                <th className="is-num">목표</th>
                                                                                                <th className="is-num">완료</th>
                                                                                                <th className="is-num">클리닝 제외</th>
                                                                                            </tr>
                                                                                        </thead>
                                                                                    </table>
                                                                                </div>

                                                                                <div className="cl-quota-body-scroll">
                                                                                    <table className="cl-quota-table">
                                                                                        <colgroup>
                                                                                            <col />
                                                                                            <col className="cl-qcol-num" />
                                                                                            <col className="cl-qcol-num" />
                                                                                            <col className="cl-qcol-clean" />
                                                                                        </colgroup>
                                                                                        <tbody>
                                                                                            {quotaInfo.list.map((cell) => {
                                                                                                const isShort =
                                                                                                    cell.complete <
                                                                                                    cell.target;
                                                                                                const isSelected =
                                                                                                    quotaFilterKey ===
                                                                                                    cell.key;
                                                                                                return (
                                                                                                    <tr
                                                                                                        key={cell.key}
                                                                                                        className={`cl-quota-row ${isSelected
                                                                                                            ? "is-selected"
                                                                                                            : ""
                                                                                                            } ${isShort
                                                                                                                ? "is-short"
                                                                                                                : ""
                                                                                                            }`}
                                                                                                        onMouseDown={(e) =>
                                                                                                            e.preventDefault()
                                                                                                        }
                                                                                                        onClick={() => {
                                                                                                            const isClearing =
                                                                                                                quotaFilterKey ===
                                                                                                                cell.key;
                                                                                                            setQuotaFilterKey(
                                                                                                                isClearing
                                                                                                                    ? ""
                                                                                                                    : cell.key
                                                                                                            );
                                                                                                            if (!isClearing) {
                                                                                                                setListSubTab(
                                                                                                                    "all"
                                                                                                                );
                                                                                                            }
                                                                                                            setQuotaPanelOpen(
                                                                                                                false
                                                                                                            );
                                                                                                        }}
                                                                                                    >
                                                                                                        <td>
                                                                                                            <div className="cl-quota-label-cell">
                                                                                                                <span
                                                                                                                    className={`cl-quota-radio ${isSelected ? "is-checked" : ""}`}
                                                                                                                    aria-hidden="true"
                                                                                                                >
                                                                                                                    {isSelected && (
                                                                                                                        <Check size={10} strokeWidth={3.2} />
                                                                                                                    )}
                                                                                                                </span>
                                                                                                                <span className="cl-quota-label-txt">
                                                                                                                    {cell.label}
                                                                                                                </span>
                                                                                                            </div>
                                                                                                        </td>
                                                                                                        <td className="is-num">{cell.target}</td>
                                                                                                        <td className="is-num">
                                                                                                            {cell.complete}
                                                                                                        </td>
                                                                                                        <td className="is-num">
                                                                                                            {cell.cleaned}
                                                                                                        </td>
                                                                                                    </tr>
                                                                                                );
                                                                                            })}
                                                                                        </tbody>
                                                                                    </table>
                                                                                </div>
                                                                            </div>
                                                                        </div>,
                                                                        document.body
                                                                    )}
                                                            </div>
                                                        )}

                                                        {quotaFilterKey &&
                                                            (() => {
                                                                const activeQuotaCell =
                                                                    quotaInfo.map.get(
                                                                        quotaFilterKey
                                                                    );
                                                                const isShortQuota =
                                                                    activeQuotaCell &&
                                                                    activeQuotaCell.complete <
                                                                    activeQuotaCell.target;
                                                                return (
                                                                    <button
                                                                        type="button"
                                                                        className="cl-quota-filter-chip"
                                                                        onClick={() =>
                                                                            setQuotaFilterKey(
                                                                                ""
                                                                            )
                                                                        }
                                                                        title="클릭하여 쿼터 필터 해제"
                                                                    >
                                                                        <LayoutGrid
                                                                            size={13}
                                                                            className="cl-qfilter-icon"
                                                                        />
                                                                        <span className="cl-qfilter-label">
                                                                            쿼터
                                                                        </span>
                                                                        <span
                                                                            className="cl-qfilter-sep"
                                                                            aria-hidden="true"
                                                                        />
                                                                        <strong className="cl-qfilter-val">
                                                                            {activeQuotaCell?.label ||
                                                                                quotaFilterKey}
                                                                        </strong>
                                                                        {activeQuotaCell && (
                                                                            <span
                                                                                className={`cl-qfilter-nums ${isShortQuota
                                                                                        ? "is-short"
                                                                                        : ""
                                                                                    }`}
                                                                                title={`완료 ${activeQuotaCell.complete} · 목표 ${activeQuotaCell.target}`}
                                                                            >
                                                                                {
                                                                                    activeQuotaCell.complete
                                                                                }
                                                                                /
                                                                                {
                                                                                    activeQuotaCell.target
                                                                                }
                                                                            </span>
                                                                        )}
                                                                        <span
                                                                            className="cl-qfilter-close"
                                                                            aria-hidden="true"
                                                                        >
                                                                            <X
                                                                                size={
                                                                                    12.5
                                                                                }
                                                                                strokeWidth={
                                                                                    2.3
                                                                                }
                                                                            />
                                                                        </span>
                                                                    </button>
                                                                );
                                                            })()}
                                                    </div>

                                                    <div className="cl-sub-toolbar-right">
                                                        <div className="cl-pid-search-box">
                                                            <Search size={14} className="cl-pid-search-icon" />
                                                            <input
                                                                type="text"
                                                                className="cl-pid-input"
                                                                placeholder="PID 검색"
                                                                value={pidSearch}
                                                                onChange={(e) =>
                                                                    setPidSearch(e.target.value)
                                                                }
                                                            />
                                                            {pidSearch && (
                                                                <button
                                                                    type="button"
                                                                    className="cl-pid-clear"
                                                                    onClick={() => setPidSearch("")}
                                                                    aria-label="PID 검색어 지우기"
                                                                >
                                                                    <X size={13} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* 좌우 2단 분할 작업 영역 (좌: 응답자 목록 표 · 우: 선택 PID 상세 감점 사유 및 제외/유지) */}
                                                <div
                                                    className={`cl-split-workspace ${isSplitOpen
                                                            ? "is-split"
                                                            : "is-full"
                                                        }`}
                                                >
                                                    <div className="cl-split-left">
                                                        {/* 응답자 목록 표 (헤더 고정 + 헤더 아래부터 스크롤 시작 · 욕 글은 절대 표시하지 않음) */}
                                                        <div className="cl-table-wrap">
                                                            <div className="cl-table-inner">
                                                                <div className="cl-table-head-box">
                                                                    <table className="cl-people-table is-head">
                                                                        <colgroup>
                                                                            <col className="cl-col-chk" />
                                                                            <col className="cl-col-pid" />
                                                                            <col className="cl-col-verdict" />
                                                                            {hasQuotaCells && (
                                                                                <col className="cl-col-quota" />
                                                                            )}
                                                                            <col className="cl-col-ded" />
                                                                            {showDecisionCol && (
                                                                                <col className="cl-col-decision" />
                                                                            )}
                                                                            {showQuickCol && (
                                                                                <col className="cl-col-quick" />
                                                                            )}
                                                                        </colgroup>
                                                                        <thead>
                                                                            <tr>
                                                                                <th className="cl-col-chk">
                                                                                    <button
                                                                                        type="button"
                                                                                        role="checkbox"
                                                                                        aria-checked={
                                                                                            allVisibleSelected
                                                                                        }
                                                                                        className={`cl-checkbox ${allVisibleSelected
                                                                                            ? "is-checked"
                                                                                            : ""
                                                                                            }`}
                                                                                        onClick={
                                                                                            toggleSelectAllVisible
                                                                                        }
                                                                                        disabled={
                                                                                            visiblePeople.length ===
                                                                                            0
                                                                                        }
                                                                                        aria-label="전체 선택"
                                                                                    >
                                                                                        {allVisibleSelected && (
                                                                                            <Check
                                                                                                size={12}
                                                                                                strokeWidth={3}
                                                                                            />
                                                                                        )}
                                                                                    </button>
                                                                                </th>
                                                                                <th className="cl-col-pid">PID</th>
                                                                                <th className="cl-col-verdict">
                                                                                    판정 · 점수
                                                                                </th>
                                                                                {hasQuotaCells && (
                                                                                    <th className="cl-col-quota">
                                                                                        소속 쿼터
                                                                                    </th>
                                                                                )}
                                                                                <th className="cl-col-ded">
                                                                                    감점 항목
                                                                                </th>
                                                                                {showDecisionCol && (
                                                                                    <th className="cl-col-decision">
                                                                                        확인 결과
                                                                                    </th>
                                                                                )}
                                                                                {showQuickCol && (
                                                                                    <th className="cl-col-quick">
                                                                                        빠른 결정
                                                                                    </th>
                                                                                )}
                                                                            </tr>
                                                                        </thead>
                                                                    </table>
                                                                </div>

                                                                <div
                                                                    ref={tableBodyScrollRef}
                                                                    className="cl-table-body-scroll"
                                                                >
                                                                    <table className="cl-people-table is-body">
                                                                        <colgroup>
                                                                            <col className="cl-col-chk" />
                                                                            <col className="cl-col-pid" />
                                                                            <col className="cl-col-verdict" />
                                                                            {hasQuotaCells && (
                                                                                <col className="cl-col-quota" />
                                                                            )}
                                                                            <col className="cl-col-ded" />
                                                                            {showDecisionCol && (
                                                                                <col className="cl-col-decision" />
                                                                            )}
                                                                            {showQuickCol && (
                                                                                <col className="cl-col-quick" />
                                                                            )}
                                                                        </colgroup>
                                                                        <tbody>
                                                                            {visiblePeople.length === 0 ? (
                                                                                <tr>
                                                                                    <td
                                                                                        colSpan={
                                                                                            tableColCount
                                                                                        }
                                                                                        className="cl-table-empty"
                                                                                    >
                                                                                        해당 조건에 맞는 응답자가 없습니다.
                                                                                    </td>
                                                                                </tr>
                                                                            ) : (
                                                                                visiblePeople.map((p) => {
                                                                                    const pidStr = String(p.pid);
                                                                                    const isChecked =
                                                                                        selectedPidSet.has(pidStr);
                                                                                    const verdictTone =
                                                                                        p.verdict === "exclude"
                                                                                            ? "exclude"
                                                                                            : p.verdict === "check"
                                                                                                ? "check"
                                                                                                : "normal";
                                                                                    const dedChips =
                                                                                        extractPersonDeductions(
                                                                                            p,
                                                                                            branchNameMap
                                                                                        );
                                                                                    const cellKeys = hasQuotaCells
                                                                                        ? getPersonQuotaCellKeys(
                                                                                            runData?.quota,
                                                                                            p.pid
                                                                                        )
                                                                                        : [];
                                                                                    const personQuotaWarn = hasQuotaCells
                                                                                        ? getPersonQuotaWarn(
                                                                                            runData?.quota,
                                                                                            p.pid
                                                                                        )
                                                                                        : null;
                                                                                    const personCells = cellKeys
                                                                                        .map((k) =>
                                                                                            quotaInfo.map.get(k)
                                                                                        )
                                                                                        .filter(Boolean);

                                                                                    const profaneCount = Number(
                                                                                        p.profane ?? 0
                                                                                    );
                                                                                    const profaneQs = Array.isArray(
                                                                                        p.profaneQuestions
                                                                                    )
                                                                                        ? p.profaneQuestions.join(
                                                                                            " · "
                                                                                        )
                                                                                        : "";
                                                                                    const profaneTitle =
                                                                                        profaneCount > 0
                                                                                            ? `비속어가 들어간 오픈 답 ${profaneCount}개${profaneQs
                                                                                                ? ` — ${profaneQs}`
                                                                                                : ""
                                                                                            } · 글은 PID 를 누르면 보입니다(점수에는 넣지 않음)`
                                                                                            : undefined;

                                                                                    const isActiveDetail =
                                                                                        isSplitOpen &&
                                                                                        String(
                                                                                            drawerState.pid
                                                                                        ) === pidStr;
                                                                                    const rowClassName = [
                                                                                        "cl-person-row",
                                                                                        isChecked
                                                                                            ? "is-row-selected"
                                                                                            : "",
                                                                                        isActiveDetail
                                                                                            ? "is-active-detail"
                                                                                            : "",
                                                                                    ]
                                                                                        .filter(Boolean)
                                                                                        .join(" ");

                                                                                    return (
                                                                                        <tr
                                                                                            key={pidStr}
                                                                                            data-pid-row={pidStr}
                                                                                            className={rowClassName}
                                                                                            onClick={(e) => {
                                                                                                if (
                                                                                                    e.target &&
                                                                                                    typeof e.target
                                                                                                        .closest ===
                                                                                                    "function" &&
                                                                                                    e.target.closest(
                                                                                                        "button, input, a, .cl-checkbox, .cl-quota-cell-chip, .cl-row-qbtn"
                                                                                                    )
                                                                                                ) {
                                                                                                    return;
                                                                                                }
                                                                                                openDetailDrawer(
                                                                                                    pidStr
                                                                                                );
                                                                                            }}
                                                                                        >
                                                                                            <td className="cl-col-chk">
                                                                                                <button
                                                                                                    type="button"
                                                                                                    role="checkbox"
                                                                                                    aria-checked={
                                                                                                        isChecked
                                                                                                    }
                                                                                                    className={`cl-checkbox ${isChecked
                                                                                                        ? "is-checked"
                                                                                                        : ""
                                                                                                        }`}
                                                                                                    onClick={() =>
                                                                                                        toggleSelectPid(
                                                                                                            pidStr
                                                                                                        )
                                                                                                    }
                                                                                                    aria-label={`PID ${pidStr} 선택`}
                                                                                                >
                                                                                                    {isChecked && (
                                                                                                        <Check
                                                                                                            size={
                                                                                                                12
                                                                                                            }
                                                                                                            strokeWidth={
                                                                                                                3
                                                                                                            }
                                                                                                        />
                                                                                                    )}
                                                                                                </button>
                                                                                            </td>

                                                                                            <td className="cl-col-pid">
                                                                                                <button
                                                                                                    type="button"
                                                                                                    className={`cl-pid-link ${isActiveDetail
                                                                                                            ? "is-active"
                                                                                                            : ""
                                                                                                        }`}
                                                                                                    onClick={() =>
                                                                                                        openDetailDrawer(
                                                                                                            pidStr
                                                                                                        )
                                                                                                    }
                                                                                                    title="클릭하여 우측 상세 감점 사유 보기"
                                                                                                >
                                                                                                    <span>{pidStr}</span>
                                                                                                    <ChevronRight size={13} className="cl-pid-arrow" />
                                                                                                </button>
                                                                                            </td>

                                                                                            <td className="cl-col-verdict">
                                                                                                <div className="cl-verdict-badges">
                                                                                                    <span
                                                                                                        className={`cl-verdict-pill is-${verdictTone}`}
                                                                                                    >
                                                                                                        {getVerdictDisplayName(
                                                                                                            p
                                                                                                        )}{" "}
                                                                                                        ·{" "}
                                                                                                        <strong>
                                                                                                            {p.score}점
                                                                                                        </strong>
                                                                                                    </span>
                                                                                                    {profaneCount >
                                                                                                        0 && (
                                                                                                            <span
                                                                                                                className="cl-profane-badge"
                                                                                                                title={
                                                                                                                    profaneTitle
                                                                                                                }
                                                                                                            >
                                                                                                                비속어{" "}
                                                                                                                {
                                                                                                                    profaneCount
                                                                                                                }
                                                                                                            </span>
                                                                                                        )}
                                                                                                    {Number(
                                                                                                        p.flags
                                                                                                    ) > 0 && (
                                                                                                            <span className="cl-flags-text">
                                                                                                                데이터 오류{" "}
                                                                                                                {
                                                                                                                    p.flags
                                                                                                                }
                                                                                                                건
                                                                                                            </span>
                                                                                                        )}
                                                                                                </div>
                                                                                            </td>

                                                                                            {hasQuotaCells && (
                                                                                                <td className="cl-col-quota">
                                                                                                    {personCells.length ===
                                                                                                        0 ? (
                                                                                                        personQuotaWarn ? (
                                                                                                            <span
                                                                                                                className="cl-quota-warn-pill"
                                                                                                                title={personQuotaWarn}
                                                                                                            >
                                                                                                                {personQuotaWarn}
                                                                                                            </span>
                                                                                                        ) : (
                                                                                                            <span
                                                                                                                className="cl-muted-dash"
                                                                                                                title="칸 정보 없음"
                                                                                                            >
                                                                                                                —
                                                                                                            </span>
                                                                                                        )
                                                                                                    ) : (
                                                                                                        <div className="cl-person-quotas">
                                                                                                            {personCells.map(
                                                                                                                (
                                                                                                                    cell
                                                                                                                ) => {
                                                                                                                    const qTone =
                                                                                                                        p.decision ===
                                                                                                                            "exclude"
                                                                                                                            ? "gray"
                                                                                                                            : personQuotaWarn ||
                                                                                                                                cell.complete -
                                                                                                                                1 <
                                                                                                                                cell.target
                                                                                                                                ? "orange"
                                                                                                                                : "green";
                                                                                                                    const chipTooltip = [
                                                                                                                        `${cell.label} (완료 ${cell.complete} · 목표 ${cell.target})`,
                                                                                                                        personQuotaWarn || null,
                                                                                                                        "누르면 이 쿼터 칸 응답자만 봅니다",
                                                                                                                    ]
                                                                                                                        .filter(Boolean)
                                                                                                                        .join("\n");
                                                                                                                    return (
                                                                                                                        <button
                                                                                                                            key={
                                                                                                                                cell.key
                                                                                                                            }
                                                                                                                            type="button"
                                                                                                                            className={`cl-quota-cell-chip is-${qTone}`}
                                                                                                                            onClick={() => {
                                                                                                                                const isSame =
                                                                                                                                    quotaFilterKey ===
                                                                                                                                    cell.key;
                                                                                                                                setQuotaFilterKey(
                                                                                                                                    isSame
                                                                                                                                        ? ""
                                                                                                                                        : cell.key
                                                                                                                                );
                                                                                                                                if (!isSame) {
                                                                                                                                    setListSubTab(
                                                                                                                                        "all"
                                                                                                                                    );
                                                                                                                                }
                                                                                                                            }}
                                                                                                                            title={chipTooltip}
                                                                                                                        >
                                                                                                                            <span className="cl-qchip-title">
                                                                                                                                {
                                                                                                                                    cell.label
                                                                                                                                }
                                                                                                                            </span>
                                                                                                                            <span className="cl-qchip-nums">
                                                                                                                                {
                                                                                                                                    cell.complete
                                                                                                                                }
                                                                                                                                /
                                                                                                                                {
                                                                                                                                    cell.target
                                                                                                                                }
                                                                                                                            </span>
                                                                                                                        </button>
                                                                                                                    );
                                                                                                                }
                                                                                                            )}
                                                                                                        </div>
                                                                                                    )}
                                                                                                </td>
                                                                                            )}

                                                                                            <td className="cl-col-ded">
                                                                                                {dedChips.length ===
                                                                                                    0 ? (
                                                                                                    <span className="cl-muted-dash">
                                                                                                        —
                                                                                                    </span>
                                                                                                ) : (
                                                                                                    <div className="cl-ded-chips">
                                                                                                        {dedChips.map(
                                                                                                            (d) => (
                                                                                                                <span
                                                                                                                    key={
                                                                                                                        d.key
                                                                                                                    }
                                                                                                                    className="cl-ded-chip"
                                                                                                                >
                                                                                                                    <span className="cl-ded-name">
                                                                                                                        {d.name}
                                                                                                                    </span>
                                                                                                                    <strong className="cl-ded-pts">
                                                                                                                        -{d.ded}점
                                                                                                                    </strong>
                                                                                                                </span>
                                                                                                            )
                                                                                                        )}
                                                                                                    </div>
                                                                                                )}
                                                                                            </td>

                                                                                            {showDecisionCol && (
                                                                                                <td className="cl-col-decision">
                                                                                                    <div className="cl-decision-cell">
                                                                                                        <div className="cl-decision-main">
                                                                                                            <span
                                                                                                                className={`cl-decision-pill ${p.decision ===
                                                                                                                    "exclude"
                                                                                                                    ? "is-exclude"
                                                                                                                    : p.decision ===
                                                                                                                        "keep"
                                                                                                                        ? "is-keep"
                                                                                                                        : "is-pending"
                                                                                                                    }`}
                                                                                                            >
                                                                                                                {getDecisionDisplayName(
                                                                                                                    p.decision,
                                                                                                                    p.decisionName
                                                                                                                )}
                                                                                                            </span>
                                                                                                            {!isSplitOpen &&
                                                                                                                p.decision ===
                                                                                                                "exclude" &&
                                                                                                                (p.stateCodeName ||
                                                                                                                    p.code) && (
                                                                                                                    <span className="cl-decision-code-meta">
                                                                                                                        {p.stateCodeName ||
                                                                                                                            p.code}
                                                                                                                    </span>
                                                                                                                )}
                                                                                                        </div>
                                                                                                        {!isSplitOpen &&
                                                                                                            p.notCaughtNow && (
                                                                                                                <div className="cl-not-caught-sub">
                                                                                                                    지금 기준으로는 걸리지 않는 사람입니다
                                                                                                                </div>
                                                                                                            )}
                                                                                                    </div>
                                                                                                </td>
                                                                                            )}

                                                                                            {showQuickCol && (
                                                                                                <td className="cl-col-quick">
                                                                                                    <div className="cl-row-quick-btns">
                                                                                                        <button
                                                                                                            type="button"
                                                                                                            className={`cl-row-qbtn is-exclude ${p.decision === "exclude" ? "is-current" : ""
                                                                                                                }`}
                                                                                                            disabled={isDeciding}
                                                                                                            onClick={() =>
                                                                                                                requestDecision({
                                                                                                                    pids: [pidStr],
                                                                                                                    decision: "exclude",
                                                                                                                    code: "",
                                                                                                                })
                                                                                                            }
                                                                                                        >
                                                                                                            {p.decision === "exclude" && (
                                                                                                                <Check size={11} strokeWidth={2.8} />
                                                                                                            )}
                                                                                                            <span>제외</span>
                                                                                                        </button>
                                                                                                        <button
                                                                                                            type="button"
                                                                                                            className={`cl-row-qbtn is-keep ${p.decision === "keep" ? "is-current" : ""
                                                                                                                }`}
                                                                                                            disabled={isDeciding}
                                                                                                            onClick={() =>
                                                                                                                requestDecision({
                                                                                                                    pids: [pidStr],
                                                                                                                    decision: "keep",
                                                                                                                    code: "",
                                                                                                                })
                                                                                                            }
                                                                                                        >
                                                                                                            {p.decision === "keep" && (
                                                                                                                <Check size={11} strokeWidth={2.8} />
                                                                                                            )}
                                                                                                            <span>유지</span>
                                                                                                        </button>
                                                                                                    </div>
                                                                                                </td>
                                                                                            )}
                                                                                        </tr>
                                                                                    );
                                                                                })
                                                                            )}
                                                                        </tbody>
                                                                    </table>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* 사람을 골랐을 때 아래 일괄 결정 플로팅 액션 바 */}
                                                        {selectedPids.length > 0 && (
                                                            <div className="cl-bulk-bar-wrap">
                                                                <div className="cl-bulk-bar">
                                                                    <div className="cl-bulk-left">
                                                                        <span className="cl-bulk-count-badge">
                                                                            <Check size={13} strokeWidth={2.7} />
                                                                            <span>{selectedPids.length}명 선택</span>
                                                                        </span>
                                                                        <button
                                                                            type="button"
                                                                            className="cl-bulk-clear"
                                                                            onClick={() => setSelectedPids([])}
                                                                        >
                                                                            <X size={12.5} />
                                                                            <span>선택 해제</span>
                                                                        </button>
                                                                    </div>

                                                                    <div
                                                                        className="cl-bulk-divider"
                                                                        aria-hidden="true"
                                                                    />

                                                                    <div className="cl-bulk-actions">
                                                                        {(() => {
                                                                            const bulkOptions = [
                                                                                {
                                                                                    text: "코드: 자동(감점이 가장 큰 항목)",
                                                                                    value: "",
                                                                                },
                                                                                ...stateCodes.map((sc) => ({
                                                                                    text: `${sc.code} · ${sc.name}`,
                                                                                    value: String(sc.code),
                                                                                })),
                                                                            ];
                                                                            const selectedBulkOption =
                                                                                bulkOptions.find(
                                                                                    (opt) =>
                                                                                        opt.value ===
                                                                                        String(bulkCode ?? "")
                                                                                ) || bulkOptions[0];
                                                                            return (
                                                                                <div className="cl-bulk-code-select">
                                                                                    <DropDownList
                                                                                        className="cl-kendo-dropdown"
                                                                                        data={bulkOptions}
                                                                                        textField="text"
                                                                                        dataItemKey="value"
                                                                                        value={selectedBulkOption}
                                                                                        onChange={(e) =>
                                                                                            setBulkCode(
                                                                                                e.value?.value ?? ""
                                                                                            )
                                                                                        }
                                                                                        disabled={isDeciding}
                                                                                        aria-label="제외 코드 선택"
                                                                                        popupSettings={{
                                                                                            className:
                                                                                                "cl-kendo-dropdown-popup",
                                                                                        }}
                                                                                        style={{
                                                                                            width: "100%",
                                                                                            height: "34px",
                                                                                        }}
                                                                                    />
                                                                                </div>
                                                                            );
                                                                        })()}
                                                                        <button
                                                                            type="button"
                                                                            className="cl-btn cl-btn-danger"
                                                                            disabled={isDeciding}
                                                                            onClick={() =>
                                                                                requestDecision({
                                                                                    pids: selectedPids,
                                                                                    decision: "exclude",
                                                                                    code: bulkCode,
                                                                                })
                                                                            }
                                                                        >
                                                                            제외
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            className="cl-btn cl-btn-keep"
                                                                            disabled={isDeciding}
                                                                            onClick={() =>
                                                                                requestDecision({
                                                                                    pids: selectedPids,
                                                                                    decision: "keep",
                                                                                    code: "",
                                                                                })
                                                                            }
                                                                        >
                                                                            유지
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>

                                                    {/* 우측 인라인 상세 사유 · 판정 패널 (창 분리/딤 오버레이 없이 나란히 표시) */}
                                                    {isSplitOpen && (
                                                        <CleaningDetailDrawer
                                                            isOpen={isSplitOpen}
                                                            pid={drawerState.pid}
                                                            detailData={drawerState.data}
                                                            isLoading={drawerState.loading}
                                                            errorText={drawerState.error}
                                                            stateCodes={stateCodes}
                                                            excludeBelow={runExcludeBelow}
                                                            checkBelow={runCheckBelow}
                                                            isDeciding={isDeciding}
                                                            currentIndex={activeDetailIndex}
                                                            totalCount={visiblePeople.length}
                                                            onPrev={handlePrevDetailPid}
                                                            onNext={handleNextDetailPid}
                                                            onClose={closeDetailDrawer}
                                                            onDecide={({
                                                                pids,
                                                                decision,
                                                                code,
                                                            }) =>
                                                                requestDecision({
                                                                    pids,
                                                                    decision,
                                                                    code,
                                                                })
                                                            }
                                                        />
                                                    )}
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>
                            )}

                            {/* =====================================================
                            탭 2: 기준 (점수 기준 + 검사 항목 2단 · 신뢰도 문항 짝 · [저장])
                           ===================================================== */}
                            {activeTab === "criteria" && (
                                <div className="cl-criteria-tab">
                                    <div
                                        className={`cl-criteria-top-grid ${!settingsEnabled ? "is-single" : ""
                                            }`}
                                    >
                                        {/* 왼쪽 카드: 점수 기준 */}
                                        <section className="cl-card cl-criteria-card">
                                            <div className="cl-card-head-icon-row">
                                                <span className="cl-card-badge-icon is-green">
                                                    <SlidersHorizontal size={16} />
                                                </span>
                                                <div>
                                                    <h4 className="cl-card-title">점수 기준</h4>
                                                    <p className="cl-card-subtitle">
                                                        {basisSubtitle}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="cl-threshold-rows">
                                                <label className="cl-threshold-band is-pink">
                                                    <span className="cl-threshold-left">
                                                        <span className="cl-threshold-name">
                                                            제외 후보
                                                        </span>
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            max={100}
                                                            className="cl-threshold-input"
                                                            placeholder={String(placeholderExclude)}
                                                            value={excludeInput}
                                                            onChange={(e) =>
                                                                setExcludeInput(e.target.value)
                                                            }
                                                        />
                                                        <span className="cl-threshold-unit">
                                                            점 미만
                                                        </span>
                                                    </span>
                                                    <span className="cl-threshold-range">
                                                        {effectiveExclude <= 0
                                                            ? "해당 구간 없음"
                                                            : effectiveExclude === 1
                                                                ? "0점"
                                                                : `0 ~ ${effectiveExclude - 1}점`}
                                                    </span>
                                                </label>

                                                <label className="cl-threshold-band is-amber">
                                                    <span className="cl-threshold-left">
                                                        <span className="cl-threshold-name">
                                                            확인 필요
                                                        </span>
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            max={100}
                                                            className="cl-threshold-input"
                                                            placeholder={String(placeholderCheck)}
                                                            value={checkInput}
                                                            onChange={(e) =>
                                                                setCheckInput(e.target.value)
                                                            }
                                                        />
                                                        <span className="cl-threshold-unit">
                                                            점 미만
                                                        </span>
                                                    </span>
                                                    <span className="cl-threshold-range">
                                                        {effectiveCheck <= effectiveExclude
                                                            ? "해당 구간 없음"
                                                            : effectiveCheck - 1 === effectiveExclude
                                                                ? `${effectiveExclude}점`
                                                                : `${effectiveExclude} ~ ${effectiveCheck - 1}점`}
                                                    </span>
                                                </label>
                                            </div>

                                            {/* 0~100 3색 눈금 띠(높이 10px) + 경계 숫자 + 구간 이름 */}
                                            <div className="cl-ruler-wrap">
                                                <div className="cl-ruler-bar">
                                                    <div
                                                        className="cl-ruler-seg is-pink"
                                                        style={{ width: `${effectiveExclude}%` }}
                                                    />
                                                    <div
                                                        className="cl-ruler-seg is-amber"
                                                        style={{
                                                            width: `${Math.max(
                                                                0,
                                                                effectiveCheck - effectiveExclude
                                                            )}%`,
                                                        }}
                                                    />
                                                    <div
                                                        className="cl-ruler-seg is-green"
                                                        style={{
                                                            width: `${Math.max(
                                                                0,
                                                                100 - effectiveCheck
                                                            )}%`,
                                                        }}
                                                    />
                                                </div>

                                                <div className="cl-ruler-ticks">
                                                    <span
                                                        className="cl-ruler-tick is-start"
                                                        style={{ left: "0%" }}
                                                    >
                                                        0
                                                    </span>
                                                    {!hideExcludeTick && (
                                                        <span
                                                            className="cl-ruler-tick"
                                                            style={{
                                                                left: `${effectiveExclude}%`,
                                                            }}
                                                        >
                                                            {effectiveExclude}
                                                        </span>
                                                    )}
                                                    {!hideCheckTick && (
                                                        <span
                                                            className="cl-ruler-tick"
                                                            style={{
                                                                left: `${effectiveCheck}%`,
                                                            }}
                                                        >
                                                            {effectiveCheck}
                                                        </span>
                                                    )}
                                                    <span
                                                        className="cl-ruler-tick is-end"
                                                        style={{ left: "100%" }}
                                                    >
                                                        100
                                                    </span>
                                                </div>

                                                <div className="cl-ruler-zones">
                                                    <div
                                                        className="cl-ruler-zone is-pink"
                                                        style={{ width: `${effectiveExclude}%` }}
                                                    >
                                                        제외 후보
                                                    </div>
                                                    <div
                                                        className="cl-ruler-zone is-amber"
                                                        style={{
                                                            width: `${Math.max(
                                                                0,
                                                                effectiveCheck - effectiveExclude
                                                            )}%`,
                                                        }}
                                                    >
                                                        확인 필요
                                                    </div>
                                                    <div
                                                        className="cl-ruler-zone is-green"
                                                        style={{
                                                            width: `${Math.max(
                                                                0,
                                                                100 - effectiveCheck
                                                            )}%`,
                                                        }}
                                                    >
                                                        정상
                                                    </div>
                                                </div>
                                            </div>
                                        </section>

                                        {/* 오른쪽 카드: 검사 항목 (설문별 기준 기능이 켜져 있을 때만) */}
                                        {settingsEnabled && (
                                            <section className="cl-card cl-criteria-card">
                                                <div className="cl-card-head-icon-row">
                                                    <span className="cl-card-badge-icon is-blue">
                                                        <List size={16} />
                                                    </span>
                                                    <div>
                                                        <h4 className="cl-card-title">검사 항목</h4>
                                                        <p className="cl-card-subtitle">
                                                            비활성화한 항목은 점수 계산에서 제외됩니다 (감점 0점)
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="cl-branch-switch-list">
                                                    {BRANCH_ORDER.map((key) => {
                                                        const isOn = !offBranches.has(key);
                                                        const label =
                                                            branchNameMap[key] ||
                                                            BRANCH_DEFAULT_NAMES[key];
                                                        const lastBranch = hasCurrentRun
                                                            ? (runData?.branches || []).find(
                                                                (b) => b.key === key
                                                            )
                                                            : null;

                                                        let badgeNode = null;
                                                        if (lastBranch) {
                                                            const checked = Number(
                                                                lastBranch.checked ?? 0
                                                            );
                                                            const hit = Number(
                                                                lastBranch.hit ?? 0
                                                            );
                                                            if (checked === 0) {
                                                                badgeNode = (
                                                                    <span className="cl-last-badge is-gray">
                                                                        검사 안 함
                                                                    </span>
                                                                );
                                                            } else if (hit > 0) {
                                                                badgeNode = (
                                                                    <span className="cl-last-badge is-pink">
                                                                        지난 검사 감점 {hit}명
                                                                    </span>
                                                                );
                                                            } else {
                                                                badgeNode = (
                                                                    <span className="cl-last-badge is-green">
                                                                        지난 검사 감점 0명
                                                                    </span>
                                                                );
                                                            }
                                                        }

                                                        return (
                                                            <div
                                                                key={key}
                                                                className={`cl-branch-switch-row ${!isOn ? "is-off" : ""}`}
                                                                onMouseDown={(e) => e.preventDefault()}
                                                                onClick={() => toggleBranchSwitch(key)}
                                                            >
                                                                <div className="cl-branch-switch-left">
                                                                    <button
                                                                        type="button"
                                                                        role="switch"
                                                                        aria-checked={isOn}
                                                                        className={`cl-switch ${isOn ? "is-on" : ""
                                                                            }`}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            toggleBranchSwitch(key);
                                                                        }}
                                                                    >
                                                                        <span className="cl-switch-thumb" />
                                                                    </button>

                                                                    <span
                                                                        className={`cl-branch-switch-name ${!isOn ? "is-off" : ""
                                                                            }`}
                                                                    >
                                                                        {label}
                                                                    </span>

                                                                    {!isOn && (
                                                                        <span className="cl-branch-off-pill">
                                                                            꺼짐
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {badgeNode && (
                                                                    <div className="cl-branch-switch-right">
                                                                        {badgeNode}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </section>
                                        )}
                                    </div>

                                    {/* 아래 카드: 신뢰도 문항 짝 */}
                                    <section className="cl-card cl-pairs-card" ref={pairsCardRef}>
                                        <div
                                            className="cl-pairs-header"
                                            role="button"
                                            tabIndex={0}
                                            aria-expanded={
                                                pairsState.loaded &&
                                                pairsState.pn === currentPn &&
                                                pairsExpanded
                                            }
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={handleTogglePairsPanel}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter" || e.key === " ") {
                                                    e.preventDefault();
                                                    handleTogglePairsPanel();
                                                }
                                            }}
                                        >
                                            <div className="cl-card-head-icon-row">
                                                <span className="cl-card-badge-icon is-purple">
                                                    <ArrowLeftRight size={16} />
                                                </span>
                                                <div>
                                                    <h4
                                                        className="cl-card-title cl-has-help"
                                                        title="성실하게 답했다면 서로 맞아야 하는 문항 짝(동일 문항·포함 관계·나이↔출생연도·척도 방향 등)을 AI가 후보로 고르고, 연구원이 켠 짝만 응답 일관성 검사에 반영합니다."
                                                    >
                                                        <span>신뢰도 문항 짝</span>
                                                        <HelpCircle
                                                            size={13.5}
                                                            className="cl-title-help-icon"
                                                        />
                                                    </h4>
                                                    <p className="cl-card-subtitle">
                                                        {pairsState.loaded &&
                                                            pairsState.pn === currentPn ? (
                                                            pairsState.message
                                                        ) : hasCurrentRun && runData?.ai ? (
                                                            Number(runData.ai.pairsKept ?? 0) ===
                                                                0 ? (
                                                                "사용 가능한 문항 짝 없음"
                                                            ) : (
                                                                <>
                                                                    <strong>
                                                                        사용 가능한 짝{" "}
                                                                        {runData.ai.pairsKept}개 · 활성{" "}
                                                                        {runData.ai.pairsEnabled ??
                                                                            0}
                                                                        개
                                                                    </strong>
                                                                    {Number(
                                                                        runData.ai.pairsEnabled ??
                                                                        0
                                                                    ) === 0 && (
                                                                            <span className="cl-pairs-muted-tail">
                                                                                {" "}
                                                                                — 문항 짝을 켜면 응답 일관성 검사에 반영됩니다
                                                                            </span>
                                                                        )}
                                                                </>
                                                            )
                                                        ) : (
                                                            "이 영역을 클릭하면 AI가 찾은 신뢰도 문항 짝 후보를 확인하고 켤 수 있습니다."
                                                        )}
                                                    </p>
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                className="cl-btn cl-btn-outline cl-pairs-toggle-btn"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleTogglePairsPanel();
                                                }}
                                                disabled={pairsState.loading}
                                            >
                                                {pairsState.loading ? (
                                                    <>
                                                        <Loader2 size={14} className="cl-spin" />
                                                        <span>불러오는 중...</span>
                                                    </>
                                                ) : pairsState.loaded &&
                                                    pairsState.pn === currentPn &&
                                                    pairsExpanded ? (
                                                    <>
                                                        <span>짝 접기</span>
                                                        <ChevronUp size={14} />
                                                    </>
                                                ) : (
                                                    <>
                                                        <span>짝 보기</span>
                                                        <ChevronDown size={14} />
                                                    </>
                                                )}
                                            </button>
                                        </div>

                                        {pairsState.error && (
                                            <div className="cl-inline-error">
                                                {pairsState.error}
                                            </div>
                                        )}

                                        {pairsState.loaded &&
                                            pairsState.pn === currentPn &&
                                            pairsExpanded && (
                                                <div className="cl-pairs-body">
                                                    {(() => {
                                                        const kept = pairsState.pairs.filter(
                                                            (p) => p?.status === "kept"
                                                        );
                                                        const dropped = pairsState.pairs.filter(
                                                            (p) => p?.status !== "kept"
                                                        );

                                                        const togglePairSwitch = (pairKey) => {
                                                            if (!pairKey) return;
                                                            setEnabledPairKeys((prev) => {
                                                                const next = new Set(prev);
                                                                if (next.has(pairKey)) {
                                                                    next.delete(pairKey);
                                                                } else {
                                                                    next.add(pairKey);
                                                                }
                                                                return next;
                                                            });
                                                        };

                                                        const renderPairCard = (pair, isKept) => {
                                                            const pairKey = String(pair.key ?? "");
                                                            const isOn =
                                                                isKept &&
                                                                enabledPairKeys.has(pairKey);
                                                            const aCode =
                                                                pair.aQuestion || pair.a || "";
                                                            const bCode =
                                                                pair.bQuestion || pair.b || "";
                                                            const aText = stripLeadingQuestionCode(
                                                                aCode,
                                                                pair.aLabel
                                                            );
                                                            const bText = stripLeadingQuestionCode(
                                                                bCode,
                                                                pair.bLabel
                                                            );
                                                            const hit = Number(pair.hit ?? 0);
                                                            const both = Number(pair.both ?? 0);
                                                            const ratioPct =
                                                                both > 0
                                                                    ? ((hit / both) * 100).toFixed(1)
                                                                    : "0.0";
                                                            const barPct =
                                                                both > 0
                                                                    ? Math.min(
                                                                        100,
                                                                        (hit / both) * 100
                                                                    )
                                                                    : 0;
                                                            const hasFooter =
                                                                hit > 0 ||
                                                                Boolean(pair.note) ||
                                                                Boolean(pair.why);

                                                            return (
                                                                <div
                                                                    key={
                                                                        pairKey ||
                                                                        `${aCode}-${bCode}`
                                                                    }
                                                                    className={`cl-pair-item-card ${isKept ? `is-kept ${isOn ? "is-on" : ""}` : "is-dropped"
                                                                        }`}
                                                                    onMouseDown={
                                                                        isKept
                                                                            ? (e) => e.preventDefault()
                                                                            : undefined
                                                                    }
                                                                    onClick={
                                                                        isKept
                                                                            ? () =>
                                                                                togglePairSwitch(
                                                                                    pairKey
                                                                                )
                                                                            : undefined
                                                                    }
                                                                >
                                                                    {/* ① kindName 작은 칩 + 오른쪽 스위치(못 쓰는 짝은 statusName) */}
                                                                    <div className="cl-pair-top">
                                                                        <span className="cl-pair-kind-chip">
                                                                            {pair.kindName ||
                                                                                pair.kind ||
                                                                                "문항 짝"}
                                                                        </span>
                                                                        {isKept ? (
                                                                            <span className="cl-pair-switch-wrap">
                                                                                <span
                                                                                    className={`cl-pair-switch-state ${isOn ? "is-on" : ""}`}
                                                                                >
                                                                                    {isOn ? "켜짐" : "꺼짐"}
                                                                                </span>
                                                                                <button
                                                                                    type="button"
                                                                                    role="switch"
                                                                                    aria-checked={isOn}
                                                                                    className={`cl-switch ${isOn
                                                                                        ? "is-on"
                                                                                        : ""
                                                                                        }`}
                                                                                    onClick={(e) => {
                                                                                        e.stopPropagation();
                                                                                        togglePairSwitch(
                                                                                            pairKey
                                                                                        );
                                                                                    }}
                                                                                >
                                                                                    <span className="cl-switch-thumb" />
                                                                                </button>
                                                                            </span>
                                                                        ) : (
                                                                            <span className="cl-pair-status-tag">
                                                                                {pair.statusName ||
                                                                                    pair.status}
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    {/* ② 두 문항 위아래 + ↕ {relation} */}
                                                                    <div className="cl-pair-questions">
                                                                        <div className="cl-pair-qline">
                                                                            <span className="cl-pair-qcode">
                                                                                {aCode}
                                                                            </span>
                                                                            <span className="cl-pair-qlabel">
                                                                                {aText}
                                                                            </span>
                                                                        </div>
                                                                        {pair.relation && (
                                                                            <div className="cl-pair-relation">
                                                                                ↕ {pair.relation}
                                                                            </div>
                                                                        )}
                                                                        <div className="cl-pair-qline">
                                                                            <span className="cl-pair-qcode">
                                                                                {bCode}
                                                                            </span>
                                                                            <span className="cl-pair-qlabel">
                                                                                {bText}
                                                                            </span>
                                                                        </div>
                                                                    </div>

                                                                    {/* ③ 규칙 칸에 rule 그대로 */}
                                                                    {pair.rule && (
                                                                        <div className="cl-pair-rule-box">
                                                                            {pair.rule}
                                                                        </div>
                                                                    )}

                                                                    {/* ④ + ⑤ 하단 정렬 래퍼 (hit/note + AI 근거 · {why}) */}
                                                                    {hasFooter && (
                                                                        <div className="cl-pair-footer">
                                                                            {hit > 0 ? (
                                                                                <div className="cl-pair-hit-block">
                                                                                    <div className="cl-pair-hit-track">
                                                                                        <div
                                                                                            className="cl-pair-hit-fill"
                                                                                            style={{
                                                                                                width: `${barPct}%`,
                                                                                                minWidth:
                                                                                                    "2px",
                                                                                            }}
                                                                                        />
                                                                                    </div>
                                                                                    <div className="cl-pair-hit-meta">
                                                                                        <span className="cl-pair-note">
                                                                                            {pair.note}
                                                                                        </span>
                                                                                        <span className="cl-pair-pct">
                                                                                            {ratioPct}%
                                                                                        </span>
                                                                                    </div>
                                                                                </div>
                                                                            ) : pair.note ? (
                                                                                <div className="cl-pair-note-only">
                                                                                    {pair.note}
                                                                                </div>
                                                                            ) : null}

                                                                            {pair.why && (
                                                                                <div className="cl-pair-why">
                                                                                    AI 근거 · {pair.why}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        };

                                                        return (
                                                            <>
                                                                {kept.length > 0 && (
                                                                    <div className="cl-pairs-grid">
                                                                        {kept.map((p) =>
                                                                            renderPairCard(p, true)
                                                                        )}
                                                                    </div>
                                                                )}

                                                                {dropped.length > 0 && (
                                                                    <div
                                                                        className={`cl-dropped-wrap ${kept.length > 0 ? "has-kept-above" : ""}`}
                                                                    >
                                                                        <button
                                                                            type="button"
                                                                            className="cl-dropped-toggle"
                                                                            onClick={() =>
                                                                                setShowDroppedPairs(
                                                                                    (v) => !v
                                                                                )
                                                                            }
                                                                        >
                                                                            {showDroppedPairs ? (
                                                                                <ChevronDown
                                                                                    size={15}
                                                                                />
                                                                            ) : (
                                                                                <ChevronRight
                                                                                    size={15}
                                                                                />
                                                                            )}
                                                                            <span>쓸 수 없는 짝</span>
                                                                            <span className="cl-dropped-count-pill">
                                                                                {dropped.length}개
                                                                            </span>
                                                                            <span>
                                                                                {showDroppedPairs
                                                                                    ? "접기"
                                                                                    : "이유 보기"}
                                                                            </span>
                                                                        </button>
                                                                        {showDroppedPairs && (
                                                                            <div className="cl-pairs-grid is-dropped-list">
                                                                                {dropped.map((p) =>
                                                                                    renderPairCard(
                                                                                        p,
                                                                                        false
                                                                                    )
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </>
                                                        );
                                                    })()}
                                                </div>
                                            )}
                                    </section>
                                </div>
                            )}

                            {/* =====================================================
                            탭 3: 요약 1장 (누를 때마다 POST /cleaning/summary/print)
                           ===================================================== */}
                            {activeTab === "summary" && (
                                <div className="cl-summary-print-tab">
                                    <div className="cl-summary-print-bar">
                                        <span className="cl-summary-print-caption">
                                            A4 · 1쪽 요약 · 2쪽부터 제외 명단
                                        </span>
                                        <div className="cl-summary-print-actions">
                                            <button
                                                type="button"
                                                className="cl-btn cl-btn-outline"
                                                onClick={handleDownloadSummaryExcel}
                                                disabled={downloadingSummaryExcel}
                                            >
                                                {downloadingSummaryExcel ? (
                                                    <Loader2 size={15} className="cl-spin" />
                                                ) : (
                                                    <Download size={15} />
                                                )}
                                                <span>요약 엑셀 받기</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="cl-btn cl-btn-primary"
                                                onClick={handlePrintSummary}
                                                disabled={
                                                    summaryState.loading ||
                                                    !summaryState.html ||
                                                    summaryState.pn !== currentPn
                                                }
                                            >
                                                <Printer size={15} />
                                                <span>인쇄 · PDF 저장</span>
                                            </button>
                                        </div>
                                    </div>

                                    <div className="cl-summary-canvas">
                                        {summaryState.loading ? (
                                            <div className="cl-summary-loading">
                                                <Loader2 size={22} className="cl-spin" />
                                                <span>A4 요약 문서를 만들고 있습니다...</span>
                                            </div>
                                        ) : summaryState.error ? (
                                            <div className="cl-inline-error">
                                                {summaryState.error}
                                            </div>
                                        ) : summaryState.html &&
                                            summaryState.pn === currentPn ? (
                                            <div className="cl-summary-paper-wrap">
                                                <iframe
                                                    ref={iframeRef}
                                                    title="클리닝 요약 1장"
                                                    sandbox="allow-same-origin allow-modals"
                                                    srcDoc={summaryState.html}
                                                    className="cl-summary-iframe"
                                                    style={{ height: `${iframeHeight}px` }}
                                                    onLoad={syncIframeHeight}
                                                />
                                            </div>
                                        ) : (
                                            <div className="cl-summary-loading">
                                                <span>요약 문서를 불러오는 중입니다...</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* =====================================================
                            탭 4: 기록 (POST /cleaning/history)
                           ===================================================== */}
                            {activeTab === "history" && (
                                <div className="cl-history-tab">
                                    <section className="cl-history-flat">
                                        {historyState.error && (
                                            <div className="cl-inline-error">
                                                {historyState.error}
                                            </div>
                                        )}

                                        {historyState.loading && !historyState.loaded ? (
                                            <div className="cl-history-loading">
                                                <Loader2 size={16} className="cl-spin" />
                                                <span>기록을 불러오는 중입니다...</span>
                                            </div>
                                        ) : historyState.loaded ? (
                                            <div className="cl-history-list">
                                                {historyState.rows.length === 0 ? (
                                                    <div className="cl-history-empty">
                                                        아직 기록된 이력이 없습니다.
                                                    </div>
                                                ) : (
                                                    historyState.rows.map((row, idx) => {
                                                        const atShort = String(
                                                            row.at || ""
                                                        )
                                                            .replace("T", " ")
                                                            .slice(0, 16);
                                                        const summaryLine =
                                                            formatHistoryDetail(row);
                                                        return (
                                                            <div
                                                                key={idx}
                                                                className={`cl-history-row is-${row.kind || "etc"}`}
                                                            >
                                                                <div className="cl-history-meta">
                                                                    <span
                                                                        className={`cl-history-kind is-${row.kind || "etc"
                                                                            }`}
                                                                    >
                                                                        {row.kindName || row.kind}
                                                                    </span>
                                                                    <span className="cl-history-at">
                                                                        {atShort}
                                                                    </span>
                                                                    {row.by && (
                                                                        <span className="cl-history-by">
                                                                            · {row.by}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                {summaryLine && (
                                                                    <div className="cl-history-detail">
                                                                        {summaryLine}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        ) : null}
                                    </section>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* [제외] 전 쿼터 확인 모달 */}
            <CleaningQuotaConfirmModal
                isOpen={quotaModalState.open}
                onClose={() =>
                    setQuotaModalState({ open: false, pids: [], code: "" })
                }
                onConfirm={() =>
                    commitDecision({
                        pids: quotaModalState.pids,
                        decision: "exclude",
                        code: quotaModalState.code,
                    })
                }
                targetPids={quotaModalState.pids}
                people={people}
                quota={runData?.quota}
                selectedCode={quotaModalState.code}
                stateCodes={stateCodes}
                isSubmitting={isDeciding}
            />
        </div>
    );
};

export default CleaningPage;

