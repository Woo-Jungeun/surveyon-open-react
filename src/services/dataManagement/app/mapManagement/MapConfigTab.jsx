import React, { useContext, useRef, useEffect, useCallback, useMemo, memo, useState } from 'react';
import KendoGridV2, { GridColumn as Column } from '../../../../components/kendo/KendoGridV2';
import ExcelColumnMenu from '../../../../components/common/grid/ExcelColumnMenu';
import { DropDownList } from "@progress/kendo-react-dropdowns";
import { Plus, Trash2, GripVertical, X } from 'lucide-react';
import { useSelector } from 'react-redux';
import { modalContext } from "@/components/common/Modal.jsx";
import { MapManagementPageApi } from './MapManagementPageApi';
import { MapManagementContext, NUMERIC_FIELDS, MAP_VARIABLE_TYPES, recalcVariables } from './MapManagementUtils';

/** 행 드래그 핸들 셀 */
const CustomReLabelHeaderCell = (props) => {
    const modal = useContext(modalContext);
    const { generateRelabels } = MapManagementPageApi();
    const auth = useSelector((store) => store.auth);
    const { refreshData, setIsForceDirty } = useContext(MapManagementContext);

    const handleSubmit = async () => {
        const pn = sessionStorage.getItem('merge_pn') || sessionStorage.getItem('projectnum');
        const userId = auth?.user?.userId || '';

        if (!pn) {
            modal.showErrorAlert("알림", "프로젝트 정보를 찾을 수 없습니다.");
            return;
        }

        const payload = {
            pn,
            overwrite: true,
            language: 'ko',
            user: userId
        };

        try {
            await modal.showConfirm("알림", "표제목 Re-Label을 진행하시겠습니까? \n(기존 표제목이 모두 덮어씌워질 수 있습니다.)", {
                btns: [
                    { title: "취소", click: () => { } },
                    {
                        title: "진행",
                        click: async () => {
                            try {
                                const res = await generateRelabels.mutateAsync(payload);
                                if (String(res?.success) === '777' || String(res?.success) === '777') {
                                    if (res?.resultjson && res.resultjson.processedCount !== undefined) {
                                        await modal.showAlert("완료", `${res?.message || 'AI 요약본이 매핑되었습니다.'}\n(처리된 문항 건수: ${res.resultjson.processedCount}건)`);
                                    } else {
                                        await modal.showAlert("완료", res?.message || "완료되었습니다.");
                                    }
                                    if (setIsForceDirty) setIsForceDirty(true);
                                    if (refreshData) refreshData();
                                } else {
                                    console.warn("Re-Label Not 777:", res);
                                    if (res?.message) {
                                        await modal.showAlert("알림", res.message);
                                    }
                                }
                            } catch (err) {
                                console.error(err);
                            }
                        }
                    }
                ]
            });
        } catch (err) {
            console.error(err);
        }
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', paddingTop: '0px', paddingBottom: '0px' }}>
            <span style={{ fontSize: '11px', lineHeight: '1' }}>표제목</span>
            <span
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid #059669',
                    borderRadius: '4px',
                    padding: '1px 6px',
                    color: '#059669',
                    fontSize: '10px',
                    lineHeight: '1',
                    background: '#fff',
                    cursor: 'pointer',
                    letterSpacing: '-0.3px',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                    whiteSpace: 'nowrap'
                }}
                title="표제목 자동생성"
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSubmit();
                }}
            >
                자동생성
            </span>
        </div>
    );
};

const DragCell = (props) => {
    const { variables } = useContext(MapManagementContext);
    const { dataItem } = props;

    const handleDragStart = (e) => {
        const index = variables.findIndex(v => v.id === dataItem.id);
        e.dataTransfer.setData("fromIndex", index.toString());
        e.dataTransfer.effectAllowed = "move";
    };

    return (
        <td
            style={{ ...props.style, textAlign: 'center', verticalAlign: 'middle', cursor: 'grab' }}
        >
            <div
                draggable
                onDragStart={handleDragStart}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' }}
            >
                <GripVertical size={16} color="#999" />
            </div>
        </td>
    );
};

// ─────────────────────────────────────────────
// 셀 컴포넌트
// ─────────────────────────────────────────────

const NEW_ROW_PLACEHOLDERS = {
    sysName: '변수명',
    spssName: '자동 생성',
    label: '문항 입력',
    valLen: '1',
    valCnt: '1',
};

const MULTILINE_INPUT_FIELDS = new Set(['label', 'reLabel', 'memo', 'etcOpen']);

/** 텍스트 입력 셀 - 편집 중이면 textarea, 아니면 읽기 전용 div */
const InputCell = (props) => {
    const {
        setVariables,
        newRowErrors,
        clearFieldError,
        editingRowId,
        setEditingRowId,
        editingField,
        setEditingField,
    } = useContext(MapManagementContext);
    const textareaRef = useRef(null);
    const heightRafRef = useRef(null);
    const { dataItem, field, style, className } = props;
    const isMultilineField = MULTILINE_INPUT_FIELDS.has(field);
    const isEditing = dataItem.id === editingRowId || dataItem.isNew;
    const fieldErrorMsg = newRowErrors?.[dataItem.id]?.[field] || '';

    // 멀티라인 컬럼(문항/메모 등)만 내용에 맞게 높이 자동 조정 (단일 줄 컬럼은 scrollHeight 강제 리플로우 생략)
    const adjustHeight = useCallback(() => {
        if (!isMultilineField || !textareaRef.current) return;
        textareaRef.current.style.setProperty("height", "auto", "important");
        textareaRef.current.style.setProperty("height", textareaRef.current.scrollHeight + "px", "important");
    }, [isMultilineField]);

    useEffect(() => {
        return () => {
            if (heightRafRef.current) {
                cancelAnimationFrame(heightRafRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (!isEditing) return;
        if (textareaRef.current && document.activeElement !== textareaRef.current) {
            textareaRef.current.value = dataItem[field] ?? '';
        }
        if (isMultilineField) {
            adjustHeight();
        }
    }, [dataItem[field], isEditing, isMultilineField, adjustHeight]);

    const parseFieldValue = (rawVal) => {
        if (NUMERIC_FIELDS.includes(field)) {
            const trimmed = String(rawVal ?? '').trim();
            // 보기 자리수 · 보기 갯수를 비우면 빈 문자열 유지 -> create-check 에서 null 로 전송해 서버 필수(904) 안내 유도
            if (trimmed === '') {
                return (field === 'valLen' || field === 'valCnt') && dataItem.isNew ? '' : 0;
            }
            const num = Number(trimmed);
            return Number.isFinite(num) ? Math.trunc(num) : (dataItem.isNew ? '' : 0);
        }
        if (field === 'excludeCode' && typeof rawVal === 'string') {
            return rawVal.replace(/\s+/g, '');
        }
        return rawVal;
    };

    const commitFieldValue = (rawVal) => {
        const parsedValue = parseFieldValue(rawVal);
        const currentVal = dataItem[field];
        const isSame =
            currentVal === parsedValue ||
            (currentVal !== '' && parsedValue !== '' && currentVal == parsedValue);

        if (!isSame) {
            setVariables(prev => {
                const hasAnyNew = prev.some(x => x.isNew);
                const updated = prev.map(v => {
                    if (v.id !== dataItem.id) return v;
                    if (field === 'sysName') {
                        return { ...v, sysName: parsedValue, name: parsedValue };
                    }
                    return { ...v, [field]: parsedValue };
                });
                return NUMERIC_FIELDS.includes(field) ? recalcVariables(updated, hasAnyNew) : updated;
            });
        }
    };

    const handleInput = () => {
        if (isMultilineField) {
            if (heightRafRef.current) cancelAnimationFrame(heightRafRef.current);
            heightRafRef.current = requestAnimationFrame(() => {
                heightRafRef.current = null;
                adjustHeight();
            });
        }
        if (fieldErrorMsg) {
            clearFieldError?.(dataItem.id, field);
        }
    };

    // 타이핑 중 전체 그리드 리렌더 방지를 위해 blur(Tab · 다른 칸 클릭 · Enter · 저장 클릭) 시점에 한 번만 반영/재계산
    const handleBlur = (e) => {
        commitFieldValue(e.target.value);
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault(); // 엔터 입력 시 줄바꿈 방지
            e.target.blur(); // 포커스 해제 -> handleBlur 트리거 유도
            if (!dataItem.isNew) {
                setEditingRowId(null); // 편집 모드 종료
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            if (textareaRef.current) {
                textareaRef.current.value = dataItem[field] ?? ''; // 입력값을 기존 값으로 롤백해 변경 방지
            }
            if (!dataItem.isNew) {
                setEditingRowId(null); // 편집 모드 종료
            }
        }
    };

    if (!isEditing) {
        return (
            <td
                style={{
                    ...style,
                    verticalAlign: 'middle',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: style?.width || '1px',
                    cursor: 'pointer'
                }}
                className={className}
                title={dataItem[field] !== undefined && dataItem[field] !== null ? String(dataItem[field]) : ''}
                onClick={() => {
                    setEditingField(field);
                    setEditingRowId(dataItem.id);
                }}
            >
                <div style={{
                    background: 'transparent',
                    border: 'none',
                    pointerEvents: 'none',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    fontSize: '13px',
                    color: '#475569',
                    padding: '2px 4px',
                    width: '100%',
                    boxSizing: 'border-box',
                    textAlign: (field === 'memo' || field === 'label') ? 'left' : 'center'
                }}>
                    {dataItem[field]}
                </div>
            </td>
        );
    }

    const handleFocus = (e) => {
        const val = e.target.value || '';
        e.target.setSelectionRange(val.length, val.length);
    };

    const shouldAutoFocus =
        dataItem.id === editingRowId &&
        (editingField === field || (!editingField && dataItem.isNew && field === 'sysName'));

    return (
        <td
            style={{ ...style, verticalAlign: 'middle' }}
            className={className}
            title={fieldErrorMsg || undefined}
            onClick={(e) => {
                if (editingRowId === dataItem.id || (dataItem.isNew && editingRowId === null)) {
                    e.stopPropagation();
                }
            }}
        >
            <textarea
                ref={textareaRef}
                defaultValue={dataItem[field] ?? ''}
                placeholder={dataItem.isNew ? (NEW_ROW_PLACEHOLDERS[field] || '') : undefined}
                className={`variable-input ${fieldErrorMsg ? 'variable-input-error' : ''}`.trim()}
                rows={1}
                onInput={handleInput}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
                onFocus={handleFocus}
                autoFocus={shouldAutoFocus}
                title={fieldErrorMsg || undefined}
                style={{ textAlign: (field === 'label' || field === 'memo') ? 'left' : 'center' }}
            />
        </td>
    );
};

/** 변수명(sysName) 셀 — 기존 줄은 지금처럼 잠금(읽기 전용), 새 줄(isNew)만 입력 열기 */
const SysNameCell = (props) => {
    if (props.dataItem?.isNew) {
        return <InputCell {...props} field="sysName" />;
    }
    return <ReadOnlyCell {...props} />;
};

/** 시작 자리수(startPos) 셀 — 새 줄 추가 등으로 기존 줄의 시작 자리수가 밀렸을 때 변화량 표시 */
const StartPosCell = (props) => {
    const { originalMap } = useContext(MapManagementContext);
    const { dataItem, style, className } = props;
    const curStart = dataItem?.startPos;
    const orig = !dataItem?.isNew ? originalMap?.get(dataItem?.id) : null;
    const diff =
        orig && Number(orig.startPos) !== Number(curStart)
            ? Number(curStart) - Number(orig.startPos)
            : 0;

    if (diff !== 0) {
        return (
            <td
                style={{ ...style, verticalAlign: 'middle', textAlign: 'center' }}
                className={className}
                title={`기존 시작 자리수 ${orig.startPos} → ${curStart} (${diff > 0 ? `+${diff}` : diff}칸 이동)`}
            >
                <span className="dm-shifted-startpos">
                    <strong>{curStart}</strong>
                    <em>{diff > 0 ? `↓${diff}` : `↑${Math.abs(diff)}`}</em>
                </span>
            </td>
        );
    }

    return <ReadOnlyCell {...props} />;
};

/** 보기(카테고리) 셀 - 편집 중이면 '변경' 버튼 표시 */
const CategoryCell = memo((props) => {
    const { SetEditingCategoryPopupOpen, editingRowId } = useContext(MapManagementContext);
    const isEditing = props.dataItem.id === editingRowId || props.dataItem.isNew;

    return (
        <td style={{ ...props.style, verticalAlign: 'middle' }} className={props.className}>
            <div className="category-cell-container">
                <div
                    className="category-cell-content"
                    style={{
                        border: !isEditing ? 'none' : undefined,
                        background: !isEditing ? 'transparent' : undefined,
                        pointerEvents: !isEditing ? 'none' : undefined
                    }}
                >
                    {props.dataItem.category}
                </div>
                {isEditing && (
                    <button
                        onClick={() => SetEditingCategoryPopupOpen(props.dataItem)}
                        className="category-edit-btn"
                        style={{ cursor: 'pointer', userSelect: 'none' }}
                    >
                        변경
                    </button>
                )}
            </div>
        </td>
    );
});

const LogicCell = (props) => {
    const { setEditingLogicPopupOpen, editingRowId } = useContext(MapManagementContext);
    const { dataItem, style, className } = props;
    const isEditing = dataItem.id === editingRowId || dataItem.isNew;

    return (
        <td style={{ ...style, verticalAlign: 'middle', padding: 0 }} className={className}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', width: '100%', height: '100%', padding: '2px 4px', boxSizing: 'border-box' }}>
                <div style={{ flex: 1, whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: '#4b5563', fontSize: '11px', textAlign: 'left', lineHeight: '1.4' }}>
                    {dataItem.logic}
                </div>
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        setEditingLogicPopupOpen(dataItem);
                    }}
                    title="로직 편집"
                    style={{
                        backgroundColor: '#fff',
                        color: '#059669',
                        border: '1px solid #059669',
                        borderRadius: '4px',
                        padding: '2px 6px',
                        fontSize: '11px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        flexShrink: 0,
                        userSelect: 'none'
                    }}
                >
                    설정
                </button>
            </div>
        </td>
    );
};

const isInsideElement = (target, selector) => {
    return target && typeof target.closest === 'function' ? !!target.closest(selector) : false;
};

let isDraggingTypeCell = false;
let dragStartId = null;
let dragLastEnteredId = null;
let typeDragJustEnded = false;
let globalSetEditingRowId = null;
const dragSelectedIds = new Set();
let dragBaseSelectedIds = new Set(); // Ctrl 다중 선택용 베이스 스냅샷
let isPendingCtrlRelease = false; // Ctrl 키를 누르고 다중선택 중인지 여부

window.addEventListener('pointerdown', (e) => {
    typeDragJustEnded = false;
    if (e.target && !isInsideElement(e.target, '.k-popup') && !isInsideElement(e.target, '.k-list-container') && !isInsideElement(e.target, '.k-animation-container') && !isInsideElement(e.target, '.dm-dropdown-popup') && !isInsideElement(e.target, '.dm-type-dropdown')) {
        window.dispatchEvent(new CustomEvent('closeOtherTypeDropdowns', { detail: null }));
    }
}, { capture: true });

const handleGlobalPointerUp = (e) => {
    if (isDraggingTypeCell) {
        if (e && (e.ctrlKey || e.metaKey)) {
            // Ctrl 키가 눌려있으면 즉시 열지 않고, 키를 뗄 때까지 보류
            isPendingCtrlRelease = true;
        } else {
            typeDragJustEnded = true;
            if (dragLastEnteredId !== null) {
                window.dispatchEvent(new CustomEvent('openTypeCell', { detail: dragLastEnteredId }));
            }
        }
    }
    isDraggingTypeCell = false;
    dragStartId = null;
};
window.addEventListener('mouseup', handleGlobalPointerUp);
window.addEventListener('pointerup', handleGlobalPointerUp);

const handleGlobalScrollTypeCell = (e) => {
    if (isInsideElement(e.target, '.k-popup') || isInsideElement(e.target, '.k-list-container') || isInsideElement(e.target, '.dm-dropdown-popup') || e.target?.classList?.contains('k-list-content') || e.target?.classList?.contains('k-popup')) {
        return;
    }
    window.dispatchEvent(new CustomEvent('closeOtherTypeDropdowns', { detail: null }));
};
window.addEventListener('scroll', handleGlobalScrollTypeCell, true);

// Ctrl 뗐을 때 보류해둔 편집 모드 진입 실행
window.addEventListener('keyup', (e) => {
    if (e.key === 'Control' || e.key === 'Meta') {
        if (isPendingCtrlRelease) {
            isPendingCtrlRelease = false;
            typeDragJustEnded = true;
            if (dragLastEnteredId !== null) {
                window.dispatchEvent(new CustomEvent('openTypeCell', { detail: dragLastEnteredId }));
            }
        }
    }
});

const INLINE_STYLE = `
td.type-cell-selected,
.type-cell-selected {
    background-color: #f0faf5 !important;
}
.type-cell-selected > div,
.type-cell-selected .variable-text-readonly,
.type-cell-selected .dm-type-dropdown,
td.type-cell-selected .dm-type-dropdown {
    background-color: #f0faf5 !important;
}
.dm-type-dropdown {
    height: 22px !important;
    min-height: 22px !important;
    border: 1px solid #cbd5e1 !important;
    border-radius: 4px !important;
    background-color: #ffffff !important;
    box-sizing: border-box !important;
    transition: all 0.15s ease !important;
    font-size: 13px !important;
}
.dm-type-dropdown:focus,
.dm-type-dropdown.k-focus,
.dm-type-dropdown.k-state-focused,
.dm-type-dropdown:focus-within {
    border-color: #16a34a !important;
    box-shadow: 0 0 0 2px rgba(22, 163, 74, 0.15) !important;
    outline: none !important;
}
.dm-type-dropdown .k-input-inner,
.dm-type-dropdown .k-input-value-text {
    padding: 0px 6px !important;
    height: 20px !important;
    line-height: 20px !important;
    display: flex !important;
    align-items: center !important;
    font-size: 13px !important;
}
.dm-type-dropdown .k-input-button,
.dm-type-dropdown .k-select {
    padding: 0 !important;
    width: 20px !important;
    height: 20px !important;
    min-width: 20px !important;
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    border: none !important;
    background: transparent !important;
    color: #64748b !important;
}
.dm-dropdown-popup {
    border: 1px solid #cbd5e1 !important;
    border-radius: 6px !important;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12) !important;
    padding: 2px 0 !important;
}
.dm-dropdown-popup .k-list-item {
    min-height: 24px !important;
    padding: 3px 8px !important;
    font-size: 13px !important;
    line-height: 1.3 !important;
    transition: background-color 0.15s ease !important;
}
.dm-dropdown-popup .k-list-item:hover,
.dm-dropdown-popup .k-list-item.k-hover,
.dm-dropdown-popup .k-item.k-state-hover {
    background-color: #f0faf5 !important;
    color: #15803d !important;
}
.dm-dropdown-popup .k-list-item.k-selected,
.dm-dropdown-popup .k-item.k-state-selected {
    background-color: #dcfce7 !important;
    color: #166534 !important;
    font-weight: 600 !important;
}
.dm-type-cell .variable-text-readonly {
    font-size: 13px !important;
}
`;
document.head.insertAdjacentHTML('beforeend', `<style>${INLINE_STYLE}</style>`);

/** 변수 유형 셀 - 편집 중이면 드롭다운, 아니면 읽기 전용 (초고속 드래그 다중선택 지원) */
const TypeCell = memo((props) => {
    const { setVariables, newRowErrors, clearFieldError, editingRowId, setEditingRowId } = useContext(MapManagementContext);
    globalSetEditingRowId = setEditingRowId;
    const { dataItem, style, className } = props;
    const typeErrorMsg = newRowErrors?.[dataItem.id]?.type || '';
    const isCustom = String(dataItem.type || '').toLowerCase() === 'custom';
    const cellStyle = {
        ...style,
        verticalAlign: 'middle',
        backgroundColor: isCustom ? '#FFF9C4' : undefined,
        userSelect: 'none'
    };

    const [isLocalEditing, setIsLocalEditing] = useState(false);
    const isEditing = dataItem.id === editingRowId || dataItem.isNew || isLocalEditing;
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
        const handler = (e) => {
            if (String(e.detail) === String(dataItem.id)) {
                window.dispatchEvent(new CustomEvent('closeOtherTypeDropdowns', { detail: dataItem.id }));
                setIsLocalEditing(true);
            } else {
                setIsOpen(false);
                setIsLocalEditing(false);
            }
        };
        window.addEventListener('openTypeCell', handler);
        return () => window.removeEventListener('openTypeCell', handler);
    }, [dataItem.id]);

    useEffect(() => {
        const closeHandler = (e) => {
            if (String(e.detail) !== String(dataItem.id)) {
                setIsOpen(false);
                setIsLocalEditing(false);
            }
        };
        window.addEventListener('closeOtherTypeDropdowns', closeHandler);
        return () => window.removeEventListener('closeOtherTypeDropdowns', closeHandler);
    }, [dataItem.id]);

    useEffect(() => {
        if (isEditing && typeDragJustEnded) {
            // React 렌더링 + Kendo 내부 포커스 이벤트를 충분히 기다린 후 안정적으로 열기
            const timer = setTimeout(() => {
                window.dispatchEvent(new CustomEvent('closeOtherTypeDropdowns', { detail: dataItem.id }));
                setIsOpen(true);
                // 연 이후에는 재실행 방지를 위해 flag 해제
                typeDragJustEnded = false;
            }, 100);
            return () => clearTimeout(timer);
        }
    }, [isEditing, dataItem.id]);

    const handleOpen = () => {
        window.dispatchEvent(new CustomEvent('closeOtherTypeDropdowns', { detail: dataItem.id }));
        setIsOpen(true);
    };
    const handleClose = () => setIsOpen(false);

    const handleChange = (e) => {
        setIsOpen(false);
        setIsLocalEditing(false);
        const newType = String(e.target.value).toLowerCase();
        if (typeErrorMsg) {
            clearFieldError?.(dataItem.id, 'type');
        }
        setVariables(prev => prev.map(v => {
            const isTarget = v.id === dataItem.id || dragSelectedIds.has(v.id) || dragSelectedIds.has(String(v.id));
            if (isTarget) {
                const updated = { ...v, type: newType };
                if (newType === 'custom') {
                    updated.isBaked = false;
                }
                return updated;
            }
            return v;
        }));
        // 변경 완료 후 드래그 선택 리셋
        dragSelectedIds.clear();
        dragBaseSelectedIds.clear();
        dragStartId = null;
        dragLastEnteredId = null;
        document.querySelectorAll('.type-cell-selected').forEach(el => el.classList.remove('type-cell-selected'));
    };

    const typeOptions = MAP_VARIABLE_TYPES;

    const handlePointerDown = (e) => {
        if (!isEditing) {
            // Portal 내부 클릭 시 무시
            if (isInsideElement(e.target, '.k-popup') || isInsideElement(e.target, '.k-list-container') || isInsideElement(e.target, '.k-animation-container') || isInsideElement(e.target, '.dm-dropdown-popup')) {
                return;
            }

            e.preventDefault();
            e.stopPropagation(); // Kendo Grid 행 선택 방지

            isDraggingTypeCell = true;
            dragStartId = dataItem.id;
            dragLastEnteredId = dataItem.id;

            const isMultiSelect = e.ctrlKey || e.metaKey;

            if (!isMultiSelect) {
                // 일반 클릭이면 전부 지움
                dragSelectedIds.clear();
                document.querySelectorAll('.type-cell-selected').forEach(el => el.classList.remove('type-cell-selected'));
            } else if (dragSelectedIds.has(dataItem.id) || dragSelectedIds.has(String(dataItem.id))) {
                // 이미 선택된 대상을 Ctrl+클릭 시 선택 해제(토글) 후 드래그 종료
                dragSelectedIds.delete(dataItem.id);
                dragSelectedIds.delete(String(dataItem.id));
                e.currentTarget.classList.remove('type-cell-selected');
                isDraggingTypeCell = false; // 드래그 모드로 진입하지 않음
                dragBaseSelectedIds = new Set(dragSelectedIds);
                return;
            }

            // 스냅샷 베이스 저장 (Ctrl 드래그 지지대가 됌)
            dragBaseSelectedIds = new Set(dragSelectedIds);

            dragSelectedIds.add(dataItem.id);
            e.currentTarget.classList.add('type-cell-selected');
        }
    };

    const handlePointerEnter = (e) => {
        if (isDraggingTypeCell && dragStartId && !isEditing) {
            dragLastEnteredId = dataItem.id;
            const cells = Array.from(document.querySelectorAll('td.dm-type-cell'));
            const startIndex = cells.findIndex(c => c.getAttribute('data-row-id') == dragStartId);
            const currentIndex = cells.findIndex(c => c.getAttribute('data-row-id') == dataItem.id);

            if (startIndex !== -1 && currentIndex !== -1) {
                const min = Math.min(startIndex, currentIndex);
                const max = Math.max(startIndex, currentIndex);

                // 기존 상태 클리어 (Ctrl로 스냅샷 떠둔 것 제외)
                document.querySelectorAll('.type-cell-selected').forEach(el => {
                    const idStr = el.getAttribute('data-row-id');
                    if (!dragBaseSelectedIds.has(Number(idStr)) && !dragBaseSelectedIds.has(idStr)) {
                        el.classList.remove('type-cell-selected');
                    }
                });

                dragSelectedIds.clear();
                dragBaseSelectedIds.forEach(id => dragSelectedIds.add(id));

                for (let i = min; i <= max; i++) {
                    const targetCell = cells[i];
                    targetCell.classList.add('type-cell-selected');
                    const rowIdStr = targetCell.getAttribute('data-row-id');
                    dragSelectedIds.add(Number(rowIdStr));
                    dragSelectedIds.add(rowIdStr);
                }
            }
        }
    };

    const isSelectedManually = dragSelectedIds.has(dataItem.id) || dragSelectedIds.has(String(dataItem.id)) || dragSelectedIds.has(Number(dataItem.id));

    if (!isEditing) {
        return (
            <td
                style={{ ...cellStyle, cursor: 'cell' }}
                className={`${className || ''} dm-type-cell ${isSelectedManually ? 'type-cell-selected' : ''}`}
                data-row-id={dataItem.id}
                onPointerDown={handlePointerDown}
                onPointerEnter={handlePointerEnter}
                onMouseDown={e => {
                    e.stopPropagation();
                    if (e.ctrlKey || e.metaKey) e.preventDefault();
                }}
                onClick={e => e.stopPropagation()}
            >
                <div className="variable-text-readonly" style={{ background: 'transparent', border: '1px solid transparent', pointerEvents: 'none' }}>
                    {dataItem.type}
                </div>
            </td>
        );
    }

    return (
        <td
            style={cellStyle}
            className={`${className || ''} dm-type-cell ${isSelectedManually ? 'type-cell-selected' : ''}`.trim()}
            title={typeErrorMsg || undefined}
            onMouseDown={e => e.stopPropagation()}
            onClick={e => e.stopPropagation()}
        >
            <DropDownList
                data={typeOptions}
                value={dataItem.type}
                onChange={handleChange}
                opened={isOpen}
                onOpen={handleOpen}
                onClose={handleClose}
                style={{ width: '100%' }}
                className={`dm-type-dropdown ${typeErrorMsg ? 'dm-type-dropdown-error' : ''}`.trim()}
                popupSettings={{ className: 'dm-dropdown-popup' }}
            />
        </td>
    );
});

/** 체크박스 셀 - 상세 설정 ON이거나 편집 행이면 활성화 */
const CheckboxCell = memo((props) => {
    const { setVariables, editingRowId, isDetailed } = useContext(MapManagementContext);
    const { dataItem, field, style, className } = props;

    const handleChange = (e) => {
        const isChecked = e.target.checked;
        setVariables(prev => prev.map(v => v.id === dataItem.id ? { ...v, [field]: isChecked } : v));
    };

    // 상세 설정 ON이거나, 해당 행이 편집 중이거나, 신규 행이면 클릭 가능
    const isEditing = isDetailed || dataItem.id === editingRowId || dataItem.isNew;
    const isChecked = !!(dataItem[field]);

    return (
        <td style={{ ...style, textAlign: 'center', verticalAlign: 'middle', padding: 0, cursor: isEditing ? 'pointer' : 'default', userSelect: 'none' }} className={className}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '24px', width: '100%', userSelect: 'none', cursor: isEditing ? 'pointer' : 'default' }}>
                <label className={`dm-checkbox-label ${isEditing ? '' : 'dm-checkbox-disabled'}`} style={{ userSelect: 'none', cursor: isEditing ? 'pointer' : 'default' }}>
                    <input
                        type="checkbox"
                        className="dm-checkbox-input"
                        checked={isChecked}
                        onChange={handleChange}
                        disabled={!isEditing}
                        style={{ userSelect: 'none', cursor: isEditing ? 'pointer' : 'default' }}
                    />
                    <span className="dm-checkbox-box" style={{ userSelect: 'none', cursor: isEditing ? 'pointer' : 'default' }} />
                </label>
            </div>
        </td>
    );
});


/** 읽기 전용 셀 - 박스 없이 텍스트만 표시 (그리드 기본 글씨 크기와 통일) */
const ReadOnlyCell = (props) => (
    <td style={{ ...props.style, verticalAlign: 'middle', textAlign: 'center' }} className={props.className}>
        <span style={{ userSelect: 'none', color: '#475569', fontSize: '13px', fontWeight: 500 }}>{props.dataItem[props.field]}</span>
    </td>
);

/** 행 추가 버튼 셀 */
const AddCell = (props) => {
    const { onAdd } = useContext(MapManagementContext);
    const handleAddClick = (e) => {
        e.stopPropagation();
        const gridContent = document.querySelector('.variable-page-card .k-grid-content');
        if (gridContent) {
            window.mapScrollPosToRestore = {
                top: gridContent.scrollTop,
                left: gridContent.scrollLeft
            };
        }
        onAdd(props.dataItem.id);
    };
    return (
        <td style={{ ...props.style, textAlign: 'center', verticalAlign: 'middle' }}>
            <button
                type="button"
                title="이 줄 바로 뒤에 새 변수 추가"
                onClick={handleAddClick}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#16a34a' }}
            >
                <Plus size={18} />
            </button>
        </td>
    );
};

/** 행 체크박스 셀 */
const RowSelectCell = (props) => {
    const { selectedIds, setSelectedIds } = useContext(MapManagementContext);
    const id = props.dataItem.id;
    const checked = selectedIds?.has(id) ?? false;

    const handleChange = (e) => {
        e.stopPropagation();
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    return (
        <td style={{ ...props.style, textAlign: 'center', verticalAlign: 'middle', padding: 0, cursor: 'pointer', userSelect: 'none' }}
            onClick={e => e.stopPropagation()}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '24px', width: '100%', userSelect: 'none', cursor: 'pointer' }}>
                <label className="dm-checkbox-label" style={{ userSelect: 'none', cursor: 'pointer' }}>
                    <input
                        type="checkbox"
                        className="dm-checkbox-input"
                        checked={checked}
                        onChange={handleChange}
                        style={{ userSelect: 'none', cursor: 'pointer' }}
                    />
                    <span className="dm-checkbox-box" style={{ userSelect: 'none', cursor: 'pointer' }} />
                </label>
            </div>
        </td>
    );
};

/** 헤더 전체 체크박스 */
const HeaderCheckboxCell = ({ allIds, style, className }) => {
    const { selectedIds, setSelectedIds } = useContext(MapManagementContext);
    const safeSelected = selectedIds ?? new Set();
    const allChecked = allIds.length > 0 && allIds.every(id => safeSelected.has(id));
    const someChecked = allIds.some(id => safeSelected.has(id));

    const handleChange = () => {
        setSelectedIds(() => {
            if (allChecked) return new Set();
            return new Set(allIds);
        });
    };

    return (
        <th style={{ ...style, textAlign: 'center', verticalAlign: 'middle', padding: 0 }} className={className}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', width: '100%' }}>
                <label className="dm-checkbox-label">
                    <input
                        type="checkbox"
                        className="dm-checkbox-input"
                        checked={allChecked}
                        ref={el => { if (el) el.indeterminate = someChecked && !allChecked; }}
                        onChange={handleChange}
                    />
                    <span className="dm-checkbox-box" />
                </label>
            </div>
        </th>
    );
};

/** 행 삭제 버튼 셀 */
const DeleteCell = (props) => {
    const { onDelete } = useContext(MapManagementContext);

    const handleRemove = (e) => {
        const gridContent = document.querySelector('.variable-page-card .k-grid-content');
        if (gridContent) {
            window.mapScrollPosToRestore = {
                top: gridContent.scrollTop,
                left: gridContent.scrollLeft
            };
        }
        onDelete(props.dataItem.id);
    };

    return (
        <td style={{ ...props.style, textAlign: 'center', verticalAlign: 'middle' }}>
            <button
                onClick={handleRemove}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
            >
                <Trash2 size={16} />
            </button>
        </td>
    );
};

/** 필드명에 따라 적절한 셀 컴포넌트 반환 */
const getCell = (field) => {
    switch (field) {
        case 'drag': return DragCell;
        case 'sysName': return SysNameCell;
        case 'startPos': return StartPosCell;
        case 'totalLen': return ReadOnlyCell;
        case 'name':
        case 'label':
        case 'reLabel':
        case 'excludeCode':
        case 'minQuestions':
        case 'memo':
        case 'valLen':
        case 'valCnt':
        case 'decimal':
        case 'etcOpen':
        case 'spssName': return InputCell;
        case 'category': return CategoryCell;
        case 'type': return TypeCell;
        case 'logic': return LogicCell;
        case 'multiValChange':
        case 'excludeOpenMerge':
        case 'verificationVar':
        case 'excludeOutput': return CheckboxCell;
        case 'checkbox': return RowSelectCell;
        case 'add': return AddCell;
        case 'delete': return DeleteCell;
        default: return null;
    }
};

const MapConfigTab = ({
    variables,
    isDetailed,
    setIsDetailed,
    sort,
    filter,
    setSort,
    setFilter,
    skip,
    pageSize,
    pageChange,
    setEditingRowId,
    searchQuery,
    setSearchQuery
}) => {
    const { variables: ctxVars, setVariables, editingRowId, moveVariable } = useContext(MapManagementContext);

    React.useLayoutEffect(() => {
        if (window.mapScrollPosToRestore) {
            const gridContent = document.querySelector('.variable-page-card .k-grid-content');
            if (gridContent) {
                gridContent.scrollTo({
                    top: window.mapScrollPosToRestore.top,
                    left: window.mapScrollPosToRestore.left,
                    behavior: 'instant'
                });
            }
            window.mapScrollPosToRestore = null;
        }
    }, [variables]);
    const auth = useSelector((store) => store.auth);
    const projectUserGroup = sessionStorage.getItem("usergroup") || "";
    const isResearcher = (auth?.user?.userAuth || []).includes("연구원") || projectUserGroup.includes("연구원");
    const allIds = useMemo(() => (ctxVars || []).map(v => v.id), [ctxVars]);

    // ── Grid Props & 상태 최적화 ──
    const bakedSelectedState = useMemo(() =>
        (ctxVars || []).reduce((obj, v) => ({ ...obj, [v.id]: (v.sysName === 'pid' || v.sysName === 'pn') ? true : !!v.isBaked }), {}),
        [ctxVars]);

    const silsaSelectedState = useMemo(() =>
        (ctxVars || []).reduce((obj, v) => ({ ...obj, [v.id]: (v.sysName === 'pid' || v.sysName === 'pn') ? true : !!v.isSilsa }), {}),
        [ctxVars]);

    const handleBakedSelectedChange = useCallback((state) => {
        setVariables(prev => prev.map(v => ({ ...v, isBaked: (v.sysName === 'pid' || v.sysName === 'pn') ? true : !!state[v.id] })));
    }, [setVariables]);

    const handleSilsaSelectedChange = useCallback((state) => {
        setVariables(prev => prev.map(v => ({ ...v, isSilsa: (v.sysName === 'pid' || v.sysName === 'pn') ? true : !!state[v.id] })));
    }, [setVariables]);

    const isItemSelectable = useCallback((item) => item?.sysName !== 'pid' && item?.sysName !== 'pn' && String(item?.type || '').toLowerCase() !== 'custom', []);
    const isSilsaSelectable = useCallback((item) => item?.sysName !== 'pid' && item?.sysName !== 'pn' && String(item?.type || '').toLowerCase() !== 'custom', []);

    const BakedSelectionCell = useCallback((props) => {
        const { dataItem } = props;
        if (!dataItem) return <td />;

        const isSelectable = isItemSelectable(dataItem);
        const checked = !!bakedSelectedState[dataItem.id];

        const handleChange = (e) => {
            if (!isSelectable) return;
            const next = { ...bakedSelectedState };
            if (next[dataItem.id]) {
                delete next[dataItem.id];
            } else {
                next[dataItem.id] = true;
            }
            handleBakedSelectedChange(next);
        };

        return (
            <td style={{ textAlign: 'center', verticalAlign: 'middle', padding: 0, cursor: isSelectable ? 'pointer' : 'default', userSelect: 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '24px', width: '100%', userSelect: 'none', cursor: isSelectable ? 'pointer' : 'default' }}>
                    <label className={`dm-checkbox-label ${isSelectable ? '' : 'dm-checkbox-disabled'}`} style={{ userSelect: 'none', cursor: isSelectable ? 'pointer' : 'default' }}>
                        <input
                            type="checkbox"
                            className="dm-checkbox-input"
                            checked={checked}
                            disabled={!isSelectable}
                            onChange={handleChange}
                            onClick={(e) => e.stopPropagation()}
                            style={{ userSelect: 'none', cursor: isSelectable ? 'pointer' : 'default' }}
                        />
                        <span className="dm-checkbox-box" onClick={(e) => e.stopPropagation()} style={{ userSelect: 'none', cursor: isSelectable ? 'pointer' : 'default' }} />
                    </label>
                </div>
            </td>
        );
    }, [bakedSelectedState, handleBakedSelectedChange, isItemSelectable]);

    const SilsaSelectionCell = useCallback((props) => {
        const { dataItem } = props;
        if (!dataItem) return <td />;

        const isSelectable = isSilsaSelectable(dataItem);
        const checked = !!silsaSelectedState[dataItem.id];

        const handleChange = (e) => {
            if (!isSelectable) return;
            const next = { ...silsaSelectedState };
            if (next[dataItem.id]) {
                delete next[dataItem.id];
            } else {
                next[dataItem.id] = true;
            }
            handleSilsaSelectedChange(next);
        };

        return (
            <td style={{ textAlign: 'center', verticalAlign: 'middle', padding: 0, cursor: isSelectable ? 'pointer' : 'default', userSelect: 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '24px', width: '100%', userSelect: 'none', cursor: isSelectable ? 'pointer' : 'default' }}>
                    <label className={`dm-checkbox-label ${isSelectable ? '' : 'dm-checkbox-disabled'}`} style={{ userSelect: 'none', cursor: isSelectable ? 'pointer' : 'default' }}>
                        <input
                            type="checkbox"
                            className="dm-checkbox-input"
                            checked={checked}
                            disabled={!isSelectable}
                            onChange={handleChange}
                            onClick={(e) => e.stopPropagation()}
                            style={{ userSelect: 'none', cursor: isSelectable ? 'pointer' : 'default' }}
                        />
                        <span className="dm-checkbox-box" onClick={(e) => e.stopPropagation()} style={{ userSelect: 'none', cursor: isSelectable ? 'pointer' : 'default' }} />
                    </label>
                </div>
            </td>
        );
    }, [silsaSelectedState, handleSilsaSelectedChange, isSilsaSelectable]);

    const BakedSelectionHeaderCell = useCallback(() => {
        const ref = useRef(null);

        const selectableItems = useMemo(
            () => (ctxVars ?? []).filter((item) => isItemSelectable(item)),
            [ctxVars]
        );

        const allChecked = selectableItems.length > 0 && selectableItems.every((item) => bakedSelectedState[item.id]);
        const someChecked = selectableItems.some((item) => bakedSelectedState[item.id]) && !allChecked;

        useEffect(() => {
            if (ref.current) ref.current.indeterminate = someChecked;
        }, [someChecked]);

        const stop = (e) => e.stopPropagation();

        const onHeaderChange = (e) => {
            const checked = e.target.checked;
            const next = {};
            (ctxVars || []).forEach((item) => {
                if (!isItemSelectable(item)) {
                    next[item.id] = false;
                } else {
                    next[item.id] = checked;
                }
            });
            handleBakedSelectedChange(next);
        };

        return (
            <div
                onClick={stop}
                style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    width: '100%',
                    cursor: 'pointer',
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                    msUserSelect: 'none',
                    paddingTop: '4px',
                    paddingBottom: '4px'
                }}
            >
                <label className="dm-checkbox-label" style={{ margin: 0, display: 'flex', alignItems: 'center', cursor: 'pointer', paddingTop: '2px', paddingBottom: '2px' }}>
                    <input
                        ref={ref}
                        type="checkbox"
                        className="dm-checkbox-input"
                        checked={allChecked}
                        onChange={onHeaderChange}
                        style={{ cursor: 'pointer' }}
                    />
                    <span className="dm-checkbox-box" style={{ cursor: 'pointer' }} />
                </label>
                <span style={{
                    fontSize: '11px',
                    lineHeight: '1.3',
                    textAlign: 'left',
                    display: 'inline-block',
                    cursor: 'pointer',
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                    msUserSelect: 'none',
                    paddingTop: '1px',
                    paddingBottom: '1px'
                }}>SRT<br />이관</span>
            </div>
        );
    }, [ctxVars, bakedSelectedState, handleBakedSelectedChange, isItemSelectable]);

    const SilsaSelectionHeaderCell = useCallback(() => {
        const ref = useRef(null);

        const selectableItems = useMemo(
            () => (ctxVars ?? []).filter((item) => isSilsaSelectable(item)),
            [ctxVars]
        );

        const allChecked = selectableItems.length > 0 && selectableItems.every((item) => silsaSelectedState[item.id]);
        const someChecked = selectableItems.some((item) => silsaSelectedState[item.id]) && !allChecked;

        useEffect(() => {
            if (ref.current) ref.current.indeterminate = someChecked;
        }, [someChecked]);

        const stop = (e) => e.stopPropagation();

        const onHeaderChange = (e) => {
            const checked = e.target.checked;
            const next = {};
            (ctxVars || []).forEach((item) => {
                if (!isSilsaSelectable(item)) {
                    next[item.id] = false;
                } else {
                    next[item.id] = checked;
                }
            });
            handleSilsaSelectedChange(next);
        };

        return (
            <div
                onClick={stop}
                style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    width: '100%',
                    cursor: 'pointer',
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                    msUserSelect: 'none',
                    paddingTop: '4px',
                    paddingBottom: '4px'
                }}
            >
                <label className="dm-checkbox-label" style={{ margin: 0, display: 'flex', alignItems: 'center', cursor: 'pointer', paddingTop: '2px', paddingBottom: '2px' }}>
                    <input
                        ref={ref}
                        type="checkbox"
                        className="dm-checkbox-input"
                        checked={allChecked}
                        onChange={onHeaderChange}
                        style={{ cursor: 'pointer' }}
                    />
                    <span className="dm-checkbox-box" style={{ cursor: 'pointer' }} />
                </label>
                <span style={{
                    fontSize: '11px',
                    lineHeight: '1.3',
                    textAlign: 'left',
                    display: 'inline-block',
                    cursor: 'pointer',
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                    msUserSelect: 'none',
                    paddingTop: '1px',
                    paddingBottom: '1px'
                }}>실사<br />이관</span>
            </div>
        );
    }, [ctxVars, silsaSelectedState, handleSilsaSelectedChange, isSilsaSelectable]);

    const displayData = useMemo(() => {
        const sliced = variables.slice(skip, skip + pageSize);
        return sliced.map(item => ({
            ...item,
            isBaked: (item.sysName === 'pid' || item.sysName === 'pn') ? true : !!bakedSelectedState[item.id],
            isSilsa: (item.sysName === 'pid' || item.sysName === 'pn') ? true : !!silsaSelectedState[item.id]
        }));
    }, [variables, skip, pageSize, bakedSelectedState, silsaSelectedState]);

    const rowRender = useCallback((trElement, props) => {
        const { dataItem, dataIndex } = props;
        const isEditing = dataItem.id === editingRowId;
        const isNew = dataItem.isNew;

        const baseClass = (trElement.props.className || "")
            .replace(/\bk-selected\b/g, "")
            .replace(/\bk-state-selected\b/g, "");

        const trProps = {
            ...trElement.props,
            className: `${baseClass} ${isEditing ? 'editing-row' : ''} ${isNew ? 'new-row' : ''}`.trim(),
            style: {
                ...trElement.props.style,
                borderLeft: isEditing ? '3px solid var(--dm-primary)' : trElement.props.style?.borderLeft,
            },
            onDragOver: (e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                const rect = e.currentTarget.getBoundingClientRect();
                const y = e.clientY - rect.top;

                if (y < rect.height / 2) {
                    e.currentTarget.classList.add("dm-drag-over-top");
                    e.currentTarget.classList.remove("dm-drag-over-bottom");
                } else {
                    e.currentTarget.classList.add("dm-drag-over-bottom");
                    e.currentTarget.classList.remove("dm-drag-over-top");
                }
            },
            onDragLeave: (e) => {
                e.currentTarget.classList.remove("dm-drag-over-top");
                e.currentTarget.classList.remove("dm-drag-over-bottom");
            },
            onDrop: (e) => {
                e.preventDefault();
                e.currentTarget.classList.remove("dm-drag-over-top");
                e.currentTarget.classList.remove("dm-drag-over-bottom");

                const fromIndexStr = e.dataTransfer.getData("fromIndex");
                const fromIndex = parseInt(fromIndexStr, 10);
                if (!isNaN(fromIndex)) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const y = e.clientY - rect.top;
                    const fullTargetIdx = (ctxVars || []).findIndex(v => v.id === dataItem.id);
                    let targetIndex = fullTargetIdx !== -1 ? fullTargetIdx : dataIndex;

                    if (y >= rect.height / 2) {
                        targetIndex += 1;
                    }

                    if (fromIndex < targetIndex) {
                        targetIndex -= 1;
                    }

                    if (fromIndex !== targetIndex) {
                        moveVariable(fromIndex, targetIndex);
                    }
                }
            }
        };
        return React.cloneElement(trElement, { ...trProps }, trElement.props.children);
    }, [ctxVars, editingRowId, moveVariable]);

    const handlePageChange = useCallback((e) => {
        if (pageChange) {
            pageChange(e);
        }
        // 페이지 변경 시 스크롤 맨 위로 이동
        const gridContent = document.querySelector('.variable-page-card .k-grid-content');
        if (gridContent) {
            gridContent.scrollTop = 0;
        }
    }, [pageChange]);

    const mappingColumns = useMemo(() => {
        const commonPrefix = [
            { field: 'drag', title: '순서\n변경', width: '42px', cell: DragCell },
            { field: 'add', title: '추가', width: '42px' },
            { field: 'sysName', title: '변수명', width: '85px' },
            { field: 'spssName', title: 'SPSS명', width: '80px' },
        ];

        let cols = [];
        if (isDetailed) {
            cols = [
                ...commonPrefix,
                { field: 'logic', title: '로직체크', width: '110px' },
                { field: 'label', title: '문항', width: '220px' },
                { field: 'reLabel', title: '표제목', width: '180px', headerCell: CustomReLabelHeaderCell },
                { field: 'excludeCode', title: '분석제외\n코드', width: '90px' },
                { field: 'decimal', title: '소수점\n자리수', width: '75px' },
                { field: 'type', title: '변수 유형', width: '100px' },
                { field: 'minQuestions', title: '문항\n최소갯수', width: '80px' },
                { field: 'etcOpen', title: '기타\n오픈정의', width: '140px' },
                { field: 'multiValChange', title: '멀티값\n변경', width: '75px' },
                { field: 'excludeOpenMerge', title: '오픈머지\n제외', width: '80px' },
                { field: 'verificationVar', title: '검증\n문항', width: '70px' },
                { field: 'excludeOutput', title: '출력\n제외', width: '70px' },
                { field: 'memo', title: '메모', width: '180px' },
                { field: 'delete', title: '삭제', width: '42px' }
            ];
        } else {
            cols = [
                ...commonPrefix,
                { field: 'startPos', title: '시작\n자리수', width: '65px' },
                { field: 'valLen', title: '보기\n자리수', width: '60px' },
                { field: 'valCnt', title: '보기\n갯수', width: '55px' },
                { field: 'totalLen', title: '총\n자리수', width: '60px' },
                { field: 'etcOpen', title: '기타\n오픈정의', width: '105px' },
                { field: 'logic', title: '로직체크', width: '115px' },
                { field: 'label', title: '문항', width: '190px' },
                { field: 'decimal', title: '소수점\n자리수', width: '60px' },
                { field: 'type', title: '변수\n유형', width: '95px' },
                { field: 'minQuestions', title: '문항\n최소갯수', width: '65px' },
                { field: 'delete', title: '삭제', width: '42px' }
            ];
        }

        const insertAfterField = isDetailed ? "reLabel" : "label";
        const insertIdx = cols.findIndex(c => c.field === insertAfterField);

        const silsaSelectionCol = {
            field: 'isSilsa',
            title: '실사 이관',
            width: '65px',
            cell: SilsaSelectionCell,
            headerCell: SilsaSelectionHeaderCell
        };

        const selectionCol = {
            field: 'isBaked',
            title: 'SRT 이관',
            width: '65px',
            cell: BakedSelectionCell,
            headerCell: BakedSelectionHeaderCell
        };

        if (insertIdx !== -1) {
            cols.splice(insertIdx + 1, 0, selectionCol, silsaSelectionCol);
        } else {
            cols.push(selectionCol, silsaSelectionCol);
        }

        return cols;
    }, [isDetailed, BakedSelectionCell, BakedSelectionHeaderCell, SilsaSelectionCell, SilsaSelectionHeaderCell]);

    return (
        <>
            <div className="map-subheader">
                <div className="map-stats">
                    <span className="stat-item">전체 <strong>{variables.length}</strong> 건</span>
                </div>
                <div className="map-controls">
                    {/* <span className="grid-guide"><span className="guide-icon">💡</span> 셀 클릭 편집 | '+': 행 추가 | 'Trash': 삭제 | 가로/세로 스크롤 시 고정</span> */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginRight: '16px', position: 'relative' }}>
                        <input
                            type="text"
                            placeholder="변수명 · SPSS명 · 문항 검색"
                            value={searchQuery || ''}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            style={{
                                height: '28px',
                                padding: '0 12px 0 28px',
                                fontSize: '13px',
                                border: '1px solid #cbd5e1',
                                borderRadius: '4px',
                                width: '220px',
                                outline: 'none',
                                background: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'12\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%2364748b\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Ccircle cx=\'11\' cy=\'11\' r=\'8\'%3E%3C/circle%3E%3Cline x1=\'21\' y1=\'21\' x2=\'16.65\' y2=\'16.65\'%3E%3C/line%3E%3C/svg%3E") no-repeat 8px center',
                                backgroundColor: '#fff'
                            }}
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                style={{
                                    position: 'absolute',
                                    right: '8px',
                                    border: 'none',
                                    background: 'transparent',
                                    cursor: 'pointer',
                                    color: '#94a3b8',
                                    display: 'flex',
                                    alignItems: 'center',
                                    padding: 0,
                                    zIndex: 10
                                }}
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                    <div className="toggle-wrapper">
                        <span className="toggle-label">상세 설정</span>
                        <label className="switch">
                            <input type="checkbox" checked={isDetailed} onChange={() => setIsDetailed(!isDetailed)} />
                            <span className="slider round"></span>
                        </label>
                    </div>
                </div>
            </div>

            <div className="variable-page-card">
                <div className="cmn_grid singlehead">
                    <KendoGridV2
                        data={displayData}
                        dataItemKey="id"
                        sort={sort}
                        filter={filter}
                        sortChange={({ sort }) => setSort(sort)}
                        filterChange={({ filter }) => setFilter(filter)}
                        height="100%"
                        rowRender={rowRender}
                        pageable={true}
                        total={variables.length}
                        skip={skip}
                        take={pageSize}
                        onPageChange={handlePageChange}
                        onRowClick={(e) => {
                            const clickedId = e.dataItem?.id;
                            if (!clickedId || editingRowId === clickedId) return;
                            if (e.dataItem?.isNew) {
                                if (editingRowId !== null) setEditingRowId(null);
                                return;
                            }
                            setEditingRowId(clickedId);
                        }}
                        reorderable={false}
                        addable={false}
                        deletable={false}
                        copyable={false}
                    >
                        {mappingColumns.map((c) => {
                            return (
                                <Column
                                    key={c.field}
                                    field={c.field}
                                    title={c.title}
                                    width={c.width}
                                    minWidth={c.minWidth}
                                    columnMenu={undefined}
                                    cell={getCell(c.field) || c.cell}
                                    headerCell={c.headerCell}
                                    headerClassName="k-header-center variable-column-header"
                                />
                            );
                        })}
                    </KendoGridV2>
                </div>
            </div>
        </>
    );
};

export default MapConfigTab;
