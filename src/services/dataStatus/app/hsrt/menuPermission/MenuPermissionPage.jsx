import { useState, useEffect, useMemo, useContext, cloneElement } from 'react';
import DataHeader from "@/services/dataStatus/components/DataHeader";
import { Search, UserPlus, Info, Check } from "lucide-react";
import { useSelector } from "react-redux";
import { DropDownList } from "@progress/kendo-react-dropdowns";
import { DatePicker } from "@progress/kendo-react-dateinputs";
import { GridColumn as Column } from "@progress/kendo-react-grid";
import { process } from "@progress/kendo-data-query";
import { modalContext } from "@/components/common/Modal.jsx";
import KendoGrid from "@/components/kendo/KendoGrid.jsx";
import GridDataCount from "@/components/common/grid/GridDataCount";
import { ProPermissionApi } from "@/services/aiOpenAnalysis/app/proPermission/ProPermissionApi.js";
import moment from "moment";
import './MenuPermissionPage.css';

const ROLE_OPTIONS = [
    { text: "관리자 (관리, 읽기,쓰기)", value: "admin" },
    { text: "연구원(읽기, 쓰기)", value: "editor" },
    { text: "연구원(읽기)", value: "viewer" },
    { text: "H-SRT고객", value: "client" }
];

const CUSTOMER_MENU_OPTIONS = ["문항추가", "교차분석", "추가분석"];
const DEFAULT_CUSTOMER_MENUS = ["교차분석", "추가분석"];
const CUSTOMER_MENU_TO_PERMISSION = {
    "문항추가": "page.setting.add_question",
    "교차분석": "page.analysis.cross",
    "추가분석": "page.analysis.additional",
};

const normalizeCustomerMenus = (rawMenus, fallbackPermissions = []) => {
    if (Array.isArray(rawMenus) && rawMenus.length > 0) {
        const valid = CUSTOMER_MENU_OPTIONS.filter((m) => rawMenus.includes(m));
        if (valid.length > 0) return valid;
    }
    if (typeof rawMenus === "string" && rawMenus.trim() !== "") {
        const split = rawMenus.split(",").map((s) => s.trim());
        const valid = CUSTOMER_MENU_OPTIONS.filter((m) => split.includes(m));
        if (valid.length > 0) return valid;
    }
    if (Array.isArray(fallbackPermissions) && fallbackPermissions.length > 0) {
        const derived = [];
        if (fallbackPermissions.includes("page.setting.add_question")) derived.push("문항추가");
        if (fallbackPermissions.includes("page.analysis.cross")) derived.push("교차분석");
        if (fallbackPermissions.includes("page.analysis.additional")) derived.push("추가분석");
        if (derived.length > 0) return derived;
    }
    return [...DEFAULT_CUSTOMER_MENUS];
};

const _ROLE_LIST_REF = [
];

const getPermissionsArrayForRole = (role) => {
    if (role === 'viewer') {
        return [
            "page.view.data",
            "page.view.variables_map",
            "page.analysis.cross",
            "page.setting.ai_report"
        ];
    }
    if (role === 'custom_srt' || role === 'client') {
        return [
            "page.view.data",
            "page.view.variables_map",
            "page.analysis.cross",
            "page.analysis.additional",
            "page.setting.add_question"
        ];
    }
    if (role === 'editor') {
        return [
            "page.view.data",
            "page.view.variables_map",
            "page.analysis.cross",
            "page.analysis.additional",
            "page.setting.page",
            "page.setting.recoding",
            "page.setting.dp_request",
            "page.setting.add_question",
            "page.setting.ai_report",
            "page.setting.weight"
        ];
    }
    if (role === 'admin') {
        return [
            "page.view.data",
            "page.view.variables_map",
            "page.analysis.cross",
            "page.analysis.additional",
            "page.setting.page",
            "page.setting.recoding",
            "page.setting.dp_request",
            "page.setting.add_question",
            "page.setting.ai_report",
            "page.setting.weight",
            "page.setting.members",
            "page.delete"
        ];
    }
    return [];
};

const getPermissionsText = (permissionsList) => {
    if (!permissionsList || !permissionsList.length) return "없음";
    const permissionMapping = {
        "page.analysis.cross": "교차분석",
        "page.analysis.additional": "추가분석",
        "page.setting.page": "페이지 설정",
        "page.setting.recoding": "스터브 생성",
        "page.setting.dp_request": "DP 의뢰서 정의",
        "page.setting.add_question": "문항 추가",
        "page.setting.ai_report": "AI 요약보고서 정의",
        "page.setting.weight": "가중치 생성"
    };
    const translated = permissionsList
        .map(p => permissionMapping[p])
        .filter(Boolean);
    return translated.length === 0 ? "없음" : translated.join(", ");
};

/**
 * H-SRT 시스템 대시보드 권한 설정 페이지
 */
const MenuPermissionPage = () => {
    const auth = useSelector(state => state.auth);
    const modal = useContext(modalContext);
    const { proPermissionData, pagesMembersSet, pagesMembersList, pagesMembersDelete } = ProPermissionApi();

    const [userList] = useState([]); // Project workers
    const [userOptions, setUserOptions] = useState([]); // Search worker options for dropdown
    const [pageMembers, setPageMembers] = useState([]); // Page members
    const [selectedUser, setSelectedUser] = useState(null);
    const [selectedRole, setSelectedRole] = useState("");
    const [expiredDate, setExpiredDate] = useState(() => moment().add(100, "years").toDate());
    const [selectedShowMenus, setSelectedShowMenus] = useState(() => [...DEFAULT_CUSTOMER_MENUS]);

    const toggleCustomerMenu = (menuName) => {
        setSelectedShowMenus((prev) => {
            const exists = prev.includes(menuName);
            const next = exists ? prev.filter((m) => m !== menuName) : [...prev, menuName];
            return CUSTOMER_MENU_OPTIONS.filter((m) => next.includes(m));
        });
    };

    const [searchQuery, setSearchQuery] = useState("");
    const [loading, setLoading] = useState(false);

    // Kendo Grid state
    const [sort, setSort] = useState([]);
    const [filter, setFilter] = useState(null);

    const [pageId, setPageId] = useState(sessionStorage.getItem("pageId"));
    const [projectName, setProjectName] = useState(sessionStorage.getItem("projectname") || "");
    const [pageTitle, setPageTitle] = useState(sessionStorage.getItem("pagetitle") || "");

    // pageSelected 이벤트 감지하여 pageId 및 세션 정보 갱신
    useEffect(() => {
        const handlePageSelected = () => {
            setPageId(sessionStorage.getItem("pageId"));
            setProjectName(sessionStorage.getItem("projectname") || "");
            setPageTitle(sessionStorage.getItem("pagetitle") || "");
        };
        window.addEventListener("pageSelected", handlePageSelected);
        return () => window.removeEventListener("pageSelected", handlePageSelected);
    }, []);

    useEffect(() => {
        setProjectName(sessionStorage.getItem("projectname") || "");
        setPageTitle(sessionStorage.getItem("pagetitle") || "");
    }, [pageId]);

    // Load workers of the project is no longer required via pro_permission_api.aspx

    // Load members of the active dashboard page
    const fetchPageMembers = async () => {
        const user = auth?.user?.userId;
        if (!pageId || !user) return;
        try {
            setLoading(true);
            const payload = {
                params: {
                    pageid: pageId,
                    user: user
                }
            };
            const res = await pagesMembersList.mutateAsync(payload);
            if (String(res?.success) === '777' && res?.resultjson) {
                setPageMembers(res.resultjson);
            }
        } catch (e) {
            console.error("fetchPageMembers error", e);
        } finally {
            setLoading(false);
        }
    };

    // Search workers from all users database
    const fetchUserSearch = async (searchText = "") => {
        const user = auth?.user?.userId;
        if (!user) return;
        try {
            const payload = {
                params: {
                    gb: "worker_search",
                    user,
                    search: searchText,
                    worker_name: searchText
                }
            };
            const res = await proPermissionData.mutateAsync(payload);
            if (String(res?.success) === '777' && res?.resultjson) {
                const list = res.resultjson.map((u) => ({
                    text: `${u.Name}(${u.Position})`,
                    value: u.Id,
                    position: u.Position,
                    name: u.Name
                }));
                setUserOptions(list);
            } else {
                setUserOptions([]);
            }
        } catch (e) {
            console.error("fetchUserSearch error", e);
            setUserOptions([]);
        }
    };

    useEffect(() => {
        setSelectedUser(null);
        setSelectedRole("");
        setExpiredDate(moment().add(100, "years").toDate());
        fetchPageMembers();
    }, [auth?.user?.userId, pageId]);

    // Lookup name from worker_list or userOptions
    const getWorkerName = (userId) => {
        const worker = userList.find(w => w.worker_id === userId);
        if (worker) return worker.worker_name;
        const option = userOptions.find(o => o.value === userId);
        if (option) return option.name;
        return userId;
    };

    // Lookup position from userOptions or fallback to userId (avoids using project role like "제작자(관리,읽기,쓰기)")
    const getWorkerPosition = (userId) => {
        const option = userOptions.find(o => o.value === userId);
        if (option) return option.position;
        return userId;
    };

    // Check if the current form selection is in Edit mode (already registered member)
    const isEditMode = useMemo(() => {
        if (!selectedUser) return false;
        const userId = selectedUser.worker_id || selectedUser.user_id;

        return pageMembers.some(m => m.user_id === userId);
    }, [selectedUser, pageMembers]);

    // H-SRT 고객 수정 모드 여부
    const isClientEditMode = useMemo(() => {
        return isEditMode && (selectedRole === 'client' || selectedRole === 'custom_srt');
    }, [isEditMode, selectedRole]);

    // 수정 모드와 등록 모드에 따라 역할 권한 드롭다운 목록 필터링
    const filteredRoleOptions = useMemo(() => {
        if (isEditMode) {
            const isSelectedClient = selectedRole === 'client' || selectedRole === 'custom_srt';
            if (isSelectedClient) {
                // H-SRT 고객 수정 시: H-SRT 고객 옵션만 노출 (어차피 disabled 될 예정)
                return ROLE_OPTIONS.filter(opt => opt.value === 'client');
            } else {
                // 일반 작업자 수정 시: H-SRT 고객 옵션 제거
                return ROLE_OPTIONS.filter(opt => opt.value !== 'client');
            }
        }
        // 신규 등록 시: 전체 노출
        return ROLE_OPTIONS;
    }, [isEditMode, selectedRole]);

    // Handle dropdown user selection
    const handleDropdownChange = (e) => {
        const val = e.value;
        if (val) {
            setSelectedUser({
                worker_id: val.value,
                worker_name: val.name,
                position: val.position
            });
        } else {
            setSelectedUser(null);
        }
    };

    // Save dashboard permissions
    const handleSave = async () => {
        const authUserId = auth?.user?.userId;

        if (!pageId) {
            modal.showAlert("알림", "대시보드가 선택되지 않았습니다.");
            return;
        }
        if (!selectedUser) {
            modal.showAlert("알림", "사용자를 선택해 주세요.");
            return;
        }
        if (!selectedRole) {
            modal.showAlert("알림", "권한을 선택해 주세요.");
            return;
        }

        try {
            setLoading(true);
            let userId = selectedUser.worker_id || selectedUser.user_id;

            // H-SRT고객(client)이면 pagesMembersSet API를 custom_srt 역할과 user 키로 호출
            if (selectedRole === 'client') {
                const orderedMenus = CUSTOMER_MENU_OPTIONS.filter((m) => selectedShowMenus.includes(m));
                if (orderedMenus.length === 0) {
                    modal.showAlert("알림", "활성화할 메뉴를 최소 1개 이상 선택해 주세요.");
                    setLoading(false);
                    return;
                }
                const res = await pagesMembersSet.mutateAsync({
                    params: {
                        pageid: pageId,
                        role: "custom_srt",
                        user: authUserId || "",
                        ...(userId && userId !== "H-SRT고객" ? { user_id: userId } : {}),
                        expiration: moment(expiredDate).format("YYYY-MM-DD") + " 23:59:59",
                        show_menus: orderedMenus,
                        permissions: orderedMenus.map((m) => CUSTOMER_MENU_TO_PERMISSION[m]).filter(Boolean)
                    }
                });

                if (String(res?.success) === '777') {
                    const createdInfo = res?.resultjson || res?.data?.resultjson || {};
                    const successMsg = isClientEditMode
                        ? "H-SRT고객의 활성화 메뉴 및 권한이 수정되었습니다."
                        : (createdInfo.user_id
                            ? `H-SRT고객 대시보드 권한이 등록되었습니다.\n생성된 고객 ID: ${createdInfo.user_id}`
                            : "H-SRT고객의 대시보드 권한이 설정되었습니다.");
                    modal.showAlert("알림", successMsg);
                    setSelectedShowMenus([...DEFAULT_CUSTOMER_MENUS]);
                    setSelectedUser(null);
                    setSelectedRole("");
                    setExpiredDate(moment().add(100, "years").toDate());
                    await fetchPageMembers();
                } else {
                    const errorMsg = (res?.message || "H-SRT고객 등록에 실패했습니다.");
                    modal.showErrorAlert("에러", errorMsg);
                }
                setLoading(false);
                return;
            }

            // 대시보드 권한 설정 API 호출 (H-SRT고객이 아닐 때만 실행)
            const res = await pagesMembersSet.mutateAsync({
                params: {
                    pageid: pageId,
                    user: authUserId || "",
                    user_id: userId,
                    role: selectedRole,
                    permissions: getPermissionsArrayForRole(selectedRole)
                }
            });

            if (String(res?.success) === '777') {
                modal.showAlert("알림", `${getWorkerName(userId)}님의 대시보드 권한이 설정되었습니다.`);
                setSelectedUser(null);
                setSelectedRole("");
                setExpiredDate(moment().add(100, "years").toDate());
                await fetchPageMembers();
            } else {
                const errorMsg = (res?.message || "권한 설정에 실패했습니다.");
                modal.showErrorAlert("에러", errorMsg);
            }
        } catch (err) {
            console.error("handleSave error", err);
            modal.showErrorAlert("오류", "권한 설정 중 네트워크 오류가 발생했습니다.");
        } finally {
            setLoading(false);
        }
    };

    // Delete page member role
    const handleDeleteMember = (userId) => {
        if (!pageId) return;

        const member = pageMembers.find(m => m.user_id === userId);
        modal.showConfirm("알림", "선택한 사용자의 대시보드 권한을 삭제하시겠습니까?", {
            btns: [
                { title: "취소" },
                {
                    title: "삭제",
                    click: async () => {
                        try {
                            setLoading(true);
                            let res = { success: "777" };

                            // 1. 대시보드 권한 목록에 존재할 때만 삭제 API 호출
                            if (member) {
                                res = await pagesMembersDelete.mutateAsync({
                                    params: {
                                        pageid: pageId,
                                        user_id: userId,
                                        user: auth?.user?.userId || ""
                                    }
                                });
                            }

                            if (String(res?.success) === '777') {
                                modal.showAlert("알림", "대시보드 권한이 삭제되었습니다.");
                                if (selectedUser && (selectedUser.worker_id === userId || selectedUser.user_id === userId)) {
                                    setSelectedUser(null);
                                    setSelectedRole("");
                                    setExpiredDate(moment().add(100, "years").toDate());
                                }
                                await fetchPageMembers();
                            } else {
                                let errorMsg = res?.message || "삭제 중 오류가 발생했습니다.";
                                modal.showErrorAlert("에러", errorMsg);
                            }
                        } catch (err) {
                            modal.showErrorAlert("오류", "삭제 요청 중 네트워크 오류가 발생했습니다.");
                        } finally {
                            setLoading(false);
                        }
                    }
                }
            ]
        });
    };

    // Process data for Kendo Grid
    const numberedData = useMemo(() => {
        const formatDate = (dateStr) => {
            if (!dateStr) return "-";
            const m = moment(dateStr);
            return m.isValid() ? m.format("YYYY-MM-DD HH:mm:ss") : dateStr;
        };

        return pageMembers.map((item, idx) => {
            const expired = item.expiration || "";
            const regDate = item.created_at || "";

            return {
                ...item,
                no: idx + 1,
                worker_name: item.user_name || getWorkerName(item.user_id),
                role: item.role,
                permissions: item.permissions,
                regDate: formatDate(regDate),
                expiredDate: (item.role === 'custom_srt' || item.role === 'client') ? formatDate(expired) : "-",
                selected: selectedUser?.user_id === item.user_id || selectedUser?.worker_id === item.user_id,
                roleText: item.role === "admin" ? "관리자 (관리, 읽기,쓰기)" : item.role === "editor" ? "연구원(읽기, 쓰기)" : (item.role === "custom_srt" || item.role === "client") ? "H-SRT고객" : "연구원(읽기)",
                allowedMenusText: (item.role === 'custom_srt' || item.role === 'client')
                    ? (Array.isArray(item.show_menus) && item.show_menus.length > 0 ? item.show_menus.join(", ") : "-")
                    : "-",
                customerMenus: (item.role === 'custom_srt' || item.role === 'client')
                    ? (Array.isArray(item.show_menus) ? item.show_menus : (typeof item.show_menus === 'string' && item.show_menus.trim() ? item.show_menus.split(',').map(s => s.trim()).filter(Boolean) : []))
                    : null
            };
        });
    }, [pageMembers, selectedUser]);

    const processedData = useMemo(() => {
        let items = numberedData;
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            items = items.filter(u =>
                (u.worker_name && u.worker_name.toLowerCase().includes(query)) ||
                (u.user_id && u.user_id.toLowerCase().includes(query)) ||
                (u.roleText && u.roleText.toLowerCase().includes(query)) ||
                (u.allowedMenusText && u.allowedMenusText.toLowerCase().includes(query)) ||
                (u.regDate && u.regDate.toLowerCase().includes(query)) ||
                (u.expiredDate && u.expiredDate.toLowerCase().includes(query))
            );
        }
        const sorted = process(items, { sort, filter });
        if (sorted && sorted.data) {
            sorted.data = sorted.data.map((item, idx) => ({
                ...item,
                no: idx + 1
            }));
        }
        return sorted;
    }, [numberedData, searchQuery, sort, filter]);

    const rowRender = (trElement, props) => {
        const isSelected = props.dataItem.selected;
        const trProps = {
            ...trElement.props,
            className: `${trElement.props.className || ""} ${isSelected ? "k-selected" : ""}`.trim()
        };
        return cloneElement(trElement, trProps, trElement.props.children);
    };

    if (!pageId) {
        return (
            <div className="menu-permission-page">
                <DataHeader
                    title="대시보드 권한 설정"
                />
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, color: '#64748b', gap: '12px', padding: '40px' }}>
                    <Info size={32} color="var(--srt-primary-500)" />
                    <span style={{ fontSize: '15px', fontWeight: 600 }}>대시보드를 먼저 선택해 주세요.</span>
                </div>
            </div>
        );
    }

    return (
        <div className="menu-permission-page">
            {/* 상단 헤더 영역 */}
            <DataHeader
                title="대시보드 권한 설정"
            />

            {/* 메인 2-Column Split Layout */}
            <div className="menu-permission-container">

                {/* Left: Form */}
                <div className="mp-form-panel">
                    <div className="mp-form-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--srt-primary-500)', marginBottom: '4px' }}>
                            <UserPlus size={16} />
                            <h3 className="mp-form-title">{isEditMode ? "권한 수정" : "권한 등록"}</h3>
                        </div>
                        <p className="mp-form-desc">작업자별 대시보드 메뉴 권한을 설정합니다.</p>
                    </div>

                    <div className="mp-form">
                        <div className="mp-form-field">
                            <label className="mp-form-label">프로젝트명</label>
                            <input
                                type="text"
                                className="mp-input-disabled"
                                value={projectName}
                                disabled
                            />
                        </div>

                        <div className="mp-form-field">
                            <label className="mp-form-label">대시보드명</label>
                            <input
                                type="text"
                                className="mp-input-disabled"
                                value={pageTitle}
                                disabled
                            />
                        </div>

                        <div className="mp-form-field">
                            <label className="mp-form-label">작업자 권한 선택 <span className="mp-required">*</span></label>
                            <DropDownList
                                data={filteredRoleOptions}
                                textField="text"
                                dataItemKey="value"
                                onChange={(e) => {
                                    const roleVal = e.value?.value || "";
                                    const prevRole = selectedRole;
                                    setSelectedRole(roleVal);
                                    if (roleVal === "client") {
                                        setSelectedShowMenus([...DEFAULT_CUSTOMER_MENUS]);
                                        setSelectedUser({
                                            worker_id: "H-SRT고객",
                                            worker_name: "H-SRT고객",
                                            position: "H-SRT고객"
                                        });
                                    } else if (prevRole === "client") {
                                        setSelectedUser(null);
                                    }
                                }}
                                value={ROLE_OPTIONS.find(r => r.value === selectedRole) || null}
                                popupSettings={{ className: "mp-dropdown-popup" }}
                                placeholder="권한을 선택해 주세요"
                                disabled={isClientEditMode}
                            />
                        </div>

                        {selectedRole === "client" ? (
                            <div className="mp-form-field">
                                {isClientEditMode && selectedUser?.worker_id && selectedUser.worker_id !== "H-SRT고객" && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '16px' }}>
                                        <label className="mp-form-label">고객 ID</label>
                                        <input
                                            type="text"
                                            className="mp-input-disabled"
                                            value={selectedUser.worker_id}
                                            disabled
                                        />
                                    </div>
                                )}

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '16px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                        <label className="mp-form-label">
                                            활성화 메뉴 선택 <span className="mp-required">*</span>
                                        </label>
                                        <div style={{ display: 'flex', alignItems: 'center' }}>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const isAll = selectedShowMenus.length === CUSTOMER_MENU_OPTIONS.length;
                                                    setSelectedShowMenus(isAll ? [...DEFAULT_CUSTOMER_MENUS] : [...CUSTOMER_MENU_OPTIONS]);
                                                }}
                                                disabled={loading}
                                                style={{
                                                    border: '1px solid #CBD5E1',
                                                    background: '#FFFFFF',
                                                    color: '#475569',
                                                    fontSize: '11px',
                                                    fontWeight: 600,
                                                    padding: '2px 7px',
                                                    borderRadius: '4px',
                                                    cursor: loading ? 'default' : 'pointer',
                                                }}
                                            >
                                                {selectedShowMenus.length === CUSTOMER_MENU_OPTIONS.length ? '기본만 선택' : '전체 선택'}
                                            </button>
                                        </div>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                                        {CUSTOMER_MENU_OPTIONS.map((menuName) => {
                                            const isChecked = selectedShowMenus.includes(menuName);
                                            return (
                                                <button
                                                    key={menuName}
                                                    type="button"
                                                    disabled={loading}
                                                    onClick={() => toggleCustomerMenu(menuName)}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        gap: '6px',
                                                        height: '38px',
                                                        padding: '0 8px',
                                                        borderRadius: '7px',
                                                        border: isChecked
                                                            ? '1.5px solid var(--srt-primary-500, #3B82F6)'
                                                            : '1px solid #CBD5E1',
                                                        background: isChecked
                                                            ? 'var(--srt-primary-50, #EFF6FF)'
                                                            : '#FFFFFF',
                                                        color: isChecked
                                                            ? 'var(--srt-primary-700, #1D4ED8)'
                                                            : '#475569',
                                                        cursor: loading ? 'default' : 'pointer',
                                                        transition: 'all 0.15s',
                                                        userSelect: 'none',
                                                    }}
                                                >
                                                    <span style={{
                                                        width: '15px',
                                                        height: '15px',
                                                        borderRadius: '4px',
                                                        background: isChecked ? 'var(--srt-primary-500, #3B82F6)' : '#FFFFFF',
                                                        border: isChecked ? '1px solid var(--srt-primary-500, #3B82F6)' : '1px solid #CBD5E1',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        flexShrink: 0,
                                                    }}>
                                                        {isChecked && <Check size={11} color="#FFFFFF" strokeWidth={3} />}
                                                    </span>
                                                    <span style={{ fontSize: '12.5px', fontWeight: isChecked ? 700 : 500, whiteSpace: 'nowrap' }}>
                                                        {menuName}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <span style={{ fontSize: '11.5px', color: '#64748B' }}>
                                        복수 선택 가능 · 고객 접속 시 선택한 메뉴만 노출됩니다.
                                    </span>
                                </div>

                                <label className="mp-form-label">만료 일자 <span className="mp-required">*</span></label>
                                <DatePicker
                                    value={expiredDate}
                                    format={"yyyy-MM-dd"}
                                    min={new Date()}
                                    max={new Date(2200, 11, 31)}
                                    disabled={loading}
                                    editable={false}
                                    onChange={(e) => setExpiredDate(e.value)}
                                />
                            </div>
                        ) : (
                            <div className="mp-form-field">
                                <label className="mp-form-label">작업자 선택 <span className="mp-required">*</span></label>
                                <DropDownList
                                    data={userOptions}
                                    textField="text"
                                    dataItemKey="value"
                                    filterable
                                    onFilterChange={(e) => fetchUserSearch(e.filter?.value || "")}
                                    onChange={handleDropdownChange}
                                    value={selectedUser && selectedUser.worker_id !== "H-SRT고객" ? {
                                        text: `${selectedUser.worker_name || getWorkerName(selectedUser.worker_id || selectedUser.user_id)}(${selectedUser.position || getWorkerPosition(selectedUser.worker_id || selectedUser.user_id) || selectedUser.worker_id || selectedUser.user_id})`,
                                        value: selectedUser.worker_id || selectedUser.user_id
                                    } : null}
                                    disabled={!selectedRole || isEditMode}
                                    popupSettings={{ className: "mp-dropdown-popup" }}
                                    placeholder="작업자를 선택해 주세요"
                                />
                            </div>
                        )}

                        {isEditMode ? (
                            <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                                <button
                                    type="button"
                                    className="mp-btn-submit"
                                    onClick={handleSave}
                                    disabled={loading || !selectedUser || !selectedRole}
                                    style={{ flex: 2, margin: 0 }}
                                >
                                    {loading ? "수정 중..." : "대시보드 권한 수정"}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedUser(null);
                                        setSelectedRole("");
                                        setExpiredDate(moment().add(100, "years").toDate());
                                        setSelectedShowMenus([...DEFAULT_CUSTOMER_MENUS]);
                                    }}
                                    style={{
                                        flex: 1,
                                        padding: '10px',
                                        borderRadius: '8px',
                                        border: '1px solid #cbd5e1',
                                        background: '#fff',
                                        color: '#64748b',
                                        fontSize: '14px',
                                        fontWeight: 600,
                                        cursor: 'pointer'
                                    }}
                                >
                                    취소
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                className="mp-btn-submit"
                                onClick={handleSave}
                                disabled={loading || !selectedUser || !selectedRole}
                                style={{ marginTop: '10px' }}
                            >
                                {loading ? "저장 중..." : "대시보드 권한 저장"}
                            </button>
                        )}
                    </div>
                </div>

                {/* Right: Grid */}
                <div className="mp-grid-panel">
                    <div className="mp-grid-header">
                        <GridDataCount total={processedData.total} />
                        <div style={{ position: "relative", width: "200px" }}>
                            <Search
                                size={14}
                                style={{
                                    position: "absolute",
                                    left: "10px",
                                    top: "50%",
                                    transform: "translateY(-50%)",
                                    color: "#94a3b8",
                                    pointerEvents: "none"
                                }}
                            />
                            <input
                                type="text"
                                placeholder="이름, ID, 권한 검색"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                style={{
                                    width: "100%",
                                    height: "32px",
                                    padding: "6px 10px 6px 30px",
                                    borderRadius: "4px",
                                    border: "1px solid #cbd5e1",
                                    fontSize: "12px",
                                    outline: "none",
                                    background: "#fff",
                                    boxSizing: "border-box"
                                }}
                            />
                        </div>
                    </div>

                    <div className="mp-grid-wrap">
                        <KendoGrid
                            parentProps={{
                                height: "100%",
                                data: processedData.data,
                                total: processedData.total,
                                dataItemKey: "no",
                                reorderable: true,
                                rowRender: rowRender,
                                sortable: { mode: "multiple", allowUnsort: true },
                                filterable: true,
                                sortChange: ({ sort }) => setSort(sort ?? []),
                                filterChange: ({ filter }) => setFilter(filter ?? undefined),
                                sort,
                                filter,
                                onRowClick: (e) => {
                                    const member = e.dataItem;
                                    setSelectedUser({
                                        id: member.id,
                                        worker_id: member.user_id,
                                        worker_name: member.worker_name,
                                        position: getWorkerPosition(member.user_id)
                                    });
                                    setSelectedRole(member.role === 'custom_srt' ? 'client' : member.role);
                                    if (member.role === 'custom_srt' || member.role === 'client') {
                                        setSelectedShowMenus(normalizeCustomerMenus(member.show_menus, member.permissions));
                                    } else {
                                        setSelectedShowMenus([...DEFAULT_CUSTOMER_MENUS]);
                                    }

                                    if (member.role === 'custom_srt' || member.role === 'client') {
                                        if (member.expiration) {
                                            setExpiredDate(moment(member.expiration).toDate());
                                        } else {
                                            setExpiredDate(moment().add(100, "years").toDate());
                                        }
                                    } else {
                                        setExpiredDate(moment().add(100, "years").toDate());
                                        setSelectedShowMenus([...DEFAULT_CUSTOMER_MENUS]);
                                    }
                                }
                            }}
                        >
                            <Column field="no" title="No" width="60px" filterable={false} />
                            <Column field="worker_name" title="이름" width="100px" />
                            <Column field="user_id" title="ID" />
                            <Column field="roleText" title="권한 구분" />
                            <Column
                                field="allowedMenusText"
                                title="활성화 메뉴"
                                width="210px"
                                cell={(props) => {
                                    const menus = props.dataItem.customerMenus;
                                    if (!Array.isArray(menus)) {
                                        return (
                                            <td style={{ textAlign: "center", color: "#94A3B8", fontSize: "12px" }}>
                                                -
                                            </td>
                                        );
                                    }
                                    if (menus.length === 0) {
                                        return (
                                            <td style={{ textAlign: "center", color: "#94A3B8", fontSize: "12px" }}>
                                                미지정
                                            </td>
                                        );
                                    }
                                    return (
                                        <td style={{ textAlign: "center" }}>
                                            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "4px", flexWrap: "wrap" }}>
                                                {menus.map((m) => (
                                                    <span
                                                        key={m}
                                                        style={{
                                                            fontSize: "11px",
                                                            fontWeight: 600,
                                                            padding: "2px 7px",
                                                            borderRadius: "4px",
                                                            background: "var(--srt-primary-50, #EFF6FF)",
                                                            color: "var(--srt-primary-700, #1D4ED8)",
                                                            border: "1px solid var(--srt-primary-200, #BFDBFE)",
                                                            whiteSpace: "nowrap",
                                                        }}
                                                    >
                                                        {m}
                                                    </span>
                                                ))}
                                            </div>
                                        </td>
                                    );
                                }}
                            />
                            <Column field="regDate" title="등록일" width="160px" />
                            <Column field="expiredDate" title="만료일" width="160px" />
                            <Column
                                title="삭제"
                                width="80px"
                                filterable={false}
                                cell={(props) => {
                                    return (
                                        <td style={{ textAlign: "center" }}>
                                            <button
                                                type="button"
                                                className="mp-del-btn"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleDeleteMember(props.dataItem.user_id);
                                                }}
                                            >
                                                삭제
                                            </button>
                                        </td>
                                    );
                                }}
                            />
                        </KendoGrid>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default MenuPermissionPage;
