import { useState, useRef, useEffect } from 'react';
import { Search, Trash2, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronDown, Check } from 'lucide-react';
import { Popup } from '@progress/kendo-react-popup';
import './SideBar.css';

export const PAGE_SIZE_OPTIONS = [
    { text: '10개', value: 10 },
    { text: '20개', value: 20 },
    { text: '50개', value: 50 },
    { text: '100개', value: 100 }
];

export const PageSizeSelector = ({ value, onSelect }) => {
    const [open, setOpen] = useState(false);
    const btnRef = useRef(null);
    const menuRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        const handleOutside = (e) => {
            if (
                btnRef.current && !btnRef.current.contains(e.target) &&
                menuRef.current && !menuRef.current.contains(e.target)
            ) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside, true);
        return () => document.removeEventListener('mousedown', handleOutside, true);
    }, [open]);

    const currentOpt = PAGE_SIZE_OPTIONS.find(o => o.value === value) || PAGE_SIZE_OPTIONS[1];

    return (
        <>
            <style>{`
                .k-animation-container:has(.ca-pagesize-popup),
                .ca-pagesize-popup,
                .ca-pagesize-popup .k-popup,
                .ca-pagesize-popup.k-popup {
                    background: transparent !important;
                    border: none !important;
                    box-shadow: none !important;
                    padding: 0 !important;
                    outline: none !important;
                }
            `}</style>
            <button
                ref={btnRef}
                type="button"
                title="페이지당 표시 개수"
                onClick={() => setOpen(prev => !prev)}
                style={{
                    height: '26px',
                    minWidth: '62px',
                    padding: '0 7px',
                    borderRadius: '6px',
                    border: open ? '1px solid var(--srt-primary-400, #94a3b8)' : '1px solid #e2e8f0',
                    background: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '4px',
                    fontSize: '12px',
                    fontWeight: 400,
                    color: '#334155',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    userSelect: 'none',
                    outline: 'none',
                    flexShrink: 0,
                    boxSizing: 'border-box'
                }}
            >
                <span style={{ lineHeight: 1 }}>{currentOpt.text}</span>
                <ChevronDown
                    size={13}
                    color="#64748b"
                    style={{
                        flexShrink: 0,
                        transform: open ? 'rotate(180deg)' : 'none',
                        transition: 'transform 0.15s ease'
                    }}
                />
            </button>
            {open && btnRef.current && (
                <Popup
                    anchor={btnRef.current}
                    show={open}
                    animate={false}
                    popupClass="ca-pagesize-popup"
                    anchorAlign={{ horizontal: 'right', vertical: 'top' }}
                    popupAlign={{ horizontal: 'right', vertical: 'bottom' }}
                >
                    <div
                        ref={menuRef}
                        style={{
                            marginBottom: '5px',
                            minWidth: '78px',
                            padding: '4px',
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '8px',
                            boxShadow: '0 8px 20px -4px rgba(15, 23, 42, 0.12), 0 2px 6px -2px rgba(15, 23, 42, 0.06)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '2px',
                            zIndex: 99999
                        }}
                    >
                        {PAGE_SIZE_OPTIONS.map(opt => {
                            const isSelected = opt.value === value;
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                        setOpen(false);
                                        onSelect(opt.value);
                                    }}
                                    style={{
                                        width: '100%',
                                        padding: '5px 9px',
                                        border: 'none',
                                        borderRadius: '5px',
                                        background: isSelected ? 'var(--srt-primary-50, #f1f5f9)' : 'transparent',
                                        color: isSelected ? 'var(--srt-primary-800, #0f172a)' : '#475569',
                                        fontSize: '12px',
                                        fontWeight: isSelected ? 500 : 400,
                                        textAlign: 'left',
                                        whiteSpace: 'nowrap',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '6px',
                                        outline: 'none'
                                    }}
                                    onMouseEnter={e => {
                                        if (!isSelected) e.currentTarget.style.background = '#f8fafc';
                                    }}
                                    onMouseLeave={e => {
                                        if (!isSelected) e.currentTarget.style.background = 'transparent';
                                    }}
                                >
                                    <span>{opt.text}</span>
                                    {isSelected && <Check size={12} strokeWidth={2.5} color="var(--srt-primary-600, #2563eb)" />}
                                </button>
                            );
                        })}
                    </div>
                </Popup>
            )}
        </>
    );
};

const SideBar = ({ items, selectedId, onItemClick, title, totalCount, headerAction, onSearch, onDelete, displayField = 'name', searchPlaceholder = '검색어를 입력하세요.', onScrollEnd, currentPage, totalPages, onPageChange, pageSize, onPageSizeChange, listRef, className = '' }) => {
    const [isOpen, setIsOpen] = useState(true);

    return (
        <div className={`sidebar-container ${className}`} style={{ width: isOpen ? '280px' : '48px' }}>
            <div className="sidebar-header" style={{ padding: 0, gap: 0, borderBottom: 'none', background: '#ffffff' }}>
                <div className="sidebar-title-row" style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', height: '48px', padding: '0 16px', display: 'flex', alignItems: 'center', justifyContent: isOpen ? 'space-between' : 'center' }}>
                    {isOpen && title ? (
                        <>
                            <span style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>
                                {title} ({totalCount !== undefined && totalCount !== null
                                    ? (isNaN(Number(totalCount)) ? totalCount : Number(totalCount).toLocaleString())
                                    : (items?.length || 0).toLocaleString()})
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                {headerAction}
                                <button
                                    onClick={() => setIsOpen(!isOpen)}
                                    className="dp-sidebar-toggle-btn-compact"
                                    style={{ flexShrink: 0, background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', display: 'flex', alignItems: 'center' }}
                                >
                                    <ChevronLeft size={16} />
                                </button>
                            </div>
                        </>
                    ) : (
                        <button
                            onClick={() => setIsOpen(!isOpen)}
                            className="dp-sidebar-toggle-btn-compact"
                            style={{ flexShrink: 0, margin: '0 auto', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', display: 'flex', alignItems: 'center' }}
                        >
                            <ChevronRight size={16} />
                        </button>
                    )}
                </div>
                {isOpen && (
                    <div className="sidebar-search" style={{ padding: '8px 12px', borderBottom: '1px solid #e2e8f0', flexShrink: 0 }}>
                        <div style={{ position: 'relative', width: '100%' }}>
                            <Search size={14} className="sidebar-search-icon" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                            <input
                                type="text"
                                placeholder={searchPlaceholder}
                                onChange={(e) => onSearch && onSearch(e.target.value)}
                                className="sidebar-search-input"
                            />
                        </div>
                    </div>
                )}
            </div>
            {isOpen && (
                <div
                    className="sidebar-list"
                    ref={listRef}
                    onScroll={(e) => {
                        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
                        if (scrollHeight - scrollTop - clientHeight < 80 && onScrollEnd) {
                            onScrollEnd();
                        }
                    }}
                >
                    {items.length === 0 ? (
                        <div className="sidebar-no-data">
                            데이터가 없습니다.
                        </div>
                    ) : (
                        items.map((item) => (
                            <div
                                key={item.id}
                                id={`sidebar-item-${item.id}`}
                                onClick={() => onItemClick(item)}
                                className={`sidebar-item ${selectedId === item.id ? 'selected' : ''}`}
                                title={`${item.label || item[displayField] || ''}${item.label && item[displayField] ? ` (${item[displayField]})` : ''}`}
                            >
                                <div className="sidebar-item-content" style={{ flex: 1, minWidth: 0 }}>
                                    <div className="sidebar-item-header" style={{ marginBottom: '0' }}>
                                        <div className="sidebar-item-name" style={{ wordBreak: 'break-all', lineHeight: 1.3, marginBottom: 0 }}>
                                            {item.label || item[displayField]}
                                            {!item.label && item.isDirty && <span style={{ color: '#DC2626', fontSize: '11px', marginLeft: '6px', fontWeight: 'normal' }}>(수정됨)</span>}
                                        </div>
                                    </div>
                                    {item.label && (
                                        <div className="sidebar-item-label" style={{ marginTop: '4px', wordBreak: 'break-all' }}>
                                            {item[displayField]}
                                            {item.isDirty && <span style={{ color: '#DC2626', fontSize: '11px', marginLeft: '4px' }}>(수정됨)</span>}
                                        </div>
                                    )}
                                </div>
                                {item.type && (() => {
                                    const t = String(item.type).toLowerCase();
                                    let badgeClass = item.color || 'gray';
                                    if (t === 'single') badgeClass = 'single';
                                    else if (t === 'multi') badgeClass = 'multi';
                                    else if (t === 'rank') badgeClass = 'rank';
                                    else if (t === 'minrank') badgeClass = 'minrank';
                                    else if (t === 'maxrank') badgeClass = 'maxrank';
                                    else if (t === 'scale') badgeClass = 'scale';
                                    else if (t === 'open(문자)') badgeClass = 'open-text';
                                    else if (t === 'open(숫자)') badgeClass = 'open-num';
                                    else if (t === 'dummy') badgeClass = 'dummy';
                                    else if (t === 'custom') badgeClass = 'custom';
                                    return (
                                        <span className={`question-type-badge ${badgeClass}`} style={{ flexShrink: 0, marginLeft: '8px' }}>
                                            {String(item.type).toLowerCase()}
                                        </span>
                                    );
                                })()}

                                {onDelete && (
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onDelete(item.id);
                                        }}
                                        className="sidebar-delete-btn"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                )}
                            </div>
                        ))
                    )}
                </div>
            )}
            {isOpen && currentPage !== undefined && totalPages !== undefined && totalPages > 0 && (
                onPageSizeChange ? (
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '4px', padding: '10px 8px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', flexShrink: 0 }}>
                        <button
                            type="button"
                            onClick={() => onPageChange(1)}
                            disabled={currentPage <= 1}
                            style={{
                                width: '25px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                padding: 0, border: '1px solid #e2e8f0', borderRadius: '6px',
                                background: currentPage <= 1 ? '#f8fafc' : '#ffffff',
                                cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
                                color: currentPage <= 1 ? '#cbd5e1' : '#475569',
                                flexShrink: 0
                            }}
                        >
                            <ChevronsLeft size={15} />
                        </button>
                        <button
                            type="button"
                            onClick={() => onPageChange(currentPage - 1)}
                            disabled={currentPage <= 1}
                            style={{
                                width: '25px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                padding: 0, border: '1px solid #e2e8f0', borderRadius: '6px',
                                background: currentPage <= 1 ? '#f8fafc' : '#ffffff',
                                cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
                                color: currentPage <= 1 ? '#cbd5e1' : '#475569',
                                flexShrink: 0
                            }}
                        >
                            <ChevronLeft size={15} />
                        </button>
                        <div style={{ fontSize: '12.5px', fontWeight: 400, color: '#64748b', userSelect: 'none', margin: '0 4px', whiteSpace: 'nowrap' }}>
                            <span style={{ fontWeight: 500, color: 'var(--srt-primary-900, var(--ds-primary, #0f172a))' }}>{!isNaN(Number(currentPage)) ? Number(currentPage).toLocaleString() : currentPage}</span> / <span style={{ color: '#64748b' }}>{!isNaN(Number(totalPages)) ? Number(totalPages).toLocaleString() : totalPages}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => onPageChange(currentPage + 1)}
                            disabled={currentPage >= totalPages}
                            style={{
                                width: '25px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                padding: 0, border: '1px solid #e2e8f0', borderRadius: '6px',
                                background: currentPage >= totalPages ? '#f8fafc' : '#ffffff',
                                cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                                color: currentPage >= totalPages ? '#cbd5e1' : '#475569',
                                flexShrink: 0
                            }}
                        >
                            <ChevronRight size={15} />
                        </button>
                        <button
                            type="button"
                            onClick={() => onPageChange(totalPages)}
                            disabled={currentPage >= totalPages}
                            style={{
                                width: '25px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                padding: 0, border: '1px solid #e2e8f0', borderRadius: '6px',
                                background: currentPage >= totalPages ? '#f8fafc' : '#ffffff',
                                cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                                color: currentPage >= totalPages ? '#cbd5e1' : '#475569',
                                flexShrink: 0
                            }}
                        >
                            <ChevronsRight size={15} />
                        </button>
                        <div style={{ width: '1px', height: '14px', background: '#cbd5e1', margin: '0 3px', flexShrink: 0 }} />
                        <PageSizeSelector value={pageSize} onSelect={onPageSizeChange} />
                    </div>
                ) : (
                    <div className="sidebar-pagination">
                        <button
                            className="sidebar-page-btn"
                            onClick={() => onPageChange(1)}
                            disabled={currentPage <= 1}
                        >
                            <ChevronsLeft size={16} />
                        </button>
                        <button
                            className="sidebar-page-btn"
                            onClick={() => onPageChange(currentPage - 1)}
                            disabled={currentPage <= 1}
                        >
                            <ChevronLeft size={16} />
                        </button>
                        <div className="sidebar-page-info">
                            <span>{currentPage !== undefined && !isNaN(Number(currentPage)) ? Number(currentPage).toLocaleString() : currentPage}</span> / <span>{totalPages !== undefined && !isNaN(Number(totalPages)) ? Number(totalPages).toLocaleString() : totalPages}</span>
                        </div>
                        <button
                            className="sidebar-page-btn"
                            onClick={() => onPageChange(currentPage + 1)}
                            disabled={currentPage >= totalPages}
                        >
                            <ChevronRight size={16} />
                        </button>
                        <button
                            className="sidebar-page-btn"
                            onClick={() => onPageChange(totalPages)}
                            disabled={currentPage >= totalPages}
                        >
                            <ChevronsRight size={16} />
                        </button>
                    </div>
                )
            )}
        </div>
    );
};

export default SideBar;
