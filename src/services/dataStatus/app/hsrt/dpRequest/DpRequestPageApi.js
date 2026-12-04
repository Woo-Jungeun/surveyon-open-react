import { useMutation } from "react-query";
import api from "@/common/queries/Api.js";
import { useContext } from "react";
import { loadingSpinnerContext } from "@/components/common/LoadingSpinner.jsx";

export function DpRequestPageApi() {

    const loadingSpinner = useContext(loadingSpinnerContext);

    /** DP 의뢰서 - 배너 및 기본 정보 가져오기 */
    const getBannerDetail = useMutation(
        async (data) => await api.post(data, "/dp-request/banner/detail", "API_BASE_URL_DATASTATUS")
    );

    /** 자동 배너 구성 마법사 - 기본 변수 목록 */
    const getBaseVariableList = useMutation(
        async (data) => await api.post(data, "/variables/base/list", "API_BASE_URL_DATASTATUS")
    );

    /** 신규 문항 ID 채번 */
    const getNextBaseVariableId = useMutation(
        async (data) => await api.post(data, "/variables/base/next-id", "API_BASE_URL_DATASTATUS")
    );

    /** 파생 문항 목록 조회 */
    const getComputedVariableList = useMutation(
        async (data) => await api.post(data, "/variables/computed/list", "API_BASE_URL_DATASTATUS")
    );

    /** 계산(리코딩) 문항 SPSS 신텍스 본문 조회 */
    const getComputedSpssSyntax = useMutation(
        async (data) => await api.post(data, "/variables/computed/spss-syntax", "API_BASE_URL_DATASTATUS")
    );

    /** 계산(리코딩) 문항 SPSS 신텍스 파일 다운로드 */
    const downloadComputedSpssSyntax = useMutation(
        async (data) => await api.file(data, "/variables/computed/spss-syntax/download", "API_BASE_URL_DATASTATUS")
    );

    /** 기본 문항 추가 (merge) */
    const saveBaseVariableMerge = useMutation(
        async (data) => await api.post(data, "/variables/base/merge", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** 계산 문항 재계산 */
    const recomputeComputedVariables = useMutation(
        async (data) => await api.post(data, "/variables/computed/recompute", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** 변수 삭제 */
    const deleteBaseVariable = useMutation(
        async (data) => await api.post(data, "/variables/base/delete", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** DP 의뢰서 - 테이블 설정 초기 맥락 조회 */
    const getTableRenderContext = useMutation(
        async (data) => await api.post(data, "/dp-request/table/render-context", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 테이블 설정 상세 정보 조회 (원본 편집 조회용) */
    const getTableDetail = useMutation(
        async (data) => await api.post(data, "/dp-request/table/detail", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 테이블 설정 저장 */
    const saveTableSettings = useMutation(
        async (data) => await api.post(data, "/dp-request/table/save", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 테마 내보내기 (.md 다운로드용) */
    const exportTableTheme = useMutation(
        async (data) => await api.post(data, "/dp-request/theme/export", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 테마 불러오기 (.md 파싱 및 자동 저장) */
    const importTableTheme = useMutation(
        async (data) => await api.post(data, "/dp-request/theme/import", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 전체 컨텍스트(단계별 상태/카운트) 조회 */
    const getDpContext = useMutation(
        async (data) => await api.post(data, "/dp-request/context", "API_BASE_URL_DATASTATUS")
    );

    /** 자동 배너 구성 - 배너 생성 API */
    const generateBanner = useMutation(
        async (data) => await api.post(data, "/dp-request/banner/generate", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** 생성된 배너 변수 저장 API */
    const saveBannerDetail = useMutation(
        async (data) => await api.post(data, "/dp-request/banner/save", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** DP 의뢰서 - Recoded (스터브) 오버뷰 조회 */
    const getRecodedOverview = useMutation(
        async (data) => await api.post(data, "/dp-request/recoded/overview", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 데이터맵 동기화 Recoded (스터브) 오버뷰 조회 (?syncMap=true) */
    const syncRecodedOverviewMap = useMutation(
        async (data) => await api.post(data, "/dp-request/recoded/overview?syncMap=true", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 데이터맵 기준 라벨 및 자동 그룹 프리셋 동기화 */
    const syncRecodedLabels = useMutation(
        async (data) => await api.post(data, "/dp-request/recoded/sync-labels", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - Recoded Plain 목록 조회 */
    const getRecodedPlain = useMutation(
        async (data) => await api.post(data, "/variables/recoded/plain", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 가중치 PID 목록 조회 */
    const getWeightPidList = useMutation(
        async (data) => await api.post(data, "/weight/pid-list", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - Summary 조회 */
    const getSummaryDetail = useMutation(
        async (data) => await api.post(data, "/dp-request/summary/detail", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** DP 의뢰서 - 문항조합 요약표 목록 및 초기 컨텍스트 조회 */
    const getSummaryComboList = useMutation(
        async (data) => await api.post(data, "/dp-request/summary-combo/list", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 문항조합 요약표 실시간 미리보기 평가 */
    const previewSummaryCombo = useMutation(
        async (data) => await api.post(data, "/dp-request/summary-combo/preview", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 문항조합 요약표 생성 / 수정 저장 */
    const saveSummaryCombo = useMutation(
        async (data) => await api.post(data, "/dp-request/summary-combo/save", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 문항조합 요약표 삭제 */
    const deleteSummaryCombo = useMutation(
        async (data) => await api.post(data, "/dp-request/summary-combo/delete", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 스터브 내 요약표(척도/숫자/조합) 단건 상세 조회 */
    const getSummaryItemDetail = useMutation(
        async (data) => await api.post(data, "/dp-request/summary/item/detail", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 스터브 내 요약표(척도/숫자/조합) 단건 즉시 저장 */
    const saveSummaryItem = useMutation(
        async (data) => await api.post(data, "/dp-request/summary/item/save", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - Recoded (스터브) 오버뷰 저장 */
    const saveRecodedOverview = useMutation(
        async (data) => await api.post(data, "/dp-request/recoded/overview/save", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** 변수 리코딩(스터브 등) 저장 API */
    const saveRecodedSet = useMutation(
        async (data) => await api.post(data, "/variables/recoded/set", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** 가중치 설정 저장 API (set-pid) */
    const saveWeightSetPid = useMutation(
        async (data) => await api.post(data, "/weight/set-pid", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** 변수 리코딩(스터브 등) 삭제 API */
    const deleteRecodedSet = useMutation(
        async (data) => await api.post(data, "/variables/recoded/delete", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** 가중치 설정 삭제 API */
    const deleteWeight = useMutation(
        async (data) => await api.post(data, "/weight/delete", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** 문항(컬럼) 선택 기반 PID별 가중치값 추출 및 요약 통계 조회 */
    const extractColumnWeightValues = useMutation(
        async (data) => await api.post(data, "/weight/extract-column-values", "API_BASE_URL_DATASTATUS")
    );

    /** 신규 스터브 생성 API */
    const createStub = useMutation(
        async (data) => await api.post(data, "/dp-request/recoded/stubs/create", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** DP 의뢰서 - 요약표 자동 생성 (척도형) */
    const generateSummaryAuto = useMutation(
        async (data) => await api.post(data, "/dp-request/summary/auto-generate", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** DP 의뢰서 - 요약표 저장 */
    const saveSummaryDetail = useMutation(
        async (data) => await api.post(data, "/dp-request/summary/save", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );
    /** DP 의뢰서 - 표 순서 상세 조회 */
    const getOrderDetail = useMutation(
        async (data) => await api.post(data, "/dp-request/order/detail", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** DP 의뢰서 - 표 순서 상세 변경 내역 저장 */
    const saveOrderDetail = useMutation(
        async (data) => await api.post(data, "/dp-request/order/save", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** 개별 변수(카테고리) 평가 수행 */
    const evaluateVariable = useMutation(
        async (data) => await api.post(data, "/analysis/evaluate/table", "API_BASE_URL_DATASTATUS")
    );

    /** 교차분석 - 차트 데이터 조회 */
    const evaluateChartData = useMutation(
        async (data) => await api.post(data, "/analysis/evaluate/chart-data", "API_BASE_URL_DATASTATUS")
    );

    /** 교차분석 - 초기 문맥 조회 */
    const getOverviewContext = useMutation(
        async (data) => await api.post(data, "/datasets/overview/context", "API_BASE_URL_DATASTATUS")
    );

    /** 교차분석 - 전체표 결과 조회 */
    const getOverview = useMutation(
        async (data) => await api.post(data, "/datasets/overview", "API_BASE_URL_DATASTATUS")
    );

    /** 교차분석 - 전체표 결과 조회 (스타일 포함 HTML) */
    const getOverviewStyled = useMutation(
        async (data) => {
            const { _config, ...restData } = data || {};
            return await api.post(restData, "/datasets/overview/styled", "API_BASE_URL_DATASTATUS", _config);
        }
    );

    /** 표 설정 - 스타일 예시 조회 */
    const getStyleExamples = useMutation(
        async (data) => await api.post(data, "/datasets/overview/style-examples", "API_BASE_URL_DATASTATUS")
    );
    /** 교차분석 - HTML 복사 (export) */
    const exportOverviewHtml = useMutation(
        async (data) => await api.post(data, "/datasets/overview/html-export", "API_BASE_URL_DATASTATUS")
    );
    /** 교차분석 - 엑셀 다운로드 (export) */
    const exportOverviewXlsx = useMutation(
        async (data) => {
            const { _config, ...restData } = data || {};
            return await api.post(restData, "/datasets/overview/xlsx-export", "API_BASE_URL_DATASTATUS", _config);
        }
    );

    /** 교차분석 - 한글(HWPX) 종합보고서 다운로드 (export) */
    const exportOverviewHwpx = useMutation(
        async (data) => {
            const { _config, ...restData } = data || {};
            return await api.post(restData, "/datasets/overview/hwpx-export", "API_BASE_URL_DATASTATUS", _config);
        }
    );

    /** 교차분석 - 현재 결과 저장 (Snapshot) */
    const createSnapshot = useMutation(
        async (data) => {
            const { _config, ...restData } = data || {};
            return await api.post(restData, "/datasets/overview/snapshots/create", "API_BASE_URL_DATASTATUS", _config);
        }
    );

    /** 교차분석 - 표시 옵션 저장 */
    const savePageSettings = useMutation(
        async (data) => await api.post(data, "/pages/set", "API_BASE_URL_DATASTATUS")
    );

    /** AI 데이터 요약 조회 */
    const getAiSummary = useMutation(
        async (data) => await api.post(data, "/AiSummary", "API_BASE_URL_OPENAI")
    );



    /** 교차분석 - AI 데이터 요약 조회 */
    const getCrosstabAiSummary = useMutation(
        async (data) => await api.post(data, "/analysis/evaluate/crosstab-ai-summary", "API_BASE_URL_DATASTATUS")
    );

    /** 교차분석 - 전체 AI 데이터 요약 조회 및 백그라운드 연산 */
    const getCrosstabAiSummaryAll = useMutation(
        async (data) => await api.post(data, "/analysis/evaluate/crosstab-ai-summary/all", "API_BASE_URL_DATASTATUS")
    );

    /** 교차분석 - 전체 AI 데이터 요약 취소 */
    const cancelCrosstabAiSummary = useMutation(
        async (data) => await api.post(data, "/analysis/evaluate/crosstab-ai-summary/cancel", "API_BASE_URL_DATASTATUS")
    );

    /** AI 조건식 자동생성 API */
    const autoGenerateLogic = useMutation(
        async (data) => await api.post(data, "/variables/ai/auto-generate-logic", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** AI 모델 목록 조회 API */
    const getAiModels = useMutation(
        async (data) => await api.post(data, "/variables/ai/models", "API_BASE_URL_DATASTATUS")
    );

    /** AI 비동기 배너 자동 생성 요청 API */
    const autoGenerateBannerAsync = useMutation(
        async (data) => await api.post(data, "/variables/ai/auto-generate-banner-async", "API_BASE_URL_DATASTATUS")
    );

    /** AI 배너 자동 생성 작업 상태 조회 API (GET) */
    const getBannerJobStatus = useMutation(
        async (data) => {
            const jobId = typeof data === 'string' ? data : data?.jobId;
            const user = typeof data === 'object' ? data?.user : undefined;
            const queryParams = user ? { user } : {};
            return await api.getWithParams(`/variables/ai/banner-job-status/${jobId}`, queryParams, "API_BASE_URL_DATASTATUS");
        }
    );

    /** AI 배너 N수 재계산 API */
    const recalculateBannerCounts = useMutation(
        async (data) => await api.post(data, "/variables/ai/recalculate-banner-counts", "API_BASE_URL_DATASTATUS")
    );

    /** 표설정 - AI 자동 그룹 생성 요청 (jobId 반환 → 상태 조회로 폴링) */
    const autoGenerateGroupAsync = useMutation(
        async (data) => await api.post(data, "/variables/ai/auto-generate-group-async", "API_BASE_URL_DATASTATUS")
    );

    /** 표설정 - AI 자동 그룹 작업 상태 조회 { jobId } → processing / completed / failed */
    const getGroupJobStatus = useMutation(
        async (data) => await api.post(data, "/variables/ai/group-job-status", "API_BASE_URL_DATASTATUS")
    );

    /** DP 의뢰서 - 설정 재적용 (source_based 부모 스터브만 가능) */
    const reapplyPreset = useMutation(
        async (data) => await api.post(data, "/dp-request/recoded/overview/reapply-preset", "API_BASE_URL_DATASTATUS"),
        {
            onMutate: () => { loadingSpinner.show(); },
            onSettled: () => { loadingSpinner.hide(); }
        }
    );

    /** 신규 가중치 ID 채번 */
    const getNextWeightId = useMutation(
        async (data) => await api.post(data, "/weight/next-id", "API_BASE_URL_DATASTATUS")
    );

    /** 표설정 - 범용 데이터 필터 완료집계수(빈도수) 미리보기 */
    const previewFilter = useMutation(
        async (data) => await api.post(data, "/analysis/evaluate/preview-filter", "API_BASE_URL_DATASTATUS")
    );

    return {
        previewFilter,
        getBannerDetail,
        getBaseVariableList,
        getNextBaseVariableId,
        getComputedVariableList,
        getComputedSpssSyntax,
        downloadComputedSpssSyntax,
        saveBaseVariableMerge,
        recomputeComputedVariables,
        deleteBaseVariable,
        getTableRenderContext,
        getTableDetail,
        saveTableSettings,
        exportTableTheme,
        importTableTheme,
        getDpContext,
        generateBanner,
        saveBannerDetail,
        getSummaryDetail,
        getSummaryComboList,
        previewSummaryCombo,
        saveSummaryCombo,
        deleteSummaryCombo,
        getSummaryItemDetail,
        saveSummaryItem,
        generateSummaryAuto,
        saveSummaryDetail,
        getRecodedOverview,
        syncRecodedOverviewMap,
        syncRecodedLabels,
        saveRecodedOverview,
        saveRecodedSet,
        deleteRecodedSet,
        createStub,
        getOrderDetail,
        saveOrderDetail,
        evaluateVariable,
        evaluateChartData,
        getOverviewContext,
        getOverview,
        getOverviewStyled,
        getStyleExamples,
        exportOverviewHtml,
        exportOverviewXlsx,
        exportOverviewHwpx,
        createSnapshot,
        savePageSettings,
        getAiSummary,
        getCrosstabAiSummary,
        getCrosstabAiSummaryAll,
        cancelCrosstabAiSummary,
        reapplyPreset,
        getRecodedPlain,
        getWeightPidList,
        getNextWeightId,
        deleteWeight,
        saveWeightSetPid,
        extractColumnWeightValues,
        autoGenerateLogic,
        getAiModels,
        autoGenerateBannerAsync,
        getBannerJobStatus,
        getGroupJobStatus,
        recalculateBannerCounts,
        autoGenerateGroupAsync,
    };
}
