import React, { useState } from "react";
import { Grid, GridColumn as Column, GridNoRecords } from "@progress/kendo-react-grid";
import PropTypes from "prop-types";
import { GripVertical, Plus, Trash2, ArrowUp, ArrowDown, Copy } from "lucide-react";



/**
 * H-SRT 전용 Smart Excel-Style Grid (Version 2)
 * 행 추가, 삭제, 드래그 이동, 인라인 편집 기능을 내장한 공통 컴포넌트입니다.
 */
const KendoGridV2 = React.forwardRef((props, ref) => {
    const {
        data = [],
        children,
        className = "",
        height = "100%",
        reorderable = false,
        addable = false,
        deletable = false,
        deletePos = "end",
        showNo = false,
        editField = "inEdit",
        newRowTemplate = {},
        copyable = false,
        duplicateRowTemplate,
        showNoRecordsAddBtn = true,
        onDataChange,
        onRowClick,
        onAdd,
        onCopy,
        onDelete,
        virtualTake,
        ...rest
    } = props;

    const gridRef = React.useRef(null);
    const dragHandleRef = React.useRef(false);
    const draggedItemIndexRef = React.useRef(null);
    const [colWidths, setColWidths] = useState({});

    const handleColumnResize = (event) => {
        if (event.columns) {
            const newWidths = {};
            event.columns.forEach(col => {
                const key = col.field || col.title;
                if (key && col.width !== undefined) {
                    newWidths[key] = col.width;
                }
            });
            setColWidths(prev => ({
                ...prev,
                ...newWidths
            }));
        } else if (event.column) {
            const key = event.column.field || event.column.title;
            if (key && event.column.width !== undefined) {
                setColWidths(prev => ({
                    ...prev,
                    [key]: event.column.width
                }));
            }
        }
    };

    const processedChildren = React.Children.map(children, (child, idx) => {
        if (!React.isValidElement(child)) return child;

        const field = child.props.field || child.props.title || `custom-col-${idx}`;
        const key = field;

        const additionalProps = { field };
        if (colWidths[key] !== undefined) {
            additionalProps.width = colWidths[key];
        }
        return React.cloneElement(child, additionalProps);
    });

    React.useImperativeHandle(ref, () => ({
        scrollToBottom: () => {
            if (gridRef.current) {
                const scrollElement = gridRef.current.querySelector(".k-grid-content");
                if (scrollElement) {
                    scrollElement.scrollTo({
                        top: scrollElement.scrollHeight,
                        behavior: 'smooth'
                    });
                }
            }
        },
        getScrollPosition: () => {
            if (gridRef.current) {
                const scrollElement = gridRef.current.querySelector(".k-grid-content");
                if (scrollElement) {
                    return { top: scrollElement.scrollTop, left: scrollElement.scrollLeft };
                }
            }
            return null;
        },
        setScrollPosition: (pos) => {
            if (gridRef.current && pos) {
                const scrollElement = gridRef.current.querySelector(".k-grid-content");
                if (scrollElement) {
                    scrollElement.scrollTo({ top: pos.top, left: pos.left, behavior: 'instant' });
                }
            }
        }
    }));

    // --- 가상 스크롤 (Virtual Scrolling) 자체 지원 ---
    const isVirtual = rest.scrollable === 'virtual';
    const [skip, setSkip] = useState(0);
    const [take, setTake] = useState(() => Number(virtualTake) || 200);

    const dataIndexMap = React.useMemo(() => {
        const map = new Map();
        data.forEach((item, idx) => {
            if (!map.has(item)) map.set(item, idx);
        });
        return map;
    }, [data]);

    const resolveItemIndex = (item, fallbackIdx) => {
        const mapped = dataIndexMap.get(item);
        return mapped !== undefined ? mapped : fallbackIdx;
    };

    const handlePageChange = (event) => {
        setSkip(event.page.skip);
        setTake(event.page.take);
    };

    // [원인] Kendo Grid는 total(데이터 건수)이 바뀌면 가상스크롤 인스턴스를 새로 만들며 위치 상태를 0으로 리셋함.
    // [해결] fixedScroll 로 scrollTop 리셋을 막고, 새 인스턴스에 Kendo 자체 scrollHandler 를 1회 호출시켜
    //        현재 scrollTop 기준으로 Kendo가 직접 skip/translate 를 재계산하게 함 (내부 값 수동 조작 X).
    const kendoGridRef = React.useRef(null);

    // 실제 행 높이 1회 측정 (rowHeight prop 과 실제 높이가 다르면 Kendo 위치 계산이 어긋남)
    const [measuredRowHeight, setMeasuredRowHeight] = useState(null);
    const effectiveRowHeight = isVirtual ? (measuredRowHeight || Number(rest.rowHeight) || 24) : rest.rowHeight;
    React.useLayoutEffect(() => {
        if (!isVirtual || measuredRowHeight || !gridRef.current) return;
        const tr = gridRef.current.querySelector('.k-grid-content tbody tr');
        if (!tr) return;
        const h = tr.getBoundingClientRect().height;
        if (h > 0 && Math.abs(h - (Number(rest.rowHeight) || 24)) > 0.1) {
            setMeasuredRowHeight(h);
        }
    });

    React.useLayoutEffect(() => {
        if (!isVirtual) return;
        const vs = kendoGridRef.current?.vs;
        const el = vs?.container;
        if (!vs || !el || typeof vs.scrollHandler !== 'function') return;

        // 스크롤이 맨 위(검색으로 건수가 줄어든 경우 등)면 이전 위치값이 남지 않도록 처음 상태로 리셋
        if (el.scrollTop <= 0) {
            vs.translate(0, true);
            vs.tableTransform = 'translateY(0px)';
            vs.firstLoaded = 0;
            vs.lastLoaded = Math.min(take, data.length);
            vs.lastScrollTop = 0;
            if (skip !== 0) setSkip(0);
            return;
        }

        try {
            vs.scrollSyncing = false;
            vs.scrollHandler({ target: el, currentTarget: el, nativeEvent: null });
            // React 18 에서는 translate 가 다음 렌더에 반영되므로, skip 이 그대로여서 재렌더가 없을 때를 대비해 즉시 반영
            if (vs.table && vs.tableTransform) {
                vs.table.style.transform = vs.tableTransform;
            }
        } catch (e) {
            console.warn('[KendoGridV2] virtual scroll resync failed', e);
        }
    }, [data.length, isVirtual]);

    // 가상 스크롤 사용 시 묶어줄 Grid Props
    const displayData = isVirtual ? data.slice(skip, skip + take) : data;
    const gridProps = isVirtual
        ? { skip, take, total: data.length, onPageChange: handlePageChange, fixedScroll: true, ...rest, rowHeight: effectiveRowHeight }
        : rest;

    // --- 내부 데이터 조작 로직 ---
    const handleReorder = (from, to) => {
        if (from === to || !onDataChange) return;
        const newData = [...data];
        const item = newData.splice(from, 1)[0];
        newData.splice(to, 0, item);
        onDataChange(newData);
    };

    const handleAdd = (idx) => {
        if (onAdd) {
            onAdd(idx);
            return;
        }
        if (!onDataChange) return;
        const newData = [...data];
        const newRow = { ...newRowTemplate, [editField]: false };
        if (idx !== undefined && idx !== null) {
            newData.splice(idx + 1, 0, newRow);
        } else {
            newData.push(newRow);
        }
        onDataChange(newData);
    };

    const handleCopy = (idx) => {
        if (onCopy) {
            onCopy(idx);
            return;
        }
        if (!onDataChange || idx === undefined || idx === null) return;
        const newData = [...data];
        const targetObj = newData[idx];
        const newRow = duplicateRowTemplate ? duplicateRowTemplate(targetObj) : { ...targetObj, [editField]: false };
        newData.splice(idx + 1, 0, newRow);
        onDataChange(newData);
    };

    const handleDelete = (idx) => {
        if (onDelete) {
            onDelete(idx);
            return;
        }
        if (!onDataChange) return;
        const newData = [...data];
        newData.splice(idx, 1);
        onDataChange(newData);
    };

    const onItemChange = (e) => {
        if (!onDataChange) return;
        const newData = data.map(item =>
            item === e.dataItem ? { ...item, [e.field]: e.value } : item
        );
        onDataChange(newData);
    };

    // --- 내부 Row 렌더러 (드래그앤드롭 및 외부 rowRender 조합) ---
    const internalRowRender = (trElement, trProps) => {
        let currentElement = trElement;

        // 1. 외부에서 rowRender를 전달한 경우 먼저 적용
        if (rest.rowRender) {
            currentElement = rest.rowRender(currentElement, trProps);
        }

        // 2. 드래그앤드롭 기능이 꺼져있으면 그대로 반환
        if (!reorderable) return currentElement;

        const index = resolveItemIndex(trProps.dataItem, trProps.dataIndex);
        const extendedProps = {
            ...currentElement.props,
            draggable: true,
            onMouseDown: (e) => {
                const target = e.target;
                const isHandle = Boolean(
                    (target.classList && target.classList.contains('dp-grid-handle')) ||
                    (target.closest && target.closest('.dp-grid-handle'))
                );
                dragHandleRef.current = isHandle;
                if (currentElement.props.onMouseDown) {
                    currentElement.props.onMouseDown(e);
                }
            },
            onDragStart: (e) => {
                if (!dragHandleRef.current) {
                    e.preventDefault();
                    return;
                }

                draggedItemIndexRef.current = index;
                e.dataTransfer.effectAllowed = "move";
                e.currentTarget.classList.add("dragging");
                if (currentElement.props.onDragStart) {
                    currentElement.props.onDragStart(e);
                }
            },
            onDragEnd: (e) => {
                e.currentTarget.classList.remove("dragging");
                draggedItemIndexRef.current = null;
                dragHandleRef.current = false;
                if (currentElement.props.onDragEnd) {
                    currentElement.props.onDragEnd(e);
                }
            },
            onDragOver: (e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";

                // 드래그 중 상/하단 엣지 영역에 도달하면 그리드 스크롤 자동 이동
                const gridContent = e.currentTarget.closest('.k-grid-content');
                if (gridContent) {
                    const contentRect = gridContent.getBoundingClientRect();
                    const edgeThreshold = 40;
                    if (e.clientY < contentRect.top + edgeThreshold) {
                        gridContent.scrollTop -= 15;
                    } else if (e.clientY > contentRect.bottom - edgeThreshold) {
                        gridContent.scrollTop += 15;
                    }
                }

                const rect = e.currentTarget.getBoundingClientRect();
                const y = e.clientY - rect.top;

                if (y < rect.height / 2) {
                    e.currentTarget.classList.add("drag-over-top");
                    e.currentTarget.classList.remove("drag-over-bottom");
                } else {
                    e.currentTarget.classList.add("drag-over-bottom");
                    e.currentTarget.classList.remove("drag-over-top");
                }
                if (currentElement.props.onDragOver) {
                    currentElement.props.onDragOver(e);
                }
            },
            onDragLeave: (e) => {
                e.currentTarget.classList.remove("drag-over-top");
                e.currentTarget.classList.remove("drag-over-bottom");
                if (currentElement.props.onDragLeave) {
                    currentElement.props.onDragLeave(e);
                }
            },
            onDrop: (e) => {
                e.preventDefault();
                e.currentTarget.classList.remove("drag-over-top");
                e.currentTarget.classList.remove("drag-over-bottom");

                const fromIndex = draggedItemIndexRef.current;
                draggedItemIndexRef.current = null;
                dragHandleRef.current = false;

                if (fromIndex !== null && fromIndex !== undefined) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const y = e.clientY - rect.top;
                    let targetIndex = index;

                    if (y >= rect.height / 2) {
                        targetIndex += 1;
                    }

                    if (fromIndex < targetIndex) {
                        targetIndex -= 1;
                    }

                    if (fromIndex !== targetIndex) {
                        handleReorder(fromIndex, targetIndex);
                    }
                }
                if (currentElement.props.onDrop) {
                    currentElement.props.onDrop(e);
                }
            }
        };
        return React.cloneElement(currentElement, { ...extendedProps }, currentElement.props.children);
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && onDataChange) {
            // 엔터 입력 시 모든 행의 편집 모드(inEdit)를 false로 변경
            const isAnyInEdit = data.some(item => item[editField]);
            if (isAnyInEdit) {
                if (e.target.tagName.toLowerCase() === 'textarea' && e.shiftKey) {
                    return; // textarea에서 Shift+Enter는 줄바꿈 허용
                }
                e.preventDefault();
                e.stopPropagation();

                const newData = data.map(item => ({ ...item, [editField]: false }));
                onDataChange(newData);
            }
        }
        if (rest.onKeyDown) {
            rest.onKeyDown(e);
        }
    };

    return (
        <div ref={gridRef} style={{ display: 'contents' }} onKeyDownCapture={handleKeyDown}>
            <Grid
                ref={kendoGridRef}
                data={displayData}
                className={`dp-excel-grid-v2 ${className} ${reorderable ? 'reorderable' : ''}`}
                style={{ height }}
                onItemChange={onItemChange}
                editField={editField}
                onRowClick={onRowClick}
                resizable={true}
                onColumnResize={handleColumnResize}
                {...gridProps}
                rowRender={internalRowRender}
            >
                <GridNoRecords>
                    <div style={{ textAlign: "center", padding: "40px 0", color: "#94a3b8", fontSize: "14px" }}>
                        <div style={{ marginBottom: (addable && showNoRecordsAddBtn) ? '16px' : '0' }}>조회된 데이터가 없습니다.</div>
                        {addable && showNoRecordsAddBtn && (
                            <button
                                type="button"
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleAdd(); }}
                                style={{
                                    padding: '5px 16px',
                                    borderRadius: '4px',
                                    border: '1px solid var(--srt-primary-500, #3b82f6)',
                                    background: '#ffffff',
                                    color: 'var(--srt-primary-500, #3b82f6)',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    fontSize: '13px',
                                    fontWeight: '600'
                                }}
                            >
                                <Plus size={16} /> 새 항목 추가하기
                            </button>
                        )}
                    </div>
                </GridNoRecords>

                {/* 순서 변경 컬럼 */}
                {reorderable && (
                    <Column
                        field="_reorder"
                        width="45px"
                        resizable={false}
                        headerCell={() => (
                            <div style={{ textAlign: 'center', lineHeight: '1.2', fontSize: '13px' }}>
                                순서<br />변경
                            </div>
                        )}
                        cell={(cellProps) => (
                            <td className="dp-grid-handle" style={{ textAlign: 'center', padding: '0 4px', verticalAlign: 'middle', cursor: 'grab' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                                    <GripVertical size={16} />
                                </div>
                            </td>
                        )}
                    />
                )}

                {/* 행 추가/복사 컬럼 */}
                {(addable || copyable) && (
                    <Column
                        field="_add_copy"
                        title={addable && copyable ? "추가/복사" : "추가"}
                        width={addable && copyable ? "75px" : "45px"}
                        resizable={false}
                        headerClassName="k-text-center"
                        cell={(cellProps) => {
                            const isOnlyAdd = addable && !copyable;
                            const itemIndex = resolveItemIndex(cellProps.dataItem, cellProps.dataIndex);
                            return (
                                <td
                                    onClick={isOnlyAdd ? (e) => { e.preventDefault(); e.stopPropagation(); handleAdd(itemIndex); } : undefined}
                                    style={{
                                        textAlign: 'center',
                                        padding: '0 4px',
                                        verticalAlign: 'middle',
                                        cursor: isOnlyAdd ? 'pointer' : 'default'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', height: '24px', width: '100%' }}>
                                        {addable && (
                                            <button
                                                type="button"
                                                title="빈 행 추가"
                                                className="dp-grid-add-row-btn"
                                                onClick={!isOnlyAdd ? (e) => { e.preventDefault(); e.stopPropagation(); handleAdd(itemIndex); } : undefined}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    width: '20px',
                                                    padding: 0,
                                                    border: 'none',
                                                    background: 'transparent',
                                                    pointerEvents: isOnlyAdd ? 'none' : 'auto'
                                                }}
                                            >
                                                <Plus size={18} strokeWidth={3} style={{ stroke: 'var(--srt-primary-500, #3b82f6)' }} />
                                            </button>
                                        )}
                                        {addable && copyable && (
                                            <div style={{ width: '1px', height: '12px', background: '#cbd5e1' }} />
                                        )}
                                        {copyable && (
                                            <button type="button" title="현재 행 복사" className="dp-grid-copy-row-btn" onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleCopy(itemIndex); }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '20px', padding: 0, border: 'none', background: 'transparent' }}>
                                                <Copy size={15} color="#94a3b8" strokeWidth={2} />
                                            </button>
                                        )}
                                    </div>
                                </td>
                            );
                        }}
                    />
                )}

                {/* 삭제 버튼 컬럼 (앞쪽 배치) */}
                {deletable && deletePos === 'start' && (
                    <Column
                        field="_delete_start"
                        title="삭제"
                        width="50px"
                        resizable={false}
                        cell={(cellProps) => {
                            const itemIndex = resolveItemIndex(cellProps.dataItem, cellProps.dataIndex);
                            return (
                                <td style={{ textAlign: 'center', padding: '0 4px', verticalAlign: 'middle' }}>
                                    <button
                                        type="button"
                                        className="dp-row-del-btn"
                                        onMouseEnter={(e) => {
                                            const tr = e.currentTarget.closest('tr');
                                            if (tr) tr.classList.add('dp-row-del-hover');
                                        }}
                                        onMouseLeave={(e) => {
                                            const tr = e.currentTarget.closest('tr');
                                            if (tr) tr.classList.remove('dp-row-del-hover');
                                        }}
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleDelete(itemIndex); }}
                                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '24px', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                                    >
                                        <Trash2 size={16} color="currentColor" />
                                    </button>
                                </td>
                            );
                        }}
                    />
                )}

                {/* 순번 컬럼 */}
                {showNo && (
                    <Column
                        field="_no"
                        title="No"
                        width="45px"
                        resizable={false}
                        cell={(cellProps) => {
                            const itemIndex = resolveItemIndex(cellProps.dataItem, cellProps.dataIndex);
                            return (
                                <td style={{ textAlign: 'center', color: '#64748b', fontWeight: 600, padding: '0 4px', verticalAlign: 'middle' }}>
                                    {itemIndex + 1}
                                </td>
                            );
                        }}
                    />
                )}

                {/* 사용자 정의 컬럼들 */}
                {processedChildren}

                {/* 삭제 버튼 컬럼 (뒤쪽 배치 - 기본값) */}
                {deletable && deletePos === 'end' && (
                    <Column
                        field="_delete_end"
                        title="삭제"
                        width="50px"
                        resizable={false}
                        cell={(cellProps) => {
                            const itemIndex = resolveItemIndex(cellProps.dataItem, cellProps.dataIndex);
                            return (
                                <td style={{ textAlign: 'center', padding: '0 4px', verticalAlign: 'middle' }}>
                                    <button
                                        type="button"
                                        className="dp-row-del-btn"
                                        onMouseEnter={(e) => {
                                            const tr = e.currentTarget.closest('tr');
                                            if (tr) tr.classList.add('dp-row-del-hover');
                                        }}
                                        onMouseLeave={(e) => {
                                            const tr = e.currentTarget.closest('tr');
                                            if (tr) tr.classList.remove('dp-row-del-hover');
                                        }}
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleDelete(itemIndex); }}
                                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '24px', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                                    >
                                        <Trash2 size={16} color="currentColor" />
                                    </button>
                                </td>
                            );
                        }}
                    />
                )}
            </Grid>
        </div>
    );
});

KendoGridV2.propTypes = {
    data: PropTypes.array,
    children: PropTypes.node,
    className: PropTypes.string,
    height: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    reorderable: PropTypes.bool,
    addable: PropTypes.bool,
    deletable: PropTypes.bool,
    copyable: PropTypes.bool,
    showNo: PropTypes.bool,
    editField: PropTypes.string,
    newRowTemplate: PropTypes.object,
    duplicateRowTemplate: PropTypes.func,
    showNoRecordsAddBtn: PropTypes.bool,
    onDataChange: PropTypes.func,
    onRowClick: PropTypes.func,
    onDelete: PropTypes.func
};

export default KendoGridV2;
export { Column as GridColumn };
