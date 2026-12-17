import React, { useState, useEffect, useContext, useRef } from 'react';
import { useSelector } from 'react-redux';
import { Download, X, FileText, ChevronDown, ChevronUp, ChevronRight, Check, RotateCcw, Monitor, AlertCircle, SlidersHorizontal } from 'lucide-react';
import { MapManagementPageApi } from './MapManagementPageApi';
import { modalContext } from "@/components/common/Modal.jsx";
import moment from 'moment';
import * as signalR from "@microsoft/signalr";
import { AES256 } from "@/common/utils/AES256";
import {
    AiOpenToggleSection,
    DataCleaningToggleSection,
    ExportTextConfirmModal,
    parseExportContentDispositionFilename
} from './ExportTextConfirmModal';
import './MapManagementPage.css';

const OTHER_FORMAT_OPTIONS = [
    { id: 'crd', token: 'crd', label: '.crd' },
    { id: 'sps', token: 'sps', label: '.sps', desc: '정의 파일 · 건수 무관' },
    { id: 'sps_open', token: 'sps-open', label: '.sps + 오픈', badge: '2개', desc: '2개 · 오픈 파일만 적용' },
    { id: 'open_excel', token: 'open-excel', label: '오픈만 (Excel)' },
    { id: 'map_txt', token: 'map-txt', label: 'Map.txt', desc: '정의 파일 · 건수 무관' },
    { id: 'stp', token: 'stp', label: '.stp', badge: '2개', desc: '정의 파일 · 건수 무관' }
];

const DownloadModal = ({ isOpen, onClose, onCustomDownload, customFilterInfo = null, onClearCustomFilter }) => {
    const { exportData, exportSupplyTicket, exportSupplyToolStatus, resetExportSupplyTool, exportStates, exportEstimate } = MapManagementPageApi();
    const auth = useSelector((store) => store.auth);
    const modal = useContext(modalContext);

    const [isAccordionOpen, setIsAccordionOpen] = useState(false);
    const [selectedFormats, setSelectedFormats] = useState([]);

    // 컨택상황(응답 상태)
    const [isStateAccordionOpen, setIsStateAccordionOpen] = useState(false);
    const [contactStates, setContactStates] = useState([]);
    const [selectedStates, setSelectedStates] = useState([]);
    const [excludedCount, setExcludedCount] = useState(0);
    const [estimateInfo, setEstimateInfo] = useState({ totalCount: 0, useTool: false, loaded: false });
    const [downloading, setDownloading] = useState(false);
    const [downloadingSav, setDownloadingSav] = useState(false);
    const [stateErrorMsg, setStateErrorMsg] = useState(null);

    // PC 도구 구동 확인 로딩 & 10초 카운트다운 상태
    const [checkingTool, setCheckingTool] = useState(false);
    const [countdown, setCountdown] = useState(10);
    const countdownTimerRef = useRef(null);

    // [A] 「AI 오픈 적용」 토글 상태 (창을 열 때마다 켜짐, 커스텀 창과 별도)
    const [aiOpenEnabled, setAiOpenEnabled] = useState(true);
    const [aiOpenCount, setAiOpenCount] = useState(0);
    const [aiOpenNote, setAiOpenNote] = useState('');
    // [C] 「데이터 클리닝」 스위치 상태 (창을 열 때마다 기본 꺼짐, 다운로드 창 전용)
    const [dataCleaningEnabled, setDataCleaningEnabled] = useState(false);
    const [dataCleaningCount, setDataCleaningCount] = useState(0);
    const [dataCleaningNote, setDataCleaningNote] = useState('');
    const [statesLoaded, setStatesLoaded] = useState(false);

    // [B] 「출력할 때 확인 팝업」 상태 (CP949 미지원 글자 확인)
    const [textConfirmModal, setTextConfirmModal] = useState({
        isOpen: false,
        message: '',
        items: [],
        problems: [],
        errorContent: '',
        submittingChoice: null,
        progressText: '',
        baseRequest: null
    });

    // Export Progress Bar Modal State (matching screenshots UI)
    const [exportProgress, setExportProgress] = useState({
        isExporting: false,
        percent: 0,
        step: 1, // 1: 준비, 2: 파일 생성, 3: 압축 · 전송
        statusText: '',
        isCompleted: false,
        fileBlob: null,
        filename: ''
    });

    const exportAbortControllerRef = useRef(null);
    const exportSignalrConnRef = useRef(null);

    // 팝업이 닫히거나 상태가 변경될 때 선택 항목 및 토글 초기화
    useEffect(() => {
        if (!isOpen) {
            setSelectedFormats([]);
            setIsAccordionOpen(false);
            setIsStateAccordionOpen(false);
            setContactStates([]);
            setSelectedStates([]);
            setExcludedCount(0);
            setStateErrorMsg(null);
            setEstimateInfo({ totalCount: 0, useTool: false, loaded: false });
            setCheckingTool(false);
            setDownloading(false);
            setAiOpenEnabled(true);
            setAiOpenCount(0);
            setAiOpenNote('');
            setDataCleaningEnabled(false);
            setDataCleaningCount(0);
            setDataCleaningNote('');
            setStatesLoaded(false);
            setTextConfirmModal({
                isOpen: false,
                message: '',
                items: [],
                problems: [],
                errorContent: '',
                submittingChoice: null,
                progressText: '',
                baseRequest: null
            });
            if (countdownTimerRef.current) {
                clearInterval(countdownTimerRef.current);
                countdownTimerRef.current = null;
            }
            setExportProgress({
                isExporting: false,
                percent: 0,
                step: 1,
                statusText: '',
                isCompleted: false,
                fileBlob: null,
                filename: ''
            });
        } else {
            // 창을 열 때마다 「AI 오픈 적용」 켜짐으로 초기화
            setAiOpenEnabled(true);
            setAiOpenCount(0);
            setAiOpenNote('');
            setDataCleaningEnabled(false);
            setDataCleaningCount(0);
            setDataCleaningNote('');
            setStatesLoaded(false);
            setTextConfirmModal({
                isOpen: false,
                message: '',
                items: [],
                problems: [],
                errorContent: '',
                submittingChoice: null,
                progressText: '',
                baseRequest: null
            });

            // 열릴 때 컨택상황 API 호출 (/export/states 에서 aiOpenCount · aiOpenNote 함께 읽음)
            const pn = sessionStorage.getItem('merge_pn') || sessionStorage.getItem('projectnum') || '';
            const userId = auth?.user?.userId || sessionStorage.getItem('userId') || '';
            if (pn) {
                exportStates.mutateAsync({ pn, user: userId }).then(res => {
                    if (String(res?.success) === '777') {
                        const states = res.resultjson?.states || [];
                        setContactStates(states);
                        const defaults = res.resultjson?.defaultCodes || [4];
                        setSelectedStates(defaults);
                        setExcludedCount(res.resultjson?.excludedCount || 0);
                        setAiOpenCount(Number(res.resultjson?.aiOpenCount ?? 0));
                        setAiOpenNote(res.resultjson?.aiOpenNote ?? '');
                        setDataCleaningCount(Number(res.resultjson?.dataCleaningCount ?? 0));
                        setDataCleaningNote(res.resultjson?.dataCleaningNote ?? '');
                        setStatesLoaded(true);
                        setStateErrorMsg(null);
                    } else {
                        setContactStates([]);
                        setSelectedStates([]);
                        setExcludedCount(0);
                        setAiOpenCount(0);
                        setAiOpenNote('');
                        setDataCleaningCount(0);
                        setDataCleaningNote('');
                        setStatesLoaded(false);
                        setStateErrorMsg(res?.resultjson?.errorcontent || res?.message || '데이터를 찾을 수 없습니다.');
                    }
                }).catch((err) => {
                    console.error(err);
                    let body = err?.response?.data;
                    if (typeof body === 'string') {
                        try { body = JSON.parse(body); } catch { /* ignore */ }
                    }
                    setStatesLoaded(false);
                    if (body?.resultjson?.errorcontent || body?.errorcontent || body?.message) {
                        setStateErrorMsg(body.resultjson?.errorcontent || body.errorcontent || body.message);
                    }
                });
            }
        }
    }, [isOpen]);

    // 상태 변경 시마다 estimate 호출
    useEffect(() => {
        if (isOpen && selectedStates.length > 0) {
            const pn = sessionStorage.getItem('merge_pn') || sessionStorage.getItem('projectnum') || '';
            const userId = auth?.user?.userId || sessionStorage.getItem('userId') || '';
            const answerStateCode = selectedStates.join(',');

            exportEstimate.mutateAsync({ pn, user: userId, answerStateCode, gb: 'sav' }).then(res => {
                const data = res?.success === '777' ? res.resultjson : res;
                if (data && data.track) {
                    setEstimateInfo({
                        totalCount: data.answerCount || 0,
                        useTool: data.track === 'tool',
                        loaded: true
                    });
                }
            }).catch(console.error);
        } else if (selectedStates.length === 0) {
            setEstimateInfo({ totalCount: 0, useTool: false, loaded: true });
        }
    }, [isOpen, selectedStates]);

    const handleCloseModal = () => {
        setSelectedFormats([]);
        setIsAccordionOpen(false);
        setTextConfirmModal({
            isOpen: false,
            message: '',
            items: [],
            problems: [],
            errorContent: '',
            submittingChoice: null,
            progressText: '',
            baseRequest: null
        });
        setExportProgress({
            isExporting: false,
            percent: 0,
            step: 1,
            statusText: '',
            isCompleted: false,
            fileBlob: null,
            filename: ''
        });
        if (onClose) onClose();
    };

    const getStatesSummary = () => {
        if (selectedStates.length === 0) return '선택 없음';
        if (selectedStates.length === contactStates.length) return `모두 선택 ${contactStates.length}종`;
        if (selectedStates.length === 1) {
            const single = contactStates.find(s => s.code === selectedStates[0]);
            return single ? single.name : '';
        }
        const hasComplete = selectedStates.includes(4);
        if (hasComplete) {
            return `완료 외 ${selectedStates.length - 1}종`;
        }
        return `${selectedStates.length}종 선택`;
    };

    const getFileListForGb = (gbParam) => {
        if (!gbParam) return ['Export File'];
        const tokens = gbParam.split(',').map(s => s.trim()).filter(Boolean);
        const files = [];

        tokens.forEach(tok => {
            if (tok === 'sav') files.push('SAV 데이터');
            else if (tok === 'crd') files.push('CRD');
            else if (tok === 'sps') files.push('SPS');
            else if (tok === 'sps-open') {
                files.push('SPS');
                files.push('SPS (Text)');
            } else if (tok === 'open-excel') files.push('OPEN EXCEL');
            else if (tok === 'map-txt') files.push('MAP.TXT');
            else if (tok === 'stp') {
                files.push('STP');
                files.push('TABLE STP');
            } else files.push(tok.toUpperCase());
        });
        return files;
    };

    if (!isOpen) return null;

    const toggleFormat = (id) => {
        setSelectedFormats(prev =>
            prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
        );
    };
    const handleFormatToggle = toggleFormat;

    const handleReset = () => {
        setSelectedFormats([]);
    };

    const shouldSendAiOpenFalse = statesLoaded && Number(aiOpenCount) > 0 && !aiOpenEnabled;
    const shouldSendDataCleaningTrue = statesLoaded && Number(dataCleaningCount) > 0 && Boolean(dataCleaningEnabled);

    /**
     * PC 내보내기 도구 실행 (surveyonexport://run?...)
     * ① 1회용 티켓 발급 (POST /export/supply/ticket — 꺼짐이면 aiOpen: false, 데이터 클리닝 켜짐이면 dataCleaning: true)
     * ② 프로토콜 실행 직전 상태 리셋 (POST /export/supply/tool/reset)
     * ③ 프로토콜 URL 조립 및 실행 (surveyonexport://run?...)
     * ④ 10초 뒤 1회 구동 확인 (POST /export/supply/tool/status)
     */
    const launchExportTool = async (gbParam, pn, userId, answerStateCode = '4', aiOpenFalseOverride = null, dataCleaningTrueOverride = null) => {
        try {
            setDownloading(true);
            setCheckingTool(true);
            setCountdown(10);

            const sendAiOpenFalse = aiOpenFalseOverride !== null ? aiOpenFalseOverride : shouldSendAiOpenFalse;
            const sendDataCleaningTrue = dataCleaningTrueOverride !== null ? dataCleaningTrueOverride : shouldSendDataCleaningTrue;

            // ① 티켓 발급 (POST /export/supply/ticket)
            const ticketRes = await exportSupplyTicket.mutateAsync({
                pn,
                user: userId,
                ...(sendAiOpenFalse ? { aiOpen: false } : {}),
                ...(sendDataCleaningTrue ? { dataCleaning: true } : {})
            });

            if (String(ticketRes?.success) !== '777' || !ticketRes?.resultjson?.ticket) {
                setDownloading(false);
                setCheckingTool(false);
                const errMsg = ticketRes?.resultjson?.errorcontent || ticketRes?.resultjson?.Errorcontent || ticketRes?.message || "이미 진행 중인 작업이 있습니다. 완료된 후 다시 시작해 주세요.";
                modal.showAlert("알림", errMsg);
                return;
            }

            const ticket = ticketRes.resultjson.ticket;

            // ② 프로토콜 실행 직전에 reset 호출 (/export/supply/tool/reset)
            try {
                await resetExportSupplyTool.mutateAsync({ pn, user: userId });
            } catch (resetErr) {
                console.warn("resetExportSupplyTool warning:", resetErr);
            }

            // ③ URL 조립 (surveyonexport://run?central=..&ticket=..&pn=..&gb=..&state=..) - URL에 user/auth는 싣지 않음
            const host = window.API_CONFIG?.API_BASE_URL_DATAMANAGEMENT || window.API_CONFIG?.API_BASE_URL || window.location.origin;
            const p = new URLSearchParams();
            p.set('central', host);
            p.set('ticket', ticket);
            p.set('pn', pn);
            p.set('gb', gbParam);
            if (answerStateCode) {
                p.set('state', answerStateCode);
            }

            window.location.href = `surveyonexport://run?${p.toString()}`;

            // 10초 카운트다운 타이머 시작
            if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = setInterval(() => {
                setCountdown(prev => Math.max(0, prev - 1));
            }, 1000);

            const isToolRunning = (res) => {
                if (!res) return false;
                const rj = res.resultjson || {};
                const checkVal = (v) => v === true || v === 'true' || v === 1 || v === '1';
                if (checkVal(rj.started) || checkVal(rj.alive) || checkVal(rj.running) || checkVal(rj.isStarted)) return true;
                if (checkVal(res.started) || checkVal(res.alive) || checkVal(res.running) || checkVal(res.isStarted)) return true;
                const st = String(rj.status || res.status || '').toLowerCase();
                if (['started', 'running', 'working', 'progress', 'processing'].includes(st)) return true;
                return false;
            };

            // ③ 10초 뒤 1회 구동 확인 (POST /export/supply/tool/status)
            setTimeout(async () => {
                if (countdownTimerRef.current) {
                    clearInterval(countdownTimerRef.current);
                    countdownTimerRef.current = null;
                }
                setCheckingTool(false);
                setDownloading(false);

                try {
                    const statusRes = await exportSupplyToolStatus.mutateAsync({ pn, user: userId, ticket });
                    const isStarted = isToolRunning(statusRes);

                    if (isStarted) {
                        modal.showAlert("알림", "PC 내보내기 도구 창에서 작업이 진행됩니다.");
                        handleCloseModal();
                    } else {
                        const downloadUrl = statusRes?.resultjson?.downloadUrl || statusRes?.downloadUrl || `${host.replace(/\/+$/, '')}/export/supply/tool/download`;
                        modal.showConfirm(
                            "PC 내보내기 도구 설치 안내",
                            "PC 내보내기 도구가 감지되지 않았습니다.\n\n" +
                            "1. [도구 다운로드] 버튼을 눌러 SurveyonExportTool.exe를 내려받아 주세요.\n" +
                            "2. 내려받은 파일(SurveyonExportTool.exe)을 더블클릭 후 [예]를 눌러 설치를 완료해 주세요.\n" +
                            "3. 설치 완료 후 [다운로드] 버튼을 다시 눌러주시면 작업이 시작됩니다.\n\n" +
                            "(※ 이미 설치하셨다면 브라우저 확장 프로그램의 프로토콜 차단 여부를 확인해 주세요.)",
                            {
                                btns: [
                                    { title: "닫기", click: () => { } },
                                    {
                                        title: "도구 다운로드",
                                        click: () => {
                                            const link = document.createElement('a');
                                            link.href = downloadUrl;
                                            link.setAttribute('download', 'SurveyonExportTool.exe');
                                            document.body.appendChild(link);
                                            link.click();
                                            link.parentNode.removeChild(link);
                                        }
                                    }
                                ]
                            }
                        );
                    }
                } catch (e) {
                    console.error("exportSupplyToolStatus error:", e);
                }
            }, 10000);

        } catch (err) {
            setDownloading(false);
            setCheckingTool(false);
            if (countdownTimerRef.current) {
                clearInterval(countdownTimerRef.current);
                countdownTimerRef.current = null;
            }
            console.error("launchExportTool error:", err);
            modal.showAlert("알림", "PC 내보내기 실행 중 오류가 발생했습니다.");
        }
    };

    /**
     * 내보내기 요청 실행 공통 함수 (1차 choice: "ask" 및 확인 팝업 2차 choice: "approve" | "original" 공용)
     * ① 파일 응답(JSON 아님): filename* 우선 파싱 후 즉시 다운로드
     * ② JSON + success === "777" + resultjson.confirm === true: 확인 팝업 표시 (재확인 시 팝업 갱신)
     * ③ JSON + resultjson.track === "tool": PC 내보내기 도구 호출
     * ④ 기타 JSON 실패(900 등): 확인 팝업 안에서는 팝업 내 빨간 문구로, 그 외는 오류 알림으로 표시
     */
    const sendExportRequest = async (baseBody, textConfirmPayload, isFromConfirmPopup = false) => {
        const { pn, gb: gbParam, user: userId, answerStateCode } = baseBody;

        setDownloading(true);

        // SignalR task-progress 연결 (서버 진행률 수신용)
        let connectionId = null;
        let signalrConn = null;
        try {
            const host = window.API_CONFIG?.API_BASE_URL_DATAMANAGEMENT || window.API_CONFIG?.API_BASE_URL || window.location.origin;
            let hubUrl = host.replace(/\/+$/, '') + "/hubs/task-progress";
            if (!hubUrl.startsWith('http')) {
                hubUrl = window.location.origin + hubUrl;
            }

            signalrConn = new signalR.HubConnectionBuilder()
                .withUrl(hubUrl)
                .withAutomaticReconnect()
                .configureLogging(signalR.LogLevel.None)
                .build();

            signalrConn.on("ReceiveProgress", (data) => {
                if (data) {
                    const msg = typeof data === 'string' ? data : (data.message || data.statusText || '');
                    const pct = typeof data === 'object' && data.percent !== undefined ? data.percent : null;

                    if (isFromConfirmPopup) {
                        setTextConfirmModal(prev => ({
                            ...prev,
                            progressText: msg ? (pct !== null ? `${msg} (${pct}%)` : msg) : prev.progressText
                        }));
                    } else {
                        setExportProgress(prev => ({
                            ...prev,
                            isExporting: true,
                            statusText: msg || prev.statusText,
                            percent: pct !== null ? pct : prev.percent,
                            step: (pct !== null && pct > 50) ? 2 : prev.step
                        }));
                    }
                }
            });

            await signalrConn.start();
            connectionId = signalrConn.connectionId;
            exportSignalrConnRef.current = signalrConn;
        } catch (e) {
            console.warn("SignalR task-progress 연결 실패 (진행률 수신 생략):", e);
        }

        const abortController = new AbortController();
        exportAbortControllerRef.current = abortController;

        if (!isFromConfirmPopup) {
            // 진행 상태 프로그래스바 모달 표시
            setExportProgress({
                isExporting: true,
                percent: 10,
                step: 1,
                statusText: '서버에서 내보내기 처리 중입니다...',
                isCompleted: false,
                fileBlob: null,
                filename: ''
            });
        }

        try {
            const host = window.API_CONFIG?.API_BASE_URL_DATAMANAGEMENT || window.API_CONFIG?.API_BASE_URL || window.location.origin;
            const url = `${host.replace(/\/+$/, '')}/export`;

            const authHeaders = {};
            const matchToken = document.cookie.match(/(?:^|; )TOKEN=([^;]*)/);
            const token = auth?.token || (matchToken ? decodeURIComponent(matchToken[1]) : null);
            if (token) {
                authHeaders['Authorization'] = `Bearer ${token}`;
            }
            if (userId) {
                authHeaders['X-User-Id'] = userId;
                try {
                    authHeaders['hrc'] = AES256.Crypto.encryptAES256(String(userId));
                } catch (e) {
                    console.warn("AES256 encrypt user error:", e);
                }
            }
            const matchAuthToken = document.cookie.match(/(?:^|; )X-Auth-Token=([^;]*)/);
            if (matchAuthToken) {
                authHeaders['X-Auth-Token'] = decodeURIComponent(matchAuthToken[1]);
            }

            const bodyData = {
                ...baseBody,
                connectionId: connectionId || null,
                textConfirm: textConfirmPayload
            };

            const r = await fetch(url, {
                method: 'POST',
                headers: {
                    ...authHeaders,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(bodyData),
                signal: abortController.signal
            });

            const contentType = (r.headers.get('content-type') || '').toLowerCase();
            if (!r.ok && !contentType.includes('json')) {
                throw new Error(`HTTP ${r.status}`);
            }

            // ① 파일 응답 (JSON이 아닌 경우): 서버가 직접 생성한 파일 -> 즉시 내려받기
            if (!contentType.includes('json')) {
                if (!isFromConfirmPopup) {
                    setExportProgress(prev => ({
                        ...prev,
                        step: 2,
                        percent: 85,
                        statusText: '파일 생성이 완료되어 내려받는 중입니다...'
                    }));
                }

                const blob = await r.blob();
                const cd = r.headers.get('content-disposition') || '';
                const downloadFilename = parseExportContentDispositionFilename(cd, `${pn}_export`);

                // 브라우저 파일 내려받기
                const downloadUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = downloadUrl;
                a.download = downloadFilename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(downloadUrl);

                setExportProgress({
                    isExporting: false,
                    percent: 100,
                    step: 3,
                    statusText: '다운로드가 완료되었습니다.',
                    isCompleted: false,
                    fileBlob: null,
                    filename: ''
                });

                setDownloading(false);
                if (signalrConn) {
                    try { signalrConn.stop(); } catch (e) { }
                }
                modal.showAlert("알림", "다운로드가 완료되었습니다.");
                handleCloseModal();
                return;
            }

            // ② JSON 응답인 경우
            const j = await r.json();

            setExportProgress({
                isExporting: false,
                percent: 0,
                step: 1,
                statusText: '',
                isCompleted: false,
                fileBlob: null,
                filename: ''
            });
            setDownloading(false);
            if (signalrConn) {
                try { signalrConn.stop(); } catch (e) { }
            }

            // 🟡 [확인 팝업] CP949 미지원 글자 확인 목록 (777 & confirm === true)
            if (String(j?.success) === '777' && j?.resultjson?.confirm === true) {
                setTextConfirmModal({
                    isOpen: true,
                    message: j?.message || '',
                    items: Array.isArray(j?.resultjson?.items) ? j.resultjson.items : [],
                    problems: Array.isArray(j?.resultjson?.problems) ? j.resultjson.problems : [],
                    errorContent: '',
                    submittingChoice: null,
                    progressText: '',
                    baseRequest: baseBody
                });
                return;
            }

            // 🟢 [PC 도구 트랙] track === 'tool' 검사 (서버 거부 → 즉시 PC 도구 트랙 실행)
            if (j?.resultjson?.track === 'tool') {
                setTextConfirmModal(prev => ({ ...prev, isOpen: false, submittingChoice: null, progressText: '' }));
                await launchExportTool(
                    gbParam,
                    pn,
                    userId,
                    answerStateCode,
                    baseBody.aiOpen === false,
                    baseBody.dataCleaning === true
                );
                return;
            }

            // 🔴 [오류] (900 등)
            const errorMsg = j?.resultjson?.errorcontent || j?.message || "내보내기 중 오류가 발생했습니다.";
            if (isFromConfirmPopup) {
                setTextConfirmModal(prev => ({
                    ...prev,
                    errorContent: errorMsg,
                    submittingChoice: null,
                    progressText: ''
                }));
                return;
            }
            modal.showAlert("오류", errorMsg);

        } catch (err) {
            setExportProgress({
                isExporting: false,
                percent: 0,
                step: 1,
                statusText: '',
                isCompleted: false,
                fileBlob: null,
                filename: ''
            });
            setDownloading(false);
            if (signalrConn) {
                try { signalrConn.stop(); } catch (e) { }
            }

            if (err?.name === 'AbortError' || err?.name === 'CanceledError') {
                console.log("Export request aborted by user.");
                if (isFromConfirmPopup) {
                    setTextConfirmModal(prev => ({ ...prev, submittingChoice: null, progressText: '' }));
                }
                return;
            }

            console.error("executeExport error:", err);
            if (isFromConfirmPopup) {
                setTextConfirmModal(prev => ({
                    ...prev,
                    errorContent: "서버 내보내기 요청 중 오류가 발생했습니다.",
                    submittingChoice: null,
                    progressText: ''
                }));
                return;
            }
            modal.showAlert("오류", "서버 내보내기 요청 중 오류가 발생했습니다.");
        }
    };

    const executeExport = async (gbParam, answerStateCode = '4') => {
        if (!gbParam) return;

        const pn = sessionStorage.getItem('merge_pn') || sessionStorage.getItem('projectnum') || '';
        const userId = auth?.user?.userId || sessionStorage.getItem('userId') || '';

        if (!pn || !userId) {
            modal.showAlert("알림", "프로젝트 정보 또는 사용자 정보가 올바르지 않습니다.");
            return;
        }

        const baseBody = {
            pn,
            gb: gbParam,
            user: userId,
            answerStateCode: answerStateCode || '4',
            ...(shouldSendAiOpenFalse ? { aiOpen: false } : {}),
            ...(shouldSendDataCleaningTrue ? { dataCleaning: true } : {})
        };

        await sendExportRequest(baseBody, { choice: 'ask' }, false);
    };

    const handleConfirmModalApprove = async (approvedItems) => {
        if (!textConfirmModal.baseRequest || textConfirmModal.submittingChoice) return;
        setTextConfirmModal(prev => ({
            ...prev,
            errorContent: '',
            submittingChoice: 'approve',
            progressText: '파일 생성 중…'
        }));
        await sendExportRequest(
            textConfirmModal.baseRequest,
            { choice: 'approve', items: approvedItems },
            true
        );
    };

    const handleConfirmModalOriginal = async () => {
        if (!textConfirmModal.baseRequest || textConfirmModal.submittingChoice) return;
        setTextConfirmModal(prev => ({
            ...prev,
            errorContent: '',
            submittingChoice: 'original',
            progressText: '파일 생성 중…'
        }));
        await sendExportRequest(
            textConfirmModal.baseRequest,
            { choice: 'original' },
            true
        );
    };

    const handleCloseTextConfirmModal = () => {
        if (textConfirmModal.submittingChoice) return;
        setTextConfirmModal({
            isOpen: false,
            message: '',
            items: [],
            problems: [],
            errorContent: '',
            submittingChoice: null,
            progressText: '',
            baseRequest: null
        });
    };

    const handleDownloadCompleteFile = () => {
        if (!exportProgress.fileBlob || !exportProgress.filename) return;

        const url = URL.createObjectURL(exportProgress.fileBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = exportProgress.filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);

        setExportProgress({
            isExporting: false,
            percent: 0,
            step: 1,
            statusText: '',
            isCompleted: false,
            fileBlob: null,
            filename: ''
        });
        modal.showAlert("알림", "다운로드가 완료되었습니다.");
        handleCloseModal();
    };

    /** SPSS (.sav) 단독 다운로드 */
    const handleDownloadSav = async () => {
        if (downloadingSav || downloading || selectedStates.length === 0) return;
        setDownloadingSav(true);
        try {
            await executeExport('sav', selectedStates.join(','));
        } finally {
            setDownloadingSav(false);
        }
    };

    /** 커스텀 다운로드 설정 팝업 열기 */
    const handleOpenCustomSettings = () => {
        if (onCustomDownload) {
            onCustomDownload();
        } else {
            modal.showAlert("알림", "커스텀 다운로드 기능 준비 중입니다.");
        }
    };

    /** 선택된 다른 형식들 다중 다운로드 (콤마 조인 토큰 전송: 예 "crd,sps") */
    const handleBulkDownload = async () => {
        if (selectedFormats.length === 0 || downloading || downloadingSav || selectedStates.length === 0) return;

        setDownloading(true);
        try {
            // 선택된 ID들을 API 명세 토큰으로 변환 (crd, sps, sps-open, open-excel, map-txt, stp)
            const tokens = selectedFormats
                .map(id => OTHER_FORMAT_OPTIONS.find(opt => opt.id === id)?.token)
                .filter(Boolean);

            const gbParam = tokens.join(',');
            await executeExport(gbParam, selectedStates.join(','));
        } finally {
            setDownloading(false);
        }
    };

    const getGeneratedFileCount = () => {
        let count = 0;
        selectedFormats.forEach(id => {
            if (id === 'sps_open' || id === 'stp') count += 2;
            else count += 1;
        });
        return count;
    };

    const renderSummaryBox = () => {
        if (selectedFormats.length === 0) return null;

        const currentPn = sessionStorage.getItem('merge_pn') || sessionStorage.getItem('projectnum') || '{pn}';

        let generatedFiles = [];
        selectedFormats.forEach(id => {
            if (id === 'crd') generatedFiles.push(`${currentPn}.crd`);
            else if (id === 'sps') generatedFiles.push(`${currentPn}.sps`);
            else if (id === 'sps_open') {
                generatedFiles.push(`${currentPn}_Open.sps`);
                generatedFiles.push(`${currentPn}_openText.sps`);
            }
            else if (id === 'open_excel') generatedFiles.push(`${currentPn}_{일시}.XLSX`);
            else if (id === 'map_txt') generatedFiles.push(`${currentPn}Map.txt`);
            else if (id === 'stp') {
                generatedFiles.push(`${currentPn}.stp`);
                generatedFiles.push(`table_${currentPn}.stp`);
            }
        });

        const totalCount = generatedFiles.length;

        if (totalCount === 1) {
            return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ fontSize: '12px', color: '#475569' }}>단일 파일로 내려옵니다.</div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: '#0f172a' }}>{generatedFiles[0]}</div>
                </div>
            );
        }

        return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontSize: '12px', color: '#475569' }}>
                    선택된 {totalCount}개 산출물 파일이 PC 내보내기 도구를 통해 다운로드 폴더로 추출됩니다.
                </div>
                <div style={{ fontSize: '12px', fontWeight: 600, color: '#16a34a', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{ fontSize: '11px' }}>└</span>
                    <span>{generatedFiles.join('  ·  ')}</span>
                </div>
            </div>
        );
    };

    const handleCloseExportProgress = () => {
        // 진행 중일 때 X 버튼을 누르면 HTTP 요청 취소 (ctrl.abort()) 및 SignalR 해제
        if (!exportProgress.isCompleted) {
            if (exportAbortControllerRef.current) {
                try {
                    exportAbortControllerRef.current.abort();
                } catch (e) { }
                exportAbortControllerRef.current = null;
            }
            if (exportSignalrConnRef.current) {
                try {
                    exportSignalrConnRef.current.stop();
                } catch (e) { }
                exportSignalrConnRef.current = null;
            }
        }

        setExportProgress({
            isExporting: false,
            percent: 0,
            step: 1,
            statusText: '',
            isCompleted: false,
            fileBlob: null,
            filename: ''
        });
    };

    const renderExportProgressModal = () => {
        if (!exportProgress.isExporting) return null;

        const { percent, step, statusText, isCompleted } = exportProgress;

        return (
            <div className="variable-modal-overlay" style={{ zIndex: 1300, backgroundColor: 'rgba(0, 0, 0, 0.5)' }}>
                <div style={{
                    width: '440px',
                    backgroundColor: '#ffffff',
                    borderRadius: '24px',
                    padding: '36px 32px',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    textAlign: 'center',
                    position: 'relative'
                }}>
                    {/* Close Button */}
                    <button
                        type="button"
                        onClick={handleCloseExportProgress}
                        style={{
                            position: 'absolute',
                            top: '20px',
                            right: '20px',
                            width: '32px',
                            height: '32px',
                            border: 'none',
                            background: 'transparent',
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#94a3b8',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease'
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#f1f5f9';
                            e.currentTarget.style.color = '#334155';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent';
                            e.currentTarget.style.color = '#94a3b8';
                        }}
                        title="닫기"
                    >
                        <X size={20} />
                    </button>
                    {/* Header Title & Subtitle */}
                    <h2 style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                        통계 데이터 추출 (Export)
                    </h2>
                    <p style={{ fontSize: '13px', color: '#64748b', marginTop: '10px', marginBottom: 0, lineHeight: 1.5, whiteSpace: 'pre-line' }}>
                        선택한 산출물을 하나씩 만들어 내려줍니다.{"\n"}여러 개를 고르면 ZIP 으로 묶입니다.
                    </p>

                    {/* Step Tracker (3 Horizontal Steps) */}
                    <div style={{ width: '100%', position: 'relative', marginTop: '32px', marginBottom: '36px' }}>
                        {/* Connecting Line Track */}
                        <div style={{
                            position: 'absolute',
                            top: '26px',
                            left: '50px',
                            right: '50px',
                            height: '2px',
                            backgroundColor: '#e2e8f0',
                            zIndex: 1
                        }}>
                            <div style={{
                                height: '100%',
                                width: isCompleted ? '100%' : (step >= 3 ? '85%' : (step >= 2 ? '50%' : '0%')),
                                backgroundColor: isCompleted ? '#10b981' : '#8b5cf6',
                                transition: 'width 0.3s ease'
                            }} />
                        </div>

                        {/* Step Nodes */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', position: 'relative', zIndex: 2, padding: '0 10px' }}>
                            {/* Step 1: 준비 */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                                <div style={{
                                    width: '52px',
                                    height: '52px',
                                    borderRadius: '50%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: (step > 1 || isCompleted) ? '#10b981' : '#ffffff',
                                    border: (step > 1 || isCompleted) ? 'none' : '2px solid #8b5cf6',
                                    boxShadow: (step > 1 || isCompleted) ? '0 4px 12px rgba(16, 185, 129, 0.25)' : (step === 1 ? '0 0 0 6px rgba(139, 92, 246, 0.15)' : 'none'),
                                    transition: 'all 0.3s ease'
                                }}>
                                    {(step > 1 || isCompleted) ? (
                                        <Check size={24} color="#ffffff" strokeWidth={3} />
                                    ) : (
                                        <Monitor size={22} color="#8b5cf6" />
                                    )}
                                </div>
                                <span style={{
                                    fontSize: '13px',
                                    fontWeight: (step >= 1 || isCompleted) ? 700 : 500,
                                    color: (step > 1 || isCompleted) ? '#10b981' : (step === 1 ? '#8b5cf6' : '#94a3b8')
                                }}>
                                    준비
                                </span>
                            </div>

                            {/* Step 2: 파일 생성 */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                                <div style={{
                                    width: '52px',
                                    height: '52px',
                                    borderRadius: '50%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: (step > 2 || isCompleted) ? '#10b981' : (step === 2 ? '#ffffff' : '#f8fafc'),
                                    border: (step > 2 || isCompleted) ? 'none' : (step === 2 ? '2px solid #8b5cf6' : '1.5px solid #e2e8f0'),
                                    boxShadow: (step > 2 || isCompleted) ? '0 4px 12px rgba(16, 185, 129, 0.25)' : (step === 2 ? '0 0 0 6px rgba(139, 92, 246, 0.15)' : 'none'),
                                    transition: 'all 0.3s ease'
                                }}>
                                    {(step > 2 || isCompleted) ? (
                                        <Check size={24} color="#ffffff" strokeWidth={3} />
                                    ) : (
                                        <FileText size={22} color={step === 2 ? '#8b5cf6' : '#94a3b8'} />
                                    )}
                                </div>
                                <span style={{
                                    fontSize: '13px',
                                    fontWeight: (step >= 2 || isCompleted) ? 700 : 500,
                                    color: (step > 2 || isCompleted) ? '#10b981' : (step === 2 ? '#8b5cf6' : '#94a3b8')
                                }}>
                                    파일 생성
                                </span>
                            </div>

                            {/* Step 3: 압축 · 전송 */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                                <div style={{
                                    width: '52px',
                                    height: '52px',
                                    borderRadius: '50%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: isCompleted ? '#10b981' : (step === 3 ? '#ffffff' : '#f8fafc'),
                                    border: isCompleted ? 'none' : (step === 3 ? '2px solid #8b5cf6' : '1.5px solid #e2e8f0'),
                                    boxShadow: isCompleted ? '0 4px 12px rgba(16, 185, 129, 0.25)' : (step === 3 ? '0 0 0 6px rgba(139, 92, 246, 0.15)' : 'none'),
                                    transition: 'all 0.3s ease'
                                }}>
                                    {isCompleted ? (
                                        <Check size={24} color="#ffffff" strokeWidth={3} />
                                    ) : (
                                        <Download size={22} color={step === 3 ? '#8b5cf6' : '#94a3b8'} />
                                    )}
                                </div>
                                <span style={{
                                    fontSize: '13px',
                                    fontWeight: isCompleted ? 700 : (step === 3 ? 700 : 500),
                                    color: isCompleted ? '#10b981' : (step === 3 ? '#8b5cf6' : '#94a3b8')
                                }}>
                                    압축 · 전송
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Progress Bar Section */}
                    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '14px', fontWeight: 700, color: isCompleted ? '#334155' : '#64748b' }}>
                                {statusText}
                            </span>
                            <span style={{ fontSize: '18px', fontWeight: 800, color: '#7c3aed' }}>
                                {percent}%
                            </span>
                        </div>

                        <div style={{
                            width: '100%',
                            height: '10px',
                            backgroundColor: '#f1f5f9',
                            borderRadius: '9999px',
                            overflow: 'hidden'
                        }}>
                            <div style={{
                                height: '100%',
                                width: `${percent}%`,
                                background: 'linear-gradient(90deg, #8b5cf6 0%, #6d28d9 100%)',
                                borderRadius: '9999px',
                                transition: 'width 0.25s ease-out'
                            }} />
                        </div>
                    </div>

                    {/* Action Button on Completion */}
                    {isCompleted && (
                        <button
                            type="button"
                            onClick={handleDownloadCompleteFile}
                            style={{
                                width: '100%',
                                height: '48px',
                                backgroundColor: '#10b981',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '12px',
                                fontSize: '15px',
                                fontWeight: 700,
                                marginTop: '24px',
                                cursor: 'pointer',
                                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)',
                                transition: 'all 0.2s ease'
                            }}
                            onMouseEnter={(e) => {
                                e.currentTarget.style.backgroundColor = '#059669';
                                e.currentTarget.style.transform = 'translateY(-1px)';
                            }}
                            onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = '#10b981';
                                e.currentTarget.style.transform = 'none';
                            }}
                        >
                            추출된 파일 다운로드
                        </button>
                    )}
                </div>
            </div>
        );
    };

    if (exportProgress.isExporting) {
        return renderExportProgressModal();
    }

    return (
        <div className="variable-modal-overlay">
            <div className="variable-modal-content download-modal-content" style={{ width: '640px', position: 'relative', overflow: 'hidden' }}>
                {/* PC 도구 구동 상태 확인 글래스모피즘 전체 로딩 오버레이 */}
                {checkingTool && (
                    <div style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(255, 255, 255, 0.96)',
                        zIndex: 100,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '24px',
                        borderRadius: '14px'
                    }}>
                        {/* Monitor Icon with Status Pulsing Light */}
                        <div style={{
                            width: '60px',
                            height: '60px',
                            borderRadius: '16px',
                            backgroundColor: '#f0fdf4',
                            border: '1.5px solid #bbf7d0',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginBottom: '16px',
                            color: '#16a34a',
                            position: 'relative',
                            boxShadow: '0 4px 12px rgba(22, 163, 74, 0.12)'
                        }}>
                            <Monitor size={30} />
                            <span style={{
                                position: 'absolute',
                                top: '-2px',
                                right: '-2px',
                                width: '12px',
                                height: '12px',
                                borderRadius: '50%',
                                backgroundColor: '#22c55e',
                                border: '2px solid #ffffff',
                                boxShadow: '0 0 8px rgba(34, 197, 94, 0.8)'
                            }} />
                        </div>

                        <div style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '6px', letterSpacing: '-0.3px' }}>
                            PC 내보내기 도구 연결 확인 중
                        </div>

                        <div style={{ fontSize: '13px', color: '#64748b', marginBottom: '22px', textAlign: 'center', lineHeight: '1.5' }}>
                            프로그램 구동 상태를 확인하고 있습니다.<br />
                            잠시만 기다려 주세요.
                        </div>

                        {/* Animated Smooth Progress Bar */}
                        <div style={{ width: '260px', backgroundColor: '#e2e8f0', height: '8px', borderRadius: '4px', overflow: 'hidden', marginBottom: '10px' }}>
                            <div style={{
                                width: `${Math.min(100, Math.max(5, ((10 - countdown) / 10) * 100))}%`,
                                height: '100%',
                                backgroundColor: '#16a34a',
                                borderRadius: '4px',
                                transition: 'width 1s linear'
                            }} />
                        </div>

                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#16a34a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{
                                width: '8px',
                                height: '8px',
                                borderRadius: '50%',
                                backgroundColor: '#22c55e',
                                display: 'inline-block'
                            }} />
                            <span>확인 대기 남은 시간: <strong>{countdown}초</strong></span>
                        </div>
                    </div>
                )}

                {/* 1. Standard Header */}
                <div className="variable-modal-header" style={{ padding: '24px 32px 16px 32px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                            <div style={{
                                width: '4px',
                                height: '18px',
                                backgroundColor: '#16a34a',
                                borderRadius: '4px',
                                marginRight: '8px'
                            }}></div>
                            <h3 className="variable-modal-title">다운로드</h3>
                        </div>
                        <p className="download-modal-desc" style={{ fontSize: '13px', color: '#64748b', margin: 0, paddingLeft: '12px' }}>
                            다운로드할 대상 조건과 파일 형식을 선택하세요.
                        </p>
                    </div>
                    <button onClick={handleCloseModal} className="variable-modal-close" style={{ alignSelf: 'flex-start' }}><X size={20} /></button>
                </div>

                {/* 2. Body */}
                <div className="variable-modal-body" style={{ padding: '20px 32px 18px 32px' }}>

                    {/* 컨택상황 (응답 상태) */}
                    {contactStates.length > 0 && (
                        <div style={{ marginBottom: '12px' }}>
                            <div
                                onClick={() => setIsStateAccordionOpen(!isStateAccordionOpen)}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '10px 16px',
                                    backgroundColor: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: isStateAccordionOpen ? '10px 10px 0 0' : '10px',
                                    cursor: 'pointer',
                                    userSelect: 'none',
                                    transition: 'border-color 0.15s ease, background-color 0.15s ease'
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    {isStateAccordionOpen ? <ChevronUp size={15} color="#475569" /> : <ChevronDown size={15} color="#475569" />}
                                    <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#1e293b' }}>
                                        컨택상황
                                    </span>
                                    <span style={{ fontSize: '12.5px', color: '#64748b', marginLeft: '2px' }}>
                                        {getStatesSummary()}
                                    </span>
                                </div>
                            </div>

                            {isStateAccordionOpen && (
                                <div style={{
                                    border: '1px solid #e2e8f0',
                                    borderTop: 'none',
                                    borderRadius: '0 0 10px 10px',
                                    padding: '16px',
                                    backgroundColor: '#ffffff'
                                }}>
                                    <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedStates([4])}
                                            style={{ padding: '4px 10px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px', background: '#fff', cursor: 'pointer' }}
                                        >
                                            완료만
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedStates(contactStates.map(s => s.code))}
                                            style={{ padding: '4px 10px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '4px', background: '#fff', cursor: 'pointer' }}
                                        >
                                            모두 선택
                                        </button>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                        {contactStates.map(state => {
                                            const isChecked = selectedStates.includes(state.code);
                                            return (
                                                <div
                                                    key={state.code}
                                                    onClick={() => {
                                                        if (isChecked) setSelectedStates(prev => prev.filter(c => c !== state.code));
                                                        else setSelectedStates(prev => [...prev, state.code]);
                                                    }}
                                                    title={`코드 ${state.code}`}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        padding: '8px 12px',
                                                        borderRadius: '6px',
                                                        border: `1.5px solid ${isChecked ? '#16a34a' : '#e2e8f0'}`,
                                                        backgroundColor: isChecked ? '#f0fdf4' : '#ffffff',
                                                        cursor: 'pointer',
                                                        userSelect: 'none'
                                                    }}
                                                >
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <div style={{
                                                            width: '14px',
                                                            height: '14px',
                                                            borderRadius: '3px',
                                                            border: `1.5px solid ${isChecked ? '#16a34a' : '#cbd5e1'}`,
                                                            backgroundColor: isChecked ? '#16a34a' : '#ffffff',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center'
                                                        }}>
                                                            {isChecked && <Check size={10} color="#ffffff" strokeWidth={3} />}
                                                        </div>
                                                        <span style={{ fontSize: '12px', fontWeight: 600, color: isChecked ? '#15803d' : '#1e293b' }}>
                                                            {state.name || `코드 ${state.code}`}
                                                        </span>
                                                    </div>
                                                    <span style={{ fontSize: '12px', color: '#64748b' }}>
                                                        {state.count.toLocaleString()}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    {excludedCount > 0 && (
                                        <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '12px', textAlign: 'right' }}>
                                            * 데이터 출력 기준에 해당하지 않는 컨택상황 {excludedCount.toLocaleString()}건은 제외되었습니다.
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* 에러 메시지 텍스트 표출 */}
                    {stateErrorMsg && (
                        <div style={{
                            color: '#b91c1c',
                            backgroundColor: '#fef2f2',
                            border: '1px solid #fecaca',
                            borderRadius: '8px',
                            padding: '12px 16px',
                            fontSize: '13.5px',
                            fontWeight: 600,
                            marginBottom: '12px',
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '8px'
                        }}>
                            <AlertCircle size={18} color="#ef4444" style={{ flexShrink: 0, marginTop: '1px' }} />
                            <span style={{ wordBreak: 'keep-all', lineHeight: '1.5' }}>
                                {stateErrorMsg}
                            </span>
                        </div>
                    )}

                    {/* 3. Primary Top Highlight Card: SPSS 데이터 (.sav) */}
                    <div
                        className="dm-tactile-card"
                        onClick={handleDownloadSav}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            backgroundColor: (stateErrorMsg || selectedStates.length === 0) ? '#f8fafc' : '#f0faf5',
                            border: `1.5px solid ${(stateErrorMsg || selectedStates.length === 0) ? '#cbd5e1' : '#16a34a'}`,
                            borderRadius: '12px',
                            padding: '14px 16px',
                            cursor: (downloadingSav || downloading) ? 'wait' : (selectedStates.length === 0) ? 'default' : 'pointer',
                            marginBottom: '12px',
                            boxShadow: (stateErrorMsg || selectedStates.length === 0) ? 'none' : '0 2px 8px rgba(22, 163, 74, 0.08)'
                        }}
                        onMouseEnter={(e) => { if (!stateErrorMsg && selectedStates.length > 0) e.currentTarget.style.backgroundColor = '#e6f7ed'; }}
                        onMouseLeave={(e) => { if (!stateErrorMsg && selectedStates.length > 0) e.currentTarget.style.backgroundColor = '#f0faf5'; }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div style={{
                                width: '38px',
                                height: '38px',
                                borderRadius: '10px',
                                backgroundColor: '#ffffff',
                                border: `1px solid ${(stateErrorMsg || selectedStates.length === 0) ? '#e2e8f0' : '#bbf7d0'}`,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: (stateErrorMsg || selectedStates.length === 0) ? '#94a3b8' : '#16a34a'
                            }}>
                                <FileText size={20} />
                            </div>
                            <div>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: (stateErrorMsg || selectedStates.length === 0) ? '#64748b' : '#0f172a' }}>
                                    SPSS 데이터 (.sav)
                                </div>
                                <div style={{ fontSize: '12px', color: (stateErrorMsg || selectedStates.length === 0) ? '#94a3b8' : '#64748b', marginTop: '2px' }}>
                                    통계 분석용 표준 파일
                                </div>
                                {estimateInfo.loaded && selectedStates.length > 0 && (
                                    <div style={{ fontSize: '12px', fontWeight: 600, color: '#334155', marginTop: '4px' }}>
                                        {getStatesSummary()} · {estimateInfo.totalCount.toLocaleString()}건
                                    </div>
                                )}
                            </div>
                        </div>
                        <button
                            type="button"
                            className="dm-tactile-btn"
                            disabled={downloadingSav || downloading || selectedStates.length === 0}
                            onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadSav();
                            }}
                            style={{
                                padding: '7px 14px',
                                borderRadius: '8px',
                                backgroundColor: (downloadingSav || downloading || selectedStates.length === 0) ? '#cbd5e1' : '#16a34a',
                                border: 'none',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px',
                                color: '#ffffff',
                                fontSize: '12px',
                                fontWeight: 700,
                                boxShadow: (downloadingSav || downloading || selectedStates.length === 0) ? 'none' : '0 2px 6px rgba(22, 163, 74, 0.25)',
                                cursor: (downloadingSav || downloading) ? 'wait' : (selectedStates.length === 0) ? 'default' : 'pointer'
                            }}
                        >
                            <Download size={13} />
                            <span>{downloadingSav ? '다운로드 중...' : (estimateInfo.useTool ? '내 PC에서 받기' : '바로 받기')}</span>
                        </button>
                    </div>


                    {/* 4. Accordion Toggle Header: 다른 형식으로 받기 (컨택상황과 통일된 톤 & 좌우 기준선) */}
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: '12px',
                            padding: '10px 16px',
                            backgroundColor: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: '10px',
                            userSelect: 'none',
                            transition: 'border-color 0.15s ease, background-color 0.15s ease'
                        }}
                    >
                        <div
                            onClick={() => {
                                if (!stateErrorMsg) setIsAccordionOpen(!isAccordionOpen);
                            }}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                fontSize: '13.5px',
                                fontWeight: 700,
                                color: stateErrorMsg ? '#94a3b8' : '#475569',
                                cursor: stateErrorMsg ? 'default' : 'pointer',
                                flex: 1
                            }}
                        >
                            {isAccordionOpen ? <ChevronUp size={15} color={stateErrorMsg ? '#cbd5e1' : '#475569'} /> : <ChevronDown size={15} color={stateErrorMsg ? '#cbd5e1' : '#475569'} />}
                            <span style={{ fontSize: '13.5px', fontWeight: 700, color: stateErrorMsg ? '#cbd5e1' : '#1e293b' }}>
                                다른 형식으로 받기
                            </span>
                            <span style={{ fontSize: '12.5px', fontWeight: 400, color: stateErrorMsg ? '#cbd5e1' : '#64748b', marginLeft: '2px' }}>
                                .crd · .sps · 오픈 등, 다중선택 가능
                            </span>
                            {selectedFormats.length > 0 && (
                                <span style={{
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    color: '#ffffff',
                                    backgroundColor: '#16a34a',
                                    borderRadius: '10px',
                                    padding: '1px 7px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    {getGeneratedFileCount()}
                                </span>
                            )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {isAccordionOpen && selectedFormats.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleReset}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        fontSize: '12px',
                                        color: '#64748b',
                                        background: '#fff',
                                        border: '1px solid #cbd5e1',
                                        borderRadius: '6px',
                                        padding: '3px 8px',
                                        cursor: 'pointer'
                                    }}
                                >
                                    <RotateCcw size={12} />
                                    <span>초기화</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* 5. Formats Grid Container (Controlled by isAccordionOpen) */}
                    {isAccordionOpen && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '12px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                {OTHER_FORMAT_OPTIONS.map(item => {
                                    const isChecked = selectedFormats.includes(item.id);
                                    return (
                                        <div
                                            key={item.id}
                                            onClick={() => toggleFormat(item.id)}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                padding: '10px 14px',
                                                borderRadius: '8px',
                                                border: `1.5px solid ${isChecked ? '#16a34a' : '#e2e8f0'}`,
                                                backgroundColor: isChecked ? '#f0fdf4' : '#ffffff',
                                                cursor: 'pointer',
                                                transition: 'all 0.15s ease',
                                                userSelect: 'none'
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                <div style={{
                                                    width: '16px',
                                                    height: '16px',
                                                    borderRadius: '4px',
                                                    border: `1.5px solid ${isChecked ? '#16a34a' : '#cbd5e1'}`,
                                                    backgroundColor: isChecked ? '#16a34a' : '#ffffff',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    boxSizing: 'border-box'
                                                }}>
                                                    {isChecked && <Check size={12} color="#ffffff" strokeWidth={3} />}
                                                </div>
                                                <span style={{ fontSize: '13px', fontWeight: 600, color: isChecked ? '#15803d' : '#1e293b', whiteSpace: 'nowrap' }}>
                                                    {item.label}
                                                </span>
                                                {item.desc && (
                                                    <span style={{ fontSize: '11px', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                                                        {item.desc}
                                                    </span>
                                                )}
                                            </div>
                                            {item.badge && (
                                                <span style={{
                                                    fontSize: '11px',
                                                    fontWeight: 600,
                                                    color: '#64748b',
                                                    backgroundColor: '#f1f5f9',
                                                    borderRadius: '10px',
                                                    padding: '1px 7px',
                                                    whiteSpace: 'nowrap'
                                                }}>
                                                    {item.badge}
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Dynamic Selection Summary Box (Only when formats are selected) */}
                            {selectedFormats.length > 0 && (
                                <div style={{
                                    backgroundColor: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '8px',
                                    padding: '12px 14px',
                                    minHeight: '52px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    boxSizing: 'border-box'
                                }}>
                                    {renderSummaryBox()}
                                </div>
                            )}
                        </div>
                    )}

                    {/* [A] 「AI 오픈 적용」 + [C] 「데이터 클리닝」 스위치 — 있는 항목(> 0)만 노출 (둘 다 있으면 2열, 하나면 1열 전체 폭, 둘 다 없으면 영역 숨김) */}
                    {statesLoaded && !stateErrorMsg && (Number(aiOpenCount) > 0 || Number(dataCleaningCount) > 0) && (
                        <div
                            className={`dm-export-toggles-grid ${Number(aiOpenCount) > 0 && Number(dataCleaningCount) > 0 ? 'is-two-cols' : ''}`}
                            style={{ marginBottom: isAccordionOpen ? '12px' : '0' }}
                        >
                            <AiOpenToggleSection
                                checked={aiOpenEnabled}
                                onChange={setAiOpenEnabled}
                                aiOpenCount={aiOpenCount}
                                aiOpenNote={aiOpenNote}
                                statesLoaded={statesLoaded && !stateErrorMsg}
                                disabled={downloading || downloadingSav || checkingTool || !!stateErrorMsg}
                            />
                            <DataCleaningToggleSection
                                checked={dataCleaningEnabled}
                                onChange={setDataCleaningEnabled}
                                dataCleaningCount={dataCleaningCount}
                                dataCleaningNote={dataCleaningNote}
                                statesLoaded={statesLoaded && !stateErrorMsg}
                                disabled={downloading || downloadingSav || checkingTool || !!stateErrorMsg}
                            />
                        </div>
                    )}

                    {/* 6. Footer Buttons (다른 형식으로 받기 펼침 시 [다운로드] 버튼) */}
                    {isAccordionOpen && (
                        <div className="variable-modal-footer" style={{ marginTop: 0, padding: 0, borderTop: 'none', display: 'flex' }}>
                            <button
                                type="button"
                                className="dm-tactile-btn"
                                onClick={handleBulkDownload}
                                disabled={selectedFormats.length === 0 || downloading}
                                style={{
                                    width: '100%',
                                    height: '44px',
                                    fontSize: '14px',
                                    fontWeight: 700,
                                    borderRadius: '8px',
                                    border: 'none',
                                    backgroundColor: selectedFormats.length > 0 && !downloading ? '#16a34a' : '#cbd5e1',
                                    color: '#ffffff',
                                    cursor: selectedFormats.length > 0 && !downloading ? 'pointer' : 'not-allowed',
                                    boxShadow: selectedFormats.length > 0 && !downloading ? '0 2px 6px rgba(22, 163, 74, 0.25)' : 'none'
                                }}
                            >
                                {downloading ? '다운로드 중...' : (
                                    selectedFormats.length > 0
                                        ? (getGeneratedFileCount() === 1
                                            ? '선택한 1개 파일 다운로드'
                                            : `선택한 ${getGeneratedFileCount()}개 파일 다운로드`)
                                        : '다운로드'
                                )}
                            </button>
                        </div>
                    )}

                    {/* 커스텀 다운로드: 별도 화면에서 조건 → 확인 → 받기까지 진행 — 구분선 아래 가벼운 링크 줄 */}
                    <div style={{ height: '1px', backgroundColor: '#e2e8f0', margin: '14px 0 8px 0' }} />

                    <div
                        onClick={handleOpenCustomSettings}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '12px',
                            padding: '9px 10px',
                            margin: '0 -6px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            transition: 'background-color 0.15s ease'
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f8fafc'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                            <SlidersHorizontal size={15} color="#16a34a" style={{ flexShrink: 0 }} />
                            <span style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', whiteSpace: 'nowrap' }}>
                                커스텀 다운로드
                            </span>
                            <span style={{ fontSize: '12px', color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                조건에 맞는 응답만 골라 받기
                            </span>
                        </div>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '2px',
                            height: '28px',
                            padding: '0 8px 0 12px',
                            border: '1px solid #16a34a',
                            borderRadius: '6px',
                            backgroundColor: '#ffffff',
                            color: '#16a34a',
                            fontSize: '12px',
                            fontWeight: 700,
                            flexShrink: 0
                        }}>
                            <span>열기</span>
                            <ChevronRight size={14} />
                        </div>
                    </div>
                </div>
            </div>

            {/* [B] 「출력할 때 확인 팝업」 (CP949 미지원 글자 확인 모달) */}
            <ExportTextConfirmModal
                isOpen={textConfirmModal.isOpen}
                message={textConfirmModal.message}
                items={textConfirmModal.items}
                problems={textConfirmModal.problems}
                errorContent={textConfirmModal.errorContent}
                submittingChoice={textConfirmModal.submittingChoice}
                progressText={textConfirmModal.progressText}
                onApprove={handleConfirmModalApprove}
                onOriginal={handleConfirmModalOriginal}
                onClose={handleCloseTextConfirmModal}
            />
        </div>
    );
};

export default DownloadModal;

