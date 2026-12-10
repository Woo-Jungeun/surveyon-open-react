import React, { useState, useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    ChevronsLeft,
    ChevronsRight,
    CheckCircle2,
    AlertCircle,
    Lock,
    Circle,
    FileCheck2,
    GitFork,
    FileText,
    Image,
    Users,
    Table2,
    Server,
    QrCode,
    Send,
    Plug,
    ListChecks,
    Sparkles,
    PlayCircle,
    Sliders,
} from 'lucide-react';
import { modalContext } from '@/components/common/Modal.jsx';
import './PageLayout.css';

export const SURVEYON_SUB_SIDEBAR_PRESETS = {
    surveyCreate: {
        title: '① 제작',
        items: [
            { key: 'design', label: '문항 제작', icon: ListChecks },
            { key: 'logic', label: '로직 · 분기', icon: GitFork },
            { key: 'ai-review', label: 'AI 검수', icon: Sparkles },
        ],
    },
    surveySetting: {
        title: '② 셋팅',
        items: [
            { key: 'overview', label: '셋팅 현황', icon: FileCheck2 },
            { key: 'method', label: '조사방법 구성', icon: GitFork },
            { key: 'notice', label: '안내문', icon: FileText },
            { key: 'media', label: '미디어', icon: Image },
            { key: 'respondent', label: '응답자 명단', icon: Users },
            { key: 'quota', label: '쿼터표', icon: Table2 },
            { key: 'server', label: '조사 서버', icon: Server },
            { key: 'link-qr', label: '링크·QR', icon: QrCode },
            { key: 'channel', label: '발송 채널', icon: Send },
            { key: 'field-sync', label: '실사 연동', icon: Plug },
        ],
    },
    surveyTest: {
        title: '③ 테스트',
        items: [
            { key: 'simulation', label: '테스트 실행', icon: PlayCircle },
            { key: 'verify-log', label: '검증 내역', icon: Sliders },
        ],
    },
};

function renderSubIcon(iconProp) {
    if (!iconProp) return null;
    if (React.isValidElement(iconProp)) {
        return React.cloneElement(iconProp, {
            size: iconProp.props?.size ?? 16,
            strokeWidth: iconProp.props?.strokeWidth ?? 1.9,
        });
    }
    const IconComp = iconProp;
    return <IconComp size={16} strokeWidth={1.9} />;
}

function renderStatusIndicator(status) {
    if (!status) return null;
    if (status === 'done' || status === 'completed') {
        return <CheckCircle2 size={15} strokeWidth={1.85} className="page-sub-sidebar__status-icon is-done" />;
    }
    if (status === 'warning' || status === 'error') {
        return <AlertCircle size={15} strokeWidth={1.9} className="page-sub-sidebar__status-icon is-warning" />;
    }
    if (status === 'locked') {
        return <Lock size={14} strokeWidth={1.9} className="page-sub-sidebar__status-icon is-locked" />;
    }
    if (status === 'pending' || status === 'progress') {
        return <Circle size={14} strokeWidth={1.85} className="page-sub-sidebar__status-icon is-pending" />;
    }
    return null;
}

const SubSidebar = ({
    id = 'page-sub-sidebar',
    preset,
    title,
    items,
    groups,
    statusMap = {},
    badgeMap = {},
    activeKey,
    onSelect,
    collapsible = true,
    defaultCollapsed = false,
    collapsed: controlledCollapsed,
    onCollapseChange,
    width = 216,
    headerExtra = null,
    footer = null,
    className = '',
    style = {},
}) => {
    const location = useLocation();
    const navigate = useNavigate();
    const modal = useContext(modalContext);

    const [internalCollapsed, setInternalCollapsed] = useState(defaultCollapsed);
    const isCollapsed = controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;

    const presetConfig = preset ? SURVEYON_SUB_SIDEBAR_PRESETS[preset] : null;
    const resolvedTitle = title !== undefined ? title : presetConfig?.title;
    const resolvedItems = Array.isArray(items) && items.length > 0
        ? items
        : (presetConfig?.items || []);

    const handleToggleCollapse = () => {
        const next = !isCollapsed;
        if (controlledCollapsed === undefined) {
            setInternalCollapsed(next);
        }
        if (onCollapseChange) {
            onCollapseChange(next);
        }
    };

    const normalizedGroups = Array.isArray(groups) && groups.length > 0
        ? groups
        : [{ key: '__default__', label: '', items: resolvedItems }];

    const checkItemActive = (item, idx) => {
        const itemKey = item.key ?? item.id ?? item.path ?? String(idx);
        if (typeof item.isActive === 'function') {
            return Boolean(item.isActive(location.pathname, location));
        }
        if (typeof item.active === 'boolean') {
            return item.active;
        }
        if (activeKey !== undefined && activeKey !== null) {
            return String(itemKey) === String(activeKey);
        }
        if (item.path) {
            const cleanTarget = item.path.split('?')[0];
            if (item.exact) {
                return location.pathname === cleanTarget;
            }
            return (
                location.pathname === cleanTarget ||
                (cleanTarget !== '/' && location.pathname.startsWith(cleanTarget + '/'))
            );
        }
        return false;
    };

    const handleItemClick = (item, idx, e) => {
        const itemKey = item.key ?? item.id ?? item.path ?? String(idx);

        if (item.disabled || item.status === 'locked') {
            e.preventDefault();
            if (item.disabledMessage) {
                modal?.showAlert?.('알림', item.disabledMessage);
            }
            return;
        }

        if (item.isPending) {
            e.preventDefault();
            modal?.showAlert?.('알림', item.disabledMessage || '서비스 준비 중입니다.');
            return;
        }

        if (typeof item.onClick === 'function') {
            item.onClick(item, e);
            if (e.defaultPrevented) return;
        }

        if (typeof onSelect === 'function') {
            onSelect(itemKey, item, e);
        }

        if (item.path && !e.defaultPrevented) {
            const appBase = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
            const normalizedBase = appBase.endsWith('/') ? appBase.slice(0, -1) : appBase;
            const isExternalIisPath =
                normalizedBase &&
                normalizedBase !== '' &&
                !item.path.startsWith(normalizedBase + '/') &&
                item.path !== normalizedBase;

            if (isExternalIisPath || /^https?:\/\//i.test(item.path)) {
                window.location.href = item.path;
            } else {
                navigate(item.path);
            }
        } else if (presetConfig && !onSelect && !item.onClick && String(itemKey) !== String(activeKey)) {
            modal?.showAlert?.('알림', `'${item.label}' 화면 URL 연동 전입니다. (배포 URL 확정 후 마스터 테마에서 연결됩니다)`);
        }
    };

    const resolvedWidth = isCollapsed
        ? '52px'
        : typeof width === 'number'
            ? `${width}px`
            : width;

    return (
        <aside
            id={id}
            className={`page-sub-sidebar ${isCollapsed ? 'is-collapsed' : ''} ${className}`.trim()}
            style={{ width: resolvedWidth, ...style }}
            aria-label={typeof resolvedTitle === 'string' ? resolvedTitle : '세부 메뉴'}
        >
            {(resolvedTitle || collapsible || headerExtra) && (
                <div className="page-sub-sidebar__header">
                    {!isCollapsed && (
                        <div className="page-sub-sidebar__header-left">
                            {resolvedTitle && <span className="page-sub-sidebar__title">{resolvedTitle}</span>}
                            {headerExtra}
                        </div>
                    )}
                    {collapsible && (
                        <button
                            type="button"
                            id={`${id}-collapse-btn`}
                            className="page-sub-sidebar__collapse-btn"
                            onClick={handleToggleCollapse}
                            title={isCollapsed ? '세부 메뉴 펼치기' : '세부 메뉴 접기'}
                            aria-label={isCollapsed ? '세부 메뉴 펼치기' : '세부 메뉴 접기'}
                        >
                            {isCollapsed ? <ChevronsRight size={15} /> : <ChevronsLeft size={15} />}
                        </button>
                    )}
                </div>
            )}

            <nav className="page-sub-sidebar__nav">
                {normalizedGroups.map((group, gIdx) => (
                    <div key={group.key || gIdx} className="page-sub-sidebar__group">
                        {!isCollapsed && group.label && (
                            <div className="page-sub-sidebar__group-label">{group.label}</div>
                        )}
                        <ul className="page-sub-sidebar__list">
                            {(group.items || []).map((item, idx) => {
                                const itemKey = item.key ?? item.id ?? item.path ?? `${gIdx}-${idx}`;
                                const isActive = checkItemActive(item, idx);
                                const resolvedStatus = statusMap[itemKey] ?? item.status;
                                const resolvedBadge = badgeMap[itemKey] ?? item.badge;
                                const isDisabled = Boolean(item.disabled || resolvedStatus === 'locked');

                                return (
                                    <li key={itemKey} className="page-sub-sidebar__list-item">
                                        <button
                                            type="button"
                                            id={item.id || `${id}-item-${String(itemKey).replace(/[^a-zA-Z0-9_-]/g, '_')}`}
                                            className={`page-sub-sidebar__item ${isActive ? 'is-active' : ''} ${isDisabled ? 'is-disabled' : ''}`.trim()}
                                            onClick={(e) => handleItemClick(item, idx, e)}
                                            title={
                                                isCollapsed
                                                    ? item.label
                                                    : item.tooltip || (isDisabled ? item.disabledMessage : undefined)
                                            }
                                            aria-current={isActive ? 'page' : undefined}
                                        >
                                            <span className="page-sub-sidebar__item-left">
                                                {item.icon && (
                                                    <span className="page-sub-sidebar__item-icon">
                                                        {renderSubIcon(item.icon)}
                                                    </span>
                                                )}
                                                {!isCollapsed && (
                                                    <span className="page-sub-sidebar__item-label">{item.label}</span>
                                                )}
                                            </span>

                                            {!isCollapsed && (item.rightSlot || resolvedBadge !== undefined || resolvedStatus) && (
                                                <span className="page-sub-sidebar__item-right">
                                                    {item.rightSlot}
                                                    {resolvedBadge !== undefined && resolvedBadge !== null && resolvedBadge !== '' && (
                                                        <span className="page-sub-sidebar__badge">{resolvedBadge}</span>
                                                    )}
                                                    {renderStatusIndicator(resolvedStatus)}
                                                </span>
                                            )}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ))}
            </nav>

            {!isCollapsed && footer && (
                <div className="page-sub-sidebar__footer">{footer}</div>
            )}
        </aside>
    );
};

export default SubSidebar;
