/* eslint-disable react-hooks/exhaustive-deps */
import React, {
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import { useSelector } from "react-redux";
import { modalContext } from "@/components/common/Modal.jsx";
import DataHeader from "@/services/dataStatus/components/DataHeader";
import {
    AlertCircle,
    AlertTriangle,
    ArrowRight,
    BarChart3,
    Check,
    CheckCircle2,
    ChevronDown,
    FileSpreadsheet,
    HelpCircle,
    Info,
    Loader2,
    RotateCcw,
    Trash2,
    Upload,
    X,
} from "lucide-react";
import {
    postDataCleaningApply,
    postDataCleaningClear,
    postDataCleaningRevert,
    postDataCleaningStatus,
    postDataCleaningValidate,
} from "./DataCleaningApi";
import "./DataCleaningPage.css";

const MAX_SAV_BYTES = 300 * 1024 * 1024; // 300MB
const INITIAL_CHANGES_LIMIT = 100;

function getActivePn() {
    return (
        sessionStorage.getItem("merge_pn") ||
        sessionStorage.getItem("projectnum") ||
        ""
    );
}

function formatShortTimestamp(raw) {
    if (!raw) return "";
    const str = String(raw).trim();
    if (!str.includes("T") && str.length <= 16) return str;
    const normalized = str.replace("T", " ");
    const match = normalized.match(/^\d{4}-(\d{2}-\d{2}\s+\d{2}:\d{2})/);
    if (match && match[1]) return match[1];
    return normalized.slice(0, 16);
}

function formatCodeDisplay(val) {
    if (val == null) return "";
    if (Array.isArray(val)) return val.join(", ");
    return String(val);
}

function formatPidPreview(pids) {
    if (!Array.isArray(pids) || pids.length === 0) return "";
    const head = pids.slice(0, 8).join(", ");
    const rest = pids.length - 8;
    return rest > 0 ? `${head} 외 ${rest}명` : head;
}

/**
 * 서버 검사 결과 message(여러 줄: 결론 — 안내 / 많이 바뀐 변수 / 변경 불가 PID 사유 / 반영 안 되는 칸)를
 * 좌측 1줄 핵심 제목(shortTitle)과 마우스오버 팝업용 상세 줄(leadNote + detailLines)로 분리
 */
function parseResultHeadline(rawText) {
    const raw = String(rawText || "").trim();
    if (!raw) {
        return { shortTitle: "검사 결과", leadNote: "", detailLines: [] };
    }
    const lines = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

    const firstLine = lines[0] || raw;
    const restLines = lines.slice(1);

    const dashMatch = firstLine.match(/^(.+?)\s*[—–]\s*(.+)$/);
    if (dashMatch) {
        return {
            shortTitle: dashMatch[1].trim(),
            leadNote: dashMatch[2].trim(),
            detailLines: restLines,
        };
    }

    return {
        shortTitle: firstLine,
        leadNote: "",
        detailLines: restLines,
    };
}

/**
 * 헤더 고정 + 본문(헤더 아래 영역)만 독립 스크롤되는 공통 그리드 래퍼
 */
const DcSplitTable = ({
    colWidths,
    headers,
    children,
    cardClassName = "",
    bodyClassName = "",
    tableClassName = "dc-data-table",
}) => (
    <div className={`dc-sgrid-card ${cardClassName}`}>
        <div className="dc-sgrid-head">
            <table className={tableClassName}>
                {colWidths && (
                    <colgroup>
                        {colWidths.map((w, idx) => (
                            <col
                                key={idx}
                                style={w ? { width: w } : undefined}
                            />
                        ))}
                    </colgroup>
                )}
                <thead>
                    <tr>
                        {headers.map((h, idx) => (
                            <th key={idx}>{h}</th>
                        ))}
                    </tr>
                </thead>
            </table>
        </div>
        <div className={`dc-sgrid-body ${bodyClassName}`}>
            <table className={tableClassName}>
                {colWidths && (
                    <colgroup>
                        {colWidths.map((w, idx) => (
                            <col
                                key={idx}
                                style={w ? { width: w } : undefined}
                            />
                        ))}
                    </colgroup>
                )}
                <tbody>{children}</tbody>
            </table>
        </div>
    </div>
);

/**
 * 검사 결과 도착 시 건수가 있는 요약 카드를 자동으로 기본 탭으로 선택
 */
function pickInitialResultTab(checkObj) {
    if (!checkObj) return "changes";
    if (
        checkObj.fileError &&
        Array.isArray(checkObj.rankGaps) &&
        checkObj.rankGaps.length > 0
    ) {
        return "rankGaps";
    }
    const cCells = Number(checkObj?.confirm?.cells ?? 0);
    const cPeople = Number(checkObj?.confirm?.people ?? 0);
    if (cCells > 0 || cPeople > 0) {
        return "confirm";
    }
    const chPeople = Math.max(
        0,
        Number(checkObj?.counts?.changedPeople ?? 0) - cPeople
    );
    const chItems = Array.isArray(checkObj?.changes?.items)
        ? checkObj.changes.items.length
        : 0;
    if (chPeople > 0 || chItems > 0) {
        return "changes";
    }
    const blk = Number(checkObj?.counts?.blockedPeople ?? 0);
    const lostCnt = Array.isArray(checkObj?.lost?.items)
        ? checkObj.lost.items.length
        : 0;
    const skipCnt = Array.isArray(checkObj?.skipped)
        ? checkObj.skipped.length
        : 0;
    if (blk > 0 || lostCnt > 0 || skipCnt > 0) {
        return "blocked";
    }
    return "changes";
}

const DataCleaningPage = () => {
    const modal = useContext(modalContext);
    const auth = useSelector((store) => store.auth);
    const userId =
        auth?.user?.userId || sessionStorage.getItem("userId") || "";

    const [currentPn, setCurrentPn] = useState(() => getActivePn());

    // ① 맨 위 상태 한 줄 (/datacleaning/status)
    const [statusLoading, setStatusLoading] = useState(false);
    const [statusError, setStatusError] = useState("");
    const [statusData, setStatusData] = useState(null);
    const statusAbortRef = useRef(null);

    // ② [SAV 올리기] · 검사 결과 (/datacleaning/validate)
    const fileInputRef = useRef(null);
    const validateAbortRef = useRef(null);
    const [isDragOver, setIsDragOver] = useState(false);
    const [validateState, setValidateState] = useState({
        loading: false,
        fileName: "",
        message: "",
        result: null,
        error: "",
    });

    // 검사 결과 보조 UI 상태 (변수 클릭 필터 + 하단 상세 표 탭 + 좁은 화면 자세히 펼침 토글)
    const [allowUnknownCodes, setAllowUnknownCodes] = useState(false);
    const [selectedVarFilter, setSelectedVarFilter] = useState("");
    const [detailTableTab, setDetailTableTab] = useState("changes"); // "changes" | "lost"
    const [visibleChangeCount, setVisibleChangeCount] = useState(
        INITIAL_CHANGES_LIMIT
    );
    const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

    // ③ [확정] 진행 상태
    const [isApplying, setIsApplying] = useState(false);

    // ④ PID [되돌리기] · [모두 지우기] 상태
    const [revertPidInput, setRevertPidInput] = useState("");
    const [isMutatingSaved, setIsMutatingSaved] = useState(false);

    // 우측 상단 「처음이세요?」 도움말 팝오버
    const [introOpen, setIntroOpen] = useState(false);
    const introRef = useRef(null);

    // 좌측 검사 결론 옆 「상세 요약」 마우스오버/클릭 말풍선 팝업 (Portal 기반이라 부모 overflow에 안 잘림)
    const [summaryHovered, setSummaryHovered] = useState(false);
    const [summaryPinned, setSummaryPinned] = useState(false);
    const [summaryPos, setSummaryPos] = useState(null);
    const summaryChipRef = useRef(null);
    const summaryPopoverRef = useRef(null);
    const summaryHoverTimerRef = useRef(null);
    const isSummaryPopoverOpen = summaryHovered || summaryPinned;

    const updateSummaryPopoverPos = useCallback(() => {
        const el = summaryChipRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const maxPopoverWidth = Math.min(460, window.innerWidth - 24);
        const left = Math.max(
            12,
            Math.min(rect.left, window.innerWidth - maxPopoverWidth - 12)
        );
        const arrowLeft = Math.max(
            18,
            Math.min(
                maxPopoverWidth - 24,
                rect.left + rect.width / 2 - left - 5
            )
        );
        setSummaryPos({
            top: rect.bottom + 9,
            left,
            arrowLeft,
            maxWidth: maxPopoverWidth,
        });
    }, []);

    useEffect(() => {
        if (!isSummaryPopoverOpen) return undefined;
        updateSummaryPopoverPos();
        const onReposition = () => updateSummaryPopoverPos();
        window.addEventListener("resize", onReposition);
        window.addEventListener("scroll", onReposition, true);
        return () => {
            window.removeEventListener("resize", onReposition);
            window.removeEventListener("scroll", onReposition, true);
        };
    }, [isSummaryPopoverOpen, updateSummaryPopoverPos]);

    useEffect(() => {
        if (!summaryPinned) return undefined;
        const handleOutsideSummary = (e) => {
            if (
                summaryChipRef.current?.contains(e.target) ||
                summaryPopoverRef.current?.contains(e.target)
            ) {
                return;
            }
            setSummaryPinned(false);
            setSummaryHovered(false);
        };
        const handleEscSummary = (e) => {
            if (e.key === "Escape") {
                setSummaryPinned(false);
                setSummaryHovered(false);
            }
        };
        document.addEventListener("mousedown", handleOutsideSummary);
        document.addEventListener("keydown", handleEscSummary);
        return () => {
            document.removeEventListener("mousedown", handleOutsideSummary);
            document.removeEventListener("keydown", handleEscSummary);
        };
    }, [summaryPinned]);

    // 도움말 바깥 클릭 닫기
    useEffect(() => {
        if (!introOpen) return undefined;
        const handleOutside = (e) => {
            if (introRef.current && !introRef.current.contains(e.target)) {
                setIntroOpen(false);
            }
        };
        document.addEventListener("mousedown", handleOutside);
        return () => document.removeEventListener("mousedown", handleOutside);
    }, [introOpen]);

    // 사이드바 설문(프로젝트) 변경 이벤트 구독
    useEffect(() => {
        const handleProjectSelected = () => {
            setCurrentPn(getActivePn());
        };
        window.addEventListener("pageSelected", handleProjectSelected);
        return () =>
            window.removeEventListener("pageSelected", handleProjectSelected);
    }, []);

    // 언마운트 시 진행 중인 요청 정리
    useEffect(() => {
        return () => {
            clearTimeout(summaryHoverTimerRef.current);
            statusAbortRef.current?.abort?.();
            validateAbortRef.current?.abort?.();
        };
    }, []);

    /**
     * ① POST /datacleaning/status 호출
     */
    const loadStatus = useCallback(async () => {
        if (!currentPn || !userId) {
            setStatusData(null);
            setStatusError("");
            return;
        }
        statusAbortRef.current?.abort?.();
        const ac = new AbortController();
        statusAbortRef.current = ac;

        setStatusLoading(true);
        setStatusError("");

        const res = await postDataCleaningStatus(
            { pn: currentPn, user: userId },
            ac.signal
        );
        if (res.canceled || ac.signal.aborted) return;

        setStatusLoading(false);
        if (!res.ok) {
            setStatusData(null);
            setStatusError(
                res.errorcontent ||
                res.message ||
                "데이터 클리닝 상태를 확인하지 못했습니다."
            );
            return;
        }
        setStatusData(res.resultjson || null);
        setStatusError("");
    }, [currentPn, userId]);

    // 설문 번호가 바뀔 때마다 검사 상태 초기화 후 status 재조회
    useEffect(() => {
        validateAbortRef.current?.abort?.();
        setValidateState({
            loading: false,
            fileName: "",
            message: "",
            result: null,
            error: "",
        });
        setAllowUnknownCodes(false);
        setSelectedVarFilter("");
        setDetailTableTab("changes");
        setVisibleChangeCount(INITIAL_CHANGES_LIMIT);
        setMobileDetailOpen(false);
        setSummaryHovered(false);
        setSummaryPinned(false);
        setRevertPidInput("");

        loadStatus();
    }, [currentPn, userId, loadStatus]);

    /**
     * 파일 선택 창 열기
     */
    const triggerFilePicker = () => {
        if (validateState.loading || isApplying || !currentPn || !userId) return;
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
            fileInputRef.current.click();
        }
    };

    /**
     * ② SAV 파일 업로드 및 검사 실행 (저장하지 않음)
     */
    const handleValidateFile = async (file) => {
        if (!file || !currentPn || !userId) return;

        const lowerName = String(file.name || "").toLowerCase();
        if (!lowerName.endsWith(".sav")) {
            modal?.showAlert(
                "파일 형식 확인",
                "SPSS 데이터 파일(.sav)만 올릴 수 있습니다."
            );
            return;
        }

        if (file.size > MAX_SAV_BYTES) {
            modal?.showAlert(
                "파일 크기 초과",
                "300MB 이하의 SAV 파일만 올릴 수 있습니다."
            );
            return;
        }

        validateAbortRef.current?.abort?.();
        const ac = new AbortController();
        validateAbortRef.current = ac;

        setAllowUnknownCodes(false);
        setSelectedVarFilter("");
        setDetailTableTab("changes");
        setVisibleChangeCount(INITIAL_CHANGES_LIMIT);
        setMobileDetailOpen(false);
        setSummaryHovered(false);
        setSummaryPinned(false);

        setValidateState({
            loading: true,
            fileName: file.name,
            message: "",
            result: null,
            error: "",
        });

        const res = await postDataCleaningValidate(
            { pn: currentPn, user: userId, file },
            ac.signal
        );

        if (res.canceled || ac.signal.aborted) return;

        if (!res.ok) {
            if (res.resultjson?.fileError) {
                setMobileDetailOpen(
                    Array.isArray(res.resultjson?.rankGaps) &&
                    res.resultjson.rankGaps.length > 0
                );
                setValidateState({
                    loading: false,
                    fileName: res.resultjson?.fileName || file.name,
                    message: res.message || "",
                    result: res.resultjson,
                    error: "",
                });
                return;
            }
            setValidateState({
                loading: false,
                fileName: file.name,
                message: "",
                result: null,
                error:
                    res.errorcontent ||
                    res.message ||
                    "SAV 파일 검사 중 오류가 발생했습니다.",
            });
            return;
        }

        const rj = res.resultjson || {};
        setMobileDetailOpen(
            (Array.isArray(rj?.rankGaps) && rj.rankGaps.length > 0) ||
            Number(rj?.lost?.people ?? 0) > 0
        );

        setValidateState({
            loading: false,
            fileName: rj?.fileName || file.name,
            message: res.message || rj?.message || "",
            result: rj,
            error: "",
        });
        if (statusError) {
            loadStatus();
        }
    };

    const handleCancelValidate = () => {
        validateAbortRef.current?.abort?.();
        validateAbortRef.current = null;
        setValidateState({
            loading: false,
            fileName: "",
            message: "",
            result: null,
            error: "",
        });
        setAllowUnknownCodes(false);
        setSelectedVarFilter("");
        setDetailTableTab("changes");
        setVisibleChangeCount(INITIAL_CHANGES_LIMIT);
        setMobileDetailOpen(false);
        setSummaryHovered(false);
        setSummaryPinned(false);
    };

    /**
     * ③ [확정] 실행 — POST /datacleaning/apply { pn, user, checkId, allowUnknownCodes }
     */
    const handleApplyChanges = async () => {
        const checkId = validateState.result?.checkId;
        if (!checkId || !currentPn || !userId || isApplying) return;

        const cCells = Number(validateState.result?.confirm?.cells ?? 0);
        if (cCells > 0 && !allowUnknownCodes) return;

        setIsApplying(true);
        try {
            const res = await postDataCleaningApply({
                pn: currentPn,
                user: userId,
                checkId,
                allowUnknownCodes: Boolean(allowUnknownCodes),
            });

            if (res.ok) {
                setValidateState({
                    loading: false,
                    fileName: "",
                    message: "",
                    result: null,
                    error: "",
                });
                setAllowUnknownCodes(false);
                setSelectedVarFilter("");
                setDetailTableTab("changes");
                setVisibleChangeCount(INITIAL_CHANGES_LIMIT);
                setMobileDetailOpen(false);
                setSummaryHovered(false);
                setSummaryPinned(false);

                modal?.showAlert("확정했습니다", res.message);
                loadStatus();
                return;
            }

            if (res.code === "904" && res.resultjson?.check) {
                const nextCheck = res.resultjson.check;
                const prevCheckId = validateState.result?.checkId;
                if (nextCheck.checkId !== prevCheckId) {
                    setAllowUnknownCodes(false);
                }
                setSelectedVarFilter("");
                setDetailTableTab("changes");
                setVisibleChangeCount(INITIAL_CHANGES_LIMIT);
                setMobileDetailOpen(
                    Number(nextCheck?.lost?.people ?? 0) > 0
                );

                setValidateState((prev) => ({
                    loading: false,
                    fileName: nextCheck.fileName || prev.fileName,
                    message:
                        nextCheck.message ||
                        res.message ||
                        prev.message,
                    result: nextCheck,
                    error: "",
                }));

                modal?.showErrorAlert(
                    "저장하지 않았습니다",
                    res.errorcontent || res.message
                );
                return;
            }

            modal?.showErrorAlert(
                "저장하지 않았습니다",
                res.errorcontent || res.message || "확정 처리에 실패했습니다."
            );
        } finally {
            setIsApplying(false);
        }
    };

    /**
     * ④-1 PID [되돌리기] (설문온 공통 모달 showAlert / showConfirm / showErrorAlert 사용)
     */
    const parsedRevertPids = useMemo(() => {
        const tokens = String(revertPidInput || "")
            .split(/[\s,]+/)
            .map((s) => s.trim())
            .filter(Boolean);
        return Array.from(new Set(tokens));
    }, [revertPidInput]);

    const executeConfirmRevert = async (pids) => {
        if (!pids?.length || !currentPn || !userId || isMutatingSaved) return;

        setIsMutatingSaved(true);
        try {
            const res = await postDataCleaningRevert({
                pn: currentPn,
                user: userId,
                pids,
            });

            if (!res.ok) {
                modal?.showErrorAlert(
                    "되돌리지 못했습니다",
                    res.errorcontent || res.message
                );
                return;
            }

            setRevertPidInput("");
            modal?.showAlert("되돌렸습니다", res.message);
            loadStatus();
        } finally {
            setIsMutatingSaved(false);
        }
    };

    const handleRequestRevert = () => {
        if (isMutatingSaved) return;
        if (parsedRevertPids.length === 0) {
            modal?.showAlert("알림", "되돌릴 PID 를 넣어 주세요.");
            return;
        }
        const targetPids = [...parsedRevertPids];
        modal?.showConfirm(
            "되돌리기 확인",
            `PID ${targetPids.length.toLocaleString()}명(${formatPidPreview(
                targetPids
            )})의 변경 내역을 모두 지우고 원본으로 되돌립니다.`,
            {
                btns: [
                    { title: "취소", click: () => { } },
                    {
                        title: "되돌리기",
                        click: () => executeConfirmRevert(targetPids),
                    },
                ],
            }
        );
    };

    /**
     * ④-2 [모두 지우기] (설문온 공통 모달 showConfirm / showAlert / showErrorAlert 사용)
     */
    const executeConfirmClear = async () => {
        if (!currentPn || !userId || isMutatingSaved) return;

        setIsMutatingSaved(true);
        try {
            const res = await postDataCleaningClear({
                pn: currentPn,
                user: userId,
            });

            if (!res.ok) {
                modal?.showErrorAlert(
                    "지우지 못했습니다",
                    res.errorcontent || res.message
                );
                return;
            }

            modal?.showAlert("모두 지웠습니다", res.message);
            loadStatus();
        } finally {
            setIsMutatingSaved(false);
        }
    };

    const handleRequestClear = () => {
        if (isMutatingSaved || !statusData?.exists) return;
        const respondentsCnt = Number(statusData?.respondents ?? 0);
        modal?.showConfirm(
            "모두 지우기 확인",
            `저장된 데이터 클리닝 ${respondentsCnt.toLocaleString()}명의 변경 내역을 모두 삭제합니다.\n원본 응답은 유지되며, 이후 다운로드는 원본으로 출력됩니다.`,
            {
                btns: [
                    { title: "취소", click: () => { } },
                    {
                        title: "지우기",
                        click: () => executeConfirmClear(),
                    },
                ],
            }
        );
    };

    // ─── 검사 결과 파생 데이터 계산 ───────────────────────────────
    const rj = validateState.result;
    const isFileRejected = Boolean(rj?.fileError);
    const uploadedFileName = rj?.fileName || validateState.fileName || "";

    const parsedHeadline = useMemo(() => {
        const rawMsg = isFileRejected
            ? rj?.fileError || validateState.message || ""
            : validateState.message || rj?.message || "";
        return parseResultHeadline(rawMsg);
    }, [isFileRejected, rj?.fileError, rj?.message, validateState.message]);

    const hasHeadlinePopover =
        Boolean(parsedHeadline.leadNote) ||
        parsedHeadline.detailLines.length > 0;

    const fileLabelMeta = useMemo(() => {
        if (!rj && !uploadedFileName) return "";
        const parts = [];
        if (uploadedFileName) {
            parts.push(String(uploadedFileName));
        }
        const lbl = rj?.label;
        if (lbl && typeof lbl === "object") {
            if (
                lbl.pn &&
                !String(uploadedFileName || "")
                    .toLowerCase()
                    .startsWith(`${String(lbl.pn).toLowerCase()}_`)
            ) {
                parts.push(String(lbl.pn));
            }
            if (typeof lbl.aiOn === "boolean") {
                parts.push(lbl.aiOn ? "AI 오픈 적용" : "AI 오픈 미적용");
            }
            if (typeof lbl.dcOn === "boolean") {
                parts.push(
                    lbl.dcOn ? "데이터 클리닝 적용" : "데이터 클리닝 미적용"
                );
            }
            if (lbl.at) {
                parts.push(`다운로드 ${formatShortTimestamp(lbl.at)}`);
            }
        }
        return parts.join(" · ");
    }, [rj, uploadedFileName]);

    const changedPeople = Number(rj?.counts?.changedPeople ?? 0);
    const changedCells = Number(rj?.counts?.changedCells ?? 0);
    const unchangedPeople = Number(rj?.counts?.unchanged ?? 0);
    const blockedPeople = Number(rj?.counts?.blockedPeople ?? 0);

    const confirmPeople = Number(rj?.confirm?.people ?? 0);
    const confirmCells = Number(rj?.confirm?.cells ?? 0);
    const confirmItems = Array.isArray(rj?.confirm?.items)
        ? rj.confirm.items
        : [];

    // 변경 가능 = changedPeople - confirm.people
    const changeablePeople = Math.max(0, changedPeople - confirmPeople);

    const lostPeople = Number(rj?.lost?.people ?? 0);
    const lostCells = Number(rj?.lost?.cells ?? 0);
    const lostItems = Array.isArray(rj?.lost?.items) ? rj.lost.items : [];

    const topVariables = Array.isArray(rj?.topVariables)
        ? rj.topVariables
        : [];
    const maxTopVarPeople = useMemo(() => {
        if (topVariables.length === 0) return 1;
        return Math.max(
            1,
            ...topVariables.map((v) => Number(v?.people ?? 0))
        );
    }, [topVariables]);

    const skippedItems = Array.isArray(rj?.skipped) ? rj.skipped : [];
    const rankGapItems = Array.isArray(rj?.rankGaps) ? rj.rankGaps : [];
    const ignoredColumns = Array.isArray(rj?.ignoredColumns)
        ? rj.ignoredColumns
        : [];

    const unifiedBlockedRows = useMemo(() => {
        const rows = [];
        lostItems.forEach((lt, idx) => {
            rows.push({
                key: `lost-${lt.pid}-${lt.variable}-${idx}`,
                kind: "lost",
                kindLabel: "미반영 항목",
                pid: lt.pid,
                variable: lt.variable || "-",
                reason: lt.reason || "",
            });
        });
        skippedItems.forEach((sk, idx) => {
            rows.push({
                key: `skip-${sk.pid}-${idx}`,
                kind: "skipped",
                kindLabel: "제외 응답자",
                pid: sk.pid,
                variable: "",
                reason: sk.reason || "",
            });
        });
        return rows;
    }, [lostItems, skippedItems]);

    const rawChangeItems = Array.isArray(rj?.changes?.items)
        ? rj.changes.items
        : [];
    const totalChangeCount = Number(
        rj?.changes?.total ?? rawChangeItems.length
    );

    const filteredChanges = useMemo(() => {
        if (!selectedVarFilter) return rawChangeItems;
        return rawChangeItems.filter(
            (it) => String(it?.variable || "") === selectedVarFilter
        );
    }, [rawChangeItems, selectedVarFilter]);

    const visibleChanges = useMemo(
        () => filteredChanges.slice(0, visibleChangeCount),
        [filteredChanges, visibleChangeCount]
    );

    const hasAnyDetailContent =
        topVariables.length > 0 ||
        skippedItems.length > 0 ||
        rawChangeItems.length > 0 ||
        lostItems.length > 0 ||
        ignoredColumns.length > 0 ||
        rankGapItems.length > 0;

    const showWorkspaceView =
        Boolean(rj) &&
        hasAnyDetailContent &&
        (!isFileRejected || rankGapItems.length > 0);

    const isNoChangeResult =
        Boolean(rj) &&
        !isFileRejected &&
        !rj.checkId &&
        !hasAnyDetailContent;

    const canConfirmApply =
        Boolean(rj?.checkId) &&
        !isFileRejected &&
        !isApplying &&
        (confirmCells === 0 || allowUnknownCodes);

    const isInitialUploadView =
        !currentPn ||
        (!validateState.loading && !validateState.error && !rj);

    return (
        <div className="dc-page">
            {/* 상단 헤더: 제목 「데이터 클리닝」 + 검사/결과 화면일 때만 우측 [SAV 올리기] 노출 */}
            <DataHeader title="데이터 클리닝">
                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".sav"
                    style={{ display: "none" }}
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleValidateFile(file);
                    }}
                />
                {!isInitialUploadView && (
                    <button
                        type="button"
                        className="dc-btn dc-btn-primary dc-header-btn"
                        onClick={triggerFilePicker}
                        disabled={
                            !currentPn ||
                            !userId ||
                            validateState.loading ||
                            isApplying
                        }
                    >
                        {validateState.loading ? (
                            <>
                                <Loader2 size={14} className="dc-spin" />
                                <span>검사 중...</span>
                            </>
                        ) : (
                            <>
                                <Upload size={14} />
                                <span>SAV 올리기</span>
                            </>
                        )}
                    </button>
                )}
            </DataHeader>

            <div className="dc-page-scroll">
                <div className="dc-shell-card">
                    {/* 카드 상단 탭 바 + 우측 「처음이세요?」 */}
                    <div className="dc-tabs-bar">
                        <div className="dc-tabs-left" role="tablist">
                            <button
                                type="button"
                                role="tab"
                                aria-selected="true"
                                className="dc-main-tab is-active"
                            >
                                고친 SAV 올리기
                            </button>
                        </div>

                        <div className="dc-tabs-right">
                            {currentPn &&
                                !statusError &&
                                statusData?.exists &&
                                statusData?.message && (
                                    <div
                                        className="dc-tabbar-status"
                                        title={statusData.message}
                                    >
                                        <CheckCircle2
                                            size={13.5}
                                            className="dc-tabbar-status-icon"
                                        />
                                        <span>{statusData.message}</span>
                                    </div>
                                )}

                            <div className="dc-intro-wrap" ref={introRef}>
                                <button
                                    type="button"
                                    className={`dc-intro-trigger ${introOpen ? "is-open" : ""
                                        }`}
                                    onClick={() => setIntroOpen((v) => !v)}
                                >
                                    <HelpCircle size={14} />
                                    <span>처음이세요?</span>
                                </button>

                                {introOpen && (
                                    <div className="dc-intro-popover">
                                        <div className="dc-intro-head">
                                            <div className="dc-intro-title">
                                                데이터 클리닝 빠른 가이드
                                            </div>
                                            <div className="dc-intro-sub">
                                                새 프로젝트를 만들지 않고, 같은 설문에 SPSS로 수정한 값을 덮어 관리합니다(원본 응답은 유지).
                                            </div>
                                        </div>
                                        <ol className="dc-intro-steps">
                                            <li className="dc-intro-step-item">
                                                <span className="dc-intro-num">1</span>
                                                <div className="dc-intro-body">
                                                    <strong>설문온 SAV 수정</strong>
                                                    <span>
                                                        설문온에서 내려받은 <b>.sav</b> 파일을 SPSS에서 수정해 저장합니다.
                                                    </span>
                                                </div>
                                            </li>
                                            <li className="dc-intro-step-item">
                                                <span className="dc-intro-num">2</span>
                                                <div className="dc-intro-body">
                                                    <strong>SAV 업로드 &amp; 미리 검사</strong>
                                                    <span>
                                                        <kbd>SAV 파일 선택</kbd>으로 파일을 올리면 저장하기 전에 변경된 응답자·문항과 반영 제외 사유를 먼저 점검합니다.
                                                    </span>
                                                </div>
                                            </li>
                                            <li className="dc-intro-step-item">
                                                <span className="dc-intro-num">3</span>
                                                <div className="dc-intro-body">
                                                    <strong>확인 후 확정</strong>
                                                    <span>
                                                        미등록 보기 코드가 있다면 체크박스를 선택한 뒤 <kbd>확정</kbd>을 눌러야 실제 적용됩니다.
                                                    </span>
                                                </div>
                                            </li>
                                            <li className="dc-intro-step-item">
                                                <span className="dc-intro-num">4</span>
                                                <div className="dc-intro-body">
                                                    <strong>다운로드 &amp; 되돌리기</strong>
                                                    <span>
                                                        다운로드 창에서 <b>데이터 클리닝</b> 스위치를 켜면 변경된 값으로 내려받으며, 언제든 PID 단위 <kbd>되돌리기</kbd>나 <kbd>모두 지우기</kbd>로 복구할 수 있습니다.
                                                    </span>
                                                </div>
                                            </li>
                                        </ol>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 본문 컨텐츠 */}
                    {!currentPn ? (
                        <div className="dc-empty-project">
                            좌측 상단에서 설문(프로젝트)을 먼저 선택해 주세요.
                        </div>
                    ) : (
                        <div className="dc-body">
                            {/* ① 상태 조회 오류 시에만 상단 재시도 배너 노출 (정상 저장 상태 한 줄은 상단 탭 바 우측에 표시) */}
                            {statusError && (
                                <div className="dc-status-bar is-error">
                                    <div className="dc-status-left">
                                        <AlertCircle
                                            size={15}
                                            className="dc-status-err-icon"
                                        />
                                        <span className="dc-status-msg is-err">
                                            {statusError}
                                        </span>
                                        <button
                                            type="button"
                                            className="dc-status-retry-btn"
                                            onClick={loadStatus}
                                            disabled={statusLoading}
                                        >
                                            <RotateCcw
                                                size={12}
                                                className={
                                                    statusLoading
                                                        ? "dc-spin"
                                                        : ""
                                                }
                                            />
                                            <span>다시 확인</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* ② 중앙 검사 / 결과 영역 */}
                            {validateState.loading ? (
                                <div className="dc-hero-stage">
                                    <div className="dc-hero-center">
                                        <div className="dc-validating-icon">
                                            <Loader2
                                                size={22}
                                                className="dc-spin"
                                            />
                                        </div>
                                        <div className="dc-hero-title">
                                            SAV 파일 검사 중…
                                        </div>
                                        <div className="dc-hero-sub">
                                            이 단계에서는 반영되지 않으며, 결과 확인 후 [확정]을 눌러야 저장됩니다.
                                        </div>
                                        <div className="dc-progress-track">
                                            <div className="dc-progress-indeterminate" />
                                        </div>
                                        <button
                                            type="button"
                                            className="dc-btn dc-btn-outline dc-hero-btn-gap"
                                            onClick={handleCancelValidate}
                                        >
                                            취소
                                        </button>
                                    </div>
                                </div>
                            ) : validateState.error ||
                                (rj && isFileRejected && !showWorkspaceView) ? (
                                <div className="dc-hero-stage">
                                    <div className="dc-hero-center">
                                        <div
                                            className="dc-hero-icon is-rejected"
                                            aria-hidden="true"
                                        >
                                            <AlertCircle size={20} />
                                        </div>
                                        <h3 className="dc-hero-title is-rejected">
                                            {validateState.error ||
                                                rj?.fileError}
                                        </h3>
                                        {fileLabelMeta && (
                                            <div className="dc-file-meta-row is-centered">
                                                <span className="dc-file-meta-text">
                                                    {fileLabelMeta}
                                                </span>
                                            </div>
                                        )}
                                        <div className="dc-action-row is-centered dc-hero-btn-gap">
                                            <button
                                                type="button"
                                                className="dc-btn dc-btn-primary"
                                                onClick={triggerFilePicker}
                                            >
                                                <Upload size={14} />
                                                <span>다른 SAV 올리기</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="dc-btn dc-btn-outline"
                                                onClick={handleCancelValidate}
                                            >
                                                취소
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ) : rj && isNoChangeResult ? (
                                <div className="dc-hero-stage">
                                    <div className="dc-hero-center">
                                        <div
                                            className="dc-hero-icon is-ok"
                                            aria-hidden="true"
                                        >
                                            <CheckCircle2 size={20} />
                                        </div>
                                        <h3 className="dc-hero-title">
                                            {validateState.message ||
                                                rj.message ||
                                                "바뀐 값이 없습니다 — 올린 SAV 가 지금 값과 같습니다."}
                                        </h3>
                                        {fileLabelMeta && (
                                            <div className="dc-file-meta-row is-centered">
                                                <span className="dc-file-meta-text">
                                                    {fileLabelMeta}
                                                </span>
                                            </div>
                                        )}
                                        <div className="dc-metrics-grid dc-hero-metrics">
                                            <div className="dc-metric-box is-neutral">
                                                <span className="dc-metric-label">
                                                    변경 가능
                                                </span>
                                                <strong className="dc-metric-num">
                                                    {changeablePeople.toLocaleString()}
                                                </strong>
                                                <span className="dc-metric-sub">
                                                    {changedCells.toLocaleString()}
                                                    건 · 변경 없음{" "}
                                                    {unchangedPeople.toLocaleString()}
                                                    명
                                                </span>
                                            </div>
                                            <div className="dc-metric-box is-neutral">
                                                <span className="dc-metric-label">
                                                    확인
                                                </span>
                                                <strong className="dc-metric-num">
                                                    {confirmPeople.toLocaleString()}
                                                </strong>
                                                <span className="dc-metric-sub">
                                                    없음
                                                </span>
                                            </div>
                                            <div className="dc-metric-box is-neutral">
                                                <span className="dc-metric-label">
                                                    변경 불가
                                                </span>
                                                <strong className="dc-metric-num">
                                                    {blockedPeople.toLocaleString()}
                                                </strong>
                                                <span className="dc-metric-sub">
                                                    없음
                                                </span>
                                            </div>
                                        </div>
                                        <div className="dc-action-row is-centered dc-hero-btn-gap">
                                            <button
                                                type="button"
                                                className="dc-btn dc-btn-primary"
                                                onClick={triggerFilePicker}
                                            >
                                                <Upload size={14} />
                                                <span>다른 SAV 올리기</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="dc-btn dc-btn-outline"
                                                onClick={handleCancelValidate}
                                            >
                                                취소
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ) : rj ? (
                                /* 원래 목업 배치(좌측 결론·숫자셋·노란 확인상자·확정·취소 | 우측 변수분포·제외응답자 2단 + 변경내역·미반영 표) + 클리닝 디자인 디테일 */
                                <div
                                    className={`dc-split-result ${!isFileRejected &&
                                        rawChangeItems.length > 0 &&
                                        lostItems.length > 2
                                        ? "has-dual-tables"
                                        : ""
                                        }`}
                                >
                                    {/* ── 왼쪽 단: 결론 · 숫자 3개 · 주의/확인 상자 · [확정] [취소] (스크롤해도 상단 고정) ── */}
                                    <div className="dc-split-left">
                                        <div className="dc-split-head-block">
                                            <div className="dc-split-title-row">
                                                <h3
                                                    className={`dc-split-headline ${isFileRejected
                                                        ? "is-rejected"
                                                        : ""
                                                        }`}
                                                >
                                                    {parsedHeadline.shortTitle}
                                                </h3>

                                                {hasHeadlinePopover && (
                                                    <button
                                                        ref={summaryChipRef}
                                                        type="button"
                                                        className={`dc-summary-info-chip ${isSummaryPopoverOpen
                                                            ? "is-open"
                                                            : ""
                                                            }`}
                                                        onMouseEnter={() => {
                                                            clearTimeout(
                                                                summaryHoverTimerRef.current
                                                            );
                                                            updateSummaryPopoverPos();
                                                            setSummaryHovered(
                                                                true
                                                            );
                                                        }}
                                                        onMouseLeave={() => {
                                                            clearTimeout(
                                                                summaryHoverTimerRef.current
                                                            );
                                                            summaryHoverTimerRef.current =
                                                                setTimeout(
                                                                    () => {
                                                                        setSummaryHovered(
                                                                            false
                                                                        );
                                                                    },
                                                                    150
                                                                );
                                                        }}
                                                        onClick={() => {
                                                            clearTimeout(
                                                                summaryHoverTimerRef.current
                                                            );
                                                            updateSummaryPopoverPos();
                                                            setSummaryPinned(
                                                                (prev) => {
                                                                    const next =
                                                                        !prev;
                                                                    if (!next) {
                                                                        setSummaryHovered(
                                                                            false
                                                                        );
                                                                    }
                                                                    return next;
                                                                }
                                                            );
                                                        }}
                                                    >
                                                        <Info size={13} />
                                                        <span>상세 요약</span>
                                                        <ChevronDown
                                                            size={12.5}
                                                            className={`dc-summary-chip-chev ${isSummaryPopoverOpen
                                                                ? "is-rot"
                                                                : ""
                                                                }`}
                                                        />
                                                    </button>
                                                )}
                                            </div>

                                            {isSummaryPopoverOpen &&
                                                hasHeadlinePopover &&
                                                summaryPos &&
                                                typeof document !==
                                                    "undefined" &&
                                                createPortal(
                                                    <div
                                                        ref={summaryPopoverRef}
                                                        className="dc-summary-popover"
                                                        role="tooltip"
                                                        style={{
                                                            top: `${summaryPos.top}px`,
                                                            left: `${summaryPos.left}px`,
                                                            maxWidth: `${summaryPos.maxWidth}px`,
                                                            "--dc-pop-arrow-left": `${summaryPos.arrowLeft}px`,
                                                        }}
                                                        onMouseEnter={() => {
                                                            clearTimeout(
                                                                summaryHoverTimerRef.current
                                                            );
                                                            setSummaryHovered(
                                                                true
                                                            );
                                                        }}
                                                        onMouseLeave={() => {
                                                            clearTimeout(
                                                                summaryHoverTimerRef.current
                                                            );
                                                            summaryHoverTimerRef.current =
                                                                setTimeout(
                                                                    () => {
                                                                        setSummaryHovered(
                                                                            false
                                                                        );
                                                                    },
                                                                    150
                                                                );
                                                        }}
                                                    >
                                                        {parsedHeadline.leadNote && (
                                                            <div className="dc-summary-pop-lead">
                                                                {
                                                                    parsedHeadline.leadNote
                                                                }
                                                            </div>
                                                        )}

                                                        {parsedHeadline
                                                            .detailLines
                                                            .length > 0 && (
                                                            <div className="dc-summary-pop-list">
                                                                {parsedHeadline.detailLines.map(
                                                                    (
                                                                        line,
                                                                        idx
                                                                    ) => {
                                                                        if (
                                                                            line.startsWith(
                                                                                "·"
                                                                            )
                                                                        ) {
                                                                            const cleanBullet =
                                                                                line
                                                                                    .replace(
                                                                                        /^·\s*/,
                                                                                        ""
                                                                                    )
                                                                                    .trim();
                                                                            const lastDashIdx =
                                                                                cleanBullet.lastIndexOf(
                                                                                    " — "
                                                                                );
                                                                            return (
                                                                                <div
                                                                                    key={
                                                                                        idx
                                                                                    }
                                                                                    className="dc-summary-pop-bullet"
                                                                                >
                                                                                    {lastDashIdx >
                                                                                    0 ? (
                                                                                        <>
                                                                                            <span className="dc-pop-bullet-who">
                                                                                                {cleanBullet.slice(
                                                                                                    0,
                                                                                                    lastDashIdx
                                                                                                )}
                                                                                            </span>
                                                                                            <span className="dc-pop-bullet-why">
                                                                                                {" — "}
                                                                                                {cleanBullet.slice(
                                                                                                    lastDashIdx +
                                                                                                        3
                                                                                                )}
                                                                                            </span>
                                                                                        </>
                                                                                    ) : (
                                                                                        <span className="dc-pop-bullet-who">
                                                                                            {
                                                                                                cleanBullet
                                                                                            }
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                            );
                                                                        }

                                                                        const colonMatch =
                                                                            line.match(
                                                                                /^([^:：]+[:：])\s*(.+)$/
                                                                            );
                                                                        if (
                                                                            colonMatch
                                                                        ) {
                                                                            return (
                                                                                <div
                                                                                    key={
                                                                                        idx
                                                                                    }
                                                                                    className="dc-summary-pop-sec"
                                                                                >
                                                                                    <strong className="dc-pop-key">
                                                                                        {
                                                                                            colonMatch[1]
                                                                                        }
                                                                                    </strong>{" "}
                                                                                    <span className="dc-pop-rest">
                                                                                        {
                                                                                            colonMatch[2]
                                                                                        }
                                                                                    </span>
                                                                                </div>
                                                                            );
                                                                        }

                                                                        const dashSecMatch =
                                                                            line.match(
                                                                                /^(.+?)\s*([—–]\s*.+)$/
                                                                            );
                                                                        if (
                                                                            dashSecMatch
                                                                        ) {
                                                                            return (
                                                                                <div
                                                                                    key={
                                                                                        idx
                                                                                    }
                                                                                    className="dc-summary-pop-sec"
                                                                                >
                                                                                    <strong className="dc-pop-key">
                                                                                        {
                                                                                            dashSecMatch[1]
                                                                                        }
                                                                                    </strong>{" "}
                                                                                    <span className="dc-pop-sub">
                                                                                        {
                                                                                            dashSecMatch[2]
                                                                                        }
                                                                                    </span>
                                                                                </div>
                                                                            );
                                                                        }

                                                                        return (
                                                                            <div
                                                                                key={
                                                                                    idx
                                                                                }
                                                                                className="dc-summary-pop-sec"
                                                                            >
                                                                                <strong className="dc-pop-key">
                                                                                    {
                                                                                        line
                                                                                    }
                                                                                </strong>
                                                                            </div>
                                                                        );
                                                                    }
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>,
                                                    document.body
                                                )}

                                            {fileLabelMeta && (
                                                <div className="dc-headline-meta">
                                                    <span className="dc-file-meta-text">
                                                        {fileLabelMeta}
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        {/* 숫자 셋: 변경 가능 · 확인 · 변경 불가 (클리닝 동일: 흰 배경 + 무채색 테두리 + 숫자에만 포인트 컬러) */}
                                        {!isFileRejected && (
                                            <div className="dc-metrics-grid">
                                                <div className="dc-metric-box">
                                                    <span className="dc-metric-label">
                                                        변경 가능
                                                    </span>
                                                    <strong
                                                        className={`dc-metric-num ${changeablePeople > 0
                                                            ? "is-green"
                                                            : "is-muted"
                                                            }`}
                                                    >
                                                        {changeablePeople.toLocaleString()}
                                                    </strong>
                                                    <span
                                                        className="dc-metric-sub"
                                                        title={`${changedCells.toLocaleString()}건 · 그대로 ${unchangedPeople.toLocaleString()}명`}
                                                    >
                                                        {changedCells.toLocaleString()}
                                                        건 · 그대로{" "}
                                                        {unchangedPeople.toLocaleString()}
                                                        명
                                                    </span>
                                                </div>

                                                <div className="dc-metric-box">
                                                    <span className="dc-metric-label">
                                                        확인
                                                    </span>
                                                    <strong
                                                        className={`dc-metric-num ${confirmPeople > 0 ||
                                                            confirmCells > 0
                                                            ? "is-amber"
                                                            : "is-muted"
                                                            }`}
                                                    >
                                                        {confirmPeople.toLocaleString()}
                                                    </strong>
                                                    <span className="dc-metric-sub">
                                                        {confirmCells > 0
                                                            ? `미등록 코드 ${confirmCells.toLocaleString()}건`
                                                            : "없음"}
                                                    </span>
                                                </div>

                                                <div className="dc-metric-box">
                                                    <span className="dc-metric-label">
                                                        변경 불가
                                                    </span>
                                                    <strong
                                                        className={`dc-metric-num ${blockedPeople > 0
                                                            ? "is-rose"
                                                            : "is-muted"
                                                            }`}
                                                    >
                                                        {blockedPeople.toLocaleString()}
                                                    </strong>
                                                    <span className="dc-metric-sub">
                                                        {blockedPeople > 0
                                                            ? "우측 내역 확인"
                                                            : "없음"}
                                                    </span>
                                                </div>
                                            </div>
                                        )}

                                        {/* 반영 안 된 값(lost.people > 0) 빨간 한 줄 상시 노출 */}
                                        {!isFileRejected && lostPeople > 0 && (
                                            <div className="dc-lost-alert-line">
                                                <div className="dc-lost-alert-txt">
                                                    <AlertTriangle
                                                        size={14}
                                                        className="dc-lost-alert-icon"
                                                    />
                                                    <span>
                                                        반영되지 않은 수정값:{" "}
                                                        {lostPeople.toLocaleString()}
                                                        명 ·{" "}
                                                        {lostCells.toLocaleString()}
                                                        건
                                                    </span>
                                                </div>
                                                {lostItems.length > 0 && (
                                                    <button
                                                        type="button"
                                                        className="dc-lost-jump-pill"
                                                        onClick={() => {
                                                            setDetailTableTab(
                                                                "lost"
                                                            );
                                                            setMobileDetailOpen(
                                                                true
                                                            );
                                                        }}
                                                    >
                                                        <span>내역 보기</span>
                                                    </button>
                                                )}
                                            </div>
                                        )}

                                        {/* 보기에 없는 코드(confirm.cells > 0) 노란 「확인」 상자 + 동의 체크박스 (접지 않음) */}
                                        {!isFileRejected &&
                                            confirmCells > 0 && (
                                                <div className="dc-confirm-box">
                                                    <div className="dc-confirm-title">
                                                        보기에 없는 코드{" "}
                                                        {confirmCells.toLocaleString()}
                                                        건 — 확인 후 아래에 체크해 주세요
                                                    </div>

                                                    <DcSplitTable
                                                        cardClassName="dc-confirm-sgrid"
                                                        bodyClassName="dc-confirm-sgrid-body"
                                                        tableClassName="dc-confirm-mini-table"
                                                        colWidths={[
                                                            "74px",
                                                            "122px",
                                                            "48px",
                                                            "46px",
                                                            null,
                                                        ]}
                                                        headers={[
                                                            "PID",
                                                            "변수",
                                                            "변경",
                                                            "미등록",
                                                            "보기",
                                                        ]}
                                                    >
                                                        {confirmItems.map(
                                                            (item, idx) => (
                                                                <tr
                                                                    key={`${item.pid}-${item.variable}-${idx}`}
                                                                >
                                                                    <td
                                                                        className="is-mono"
                                                                        title={String(
                                                                            item.pid ??
                                                                            ""
                                                                        )}
                                                                    >
                                                                        {
                                                                            item.pid
                                                                        }
                                                                    </td>
                                                                    <td>
                                                                        <div
                                                                            className="dc-confirm-var-cell"
                                                                            title={
                                                                                item.label
                                                                                    ? `${item.variable} · ${item.label}`
                                                                                    : item.variable
                                                                            }
                                                                        >
                                                                            <strong>
                                                                                {
                                                                                    item.variable
                                                                                }
                                                                            </strong>
                                                                            {item.label && (
                                                                                <span>
                                                                                    {
                                                                                        item.label
                                                                                    }
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                    <td
                                                                        className="is-mono"
                                                                        title={formatCodeDisplay(
                                                                            item.after
                                                                        )}
                                                                    >
                                                                        {formatCodeDisplay(
                                                                            item.after
                                                                        )}
                                                                    </td>
                                                                    <td
                                                                        className="is-unknown-code"
                                                                        title={formatCodeDisplay(
                                                                            item.codes
                                                                        )}
                                                                    >
                                                                        {formatCodeDisplay(
                                                                            item.codes
                                                                        )}
                                                                    </td>
                                                                    <td
                                                                        className="is-known-codes"
                                                                        title={formatCodeDisplay(
                                                                            item.known
                                                                        )}
                                                                    >
                                                                        {formatCodeDisplay(
                                                                            item.known
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            )
                                                        )}
                                                    </DcSplitTable>

                                                    <div
                                                        className="dc-confirm-check-row"
                                                        onClick={() =>
                                                            setAllowUnknownCodes(
                                                                (v) => !v
                                                            )
                                                        }
                                                    >
                                                        <button
                                                            type="button"
                                                            role="checkbox"
                                                            aria-checked={
                                                                allowUnknownCodes
                                                            }
                                                            className={`dc-checkbox ${allowUnknownCodes
                                                                ? "is-checked"
                                                                : ""
                                                                }`}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setAllowUnknownCodes(
                                                                    (v) => !v
                                                                );
                                                            }}
                                                        >
                                                            {allowUnknownCodes && (
                                                                <Check
                                                                    size={11}
                                                                    strokeWidth={
                                                                        3
                                                                    }
                                                                />
                                                            )}
                                                        </button>
                                                        <span className="dc-confirm-check-label">
                                                            보기에 없는 코드도 그대로 넣기
                                                        </span>
                                                    </div>
                                                </div>
                                            )}

                                        {/* 좁은 화면(< 1240px) 전용 [자세히] 펼침 토글 */}
                                        {hasAnyDetailContent && (
                                            <button
                                                type="button"
                                                className="dc-mobile-detail-btn dc-only-narrow"
                                                onClick={() =>
                                                    setMobileDetailOpen(
                                                        (v) => !v
                                                    )
                                                }
                                            >
                                                <span>
                                                    {mobileDetailOpen
                                                        ? "상세 내역 접기"
                                                        : "상세 내역 펼치기"}
                                                </span>
                                                <ChevronDown
                                                    size={14}
                                                    className={`dc-pill-chevron ${mobileDetailOpen
                                                        ? "is-rot"
                                                        : ""
                                                        }`}
                                                />
                                            </button>
                                        )}

                                        {/* [확정] · [취소] 버튼 줄 */}
                                        <div className="dc-action-row">
                                            {!isFileRejected &&
                                                Boolean(rj.checkId) ? (
                                                <button
                                                    type="button"
                                                    className="dc-btn dc-btn-primary"
                                                    disabled={!canConfirmApply}
                                                    title={
                                                        confirmCells > 0 &&
                                                            !allowUnknownCodes
                                                            ? "위 '보기에 없는 코드도 그대로 넣기'에 체크해야 확정할 수 있습니다."
                                                            : undefined
                                                    }
                                                    onClick={handleApplyChanges}
                                                >
                                                    {isApplying ? (
                                                        <>
                                                            <Loader2
                                                                size={14}
                                                                className="dc-spin"
                                                            />
                                                            <span>
                                                                확정 중...
                                                            </span>
                                                        </>
                                                    ) : (
                                                        <span>확정</span>
                                                    )}
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className="dc-btn dc-btn-primary"
                                                    onClick={triggerFilePicker}
                                                >
                                                    <Upload size={14} />
                                                    <span>다른 SAV 올리기</span>
                                                </button>
                                            )}

                                            <button
                                                type="button"
                                                className="dc-btn dc-btn-outline"
                                                disabled={isApplying}
                                                onClick={handleCancelValidate}
                                            >
                                                취소
                                            </button>

                                            {!isFileRejected &&
                                                Boolean(rj.checkId) && (
                                                    <span className="dc-apply-side-note">
                                                        확정 시 변경 내역이 반영되며,
                                                        <br />
                                                        H-SRT는 [SRT 이관] 재실행 시 적용됩니다.
                                                    </span>
                                                )}
                                        </div>
                                    </div>

                                    {/* ── 오른쪽 단: 자세히 (상단 2단[변수 분포 | 제외 응답자] + 변경 내역 표 + 미반영 표) ── */}
                                    <div
                                        className={`dc-split-right ${mobileDetailOpen ? "is-open" : ""
                                            }`}
                                    >
                                        {/* (A) 순위 응답 누락 응답자 (파일 거절 + rankGaps) */}
                                        {isFileRejected &&
                                            rankGapItems.length > 0 && (
                                                <div className="dc-right-section is-flex-single">
                                                    <div className="dc-sec-head">
                                                        <div className="dc-detail-title-group">
                                                            <h4 className="dc-sec-title">
                                                                순위 응답 누락 응답자
                                                            </h4>
                                                            <span className="dc-detail-pill">
                                                                {rankGapItems.length.toLocaleString()}
                                                                건
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <DcSplitTable
                                                        cardClassName="is-flex-card"
                                                        colWidths={[
                                                            "140px",
                                                            "180px",
                                                            null,
                                                        ]}
                                                        headers={[
                                                            "PID",
                                                            "문항",
                                                            "사유",
                                                        ]}
                                                    >
                                                        {rankGapItems.map(
                                                            (rg, idx) => (
                                                                <tr
                                                                    key={`${rg.pid}-${rg.variable}-${idx}`}
                                                                >
                                                                    <td className="is-mono">
                                                                        {rg.pid}
                                                                    </td>
                                                                    <td>
                                                                        <strong>
                                                                            {
                                                                                rg.variable
                                                                            }
                                                                        </strong>
                                                                    </td>
                                                                    <td>
                                                                        {rg.reason ||
                                                                            "순위 중간이 비었습니다"}
                                                                    </td>
                                                                </tr>
                                                            )
                                                        )}
                                                    </DcSplitTable>
                                                </div>
                                            )}

                                        {/* (B) 상단 2단: 변경이 많은 변수 (좌) | 제외된 응답자 (우) */}
                                        {!isFileRejected &&
                                            (topVariables.length > 0 ||
                                                skippedItems.length > 0) && (
                                                <div
                                                    className={`dc-right-top-grid ${topVariables.length >
                                                        0 &&
                                                        skippedItems.length > 0
                                                        ? "has-both"
                                                        : ""
                                                        } ${rawChangeItems.length >
                                                            0 &&
                                                            lostItems.length > 0
                                                            ? "is-compact-top"
                                                            : ""
                                                        }`}
                                                >
                                                    {topVariables.length >
                                                        0 && (
                                                            <div className="dc-right-section">
                                                                <div className="dc-sec-head">
                                                                    <div className="dc-detail-title-group">
                                                                        <h4 className="dc-sec-title">
                                                                            변경이 많은 변수
                                                                        </h4>
                                                                        <span className="dc-sec-hint">
                                                                            클릭 시 아래 표 필터링
                                                                        </span>
                                                                    </div>
                                                                    {selectedVarFilter && (
                                                                        <button
                                                                            type="button"
                                                                            className="dc-var-reset-link"
                                                                            onClick={() => {
                                                                                setSelectedVarFilter(
                                                                                    ""
                                                                                );
                                                                                setVisibleChangeCount(
                                                                                    INITIAL_CHANGES_LIMIT
                                                                                );
                                                                            }}
                                                                        >
                                                                            선택 해제
                                                                        </button>
                                                                    )}
                                                                </div>

                                                                <div className="dc-topvar-list">
                                                                    {topVariables.map(
                                                                        (tv) => {
                                                                            const vName =
                                                                                String(
                                                                                    tv.name ||
                                                                                    ""
                                                                                );
                                                                            const ppl =
                                                                                Number(
                                                                                    tv.people ??
                                                                                    0
                                                                                );
                                                                            const pct =
                                                                                Math.max(
                                                                                    4,
                                                                                    Math.round(
                                                                                        (ppl /
                                                                                            maxTopVarPeople) *
                                                                                        100
                                                                                    )
                                                                                );
                                                                            const isSelected =
                                                                                selectedVarFilter ===
                                                                                vName;
                                                                            return (
                                                                                <button
                                                                                    key={
                                                                                        vName
                                                                                    }
                                                                                    type="button"
                                                                                    className={`dc-topvar-row ${isSelected
                                                                                        ? "is-selected"
                                                                                        : ""
                                                                                        }`}
                                                                                    title={
                                                                                        tv.label
                                                                                            ? `${vName} (${tv.label}) — 클릭하면 해당 변수의 변경 내역만 봅니다`
                                                                                            : `${vName} — 클릭하면 해당 변수의 변경 내역만 봅니다`
                                                                                    }
                                                                                    onClick={() => {
                                                                                        setDetailTableTab(
                                                                                            "changes"
                                                                                        );
                                                                                        setSelectedVarFilter(
                                                                                            (
                                                                                                prev
                                                                                            ) =>
                                                                                                prev ===
                                                                                                    vName
                                                                                                    ? ""
                                                                                                    : vName
                                                                                        );
                                                                                        setVisibleChangeCount(
                                                                                            INITIAL_CHANGES_LIMIT
                                                                                        );
                                                                                    }}
                                                                                >
                                                                                    <span className="dc-topvar-name">
                                                                                        {
                                                                                            vName
                                                                                        }
                                                                                    </span>
                                                                                    <span className="dc-topvar-track">
                                                                                        <span
                                                                                            className="dc-topvar-fill"
                                                                                            style={{
                                                                                                width: `${pct}%`,
                                                                                            }}
                                                                                        />
                                                                                    </span>
                                                                                    <strong className="dc-topvar-cnt">
                                                                                        {ppl.toLocaleString()}
                                                                                        명
                                                                                    </strong>
                                                                                </button>
                                                                            );
                                                                        }
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}

                                                    {skippedItems.length >
                                                        0 && (
                                                            <div className="dc-right-section">
                                                                <div className="dc-sec-head">
                                                                    <div className="dc-detail-title-group">
                                                                        <h4 className="dc-sec-title">
                                                                            제외된 응답자
                                                                        </h4>
                                                                        <span className="dc-detail-pill">
                                                                            {skippedItems.length.toLocaleString()}
                                                                            명
                                                                        </span>
                                                                    </div>
                                                                </div>

                                                                <DcSplitTable
                                                                    bodyClassName="dc-skip-sgrid-body"
                                                                    colWidths={[
                                                                        "110px",
                                                                        null,
                                                                    ]}
                                                                    headers={[
                                                                        "PID",
                                                                        "사유",
                                                                    ]}
                                                                >
                                                                    {skippedItems.map(
                                                                        (
                                                                            sk,
                                                                            idx
                                                                        ) => (
                                                                            <tr
                                                                                key={`${sk.pid}-${idx}`}
                                                                            >
                                                                                <td className="is-mono">
                                                                                    {
                                                                                        sk.pid
                                                                                    }
                                                                                </td>
                                                                                <td>
                                                                                    {
                                                                                        sk.reason
                                                                                    }
                                                                                </td>
                                                                            </tr>
                                                                        )
                                                                    )}
                                                                </DcSplitTable>
                                                            </div>
                                                        )}
                                                </div>
                                            )}

                                        {/* (C/D) 하단 단일 메인 그리드 영역 — 둘 다 있을 때는 탭 전환으로 외곽 스크롤 없이 항상 7~10행 확보 */}
                                        {!isFileRejected &&
                                            (rawChangeItems.length > 0 ||
                                                lostItems.length > 0) &&
                                            (() => {
                                                const hasBothTables =
                                                    rawChangeItems.length > 0 &&
                                                    lostItems.length > 0;
                                                const activeBottomTab =
                                                    hasBothTables
                                                        ? detailTableTab
                                                        : rawChangeItems.length >
                                                            0
                                                            ? "changes"
                                                            : "lost";

                                                return (
                                                    <div className="dc-right-section is-main-fill">
                                                        <div className="dc-sec-head has-filter-slot">
                                                            {hasBothTables ? (
                                                                <div
                                                                    className="dc-subtab-group"
                                                                    role="tablist"
                                                                >
                                                                    <button
                                                                        type="button"
                                                                        role="tab"
                                                                        aria-selected={
                                                                            activeBottomTab ===
                                                                            "changes"
                                                                        }
                                                                        className={`dc-subtab-btn ${activeBottomTab ===
                                                                                "changes"
                                                                                ? "is-active"
                                                                                : ""
                                                                            }`}
                                                                        onClick={() =>
                                                                            setDetailTableTab(
                                                                                "changes"
                                                                            )
                                                                        }
                                                                    >
                                                                        <span>
                                                                            변경 내역
                                                                        </span>
                                                                        <em className="dc-subtab-cnt">
                                                                            {totalChangeCount.toLocaleString()}
                                                                            건
                                                                        </em>
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        role="tab"
                                                                        aria-selected={
                                                                            activeBottomTab ===
                                                                            "lost"
                                                                        }
                                                                        className={`dc-subtab-btn is-rose-tab ${activeBottomTab ===
                                                                                "lost"
                                                                                ? "is-active"
                                                                                : ""
                                                                            }`}
                                                                        onClick={() =>
                                                                            setDetailTableTab(
                                                                                "lost"
                                                                            )
                                                                        }
                                                                    >
                                                                        <span>
                                                                            미반영 항목 및 사유
                                                                        </span>
                                                                        <em className="dc-subtab-cnt is-rose">
                                                                            {lostItems.length.toLocaleString()}
                                                                            건
                                                                        </em>
                                                                    </button>
                                                                </div>
                                                            ) : activeBottomTab ===
                                                                "changes" ? (
                                                                <div className="dc-detail-title-group">
                                                                    <h4 className="dc-sec-title">
                                                                        변경 내역
                                                                    </h4>
                                                                    <span className="dc-detail-pill">
                                                                        전체{" "}
                                                                        {totalChangeCount.toLocaleString()}
                                                                        건
                                                                    </span>
                                                                </div>
                                                            ) : (
                                                                <div className="dc-detail-title-group">
                                                                    <h4 className="dc-sec-title">
                                                                        미반영 항목 및 사유
                                                                    </h4>
                                                                    <span className="dc-detail-pill is-rose">
                                                                        {lostItems.length.toLocaleString()}
                                                                        건
                                                                    </span>
                                                                </div>
                                                            )}

                                                            {activeBottomTab ===
                                                                "changes" &&
                                                                selectedVarFilter && (
                                                                    <button
                                                                        type="button"
                                                                        className="dc-vfilter-chip"
                                                                        onClick={() => {
                                                                            setSelectedVarFilter(
                                                                                ""
                                                                            );
                                                                            setVisibleChangeCount(
                                                                                INITIAL_CHANGES_LIMIT
                                                                            );
                                                                        }}
                                                                        title="클릭하여 변수 필터 해제"
                                                                    >
                                                                        <BarChart3
                                                                            size={
                                                                                13
                                                                            }
                                                                            className="dc-vfilter-icon"
                                                                        />
                                                                        <span className="dc-vfilter-label">
                                                                            변수
                                                                        </span>
                                                                        <span
                                                                            className="dc-vfilter-sep"
                                                                            aria-hidden="true"
                                                                        />
                                                                        <strong className="dc-vfilter-val">
                                                                            {
                                                                                selectedVarFilter
                                                                            }
                                                                        </strong>
                                                                        <span className="dc-vfilter-nums">
                                                                            {filteredChanges.length.toLocaleString()}
                                                                            건
                                                                        </span>
                                                                        <span
                                                                            className="dc-vfilter-close"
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
                                                                )}
                                                        </div>

                                                        {activeBottomTab ===
                                                            "changes" ? (
                                                            <DcSplitTable
                                                                cardClassName="is-flex-card"
                                                                colWidths={[
                                                                    "120px",
                                                                    "210px",
                                                                    null,
                                                                    null,
                                                                ]}
                                                                headers={[
                                                                    "PID",
                                                                    "변수",
                                                                    "기존 값",
                                                                    "변경 값",
                                                                ]}
                                                            >
                                                                {visibleChanges.length ===
                                                                    0 ? (
                                                                    <tr>
                                                                        <td
                                                                            colSpan={
                                                                                4
                                                                            }
                                                                            className="dc-empty-td"
                                                                        >
                                                                            선택한 변수(
                                                                            {
                                                                                selectedVarFilter
                                                                            }
                                                                            )의 변경 내역이 없습니다.
                                                                        </td>
                                                                    </tr>
                                                                ) : (
                                                                    <>
                                                                        {visibleChanges.map(
                                                                            (
                                                                                ch,
                                                                                idx
                                                                            ) => {
                                                                                const beforeDisplay =
                                                                                    ch.beforeText ??
                                                                                    ch.before;
                                                                                const afterDisplay =
                                                                                    ch.afterText ??
                                                                                    ch.after;
                                                                                return (
                                                                                    <tr
                                                                                        key={`${ch.pid}-${ch.variable}-${idx}`}
                                                                                    >
                                                                                        <td className="is-mono">
                                                                                            {
                                                                                                ch.pid
                                                                                            }
                                                                                        </td>
                                                                                        <td>
                                                                                            <div
                                                                                                className="dc-var-cell"
                                                                                                title={
                                                                                                    ch.label
                                                                                                        ? `${ch.variable} · ${ch.label}`
                                                                                                        : ch.variable
                                                                                                }
                                                                                            >
                                                                                                <strong>
                                                                                                    {
                                                                                                        ch.variable
                                                                                                    }
                                                                                                </strong>
                                                                                                {ch.label && (
                                                                                                    <span className="dc-var-sub">
                                                                                                        {
                                                                                                            ch.label
                                                                                                        }
                                                                                                    </span>
                                                                                                )}
                                                                                            </div>
                                                                                        </td>
                                                                                        <td className="dc-before-val">
                                                                                            {beforeDisplay !==
                                                                                                undefined &&
                                                                                                beforeDisplay !==
                                                                                                null &&
                                                                                                String(
                                                                                                    beforeDisplay
                                                                                                ) !==
                                                                                                ""
                                                                                                ? String(
                                                                                                    beforeDisplay
                                                                                                )
                                                                                                : "(빈칸)"}
                                                                                        </td>
                                                                                        <td className="dc-after-val">
                                                                                            <strong>
                                                                                                {afterDisplay !==
                                                                                                    undefined &&
                                                                                                    afterDisplay !==
                                                                                                    null &&
                                                                                                    String(
                                                                                                        afterDisplay
                                                                                                    ) !==
                                                                                                    ""
                                                                                                    ? String(
                                                                                                        afterDisplay
                                                                                                    )
                                                                                                    : "(빈칸)"}
                                                                                            </strong>
                                                                                            {Number(
                                                                                                ch.cells
                                                                                            ) >
                                                                                                1 && (
                                                                                                    <span className="dc-cells-badge">
                                                                                                        {
                                                                                                            ch.cells
                                                                                                        }
                                                                                                        건
                                                                                                    </span>
                                                                                                )}
                                                                                        </td>
                                                                                    </tr>
                                                                                );
                                                                            }
                                                                        )}
                                                                        {filteredChanges.length >
                                                                            visibleChangeCount && (
                                                                                <tr className="dc-more-tr">
                                                                                    <td
                                                                                        colSpan={
                                                                                            4
                                                                                        }
                                                                                        className="dc-more-td"
                                                                                    >
                                                                                        <button
                                                                                            type="button"
                                                                                            className="dc-more-btn"
                                                                                            onClick={() =>
                                                                                                setVisibleChangeCount(
                                                                                                    (
                                                                                                        prev
                                                                                                    ) =>
                                                                                                        prev +
                                                                                                        100
                                                                                                )
                                                                                            }
                                                                                        >
                                                                                            더 보기 (
                                                                                            {visibleChanges.length.toLocaleString()}{" "}
                                                                                            /{" "}
                                                                                            {filteredChanges.length.toLocaleString()}
                                                                                            건 표시 중)
                                                                                        </button>
                                                                                    </td>
                                                                                </tr>
                                                                            )}
                                                                    </>
                                                                )}
                                                            </DcSplitTable>
                                                        ) : (
                                                            <DcSplitTable
                                                                cardClassName="is-flex-card"
                                                                colWidths={[
                                                                    "120px",
                                                                    "150px",
                                                                    null,
                                                                ]}
                                                                headers={[
                                                                    "PID",
                                                                    "변수",
                                                                    "사유",
                                                                ]}
                                                            >
                                                                {lostItems.map(
                                                                    (
                                                                        lt,
                                                                        idx
                                                                    ) => (
                                                                        <tr
                                                                            key={`${lt.pid}-${lt.variable}-${idx}`}
                                                                        >
                                                                            <td className="is-mono">
                                                                                {
                                                                                    lt.pid
                                                                                }
                                                                            </td>
                                                                            <td>
                                                                                <strong>
                                                                                    {
                                                                                        lt.variable
                                                                                    }
                                                                                </strong>
                                                                            </td>
                                                                            <td>
                                                                                {
                                                                                    lt.reason
                                                                                }
                                                                            </td>
                                                                        </tr>
                                                                    )
                                                                )}
                                                            </DcSplitTable>
                                                        )}
                                                    </div>
                                                );
                                            })()}

                                        {/* (E) 반영 제외 변수 (ignoredColumns — 1줄 인라인 배치로 세로 공간 절약) */}
                                        {!isFileRejected &&
                                            ignoredColumns.length > 0 && (
                                                <div className="dc-ignored-inline-row">
                                                    <div className="dc-detail-title-group">
                                                        <h4 className="dc-sec-title">
                                                            반영 제외 변수 (맵 미등록 · 변경)
                                                        </h4>
                                                        <span className="dc-detail-pill">
                                                            {ignoredColumns.length.toLocaleString()}
                                                            개
                                                        </span>
                                                    </div>
                                                    <div className="dc-ignored-chips">
                                                        {ignoredColumns.map(
                                                            (col, idx) => (
                                                                <span
                                                                    key={`${col.name}-${idx}`}
                                                                    className="dc-ignored-chip"
                                                                    title={
                                                                        col.reason ||
                                                                        ""
                                                                    }
                                                                >
                                                                    {col.name}
                                                                </span>
                                                            )
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                    </div>
                                </div>
                            ) : (
                                /* 초기 빈 업로드 영역 (클리닝 .cl-before-run-card 와 100% 동일한 구도 · 드래그앤드롭 지원) */
                                <div
                                    className={`dc-dropzone ${isDragOver ? "is-dragover" : ""
                                        }`}
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        if (!isDragOver) setIsDragOver(true);
                                    }}
                                    onDragLeave={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setIsDragOver(false);
                                    }}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setIsDragOver(false);
                                        const dropped =
                                            e.dataTransfer?.files?.[0];
                                        if (dropped)
                                            handleValidateFile(dropped);
                                    }}
                                >
                                    <div className="dc-dropzone-icon">
                                        <FileSpreadsheet size={20} />
                                    </div>
                                    <div className="dc-dropzone-title">
                                        수정한 SAV 파일을 업로드해 주세요
                                    </div>
                                    <div className="dc-dropzone-sub">
                                        파일을 올리면 변경된 응답자·문항을 먼저 확인할 수 있으며, [확정]을 눌러야 반영됩니다.
                                    </div>
                                    <div className="dc-dropzone-chips">
                                        {[
                                            "설문온 .sav 파일",
                                            "드래그 앤 드롭 지원",
                                            "최대 300MB",
                                            "원본 응답 유지",
                                        ].map((chip) => (
                                            <span
                                                key={chip}
                                                className="dc-dropzone-chip"
                                            >
                                                {chip}
                                            </span>
                                        ))}
                                    </div>
                                    <button
                                        type="button"
                                        className="dc-btn dc-btn-primary dc-dropzone-cta"
                                        onClick={triggerFilePicker}
                                    >
                                        <Upload size={15} />
                                        <span>SAV 파일 선택</span>
                                    </button>
                                </div>
                            )}

                            {/* ④ 하단 저장값 관리 바 (exists === true 일 때 표시: PID 되돌리기 · 모두 지우기) */}
                            {statusData?.exists && (
                                <div className="dc-manage-wrap">
                                    <div className="dc-manage-bar">
                                        <div className="dc-revert-group">
                                            <input
                                                type="text"
                                                className="dc-pid-input"
                                                placeholder="PID (쉼표로 여러 명)"
                                                value={revertPidInput}
                                                disabled={isMutatingSaved}
                                                onChange={(e) =>
                                                    setRevertPidInput(
                                                        e.target.value
                                                    )
                                                }
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") {
                                                        e.preventDefault();
                                                        handleRequestRevert();
                                                    }
                                                }}
                                            />
                                            <button
                                                type="button"
                                                className="dc-btn dc-btn-outline dc-revert-btn"
                                                disabled={isMutatingSaved}
                                                onClick={handleRequestRevert}
                                                title="해당 응답자의 변경 내역 전체를 지워 원본으로 되돌립니다 (특정 변수만 되돌리려면 해당 변수만 원래 값으로 수정한 SAV 파일을 다시 업로드해 주세요)"
                                            >
                                                <RotateCcw size={13} />
                                                <span>되돌리기</span>
                                            </button>
                                        </div>

                                        <button
                                            type="button"
                                            className="dc-clear-all-link"
                                            disabled={isMutatingSaved}
                                            onClick={handleRequestClear}
                                        >
                                            <Trash2 size={13} />
                                            <span>모두 지우기</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default DataCleaningPage;
