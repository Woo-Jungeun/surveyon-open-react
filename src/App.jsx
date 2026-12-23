import { useSelector } from "react-redux";
import Login from "@/services/login/Login.jsx";
import HomePage from "@/services/homePage/HomePage.jsx";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Fragment, useEffect } from "react";
import { logMenuEnter, resolveMenuCodeFromPath } from "@/services/mainList/MainListApi.js";
import { useCookies } from "react-cookie";
import PageNotFound from "@/services/aiOpenAnalysis/app/pageNotFound/PageNotFound";
import "@/common/utils/tooltip.js";

import AiOpenAnalysisRoutes from "@/services/aiOpenAnalysis";
import DataStatusRoutes from "@/services/dataStatus";
import DataManagementRoutes from "@/services/dataManagement";
import FieldManagementRoutes from "@/services/fieldManagement";
import ManualPage from "@/services/aiOpenAnalysis/app/ManualPage";
import ManualEditor from "@/services/aiOpenAnalysis/app/ManualEditor";
import ExcelGuidePage from "@/services/proRegister/ExcelGuidePage";
import MainLayout from "@/layouts/MainLayout";
import BoardList from "@/services/board/BoardList";
import BoardDetail from "@/services/board/BoardDetail";
import BoardWrite from "@/services/board/BoardWrite";
import InquiryList from "@/services/inquiry/InquiryList";
import InquiryDetail from "@/services/inquiry/InquiryDetail";
import InquiryWrite from "@/services/inquiry/InquiryWrite";
import DpRequestPreviewPopup from "@/services/dataStatus/app/hsrt/dpRequest/steps/DpRequestPreviewPopup";
import SingleCrosstabViewerPage from "@/services/dataStatus/app/hsrt/aiReport/SingleCrosstabViewerPage";
import VariableListPage from "@/services/dataManagement/app/mapManagement/VariableListPage";
import QuestionsInfoPage from "@/services/dataStatus/app/hsrt/dpRequest/steps/QuestionsInfoPage";
import SurveyonAssistant from "@/components/assistant";
import { isCustomerDomain, getTargetCustomerOrigin, isMasterAccount, isCustomerAccount, getFirstCustomerMenuPath } from "@/common/utils/customerDomain";

function LegacyCsRedirect() {
  useEffect(() => {
    const targetOrigin = getTargetCustomerOrigin();
    if (targetOrigin) {
      window.location.replace(targetOrigin);
    }
  }, []);

  if (isCustomerDomain()) {
    return <Navigate to="/" replace />;
  }
  if (getTargetCustomerOrigin()) {
    return null;
  }
  // 로컬 개발(localhost) 환경에서는 테스트 편의를 위해 로그인 화면 허용
  return <Login />;
}

function App() {
  const [cookies] = useCookies();
  const auth = useSelector((store) => store.auth);
  const isLoggedIn = Boolean(auth?.isLogin && cookies?.TOKEN);
  const isCustomer = Boolean(isLoggedIn && isCustomerAccount(auth));
  const customerFallbackPath = getFirstCustomerMenuPath();
  const canManageBoard =
    isLoggedIn &&
    !isCustomer &&
    ((auth?.user?.userGroup || "").includes("AI솔루션") || isMasterAccount(auth));
  const onCustomerDomain = isCustomerDomain();
  const unauthFallbackPath = onCustomerDomain ? "/" : "/login";
  const guardEmployeeElement = (element) => {
    if (!isLoggedIn) return <Navigate to={unauthFallbackPath} replace />;
    if (isCustomer) return <Navigate to={customerFallbackPath} replace />;
    return element;
  };

  // 브라우저를 닫았다 열어서 sessionStorage가 비어있는 경우 (Redux/Token은 유지됨), 
  // H-SRT 고객이라면 localStorage에 저장해둔 백업 상태를 복원합니다.
  if (isLoggedIn && !sessionStorage.getItem("groupcode")) {
    const hsrtStateStr = localStorage.getItem("hsrtCustomerState");
    if (hsrtStateStr) {
      try {
        const hsrtState = JSON.parse(hsrtStateStr);
        Object.keys(hsrtState).forEach(key => {
          if (hsrtState[key]) {
            sessionStorage.setItem(key, hsrtState[key]);
          }
        });
      } catch (e) {
        console.error("Failed to restore H-SRT customer session state", e);
      }
    }
  }

  const location = useLocation();

  // 설문온 메뉴 선택(진입) 시 접속 기록 남기기 (/APIs/p/Project/menu_enter)
  useEffect(() => {
    const pathname = location.pathname || "";
    if (pathname === "/" || pathname === "/login" || pathname === "/cs") {
      sessionStorage.removeItem("__lastMenuEnterKey");
      return;
    }
    if (!isLoggedIn) return;
    const userId = auth?.user?.userId || sessionStorage.getItem("userId") || "";
    const menuCode = resolveMenuCodeFromPath(pathname);
    if (menuCode && userId) {
      logMenuEnter({
        projectnum: sessionStorage.getItem("projectnum") || "",
        menu: menuCode,
        user: userId,
      });
    }
  }, [location.pathname, isLoggedIn, auth?.user?.userId]);
  const isStandalonePopup = [
    '/questions-info',
    '/questions_info',
    '/dp_request_preview',
    '/crosstab-single-view',
    '/variable_list'
  ].some(p => location.pathname.startsWith(p));

  return (
    <Fragment>
      <Routes>
        {/* ---------------------------
            1. 로그인 여부와 무관한 공개 페이지 (메인, 로그인)
            및 로그인된 내부 페이지 - MainLayout 적용 (Global CSS 포함)
        ---------------------------- */}
        <Route element={<MainLayout />}>
          <Route path="/" element={onCustomerDomain ? <Login /> : <HomePage />} />
          <Route path="/login" element={onCustomerDomain ? <Navigate to="/" replace /> : <Login />} />
          <Route path="/cs" element={<LegacyCsRedirect />} />
          <Route path="/board/notice" element={<BoardList type="notice" />} />
          <Route path="/board/patchnotes" element={<BoardList type="patchnotes" />} />
          <Route
            path="/board/:type/write"
            element={canManageBoard ? <BoardWrite /> : <Navigate to={isLoggedIn ? "/board/notice" : unauthFallbackPath} replace />}
          />
          <Route
            path="/board/:type/write/:id"
            element={canManageBoard ? <BoardWrite /> : <Navigate to={isLoggedIn ? "/board/notice" : unauthFallbackPath} replace />}
          />
          <Route path="/board/:type/:id" element={<BoardDetail />} />

          {/* Inquiry Routes */}
          <Route path="/inquiry" element={<InquiryList />} />
          <Route
            path="/inquiry/write"
            element={guardEmployeeElement(<InquiryWrite />)}
          />
          <Route
            path="/inquiry/write/:id"
            element={guardEmployeeElement(<InquiryWrite />)}
          />
          <Route path="/inquiry/view/:id" element={<InquiryDetail />} />

          {/* -----------------------------------
              2. 로그인된 경우만 접근 가능한 내부 페이지 (H-SRT고객 99999999% 사내 메뉴 격리)
          ------------------------------------ */}
          {isLoggedIn ? (
            <>
              <Route path="/project/*" element={guardEmployeeElement(<AiOpenAnalysisRoutes />)} />
              <Route path="/ai_open_analysis/*" element={guardEmployeeElement(<AiOpenAnalysisRoutes />)} />
              <Route path="/data_status/*" element={<DataStatusRoutes />} />
              <Route path="/data_management/*" element={guardEmployeeElement(<DataManagementRoutes />)} />
              <Route path="/field_management/*" element={guardEmployeeElement(<FieldManagementRoutes />)} />
            </>
          ) : (
            // 로그인 안 되어 있는데 내부 메뉴 접근 시 → 고객 도메인은 "/", 일반 도메인은 "/login" 으로 이동
            <>
              <Route path="/project/*" element={<Navigate to={unauthFallbackPath} replace />} />
              <Route path="/ai_open_analysis/*" element={<Navigate to={unauthFallbackPath} replace />} />
              <Route path="/data_status/*" element={<Navigate to={unauthFallbackPath} replace />} />
              <Route path="/data_management/*" element={<Navigate to={unauthFallbackPath} replace />} />
              <Route path="/field_management/*" element={<Navigate to={unauthFallbackPath} replace />} />
            </>
          )}

        </Route>

        {/* ---------------------------
            3. 독립적인 페이지 (Global CSS 미적용)
        ---------------------------- */}
        <Route path="/manual" element={<ManualPage />} />
        <Route
          path="/manual/editor"
          element={canManageBoard ? <ManualEditor /> : <Navigate to={isLoggedIn ? "/manual" : unauthFallbackPath} replace />}
        />
        <Route path="/excel_guide" element={<ExcelGuidePage />} />
        <Route path="/dp_request_preview" element={isLoggedIn ? <DpRequestPreviewPopup /> : <Navigate to={unauthFallbackPath} replace />} />
        <Route path="/crosstab-single-view" element={isLoggedIn ? <SingleCrosstabViewerPage /> : <Navigate to={unauthFallbackPath} replace />} />
        <Route path="/variable_list" element={guardEmployeeElement(<VariableListPage />)} />
        <Route path="/questions_info" element={isLoggedIn ? <QuestionsInfoPage /> : <Navigate to={unauthFallbackPath} replace />} />
        <Route path="/questions-info" element={isLoggedIn ? <QuestionsInfoPage /> : <Navigate to={unauthFallbackPath} replace />} />

        {/* 404 처리 (모든 라우트의 최하단에 위치해야 상위 팝업/독립 페이지 라우트가 낚이지 않음) */}
        <Route path="*" element={<MainLayout><PageNotFound /></MainLayout>} />
      </Routes>
      {!isStandalonePopup && <SurveyonAssistant />}
    </Fragment>
  );
}

export default App;