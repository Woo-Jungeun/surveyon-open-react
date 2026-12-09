import React, { useMemo } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, X } from "lucide-react";
import { getPersonQuotaCellKeys, normalizeQuotaCells } from "./cleaningUtils";

/**
 * [제외] 전 쿼터 목표 대비 확인 창 (사양서 §⑤)
 * - 서버에 다시 묻지 않고 검사 응답의 quota.cells · quota.total · quota.people 로 화면에서 즉시 계산
 * - 이미 decision === "exclude" 인 사람은 take 에서 제외하여 중복 차감 방지
 */
const CleaningQuotaConfirmModal = ({
    isOpen,
    onClose,
    onConfirm,
    targetPids = [],
    people = [],
    quota = null,
    selectedCode = "",
    stateCodes = [],
    isSubmitting = false,
}) => {
    const calc = useMemo(() => {
        const personMap = new Map((people || []).map((p) => [String(p.pid), p]));
        const normalizedPids = (targetPids || []).map(String);

        // 이미 제외로 정한 사람은 빼고 계산
        const take = normalizedPids.filter(
            (pid) => personMap.get(pid)?.decision !== "exclude"
        );
        const alreadyExcludedCount = normalizedPids.length - take.length;

        const { list: cells } = normalizeQuotaCells(quota);

        const cellRows = cells
            .map((cell) => {
                const matchedPids = take.filter((pid) =>
                    getPersonQuotaCellKeys(quota, pid).includes(cell.key)
                );
                if (matchedPids.length === 0) return null;
                const after = cell.complete - matchedPids.length;
                const shortage = cell.target - after;
                return {
                    ...cell,
                    matchedPids,
                    after,
                    isShort: shortage > 0,
                    shortage: Math.max(0, shortage),
                };
            })
            .filter(Boolean);

        const unmappedPids = take.filter(
            (pid) => getPersonQuotaCellKeys(quota, pid).length === 0
        );

        let totalRow = null;
        if (quota?.total && typeof quota.total === "object") {
            const complete = Number(quota.total.complete ?? 0);
            const target = Number(quota.total.target ?? 0);
            const after = complete - take.length;
            totalRow = {
                complete,
                target,
                after,
                isShort: target > 0 && target - after > 0,
            };
        }

        return {
            totalSelected: normalizedPids.length,
            take,
            alreadyExcludedCount,
            cellRows,
            unmappedPids,
            totalRow,
        };
    }, [targetPids, people, quota]);

    if (!isOpen) return null;

    const formatPidPreview = (pids) => {
        if (!pids || pids.length === 0) return "";
        const head = pids.slice(0, 8).join(" · ");
        const rest = pids.length - 8;
        return `PID ${head}${rest > 0 ? ` 외 ${rest}명` : ""}`;
    };

    const codeLabel = (() => {
        if (!selectedCode) return "자동(감점이 가장 큰 항목 코드)";
        const found = (stateCodes || []).find(
            (c) => String(c.code) === String(selectedCode)
        );
        return found ? `${found.code} (${found.name})` : String(selectedCode);
    })();

    return createPortal(
        <div
            className="cl-modal-backdrop"
            onClick={() => {
                if (!isSubmitting) onClose?.();
            }}
        >
            <div
                className="cl-modal-card"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-labelledby="cl-quota-confirm-title"
            >
                <div className="cl-modal-header">
                    <div className="cl-modal-title-wrap">
                        <span className="cl-modal-icon-amber">
                            <AlertTriangle size={18} />
                        </span>
                        <div>
                            <h3 id="cl-quota-confirm-title" className="cl-modal-title">
                                제외 전 쿼터 확인 ({calc.totalSelected}명 선택)
                            </h3>
                            {calc.alreadyExcludedCount > 0 && (
                                <p className="cl-modal-sub">
                                    이미 제외된 {calc.alreadyExcludedCount}명을 빼고 새로 제외되는{" "}
                                    {calc.take.length}명 기준으로 계산했습니다.
                                </p>
                            )}
                        </div>
                    </div>
                    <button
                        type="button"
                        className="cl-icon-close-btn"
                        onClick={onClose}
                        disabled={isSubmitting}
                        aria-label="닫기"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="cl-modal-body">
                    {calc.totalRow && (
                        <div
                            className={`cl-quota-confirm-total ${
                                calc.totalRow.isShort ? "is-short" : ""
                            }`}
                        >
                            <div className="cl-quota-confirm-line">
                                <span className="cl-quota-confirm-label">전체 완료</span>
                                <span className="cl-quota-confirm-nums">
                                    {calc.totalRow.complete} →{" "}
                                    <strong>{calc.totalRow.after}명</strong> · 목표{" "}
                                    {calc.totalRow.target}
                                </span>
                            </div>
                        </div>
                    )}

                    {calc.cellRows.length > 0 ? (
                        <div className="cl-quota-confirm-list">
                            {calc.cellRows.map((row) => (
                                <div
                                    key={row.key}
                                    className={`cl-quota-confirm-item ${
                                        row.isShort ? "is-short" : ""
                                    }`}
                                >
                                    <div className="cl-quota-confirm-line">
                                        <span className="cl-quota-confirm-label">
                                            {row.label}
                                        </span>
                                        <span className="cl-quota-confirm-nums">
                                            {row.complete} → <strong>{row.after}명</strong> · 목표{" "}
                                            {row.target}
                                            {row.isShort && (
                                                <span className="cl-short-tag">
                                                    모자람 -{row.shortage}
                                                </span>
                                            )}
                                        </span>
                                    </div>
                                    <div className="cl-quota-confirm-pids">
                                        {formatPidPreview(row.matchedPids)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="cl-quota-confirm-empty">
                            새로 차감되는 소속 쿼터 칸이 없습니다.
                        </div>
                    )}

                    {calc.unmappedPids.length > 0 && (
                        <div className="cl-quota-confirm-unmapped">
                            <strong>칸 정보 없음 ({calc.unmappedPids.length}명)</strong>:{" "}
                            {formatPidPreview(calc.unmappedPids)}
                        </div>
                    )}

                    <div className="cl-quota-confirm-notice">
                        [확인] 을 누르면 큐마와 설문온의 컨택상황을{" "}
                        <strong>{codeLabel}</strong> 로 바꿉니다.
                    </div>
                </div>

                <div className="cl-modal-footer">
                    <button
                        type="button"
                        className="cl-btn cl-btn-outline"
                        onClick={onClose}
                        disabled={isSubmitting}
                    >
                        취소
                    </button>
                    <button
                        type="button"
                        className="cl-btn cl-btn-danger"
                        onClick={() => onConfirm?.()}
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? "처리 중..." : "확인 (제외 적용)"}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default CleaningQuotaConfirmModal;

