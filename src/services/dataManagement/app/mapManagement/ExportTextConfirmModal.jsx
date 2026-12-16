import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { X, AlertTriangle, AlertCircle, Loader2 } from 'lucide-react';
import './ExportTextConfirmModal.css';

/**
 * Content-Disposition 헤더에서 파일 이름 추출
 * - 한글(_AI오픈미적용)이 들어간 경우 filename= 에는 _ 대체 이름이 오므로
 *   반드시 filename*=UTF-8''... 를 먼저 읽어 decodeURIComponent 로 풀고, 없을 때만 filename= 사용
 */
export function parseExportContentDispositionFilename(contentDisposition, fallbackFilename = 'download.zip') {
    const cd = String(contentDisposition || '');
    if (!cd) return fallbackFilename;

    // 1순위: filename*= (RFC 5987 / UTF-8'')
    const starMatch = cd.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')?([^;\r\n]+)/i);
    if (starMatch && starMatch[1]) {
        const raw = starMatch[1].trim().replace(/^["']|["']$/g, '');
        if (raw) {
            try {
                return decodeURIComponent(raw);
            } catch {
                return raw;
            }
        }
    }

    // 2순위: filename= (filename* 가 없을 때만)
    const plainMatch = cd.match(/(?:^|;)\s*filename\s*=\s*(?:"([^"\r\n]+)"|([^;\r\n]+))/i);
    const rawPlain = (plainMatch?.[1] ?? plainMatch?.[2] ?? '').trim().replace(/^["']|["']$/g, '');
    if (rawPlain) {
        try {
            return decodeURIComponent(rawPlain);
        } catch {
            return rawPlain;
        }
    }

    return fallbackFilename;
}

/**
 * 「AI 오픈 적용」 공통 토글 블록 (다운로드 창 · 커스텀 다운로드 창 공용)
 * - 기본 켜짐(true), 창마다 독립 상태
 * - aiOpenCount > 0: 토글 활성화 + 하단에 aiOpenNote 그대로 표출
 * - aiOpenCount === 0: 숨기지 않고 회색(켜짐 자리 · 못 바꿈) + 마우스 오버 시 aiOpenNote 툴팁
 */
export const AiOpenToggleSection = ({
    checked = true,
    onChange,
    aiOpenCount = null,
    aiOpenNote = '',
    statesLoaded = false,
    disabled = false,
    compact = false
}) => {
    const numericCount = Number(aiOpenCount ?? 0);
    const isZeroCount = statesLoaded && numericCount === 0;
    const hasPositiveCount = statesLoaded && numericCount > 0;
    const isUnavailable = !statesLoaded || isZeroCount;
    const isSwitchLocked = isUnavailable || disabled;

    const handleToggle = () => {
        if (isSwitchLocked) return;
        if (onChange) onChange(!checked);
    };

    const tooltipText = isZeroCount ? (aiOpenNote || '') : '';

    return (
        <div
            className={[
                'dm-ai-open-wrap',
                compact ? 'is-compact' : '',
                isSwitchLocked ? 'is-disabled' : 'is-interactive',
                tooltipText ? 'is-has-tooltip' : ''
            ].filter(Boolean).join(' ')}
            onClick={handleToggle}
        >
            <div className="dm-ai-open-top">
                <span className="dm-ai-open-label">AI 오픈 적용</span>

                <button
                    type="button"
                    role="switch"
                    aria-checked={isUnavailable ? true : !!checked}
                    aria-label="AI 오픈 적용"
                    disabled={isSwitchLocked}
                    onClick={(e) => {
                        e.stopPropagation();
                        handleToggle();
                    }}
                    className={[
                        'dm-ai-open-switch',
                        isUnavailable
                            ? 'is-locked'
                            : (checked ? 'is-on' : 'is-off')
                    ].join(' ')}
                >
                    <span className="dm-ai-open-thumb" />
                </button>
            </div>

            {hasPositiveCount && aiOpenNote && (
                <p className="dm-ai-open-note">{aiOpenNote}</p>
            )}

            {tooltipText && (
                <span className="dm-ai-open-tooltip" role="tooltip">
                    {tooltipText}
                </span>
            )}
        </div>
    );
};

/**
 * 「데이터 클리닝」 스위치 블록 (다운로드 창 전용 · 커스텀 다운로드 창에는 표시하지 않음)
 * - 기본 꺼짐(false), 창을 열 때마다 초기화
 * - dataCleaningCount > 0: 스위치 활성화 + 하단에 dataCleaningNote 그대로 표출
 * - dataCleaningCount === 0: 회색 비활성(꺼짐 자리 · 못 바꿈) + 마우스 오버 시 dataCleaningNote 툴팁
 */
export const DataCleaningToggleSection = ({
    checked = false,
    onChange,
    dataCleaningCount = null,
    dataCleaningNote = '',
    statesLoaded = false,
    disabled = false,
}) => {
    const numericCount = Number(dataCleaningCount ?? 0);
    const isZeroCount = statesLoaded && numericCount === 0;
    const hasPositiveCount = statesLoaded && numericCount > 0;
    const isUnavailable = !statesLoaded || isZeroCount;
    const isSwitchLocked = isUnavailable || disabled;

    const handleToggle = () => {
        if (isSwitchLocked) return;
        if (onChange) onChange(!checked);
    };

    const tooltipText = isZeroCount
        ? (dataCleaningNote || '데이터 클리닝이 없는 설문입니다.')
        : '';

    return (
        <div
            className={[
                'dm-ai-open-wrap',
                isSwitchLocked ? 'is-disabled' : 'is-interactive',
                tooltipText ? 'is-has-tooltip' : ''
            ].filter(Boolean).join(' ')}
            onClick={handleToggle}
        >
            <div className="dm-ai-open-top">
                <span className="dm-ai-open-label">데이터 클리닝</span>

                <button
                    type="button"
                    role="switch"
                    aria-checked={isUnavailable ? false : !!checked}
                    aria-label="데이터 클리닝"
                    disabled={isSwitchLocked}
                    onClick={(e) => {
                        e.stopPropagation();
                        handleToggle();
                    }}
                    className={[
                        'dm-ai-open-switch',
                        isUnavailable
                            ? 'is-locked-off'
                            : (checked ? 'is-on' : 'is-off')
                    ].join(' ')}
                >
                    <span className="dm-ai-open-thumb" />
                </button>
            </div>

            {hasPositiveCount && dataCleaningNote && (
                <p className="dm-ai-open-note">{dataCleaningNote}</p>
            )}

            {tooltipText && (
                <span className="dm-ai-open-tooltip" role="tooltip">
                    {tooltipText}
                </span>
            )}
        </div>
    );
};

/**
 * 원문(text) 내 문제 글자(bad) 시각적 하이라이트 렌더링 (원본 문자열 자체는 변경하지 않음)
 */
function renderHighlightedOriginalText(text, badTokens) {
    const str = String(text ?? '');
    if (!str || !Array.isArray(badTokens) || badTokens.length === 0) {
        return str;
    }

    const uniqueTokens = Array.from(new Set(badTokens.filter(Boolean)))
        .sort((a, b) => b.length - a.length);
    if (uniqueTokens.length === 0) return str;

    const escaped = uniqueTokens.map((tok) => tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`(${escaped.join('|')})`, 'g');
    const tokenSet = new Set(uniqueTokens);
    const parts = str.split(regex);

    return parts.map((part, idx) => (
        tokenSet.has(part)
            ? <mark key={idx} className="dm-txc-orig-mark">{part}</mark>
            : <React.Fragment key={idx}>{part}</React.Fragment>
    ));
}

function formatFallbackWhere(whereList) {
    if (!Array.isArray(whereList) || whereList.length === 0) return '';
    return whereList
        .map((w) => {
            if (!w) return '';
            if (w.source === 'label') return `라벨 ${w.var || ''}`.trim();
            return [w.var, w.pid ? `PID ${w.pid}` : ''].filter(Boolean).join(' · ');
        })
        .filter(Boolean)
        .join('\n');
}

/**
 * 「출력할 때 확인 팝업」 (CP949 미지원 글자 AI 교정 확인 모달)
 * - 제목 = 서버 message 그대로
 * - problems 또는 900 실패 errorcontent 가 있으면 표 위에 빨간 글로 그대로
 * - [승인하고 내기]: 모든 줄의 { text: 받은 원본 그대로, fixed: 입력칸 값 } 전달
 * - [원문으로 내기]: choice: "original" 전달
 * - 닫기(X): 아무것도 받지 않고 팝업만 닫음
 */
export const ExportTextConfirmModal = ({
    isOpen,
    message = '',
    items = [],
    problems = [],
    errorContent = '',
    submittingChoice = null, // 'approve' | 'original' | null
    progressText = '',
    onApprove,
    onOriginal,
    onClose
}) => {
    const [rows, setRows] = useState([]);

    useEffect(() => {
        if (!isOpen) {
            setRows([]);
            return;
        }
        const nextRows = (Array.isArray(items) ? items : []).map((it, idx) => ({
            key: `${idx}_${String(it?.text ?? '')}`,
            originalText: it?.text ?? '', // 서버에서 받은 text 그대로 보존 (절대 수정 금지)
            editedFixed: it?.fixed ?? '',
            badTokens: String(it?.bad ?? '').split(/\s+/).filter(Boolean),
            whereDisplay: (typeof it?.whereText === 'string' && it.whereText.length > 0)
                ? it.whereText
                : formatFallbackWhere(it?.where)
        }));
        setRows(nextRows);
    }, [isOpen, items]);

    if (!isOpen) return null;

    const isSubmitting = submittingChoice !== null;

    const handleFixedChange = (index, nextVal) => {
        setRows((prev) => prev.map((r, i) => (i === index ? { ...r, editedFixed: nextVal } : r)));
    };

    const handleClickApprove = () => {
        if (isSubmitting || !onApprove) return;
        const payloadItems = rows.map((r) => ({
            text: r.originalText,
            fixed: r.editedFixed
        }));
        onApprove(payloadItems);
    };

    const handleClickOriginal = () => {
        if (isSubmitting || !onOriginal) return;
        onOriginal();
    };

    const redLines = [
        ...(Array.isArray(problems) ? problems.filter(Boolean) : []),
        ...(errorContent ? [errorContent] : [])
    ];

    return ReactDOM.createPortal(
        <div className="dm-txc-overlay" role="dialog" aria-modal="true">
            <div className="dm-txc-modal" onClick={(e) => e.stopPropagation()}>
                {/* 헤더 */}
                <div className="dm-txc-header">
                    <div className="dm-txc-header-left">
                        <div className="dm-txc-title-row">
                            <span className="dm-txc-accent-bar" />
                            <h3 className="dm-txc-title">
                                {rows.length > 0
                                    ? `자동 교정된 문구 ${rows.length.toLocaleString()}건을 확인해 주세요`
                                    : (message || '자동 교정된 문구를 확인해 주세요')}
                            </h3>
                        </div>
                        <p className="dm-txc-desc">
                            기본 출력 인코딩(CP949)에서 깨지는 글자를 AI가 자연스러운 표현으로 교정했습니다.<br />
                            교정 문구를 직접 수정하여 승인하거나, 하단 [원문으로 받기]로 원본 그대로 내려받을 수 있습니다.
                        </p>
                    </div>

                    <div className="dm-txc-header-right">
                        <div className="dm-txc-caution-wrap" tabIndex={0}>
                            <span className="dm-txc-caution-badge">
                                <AlertTriangle size={13} />
                                <span>주의사항</span>
                            </span>
                            <div className="dm-txc-caution-popover" role="tooltip">
                                <p>· 출력 파일에만 반영되며, 설문 응답 원본과 맵 데이터는 변경되지 않습니다.</p>
                                <p>· 한 번 승인한 문구는 저장되어 다음 다운로드부터 확인 없이 자동 적용됩니다.</p>
                            </div>
                        </div>

                        <button
                            type="button"
                            className="variable-modal-close dm-txc-close-btn"
                            disabled={isSubmitting}
                            onClick={onClose}
                            title="닫기"
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* 바디 */}
                <div className="dm-txc-body custom-scrollbar">
                    {redLines.length > 0 && (
                        <div className="dm-txc-problems-box" role="alert">
                            {redLines.map((line, idx) => (
                                <div key={idx} className="dm-txc-problems-line">
                                    <AlertCircle size={15} />
                                    <span>{line}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="dm-txc-table-wrap">
                        <table className="dm-txc-table">
                            <thead>
                                <tr>
                                    <th className="col-bad">미지원 글자</th>
                                    <th className="col-orig">원문</th>
                                    <th className="col-fixed">교정 문구 (직접 수정 가능)</th>
                                    <th className="col-where">위치</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row, idx) => (
                                    <tr key={row.key}>
                                        <td>
                                            <div className="dm-txc-bad-chips">
                                                {row.badTokens.length > 0 ? (
                                                    row.badTokens.map((tok, ti) => (
                                                        <span key={ti} className="dm-txc-bad-chip">{tok}</span>
                                                    ))
                                                ) : (
                                                    <span className="dm-txc-bad-chip">-</span>
                                                )}
                                            </div>
                                        </td>
                                        <td>
                                            <div className="dm-txc-orig-text">
                                                {renderHighlightedOriginalText(row.originalText, row.badTokens)}
                                            </div>
                                        </td>
                                        <td>
                                            <input
                                                type="text"
                                                className="dm-txc-fixed-input"
                                                value={row.editedFixed}
                                                disabled={isSubmitting}
                                                onChange={(e) => handleFixedChange(idx, e.target.value)}
                                            />
                                        </td>
                                        <td>
                                            <div className="dm-txc-where-text">{row.whereDisplay}</div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* 푸터 */}
                <div className="dm-txc-footer">
                    <div className="dm-txc-footer-left">
                        <button
                            type="button"
                            className="dm-txc-btn-original"
                            disabled={isSubmitting}
                            onClick={handleClickOriginal}
                        >
                            {submittingChoice === 'original' && <Loader2 size={14} className="dm-txc-spin" />}
                            <span>원문으로 받기</span>
                        </button>
                        <span className="dm-txc-utf8-note">UTF-8(BOM) 양식으로 출력됩니다.</span>
                    </div>

                    <div className="dm-txc-footer-right">
                        {isSubmitting && progressText && (
                            <span className="dm-txc-progress-note">{progressText}</span>
                        )}
                        <button
                            type="button"
                            className="dm-txc-btn-approve"
                            disabled={isSubmitting}
                            onClick={handleClickApprove}
                        >
                            {submittingChoice === 'approve' && <Loader2 size={15} className="dm-txc-spin" />}
                            <span>승인하고 받기</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default ExportTextConfirmModal;

