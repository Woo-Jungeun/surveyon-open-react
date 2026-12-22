import { useMutation } from "react-query";
import api from "@/common/queries/Api.js";
import { useContext } from "react";
import { loadingSpinnerContext } from "@/components/common/LoadingSpinner.jsx";
import axios from "axios";

export function MapManagementPageApi() {

    const loadingSpinner = useContext(loadingSpinnerContext);

    /** 맵 관리 조회 */
    const getMapVariables = useMutation(
        async (data) => await api.post(data, "/read", "API_BASE_URL_DATAMANAGEMENT"),
        {
            onMutate: (vars) => {
                // loadingSpinner.show();
            }
        }
    );

    /** H-SRT 이관 */
    const srtTransfer = useMutation(
        async (data) => await api.file(data, "/map/variables/bake-parquet", "API_BASE_URL_DATAMANAGEMENT"),
        {
            onMutate: () => loadingSpinner.show(),
            onSettled: () => loadingSpinner.hide(),
        }
    );

    /** 맵 관리 신규 행 저장 전 일괄 검사 (저장 안 함 — 777/904/900/909/500 응답 본문 그대로 반환) */
    const createCheckMapVariables = async (data) => {
        loadingSpinner.show();
        try {
            const res = await api.post(data, "/map/variables/create-check", "API_BASE_URL_DATAMANAGEMENT");
            if (typeof res === "string") {
                try { return JSON.parse(res); } catch { return { success: "500", message: res }; }
            }
            return res;
        } catch (err) {
            const body = err?.response?.data;
            if (typeof body === "string") {
                try { return JSON.parse(body); } catch { return { success: "500", message: body }; }
            }
            if (body && typeof body === "object") return body;
            return {
                success: "500",
                message: err?.message || "새 변수 검사를 하지 못했습니다. 잠시 후 다시 시도해 주세요.",
            };
        } finally {
            loadingSpinner.hide();
        }
    };

    /** 맵 관리 신규 행 생성 */
    const createMapVariables = useMutation(
        async (data) => {
            try {
                return await api.post(data, "/map/variables/create", "API_BASE_URL_DATAMANAGEMENT");
            } catch (err) {
                const body = err?.response?.data;
                if (typeof body === "string") {
                    try { return JSON.parse(body); } catch { return { success: "500", message: body }; }
                }
                if (body && typeof body === "object") return body;
                throw err;
            }
        },
        {
            onMutate: () => loadingSpinner.show(),
            onSettled: () => loadingSpinner.hide(),
        }
    );

    /** 맵 관리 저장 (수정/삭제) */
    const updateMapVariables = useMutation(
        async (data) => await api.post(data, "/map/variables/update", "API_BASE_URL_DATAMANAGEMENT"),
        {
            onMutate: () => loadingSpinner.show(),
            onSettled: () => loadingSpinner.hide(),
        }
    );

    /** 보기 레이블 저장 (수정/삭제) */
    const updateMapLabels = useMutation(
        async (data) => await api.post(data, "/map/labels/update", "API_BASE_URL_DATAMANAGEMENT"),
        {
            onMutate: () => loadingSpinner.show(),
            onSettled: () => loadingSpinner.hide(),
        }
    );

    /** 보기 레이블 신규 생성 */
    const createMapLabels = useMutation(
        async (data) => await api.post(data, "/map/labels/create", "API_BASE_URL_DATAMANAGEMENT"),
        {
            onMutate: () => loadingSpinner.show(),
            onSettled: () => loadingSpinner.hide(),
        }
    );

    /** 데이터 추출 (SPS/CRD) */
    const exportData = useMutation(
        async (args) => {
            try {
                if (args && args.data && args.config) {
                    return await api.file(args.data, "/export", "API_BASE_URL_DATAMANAGEMENT", args.config);
                }
                return await api.file(args, "/export", "API_BASE_URL_DATAMANAGEMENT");
            } catch (err) {
                if (axios.isCancel(err) || err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
                    return null;
                }
                throw err;
            }
        }
    );

    /** 데이터 추출 예상 (Estimate) */
    const exportEstimate = useMutation(
        async (data) => await api.post(data, "/export/estimate", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 컨택상황(응답 상태) 목록 API */
    const exportStates = useMutation(
        async (data) => await api.post(data, "/export/states", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** export PC 도구용 티켓 발급 */
    const exportSupplyTicket = useMutation(
        async (data) => await api.post(data, "/export/supply/ticket", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** export PC 도구 구동 확인 */
    const exportSupplyToolStatus = useMutation(
        async (data) => await api.post(data, "/export/supply/tool/status", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 커스텀 다운로드 - 필드 목록 및 SAV 여부 조회 */
    const exportCustomFields = useMutation(
        async (data) => await api.post(data, "/export/custom/fields", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 커스텀 다운로드 - 추출 방식(서버/PC도구) 예상 */
    const exportCustomEstimate = useMutation(
        async (data) => await api.post(data, "/export/custom/estimate", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 커스텀 다운로드 - 맞는 응답 수 확인 */
    const exportCustomCheck = useMutation(
        async (data) => await api.post(data, "/export/custom/check", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 커스텀 다운로드 - PC 도구용 티켓 발급 */
    const exportCustomTicket = useMutation(
        async (data) => await api.post(data, "/export/custom/ticket", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 커스텀 다운로드 - 파일 다운로드 요청 */
    const exportCustom = useMutation(
        async (args) => {
            try {
                if (args && args.data && args.config) {
                    return await api.file(args.data, "/export/custom", "API_BASE_URL_DATAMANAGEMENT", args.config);
                }
                return await api.file(args, "/export/custom", "API_BASE_URL_DATAMANAGEMENT");
            } catch (err) {
                if (axios.isCancel(err) || err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
                    return null;
                }
                throw err;
            }
        }
    );

    /** SPS 파일 업로드 */
    const uploadSpss = useMutation(
        async (data) => await api.post(data, "/upload", "API_BASE_URL_DATAMANAGEMENT"),
        {
            onMutate: () => loadingSpinner.show(),
            onSettled: () => loadingSpinner.hide(),
        }
    );

    /** 데이터 불러오기 (SAV) */
    const updateDataFromSav = useMutation(
        async (data) => await api.post(data, "/data/update-from-sav", "API_BASE_URL_DATAMANAGEMENT"),
        {
            onMutate: () => loadingSpinner.show(),
            onSettled: () => loadingSpinner.hide(),
        }
    );

    /** Re-Label 자동 생성 */
    const generateRelabels = useMutation(
        async (data) => await api.post(data, "/generate-relabels", "API_BASE_URL_DATAMANAGEMENT"),
        {
            onMutate: () => loadingSpinner.show(),
            onSettled: () => loadingSpinner.hide(),
        }
    );

    /** 데이터 맵 새로고침 (저장 후 싱크용) */
    const syncMap = useMutation(
        async (data) => await api.post(data, "/data/sync", "API_BASE_URL_DATAMANAGEMENT"),
        {
            onMutate: () => loadingSpinner.show(),
            onSettled: () => loadingSpinner.hide(),
        }
    );

    /** 맵 새로고침 (큐마스터 연동) */
    const updateMap = useMutation(
        async (data) => await api.post(data, "/update-map", "API_BASE_URL_DATAMANAGEMENT"),
        {
            onMutate: () => loadingSpinner.show(),
            onSettled: () => loadingSpinner.hide(),
        }
    );

    /** 엑셀 일괄수정 - 엑셀 내보내기 */
    const exportExcel = useMutation(
        async (data) => await api.file(data, "/map/excel/export", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 엑셀 일괄수정 - 검사 (저장 안함) */
    const validateExcel = useMutation(
        async (formData) => await api.form(formData, "/map/excel/validate", {}, "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 엑셀 일괄수정 - 적용 (저장) */
    const applyExcel = useMutation(
        async (formData) => await api.form(formData, "/map/excel/apply", {}, "API_BASE_URL_DATAMANAGEMENT")
    );

    /** export PC 도구 상태 리셋 */
    const resetExportSupplyTool = useMutation(
        async (data) => await api.post(data, "/export/supply/tool/reset", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 엑셀 일괄수정 - 복원지점 목록 */
    const getExcelVersions = useMutation(
        async (data) => await api.post(data, "/map/history", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 엑셀 일괄수정 - 복원 실행 */
    const restoreExcelVersion = useMutation(
        async (data) => await api.post(data, "/map/history/restore", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 복원 지점 수동 생성 */
    const createExcelVersion = useMutation(
        async (data) => await api.post(data, "/map/history/create", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 복원 지점 이름 변경 */
    const renameMapVersion = useMutation(
        async (data) => await api.post(data, "/map/history/rename", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 복원 미리보기 */
    const previewMapRestore = useMutation(
        async (data) => await api.post(data, "/map/history/preview", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** XML 맵 가져오기 - 검사 (저장 안함) */
    const validateXml = useMutation(
        async (formData) => await api.form(formData, "/map/xml/validate", {}, "API_BASE_URL_DATAMANAGEMENT")
    );

    /** XML 맵 가져오기 - 적용 (저장) */
    const applyXml = useMutation(
        async (formData) => await api.form(formData, "/map/xml/apply", {}, "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 보기 레이블 검사 (timeout 6분) */
    const checkMapLabels = useMutation(
        async (data) => await api.post(
            data,
            "/map/labels/check",
            "API_BASE_URL_DATAMANAGEMENT",
            { timeout: 360000 }
        )
    );

    /** 요청을 [중지]로 끊은 경우 — 오류로 던지지 않고 표시만 (react-query 가 콘솔에 오류로 찍지 않도록) */
    const isCanceled = (err) => err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED';

    /** 로직 자동 채우기 (timeout 30분) — signal 로 요청을 끊으면 서버도 다음 묶음으로 넘어가지 않음 */
    const generateLogicChecks = useMutation(
        async ({ signal, ...data }) => {
            try {
                return await api.post(
                    data,
                    "/generate-logic-checks",
                    "API_BASE_URL_DATAMANAGEMENT",
                    { timeout: 1800000, signal }
                );
            } catch (err) {
                if (isCanceled(err)) return { canceled: true };
                throw err;
            }
        }
    );

    /** 로직 판정 (timeout 30분) */
    const runCheckLogic = useMutation(
        async ({ signal, ...data }) => {
            try {
                return await api.post(
                    data,
                    "/check-logic",
                    "API_BASE_URL_DATAMANAGEMENT",
                    { timeout: 1800000, signal }
                );
            } catch (err) {
                if (isCanceled(err)) return { canceled: true };
                throw err;
            }
        }
    );

    /** 로직 판정 상세 조회 — AbortController 지원. 공통 api(apiAxios)로 보내 인증 헤더가 다른 요청과 똑같이 실림 */
    const fetchCheckLogicDetail = async (data, abortSignal) => {
        try {
            const res = await api.post(data, "/check-logic/detail", "API_BASE_URL_DATAMANAGEMENT", { signal: abortSignal });
            // 인증 실패 등은 평문으로 올 수 있음
            if (typeof res === 'string') {
                try { return JSON.parse(res); } catch { return { success: '0', errorcontent: res }; }
            }
            return res;
        } catch (err) {
            if (isCanceled(err)) return { canceled: true, resultjson: { canceled: true } };
            const body = err?.response?.data;
            if (typeof body === 'string') {
                try { return JSON.parse(body); } catch { return { success: '0', errorcontent: body }; }
            }
            if (body) return body;
            throw err;
        }
    };

    /** 한 문항만 다시 판정 (+ save:true 면 저장 · logic:"" + save:true 면 지우기) — 904/909 도 본문으로 돌려줌 */
    const checkLogicOne = async (data) => {
        try {
            const res = await api.post(data, "/check-logic/one", "API_BASE_URL_DATAMANAGEMENT");
            if (typeof res === 'string') {
                try { return JSON.parse(res); } catch { return { success: '0', errorcontent: res }; }
            }
            return res;
        } catch (err) {
            const body = err?.response?.data;
            if (typeof body === 'string') {
                try { return JSON.parse(body); } catch { return { success: '0', errorcontent: body }; }
            }
            if (body) return body;
            throw err;
        }
    };

    /** 로직 문법표 (고정표 · pn 불필요) */
    const getCheckLogicSyntax = async () =>
        await api.get({}, "/check-logic/syntax", "API_BASE_URL_DATAMANAGEMENT");

    /** 수정 양식 받기 — 파일 다운로드 */
    const getCheckLogicFixForm = useMutation(
        async (data) => await api.file(data, "/check-logic/fix-form", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 변수 목록 창 — 전체 변수 제목 조회 */
    const getVariableTitles = useMutation(
        async (data) => await api.post(data, "/map/variables/titles", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 오픈 문항 유형 검사 (저장 안함) */
    const checkOpenType = useMutation(
        async (data) => await api.post(data, "/map/open-type/check", "API_BASE_URL_DATAMANAGEMENT")
    );

    /** 오픈 문항 유형 교정 (적용) */
    const fixOpenType = useMutation(
        async (data) => await api.post(data, "/map/open-type/fix", "API_BASE_URL_DATAMANAGEMENT"),
        {
            onMutate: () => loadingSpinner.show(),
            onSettled: () => loadingSpinner.hide(),
        }
    );

    /** SAV 등록/업데이트 검사 (1단계) */
    const validateSav = useMutation(
        async (formData) => await api.form(formData, "/data/sav/validate", {}, "API_BASE_URL_DATAMANAGEMENT"),
        // {
        //     onMutate: () => loadingSpinner.show(),
        //     onSettled: () => loadingSpinner.hide(),
        // }
    );

    /** SAV 칸 분석 및 묶음 추천 (선택) */
    const getSavColumns = useMutation(
        async (formData) => await api.form(formData, "/data/sav/columns", {}, "API_BASE_URL_DATAMANAGEMENT")
    );

    /** SAV 등록/업데이트 적용 (2단계) */
    const applySav = useMutation(
        async (data) => await api.post(data, "/data/sav/apply", "API_BASE_URL_DATAMANAGEMENT"),
        // {
        //     onMutate: () => loadingSpinner.show(),
        //     onSettled: () => loadingSpinner.hide(),
        // }
    );

    return {
        getMapVariables,
        getSavColumns,
        srtTransfer,
        createCheckMapVariables,
        createMapVariables,
        updateMapVariables,
        updateMapLabels,
        createMapLabels,
        exportData,
        exportEstimate,
        exportStates,
        exportSupplyTicket,
        exportSupplyToolStatus,
        resetExportSupplyTool,
        exportCustomFields,
        exportCustomEstimate,
        exportCustomCheck,
        exportCustomTicket,
        exportCustom,
        uploadSpss,
        updateDataFromSav,
        validateSav,
        applySav,
        generateRelabels,
        syncMap,
        updateMap,
        exportExcel,
        validateExcel,
        applyExcel,
        validateXml,
        applyXml,
        getExcelVersions,
        restoreExcelVersion,
        createExcelVersion,
        renameMapVersion,
        previewMapRestore,
        checkMapLabels,
        checkOpenType,
        fixOpenType,
        generateLogicChecks,
        runCheckLogic,
        fetchCheckLogicDetail,
        getCheckLogicFixForm,
        checkLogicOne,
        getCheckLogicSyntax,
        getVariableTitles,
    };
}

