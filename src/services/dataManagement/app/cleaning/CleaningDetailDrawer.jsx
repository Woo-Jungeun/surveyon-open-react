import React, { useEffect, useState } from "react";
import { DropDownList } from "@progress/kendo-react-dropdowns";
import {
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Loader2,
    X,
} from "lucide-react";

/**
 * 응답자 목록 우측 인라인 상세 사유 패널 (사양서 §④ · 2단 분할 뷰)
 * - POST /cleaning/detail { pn, user, pid } 결과를 서버 문장 그대로 표시
 * - 비속어 원문은 오직 이 패널의 참고 카드(noteCards)에서만 노출됨
 */
const CleaningDetailDrawer = ({
    isOpen,
    pid,
    detailData,
    isLoading,
    errorText,
    stateCodes = [],
    excludeBelow = 50,
    checkBelow = 80,
    isDeciding = false,
    currentIndex = -1,
    totalCount = 0,
    onPrev,
    onNext,
    onClose,
    onDecide,
}) => {
    const [selectedCode, setSelectedCode] = useState("");
    const [showZeroBranches, setShowZeroBranches] = useState(false);

    // detail 응답이 바뀔 때마다 기본 제외 코드 = 이미 정한 코드 또는 suggestCode
    useEffect(() => {
        if (!detailData) {
            setSelectedCode("");
            return;
        }
        const defaultCode =
            detailData.stateCode ??
            detailData.code ??
            detailData.suggestCode ??
            "";
        setSelectedCode(defaultCode != null ? String(defaultCode) : "");
        setShowZeroBranches(false);
    }, [detailData, pid]);

    if (!isOpen) return null;

    const score = Number(detailData?.score ?? 0);
    const clampedScore = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));
    const gaugeTone =
        clampedScore < excludeBelow
            ? "exclude"
            : clampedScore < checkBelow
                ? "check"
                : "normal";
    const gaugeColor =
        gaugeTone === "exclude"
            ? "#d94668"
            : gaugeTone === "check"
                ? "#b7791f"
                : "#16a34a";
    const verdictLabel =
        detailData?.verdictName ||
        (gaugeTone === "exclude"
            ? "제외 후보"
            : gaugeTone === "check"
                ? "확인 필요"
                : "정상");

    const radius = 21.5;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference * (1 - clampedScore / 100);

    const allBranches = Array.isArray(detailData?.branches) ? detailData.branches : [];
    const deductedBranches = allBranches.filter(
        (b) => Boolean(b?.checked) && Math.abs(Number(b?.ded ?? 0)) > 0
    );
    const otherBranches = allBranches.filter(
        (b) => !Boolean(b?.checked) || !(Math.abs(Number(b?.ded ?? 0)) > 0)
    );

    const noteCards = Array.isArray(detailData?.noteCards) ? detailData.noteCards : [];
    const typos = Array.isArray(detailData?.typos) ? detailData.typos : [];
    const mergedStateCodes =
        Array.isArray(detailData?.stateCodes) && detailData.stateCodes.length > 0
            ? detailData.stateCodes
            : stateCodes;

    const codeDropdownOptions = [
        { text: "코드: 자동(감점이 가장 큰 항목)", value: "" },
        ...mergedStateCodes.map((sc) => ({
            text: `${sc.code} · ${sc.name}`,
            value: String(sc.code),
        })),
    ];
    const selectedCodeOption =
        codeDropdownOptions.find((opt) => opt.value === String(selectedCode ?? "")) ||
        codeDropdownOptions[0];

    const isCodeChipListCard = (nc) => {
        if (!nc || nc.kind === "profane") return false;
        const items = nc.items;
        if (!Array.isArray(items) || items.length < 2) return false;
        return items.every((it) => {
            if (typeof it !== "string" && typeof it !== "number") return false;
            const s = String(it).trim();
            if (!s || s.length > 28) return false;
            if (/^(?:\.\.\.|…)\s*외\s*\d+개$/.test(s)) return true;
            return /^[A-Za-z0-9_()\-.\s[\]]+$/.test(s);
        });
    };

    const renderCardItem = (item, idx) => {
        if (item == null) return null;
        if (typeof item === "string" || typeof item === "number") {
            return (
                <li key={idx} className="cl-drawer-list-item">
                    <span>{String(item)}</span>
                </li>
            );
        }
        if (typeof item === "object") {
            const q = item.question || item.qnum || item.varName || "";
            const mainText =
                item.text ??
                item.message ??
                item.value ??
                item.answer ??
                item.label ??
                JSON.stringify(item);
            const subText = item.note || item.reason || item.detail || "";
            return (
                <li key={idx} className="cl-drawer-list-item">
                    <div className="cl-drawer-item-body">
                        <div>
                            {q && <span className="cl-drawer-qtag">{q}</span>}
                            <span>{mainText}</span>
                        </div>
                        {subText && <div className="cl-drawer-item-sub">{subText}</div>}
                    </div>
                </li>
            );
        }
        return null;
    };

    const hasPrev = currentIndex > 0;
    const hasNext =
        totalCount > 0 &&
        (currentIndex === -1 || currentIndex < totalCount - 1);

    return (
        <aside
            className="cl-drawer-panel cl-detail-pane"
            aria-label="응답자 신뢰도 상세 사유"
        >
            {/* 상단 PID · 이전/다음 이동 · 닫기 줄 */}
            <div className="cl-drawer-topbar">
                <div className="cl-drawer-pid-wrap">
                    {pid ? (
                        <>
                            <span className="cl-drawer-pid-label">PID</span>
                            <strong className="cl-drawer-pid-value">{pid}</strong>
                        </>
                    ) : (
                        <span className="cl-drawer-pid-empty-title">
                            상세 감점 사유
                        </span>
                    )}
                </div>

                <div className="cl-drawer-topbar-actions">
                    {totalCount > 0 && (
                        <div
                            className="cl-drawer-nav-group"
                            role="group"
                            aria-label="응답자 이전 다음 이동"
                        >
                            <span
                                className="cl-drawer-nav-pos"
                                title="현재 목록 위치 (↑/↓ 방향키로 이동 가능)"
                            >
                                {currentIndex >= 0
                                    ? `${currentIndex + 1} / ${totalCount}`
                                    : `— / ${totalCount}`}
                            </span>
                            <button
                                type="button"
                                className="cl-drawer-nav-btn"
                                onClick={onPrev}
                                disabled={!hasPrev || isDeciding}
                                title="이전 응답자 (↑ 방향키)"
                                aria-label="이전 응답자"
                            >
                                <ChevronLeft size={15} />
                            </button>
                            <button
                                type="button"
                                className="cl-drawer-nav-btn"
                                onClick={onNext}
                                disabled={!hasNext || isDeciding}
                                title="다음 응답자 (↓ 방향키)"
                                aria-label="다음 응답자"
                            >
                                <ChevronRight size={15} />
                            </button>
                        </div>
                    )}

                    <button
                        type="button"
                        className="cl-icon-close-btn cl-pane-collapse-btn"
                        onClick={onClose}
                        title="상세 사유 닫기 (ESC)"
                        aria-label="상세 사유 닫기"
                    >
                        <X size={17} />
                    </button>
                </div>
            </div>

            {!pid ? (
                <div className="cl-drawer-state cl-drawer-empty-state">
                    <span>
                        {totalCount === 0
                            ? "현재 조건에 해당하는 응답자가 없습니다."
                            : "왼쪽 목록에서 응답자(PID)를 클릭하면 감점 사유와 참고 항목이 바로 표시됩니다."}
                    </span>
                </div>
            ) : isLoading ? (
                <div className="cl-drawer-state">
                    <Loader2 size={24} className="cl-spin" />
                    <span>상세 사유를 불러오고 있습니다...</span>
                </div>
            ) : errorText ? (
                <div className="cl-drawer-error">{errorText}</div>
            ) : detailData ? (
                <>
                    {/* 상단 고정 영역: 원형 점수 차트 + 판정/확인 결과 + 우측 [코드 선택]/[제외]/[유지] 1줄 배치 */}
                    <div className="cl-drawer-sticky-hero">
                        <div className="cl-drawer-hero-line">
                            <div className="cl-drawer-hero-top">
                                <div className="cl-score-gauge" aria-label={`${clampedScore}점`}>
                                    <svg width="48" height="48" viewBox="0 0 52 52">
                                        <circle
                                            cx="26"
                                            cy="26"
                                            r={radius}
                                            fill="none"
                                            stroke="#e2e8f0"
                                            strokeWidth="5"
                                        />
                                        <circle
                                            cx="26"
                                            cy="26"
                                            r={radius}
                                            fill="none"
                                            stroke={gaugeColor}
                                            strokeWidth="5"
                                            strokeLinecap="round"
                                            strokeDasharray={circumference}
                                            strokeDashoffset={strokeDashoffset}
                                            transform="rotate(-90 26 26)"
                                        />
                                    </svg>
                                    <span
                                        className="cl-score-gauge-num"
                                        style={{ color: gaugeColor }}
                                    >
                                        {detailData.score}
                                    </span>
                                </div>

                                <div className="cl-drawer-hero-meta">
                                    <div className="cl-drawer-verdict-row">
                                        <span className={`cl-verdict-pill is-${gaugeTone}`}>
                                            {verdictLabel}
                                        </span>
                                        <span className="cl-drawer-verdict-sep" aria-hidden="true" />
                                        <span className="cl-drawer-decision-label">확인 결과</span>
                                        <span
                                            className={`cl-decision-pill ${detailData.decision === "exclude"
                                                    ? "is-exclude"
                                                    : detailData.decision === "keep"
                                                        ? "is-keep"
                                                        : "is-pending"
                                                }`}
                                        >
                                            {detailData.decisionName || "확인 전"}
                                        </span>
                                    </div>
                                    {(detailData.reflectName || detailData.stateCodeName) && (
                                        <div className="cl-drawer-meta-sub">
                                            {detailData.reflectName || detailData.stateCodeName}
                                        </div>
                                    )}
                                    {detailData.notCaughtNow && (
                                        <div className="cl-drawer-not-caught">
                                            지금 기준으로는 걸리지 않는 사람입니다
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="cl-drawer-action-bar">
                                <div className="cl-drawer-code-select">
                                    <DropDownList
                                        className="cl-kendo-dropdown"
                                        data={codeDropdownOptions}
                                        textField="text"
                                        dataItemKey="value"
                                        value={selectedCodeOption}
                                        onChange={(e) =>
                                            setSelectedCode(e.value?.value ?? "")
                                        }
                                        disabled={isDeciding}
                                        aria-label="제외 컨택상황 코드 선택"
                                        popupSettings={{
                                            className: "cl-kendo-dropdown-popup",
                                        }}
                                        style={{ width: "100%", height: "32px" }}
                                    />
                                </div>
                                <button
                                    type="button"
                                    className="cl-btn cl-btn-danger"
                                    disabled={isDeciding}
                                    onClick={() =>
                                        onDecide?.({
                                            pids: [pid],
                                            decision: "exclude",
                                            code: selectedCode,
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
                                        onDecide?.({
                                            pids: [pid],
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

                    {/* 하단 스크롤 영역: 사유 카드 목록 (#f8fafc 캔버스 위 흰색 카드) */}
                    <div className="cl-drawer-scroll">
                        {/* 1. 감점 카드 (checked && ded > 0) */}
                        {deductedBranches.length > 0 && (
                            <div className="cl-drawer-section">
                                <div className="cl-drawer-section-title">
                                    감점 사유 ({deductedBranches.length})
                                </div>
                                {deductedBranches.map((b, i) => (
                                    <div key={b.key || i} className="cl-drawer-card is-deduct">
                                        <div className="cl-drawer-card-head">
                                            <span className="cl-drawer-card-name">
                                                {b.name}
                                            </span>
                                            <span className="cl-drawer-ded-badge">
                                                -{Math.abs(Number(b.ded))}점
                                            </span>
                                        </div>
                                        {b.title && (
                                            <div className="cl-drawer-card-title">
                                                {b.title}
                                            </div>
                                        )}
                                        {Array.isArray(b.items) && b.items.length > 0 && (
                                            <ul className="cl-drawer-list is-deduct-list">
                                                {b.items.map(renderCardItem)}
                                            </ul>
                                        )}
                                        {b.tail && (
                                            <div className="cl-drawer-card-tail">{b.tail}</div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* 2. 참고 카드 (noteCards[] — 비속어 원문은 여기서만 표시) */}
                        {noteCards.length > 0 && (
                            <div className="cl-drawer-section">
                                <div className="cl-drawer-section-title">참고 항목</div>
                                {noteCards.map((nc, idx) => {
                                    const asCodeChips = isCodeChipListCard(nc);
                                    return (
                                        <div
                                            key={`${nc.kind || "note"}-${idx}`}
                                            className={`cl-drawer-card is-note ${nc.kind === "profane" ? "is-profane" : ""
                                                }`}
                                        >
                                            {nc.title && (
                                                <div className="cl-drawer-card-head">
                                                    <span className="cl-drawer-card-name">
                                                        {nc.title}
                                                    </span>
                                                </div>
                                            )}
                                            {Array.isArray(nc.items) && nc.items.length > 0 && (
                                                asCodeChips ? (
                                                    <div className="cl-drawer-code-chips">
                                                        {nc.items.map((it, cIdx) => {
                                                            const txt = String(it).trim();
                                                            const isMore = /^(?:\.\.\.|…)\s*외\s*\d+개$/.test(
                                                                txt
                                                            );
                                                            return (
                                                                <span
                                                                    key={cIdx}
                                                                    className={`cl-drawer-code-chip ${isMore ? "is-more" : ""
                                                                        }`}
                                                                >
                                                                    {txt}
                                                                </span>
                                                            );
                                                        })}
                                                    </div>
                                                ) : (
                                                    <ul className="cl-drawer-list">
                                                        {nc.items.map(renderCardItem)}
                                                    </ul>
                                                )
                                            )}
                                            {nc.tail && (
                                                <div className="cl-drawer-card-tail">
                                                    {nc.tail}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* 3. 오탈자 (typos[] · 표시만) */}
                        {typos.length > 0 && (
                            <div className="cl-drawer-section">
                                <div className="cl-drawer-section-title">
                                    오탈자 참고 ({typos.length}건 · 응답은 바뀌지 않음)
                                </div>
                                <div className="cl-drawer-card is-typo">
                                    <ul className="cl-drawer-typo-list">
                                        {typos.map((t, idx) => (
                                            <li key={idx} className="cl-drawer-typo-row">
                                                <div className="cl-drawer-typo-head">
                                                    {t.question && (
                                                        <span className="cl-drawer-qtag">
                                                            {t.question}
                                                        </span>
                                                    )}
                                                    {t.kind && (
                                                        <span className="cl-drawer-typo-kind">
                                                            {t.kind}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="cl-drawer-typo-diff">
                                                    <span className="cl-typo-orig">
                                                        {t.text}
                                                    </span>
                                                    {t.fix && (
                                                        <>
                                                            <span className="cl-typo-arrow">
                                                                →
                                                            </span>
                                                            <span className="cl-typo-fix">
                                                                {t.fix}
                                                            </span>
                                                        </>
                                                    )}
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                        )}

                        {/* 4. 점수가 깎이지 않은 항목 보기 (기본 접힘 · 아코디언 카드형 버튼) */}
                        {otherBranches.length > 0 && (
                            <div className="cl-drawer-section">
                                <button
                                    type="button"
                                    className={`cl-drawer-collapse-btn ${showZeroBranches ? "is-open" : ""
                                        }`}
                                    onClick={() => setShowZeroBranches((v) => !v)}
                                >
                                    <span>
                                        점수가 깎이지 않은 항목 보기 ({otherBranches.length})
                                    </span>
                                    <ChevronDown
                                        size={15}
                                        className={`cl-drawer-collapse-icon ${showZeroBranches ? "is-rot" : ""
                                            }`}
                                    />
                                </button>
                                {showZeroBranches && (
                                    <div className="cl-drawer-zero-list">
                                        {otherBranches.map((b, idx) => (
                                            <div
                                                key={b.key || idx}
                                                className="cl-drawer-zero-item"
                                            >
                                                <div className="cl-drawer-zero-head">
                                                    <span className="cl-drawer-zero-name">
                                                        {b.name}
                                                    </span>
                                                    <span className="cl-drawer-zero-tag">
                                                        {b.checked ? "감점 0" : "검사 안 함"}
                                                    </span>
                                                </div>
                                                {b.title && (
                                                    <div className="cl-drawer-zero-desc">
                                                        {b.title}
                                                    </div>
                                                )}
                                                {b.tail && (
                                                    <div className="cl-drawer-zero-desc">
                                                        {b.tail}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </>
            ) : null}
        </aside>
    );
};

export default CleaningDetailDrawer;

