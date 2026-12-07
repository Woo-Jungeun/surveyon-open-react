import React, { useState, useEffect, useContext, useCallback, useMemo, forwardRef, useImperativeHandle, useRef, useDeferredValue } from 'react';
import { ChevronDown, Check, Search, X, Info, RotateCcw, RefreshCw, ArrowDown, ArrowUp, ArrowUpRight, Eye, EyeOff, ClipboardList, Trash2 } from 'lucide-react';
import { useSelector } from 'react-redux';
import { Popup } from '@progress/kendo-react-popup';
import { DropDownList, MultiSelect } from '@progress/kendo-react-dropdowns';
import { DpRequestPageApi } from '../DpRequestPageApi';
import KendoGridV2, { GridColumn as Column } from "@/components/kendo/KendoGridV2";
import { loadingSpinnerContext } from "@/components/common/LoadingSpinner.jsx";
import { modalContext } from "@/components/common/Modal.jsx";
import useUpdateHistory from '@/hooks/useUpdateHistory';
import DpRequestStubSettingModal from './DpRequestStubSettingModal';
import SummaryQuickEditModal from './SummaryQuickEditModal';
import Toast from "@/components/common/Toast";
import BulkEditLabelsModal from "./BulkEditLabelsModal";
import { buildDisplayNameMap } from "../../../common/spssName";

const TableStepContext = React.createContext(null);

// 프리셋이 적용된 source_based 스터브인지 확인
const canReapplyPreset = (stub) => {
    if (!stub) return false;
    if (stub._is_custom || stub.var_type === 'summary' || stub.var_type === 'custom') return false;
    if (String(stub.recoded_var_id).includes('_copy_')) return false; // 복사된 행은 제외
    const hasPreset = stub.rank_preset_name || stub.scale_preset_name || stub.group_preset_name || stub.stat_summary;
    return !!hasPreset;
};

// --- 상수 및 유틸리티 ---
const STAT_OPTIONS = [
    { id: 'mean', label: '평균 (mean)' },
    { id: 'std', label: '표준편차 (std)' },
    { id: 'mode', label: '최빈값 (mode)' },
    { id: 'median', label: '중앙값 (median)' },
];

const ConditionHeaderCell = (props) => {
    const handleOpenHelp = (e) => {
        e.stopPropagation();
        const helpWin = window.open('', '_blank', 'width=850,height=850,scrollbars=yes,resizable=yes');
        if (helpWin) {
            helpWin.document.write(`
                <!DOCTYPE html>
                <html lang="ko">
                <head>
                    <meta charset="UTF-8">
                    <title>연산자 도움말</title>
                    <style>
                        @import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css');
                        * { box-sizing: border-box; }
                        body {
                            font-family: 'Pretendard', -apple-system, BlinkMacSystemFont, system-ui, Roboto, sans-serif;
                            margin: 0;
                            padding: 0;
                            background-color: #ffffff;
                            color: #1e293b;
                        }
                        .header {
                            display: flex;
                            align-items: center;
                            padding: 10px 16px;
                            border-bottom: 1px solid #e2e8f0;
                            background-color: #ffffff;
                            position: sticky;
                            top: 0;
                            z-index: 10;
                        }
                        .header-title-container {
                            display: flex;
                            align-items: center;
                            gap: 8px;
                        }
                        .header-icon {
                            width: 20px;
                            height: 20px;
                            background-color: #0f172a;
                            color: #ffffff;
                            border-radius: 50%;
                            display: inline-flex;
                            align-items: center;
                            justify-content: center;
                            font-size: 12px;
                            font-weight: 700;
                        }
                        .header-title {
                            font-size: 15px;
                            font-weight: 700;
                            color: #0f172a;
                        }

                        .content {
                            padding: 12px 16px;
                            display: flex;
                            flex-direction: column;
                            gap: 10px;
                        }
                        .section-container {
                            border-radius: 6px;
                            padding: 8px 12px;
                            border: 1px solid #e2e8f0;
                        }
                        .section-compare {
                            border-color: #dbeafe;
                            background-color: #eff6ff;
                        }
                        .section-include {
                            border-color: #f3e8ff;
                            background-color: #faf5ff;
                        }
                        .section-logic {
                            border-color: #dcfce7;
                            background-color: #f0fdf4;
                        }
                        .section-range {
                            border-color: #fef3c7;
                            background-color: #fffbeb;
                        }
                        .section-group {
                            border-color: #fee2e2;
                            background-color: #fef2f2;
                        }
                        .section-rank {
                            border-color: #e0f2fe;
                            background-color: #f0f9ff;
                        }
                        .section-cond {
                            border-color: #c7d2fe;
                            background-color: #f5f3ff;
                        }

                        .section-header {
                            display: flex;
                            align-items: center;
                            gap: 6px;
                            margin-bottom: 6px;
                        }
                        .section-badge {
                            display: inline-block;
                            padding: 1px 6px;
                            border-radius: 4px;
                            font-size: 11px;
                            font-weight: 700;
                        }
                        .badge-compare { background-color: #dbeafe; color: #2563eb; border: 1px solid #bfdbfe; }
                        .badge-include { background-color: #f3e8ff; color: #7c3aed; border: 1px solid #e9d5ff; }
                        .badge-logic { background-color: #dcfce7; color: #16a34a; border: 1px solid #bbf7d0; }
                        .badge-range { background-color: #fef3c7; color: #d97706; border: 1px solid #fde68a; }
                        .badge-group { background-color: #fee2e2; color: #dc2626; border: 1px solid #fca5a5; }
                        .badge-rank { background-color: #e0f2fe; color: #0284c7; border: 1px solid #bae6fd; }
                        .badge-cond { background-color: #e0e7ff; color: #4338ca; border: 1px solid #c7d2fe; }

                        .section-desc {
                            font-size: 11px;
                            color: #64748b;
                            font-weight: 500;
                        }

                        .grid-3 {
                            display: grid;
                            grid-template-columns: repeat(3, 1fr);
                            gap: 8px;
                        }
                        .grid-2 {
                            display: grid;
                            grid-template-columns: repeat(2, 1fr);
                            gap: 8px;
                        }

                        .box {
                            background-color: #ffffff;
                            border: 1px solid #e2e8f0;
                            border-radius: 6px;
                            padding: 6px 10px;
                            display: flex;
                            align-items: center;
                        }
                        .section-compare .box { border-color: #bfdbfe; }
                        .section-include .box { border-color: #e9d5ff; }
                        .section-logic .box { border-color: #bbf7d0; }
                        .section-range .box { border-color: #fde68a; }
                        .section-group .box { border-color: #fca5a5; }
                        .section-rank .box { border-color: #bae6fd; }

                        .box-vertical {
                            flex-direction: column;
                            align-items: flex-start;
                            gap: 3px;
                        }

                        .box-top-row {
                            display: flex;
                            align-items: center;
                            width: 100%;
                        }

                        .operator {
                            font-family: monospace;
                            font-size: 13px;
                            font-weight: 700;
                            padding-right: 8px;
                            margin-right: 8px;
                            border-right: 1px solid #e2e8f0;
                            min-width: 36px;
                            text-align: center;
                            display: inline-block;
                        }
                        .section-compare .operator { color: #2563eb; min-width: 26px; }
                        .section-include .operator { color: #7c3aed; }
                        .section-logic .operator { color: #16a34a; }
                        .section-range .operator { color: #d97706; }
                        .section-group .operator { color: #dc2626; min-width: 20px; }
                        .section-rank .operator { color: #0284c7; min-width: auto; border-right: none; padding-right: 0; margin-right: 0; }

                        .operator-desc {
                            font-size: 12px;
                            color: #334155;
                            font-weight: 500;
                        }

                        .example {
                            font-family: monospace;
                            font-size: 11px;
                            color: #64748b;
                            width: 100%;
                            border-top: 1px dashed #f1f5f9;
                            padding-top: 2px;
                            margin-top: 1px;
                            word-break: break-all;
                        }

                        .cond-table {
                            width: 100%;
                            border-collapse: collapse;
                            font-size: 11.5px;
                            background-color: #ffffff;
                            border-radius: 6px;
                            overflow: hidden;
                            border: 1px solid #c7d2fe;
                        }
                        .cond-table th {
                            background-color: #e0e7ff;
                            color: #3730a3;
                            padding: 6px 10px;
                            font-weight: 700;
                            font-family: 'Pretendard', -apple-system, sans-serif;
                            font-size: 11.5px;
                            text-align: left;
                            border-bottom: 1px solid #c7d2fe;
                        }
                        .cond-table td {
                            padding: 6px 10px;
                            border-bottom: 1px solid #f3f0ff;
                            color: #334155;
                            font-size: 11.5px;
                            font-family: 'Pretendard', -apple-system, sans-serif;
                        }
                        .cond-table tr:last-child td {
                            border-bottom: none;
                        }
                        .code-tag {
                            font-family: Consolas, Monaco, monospace;
                            font-size: 11px;
                            font-weight: 600;
                            color: #0f172a;
                            background-color: #f1f5f9;
                            padding: 1px 5px;
                            border-radius: 4px;
                            display: inline-block;
                            word-break: break-all;
                        }
                        .cond-table .code-tag {
                            background-color: transparent;
                            border: none;
                            padding: 0;
                            font-weight: 500;
                            color: #1e293b;
                            font-size: 11.5px;
                        }
                        .dp-row-hidden,
                        .dp-row-hidden > td {
                            background-color: #f1f5f9 !important;
                            color: #94a3b8 !important;
                        }
                        .dp-row-hidden * {
                            color: #94a3b8 !important;
                        }
                    </style>
                </head>
                <body>
                    <div class="header">
                        <div class="header-title-container">
                            <div class="header-icon">?</div>
                            <div class="header-title">연산자 도움말</div>
                        </div>
                    </div>

                    <div class="content">
                        <!-- 비교 -->
                        <div class="section-container section-compare">
                            <div class="section-header">
                                <span class="section-badge badge-compare">비교</span>
                                <span class="section-desc">값 크기·일치 비교</span>
                            </div>
                            <div class="grid-3">
                                <div class="box">
                                    <span class="operator">==</span>
                                    <span class="operator-desc">같음</span>
                                </div>
                                <div class="box">
                                    <span class="operator">!=</span>
                                    <span class="operator-desc">같지 않음</span>
                                </div>
                                <div class="box">
                                    <span class="operator">&gt;</span>
                                    <span class="operator-desc">초과</span>
                                </div>
                                <div class="box">
                                    <span class="operator">&gt;=</span>
                                    <span class="operator-desc">이상</span>
                                </div>
                                <div class="box">
                                    <span class="operator">&lt;</span>
                                    <span class="operator-desc">미만</span>
                                </div>
                                <div class="box">
                                    <span class="operator">&lt;=</span>
                                    <span class="operator-desc">이하</span>
                                </div>
                            </div>
                        </div>

                        <!-- 포함 -->
                        <div class="section-container section-include">
                            <div class="section-header">
                                <span class="section-badge badge-include">포함</span>
                                <span class="section-desc">리스트 안 값의 포함 여부 <span style="font-weight: 700; color: #7c3aed;">(복수문항 필수 조건식)</span></span>
                            </div>
                            <div class="grid-2">
                                <div class="box box-vertical">
                                    <div class="box-top-row">
                                        <span class="operator">in</span>
                                        <span class="operator-desc">포함</span>
                                    </div>
                                    <div class="example">region in [11,21,31]</div>
                                </div>
                                <div class="box box-vertical">
                                    <div class="box-top-row">
                                        <span class="operator">not in</span>
                                        <span class="operator-desc">미포함</span>
                                    </div>
                                    <div class="example">sq3 not in [98,99]</div>
                                </div>
                            </div>
                        </div>

                        <!-- 논리 -->
                        <div class="section-container section-logic">
                            <div class="section-header">
                                <span class="section-badge badge-logic">논리</span>
                                <span class="section-desc">여러 조건 연결</span>
                            </div>
                            <div class="grid-2">
                                <div class="box box-vertical">
                                    <div class="box-top-row">
                                        <span class="operator">and</span>
                                        <span class="operator-desc">그리고 (모두 만족)</span>
                                    </div>
                                    <div class="example">age &gt;= 20 and age &lt; 40</div>
                                </div>
                                <div class="box box-vertical">
                                    <div class="box-top-row">
                                        <span class="operator">or</span>
                                        <span class="operator-desc">또는 (하나 이상 만족)</span>
                                    </div>
                                    <div class="example">gender == 1 or gender == 2</div>
                                </div>
                            </div>
                        </div>

                        <!-- 범위 함수 -->
                        <div class="section-container section-range">
                            <div class="section-header">
                                <span class="section-badge badge-range">범위 함수</span>
                                <span class="section-desc">다중응답 범위에 사용</span>
                            </div>
                            <div class="grid-3">
                                <div class="box box-vertical">
                                    <div class="box-top-row">
                                        <span class="operator">any</span>
                                        <span class="operator-desc">하나라도 만족</span>
                                    </div>
                                    <div class="example">any(q10:q20) in [1]</div>
                                </div>
                                <div class="box box-vertical">
                                    <div class="box-top-row">
                                        <span class="operator">all</span>
                                        <span class="operator-desc">전부 만족</span>
                                    </div>
                                    <div class="example">all(q10:q20) in [1]</div>
                                </div>
                                <div class="box box-vertical">
                                    <div class="box-top-row">
                                        <span class="operator">none</span>
                                        <span class="operator-desc">모두 불만족</span>
                                    </div>
                                    <div class="example">none(q10:q20) in [1]</div>
                                </div>
                            </div>
                        </div>

                        <!-- 그룹핑 -->
                        <div class="section-container section-group">
                            <div class="section-header">
                                <span class="section-badge badge-group">그룹핑</span>
                                <span class="section-desc">조건 우선순위 지정</span>
                            </div>
                            <div class="grid-2">
                                <div class="box box-vertical">
                                    <div class="box-top-row">
                                        <span class="operator">(</span>
                                        <span class="operator-desc">그룹 시작</span>
                                    </div>
                                    <div class="example">(a == 1 or b == 1) and c == 1</div>
                                </div>
                                <div class="box box-vertical">
                                    <div class="box-top-row">
                                        <span class="operator">)</span>
                                        <span class="operator-desc">그룹 종료</span>
                                    </div>
                                    <div class="example">(a == 1 or b == 1) and c == 1</div>
                                </div>
                            </div>
                        </div>

                        <!-- 순위 -->
                        <div class="section-container section-rank">
                            <div class="section-header">
                                <span class="section-badge badge-rank">순위</span>
                                <span class="section-desc">순위 문항의 특정 순위 코드 포함</span>
                            </div>
                            <div class="grid-2">
                                <div class="box box-vertical">
                                    <div class="box-top-row">
                                        <span class="operator" style="border-right: 1px solid #e2e8f0; padding-right: 12px; margin-right: 12px;">[순위지정] in [코드]</span>
                                        <span class="operator-desc">지정 순위에 포함된 코드</span>
                                    </div>
                                    <div class="example">Q1 [1:2] in [코드]</div>
                                </div>
                                <div class="box box-vertical">
                                    <div class="box-top-row">
                                        <span class="operator" style="border-right: 1px solid #e2e8f0; padding-right: 12px; margin-right: 12px;">형식 설명</span>
                                        <span class="operator-desc">[순위지정] = 1:2 / [코드] = 응답 코드값</span>
                                    </div>
                                    <div class="example" style="border-top: none; padding-top: 0; margin-top: 0; color: transparent; user-select: none;">-</div>
                                </div>
                            </div>
                        </div>

                        <!-- 조건문 (if, elif, else, elseall) -->
                        <div class="section-container section-cond">
                            <div class="section-header">
                                <span class="section-badge badge-cond">조건문</span>
                                <span class="section-desc">if, elif, else, elseall 조건 분기 및 자동 처리</span>
                            </div>
                            <div style="display: flex; flex-direction: column; gap: 10px;">
                                <!-- 구문 설명 카드 -->
                                <div style="background-color: #ffffff; border: 1px solid #c7d2fe; border-radius: 6px; padding: 10px 12px;">
                                    <div style="font-size: 12px; font-weight: 700; color: #4338ca; margin-bottom: 8px; font-family: 'Pretendard', sans-serif;">조건식 구문 설명</div>
                                    <div style="display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #334155; line-height: 1.5; font-family: 'Pretendard', sans-serif;">
                                        <div><span style="font-weight: 600; color: #1e1b4b;">1. 첫 조건 (if):</span> <code class="code-tag">AGE &lt; 20</code> <span style="color: #64748b; font-size: 11px;">(또는 if AGE &lt; 20)</span></div>
                                        <div><span style="font-weight: 600; color: #1e1b4b;">2~4. 분기 조건 (elif):</span> <code class="code-tag">elif: AGE &lt; 30</code> <span style="color: #64748b; font-size: 11px;">(elif 생략가능)</span></div>
                                        <div><span style="font-weight: 600; color: #1e1b4b;">5. 잔여 조건 (else / 기타):</span> 이전 조건들을 제외한 나머지 응답 대상</div>
                                        <div style="padding-left: 12px; color: #64748b; font-size: 11.5px; display: flex; flex-direction: column; gap: 3px;">
                                            <div>• 컬럼 1개(q1): <code class="code-tag">q1 is not null and not (cond1) and not (cond2) ...</code></div>
                                            <div>• 컬럼 복수개(q1, q2): <code class="code-tag">(q1 is not null or q2 is not null) and not (cond1) and not (cond2) ...</code></div>
                                        </div>
                                        <div><span style="font-weight: 600; color: #1e1b4b;">6. 전체 응답자 기준 기타 (elseall / 기타전체):</span> 문항별 null 체크 없이 전체 표본 대상 잔여 base</div>
                                        <div style="padding-left: 12px; color: #64748b; font-size: 11.5px;">
                                            <div>• 표본 전체: <code class="code-tag">(ALLBASE and not (cond1) and not (cond2) ...)</code></div>
                                        </div>
                                    </div>
                                </div>

                                <!-- 예시 1 -->
                                <div>
                                    <div style="font-size: 12px; font-weight: 700; color: #4338ca; margin-bottom: 5px; font-family: 'Pretendard', sans-serif;">적용 예시 1: else (문항 응답자 대상 잔여)</div>
                                    <table class="cond-table">
                                        <thead>
                                            <tr>
                                                <th style="width: 65px; text-align: center;">할당 값</th>
                                                <th style="width: 95px;">보기 라벨</th>
                                                <th style="width: 155px;">입력 조건</th>
                                                <th>내부 자동 변환식</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            <tr>
                                                <td style="text-align: center; font-weight: 600;">1</td>
                                                <td>주 1회 이상</td>
                                                <td><span class="code-tag">q2150_r1 in [1, 2, 3]</span></td>
                                                <td><span class="code-tag">q2150_r1 in [1, 2, 3]</span></td>
                                            </tr>
                                            <tr>
                                                <td style="text-align: center; font-weight: 600;">2</td>
                                                <td>월 1~4회</td>
                                                <td><span class="code-tag">elif q2150_r1 in [4, 5]</span></td>
                                                <td><span class="code-tag">q2150_r1 in [4, 5]</span></td>
                                            </tr>
                                            <tr>
                                                <td style="text-align: center; font-weight: 600;">3</td>
                                                <td>월 1회 미만</td>
                                                <td><span style="color: #dc2626; font-weight: 700; font-family: 'Pretendard', sans-serif;">else</span></td>
                                                <td><span class="code-tag">q2150_r1 is not null and not(q2150_r1 in [1, 2, 3]) and not(q2150_r1 in [4, 5])</span></td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>

                                <!-- 예시 2 -->
                                <div>
                                    <div style="font-size: 12px; font-weight: 700; color: #4338ca; margin-bottom: 5px; font-family: 'Pretendard', sans-serif;">적용 예시 2: elseall (전체 응답자 대상 잔여)</div>
                                    <table class="cond-table">
                                        <thead>
                                            <tr>
                                                <th style="width: 65px; text-align: center;">할당 값</th>
                                                <th style="width: 95px;">보기 라벨</th>
                                                <th style="width: 155px;">입력 조건</th>
                                                <th>내부 자동 변환식</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            <tr>
                                                <td style="text-align: center; font-weight: 600;">1</td>
                                                <td>주 1회 이상</td>
                                                <td><span class="code-tag">q2150_r1 in [1, 2, 3]</span></td>
                                                <td><span class="code-tag">q2150_r1 in [1, 2, 3]</span></td>
                                            </tr>
                                            <tr>
                                                <td style="text-align: center; font-weight: 600;">2</td>
                                                <td>월 1~4회</td>
                                                <td><span class="code-tag">elif q2150_r1 in [4, 5]</span></td>
                                                <td><span class="code-tag">q2150_r1 in [4, 5]</span></td>
                                            </tr>
                                            <tr>
                                                <td style="text-align: center; font-weight: 600;">3</td>
                                                <td>월 1회 미만</td>
                                                <td><span style="color: #dc2626; font-weight: 700; font-family: 'Pretendard', sans-serif;">elseall</span></td>
                                                <td><span class="code-tag">전체응답자 and not(q2150_r1 in [1, 2, 3]) and not(q2150_r1 in [4, 5])</span></td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>
                </body>
                </html>
            `);
            helpWin.document.close();
        }
    };

    return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
            <span>{props.title}</span>
            <div
                onClick={handleOpenHelp}
                style={{ cursor: 'pointer', display: 'flex' }}
                title="클릭하여 도움말 새창으로 열기"
            >
                <Info size={14} color="#94a3b8" />
            </div>
        </div>
    );
};

const MultiSelectHeaderCell = (props) => {
    const [isHovered, setIsHovered] = useState(false);
    const anchorRef = useRef(null);

    return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', width: '100%', height: '100%' }}>
            <span>{props.title}</span>
            <div
                ref={anchorRef}
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
                style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
            >
                <Info size={13} color={isHovered ? "var(--srt-primary-600)" : "#94a3b8"} style={{ transition: 'color 0.15s' }} />
            </div>
            {isHovered && anchorRef.current && (
                <Popup
                    anchor={anchorRef.current}
                    show={true}
                    popupClass="dp-tooltip-clean-popup"
                    animate={false}
                >
                    <div style={{
                        width: '210px',
                        padding: '14px 16px',
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                        zIndex: 99999,
                        pointerEvents: 'none',
                        marginTop: '6px',
                        textAlign: 'left',
                        whiteSpace: 'nowrap'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                            <span>💡</span>
                            <span>다중 선택 팁</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: '#334155', fontWeight: 500, lineHeight: 1.4 }}>
                            <div>• <b>Shift + 클릭</b>: 연속 범위 선택</div>
                            <div>• <b>Ctrl + 클릭</b>: 개별 추가 / 해제</div>
                            <div>• <b>마우스 드래그</b>: 연속 범위 선택</div>
                        </div>
                    </div>
                </Popup>
            )}
        </div>
    );
};

const SyncColumnHeaderCell = ({ title, tooltip, onSync, isSyncing }) => {
    const [isHovered, setIsHovered] = useState(false);
    const btnRef = useRef(null);

    return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', width: '100%', height: '100%' }}>
            <span>{title}</span>
            <button
                ref={btnRef}
                type="button"
                className="dp-sync-header-btn"
                disabled={isSyncing}
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsHovered(false);
                    if (!isSyncing && typeof onSync === 'function') {
                        onSync();
                    }
                }}
            >
                <RefreshCw
                    size={12}
                    strokeWidth={2.4}
                    color={isHovered || isSyncing ? "var(--srt-primary-600)" : "#64748b"}
                    className={isSyncing ? "dp-sync-spin" : ""}
                />
            </button>
            {isHovered && btnRef.current && tooltip && (
                <Popup
                    anchor={btnRef.current}
                    show={true}
                    popupClass="dp-tooltip-clean-popup"
                    animate={false}
                >
                    <div style={{
                        padding: '8px 12px',
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        boxShadow: '0 8px 20px -4px rgba(0, 0, 0, 0.14)',
                        zIndex: 99999,
                        pointerEvents: 'none',
                        marginTop: '6px',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        color: '#1e293b',
                        whiteSpace: 'nowrap'
                    }}>
                        {tooltip}
                    </div>
                </Popup>
            )}
        </div>
    );
};

const SortMultiSelectHeaderCell = (props) => {
    const [isHovered, setIsHovered] = useState(false);
    const anchorRef = useRef(null);
    const { handleSortAllAsc, handleSortAllDesc, title } = props;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px', width: '100%', height: '100%', padding: '2px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                <span>{title}</span>
                <div
                    ref={anchorRef}
                    onMouseEnter={() => setIsHovered(true)}
                    onMouseLeave={() => setIsHovered(false)}
                    style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
                >
                    <Info size={13} color={isHovered ? "var(--srt-primary-600)" : "#94a3b8"} style={{ transition: 'color 0.15s' }} />
                </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <div onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleSortAllAsc(); }} title="전체 오름차순" style={{ cursor: 'pointer', display: 'flex', background: '#f1f5f9', padding: '2px', borderRadius: '4px' }}>
                    <ArrowUp size={13} color="#475569" strokeWidth={2.5} />
                </div>
                <div onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleSortAllDesc(); }} title="전체 내림차순" style={{ cursor: 'pointer', display: 'flex', background: '#f1f5f9', padding: '2px', borderRadius: '4px' }}>
                    <ArrowDown size={13} color="#475569" strokeWidth={2.5} />
                </div>
            </div>

            {isHovered && anchorRef.current && (
                <Popup
                    anchor={anchorRef.current}
                    show={true}
                    popupClass="dp-tooltip-clean-popup"
                    animate={false}
                >
                    <div style={{
                        width: '210px',
                        padding: '14px 16px',
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                        zIndex: 99999,
                        pointerEvents: 'none',
                        marginTop: '6px',
                        textAlign: 'left',
                        whiteSpace: 'nowrap'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                            <span>💡</span>
                            <span>다중 선택 팁</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: '#334155', fontWeight: 500, lineHeight: 1.4 }}>
                            <div>• <b>Shift + 클릭</b>: 연속 범위 선택</div>
                            <div>• <b>Ctrl + 클릭</b>: 개별 추가 / 해제</div>
                            <div>• <b>마우스 드래그</b>: 연속 범위 선택</div>
                        </div>
                    </div>
                </Popup>
            )}
        </div>
    );
};

// ============================================================================
// [커스텀 셀 다중 선택(드래그) 및 일괄 변경 제어 모듈]
// React 상태(useState) 렌더링으로 인한 표(Grid) 전체 렉(Lag) 현상을 방지하기 위해,
// 순수 자바스크립트 전역 변수와 DOM 직접 제어(classList)를 활용해 60fps의 부드러운 드래그를 구현합니다.
// ============================================================================
let activeStubDropdownCloseFn = null;

const closeAllOpenStubDropdowns = () => {
    if (activeStubDropdownCloseFn) {
        try {
            activeStubDropdownCloseFn();
        } catch (e) { }
        activeStubDropdownCloseFn = null;
    }
};

const registerActiveStubDropdown = (closeFn) => {
    if (activeStubDropdownCloseFn && activeStubDropdownCloseFn !== closeFn) {
        try {
            activeStubDropdownCloseFn();
        } catch (e) { }
    }
    activeStubDropdownCloseFn = closeFn;
};

let isDraggingStubGrid = false;           // 현재 마우스를 클릭한 채로 드래그(Drag) 중인지 여부
let stubDragStartId = null;               // 드래그를 처음 시작한 최초 셀의 행(Row) ID
let stubDragLastEnteredId = null;         // 드래그 도중, 가장 마지막에 마우스가 도착한 셀의 행 ID
let stubDragLastEnteredField = null;      // 현재 조작 중인 컬럼(Field) 이름 (예: x_info, sort_mode 등)
let stubDragHasMoved = false;             // 단순 0.1초 클릭이 아니라, '실제로 다른 셀로 마우스가 이동'했는지 판별
const stubDragSelectedIds = new Set();    // 현재 하늘색으로 강조(하이라이트)된 모든 행 ID 보관
let stubDragBaseSelectedIds = new Set();  // Ctrl 키를 누르고 추가 다중 선택 시, 기존에 이미 선택된 영역을 날리지 않고 보존하는 징검다리 셋
let stubDragLastClickedId = null;         // Shift+클릭 시 범위 선택의 기준점이 되는 마지막 클릭 행 ID
const TARGET_DRAG_FIELDS = ['x_info', 'sort_mode', 'is_hidden', 'group_preset_name', 'stat_summary', 'scale_preset_name', 'rank_preset_name'];

// 마우스를 뗐을 때 (드래그 종료) 처리하는 전역 이벤트
const handleGlobalPointerUpStub = (e) => {
    if (isDraggingStubGrid) {
        // [자동 열기 로직]
        // 단순 클릭이 아니라 실제 화면 상 '드래그(이동)'를 한 직후 마우스 버튼을 떼면,
        // 마지막 셀의 드롭다운을 즉시 자동으로 열어주어 사용자가 바로 일괄 변경을 선택할 수 있게 돕습니다.
        if (stubDragHasMoved && e && !e.ctrlKey && !e.metaKey && stubDragLastEnteredId && stubDragLastEnteredField) {
            const targetCell = document.querySelector(`td[data-row-id="${stubDragLastEnteredId}"][data-field="${stubDragLastEnteredField}"]`);
            if (targetCell) {
                const dropdown = targetCell.querySelector('.dp-mini-dropdown');
                if (dropdown) {
                    setTimeout(() => dropdown.click(), 50); // React 렌더링 사이클을 배려하여 50ms 후 클릭 트리거
                }
            }
        }
    }
    // 상태 초기화
    isDraggingStubGrid = false;
    stubDragStartId = null;
    stubDragHasMoved = false;
    stubDragCachedCells = null;
    stubDragCachedRowIds = null;
};
const isInsideElement = (target, selector) => {
    return target && typeof target.closest === 'function' ? !!target.closest(selector) : false;
};

const handleGlobalPointerDownStub = (e) => {
    if (stubDragSelectedIds.size === 0 && !stubDragStartId) return;
    if (e.target) {
        const isPopup = isInsideElement(e.target, '.k-popup') || isInsideElement(e.target, '.k-list-container') || isInsideElement(e.target, '.k-animation-container') || isInsideElement(e.target, '.dp-dropdown-popup') || isInsideElement(e.target, '.dp-custom-popup');
        if (isPopup) return;

        const isDragCell = TARGET_DRAG_FIELDS.some(f => isInsideElement(e.target, `td[data-field="${f}"]`));

        if (!isDragCell && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
            stubDragSelectedIds.clear();
            stubDragBaseSelectedIds.clear();
            stubDragStartId = null;
            document.querySelectorAll('.stub-cell-selected').forEach(el => el.classList.remove('stub-cell-selected'));
        }
    }
};

let isStubScrollCheckScheduled = false;
const handleGlobalScrollStub = (e) => {
    if (e.target && (
        (e.target.classList && e.target.classList.contains('k-list-scroller')) ||
        (e.target.closest && e.target.closest('.dp-custom-popup')) ||
        (e.target.closest && e.target.closest('.k-popup'))
    )) {
        return;
    }
    closeAllOpenStubDropdowns();
    if (isStubScrollCheckScheduled) return;
    isStubScrollCheckScheduled = true;
    requestAnimationFrame(() => {
        isStubScrollCheckScheduled = false;
        const hasOpenKendo = document.querySelector('.k-animation-container-shown, .dp-mini-dropdown-popup.k-popup, .k-popup');
        if (hasOpenKendo) {
            document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
            document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, view: window }));
        }
    });
};

if (typeof window !== 'undefined') {
    // 중복 등록 방지를 위해 기존 것 제거
    window.removeEventListener('mouseup', handleGlobalPointerUpStub);
    window.removeEventListener('pointerup', handleGlobalPointerUpStub);
    window.removeEventListener('mousedown', handleGlobalPointerDownStub);
    window.removeEventListener('pointerdown', handleGlobalPointerDownStub);
    window.removeEventListener('scroll', handleGlobalScrollStub, true);

    window.addEventListener('mouseup', handleGlobalPointerUpStub);
    window.addEventListener('pointerup', handleGlobalPointerUpStub);
    window.addEventListener('mousedown', handleGlobalPointerDownStub);
    window.addEventListener('pointerdown', handleGlobalPointerDownStub);
    window.addEventListener('scroll', handleGlobalScrollStub, true);
}

const STUB_INLINE_STYLE = `
html body .dp-compact-stub-grid.dp-excel-grid-v2 tbody tr,
html body .dp-compact-stub-grid.dp-excel-grid-v2 tbody tr td,
html body .dp-compact-stub-grid.dp-excel-grid-v2 tbody tr:hover td,
html body .dp-compact-stub-grid.dp-excel-grid-v2 tbody tr.k-hover td,
html body .dp-compact-stub-grid.dp-excel-grid-v2 tbody tr.k-state-hover td,
html body .dp-compact-stub-grid .dp-mini-dropdown,
.dp-custom-list-item {
    transition: none !important;
}
@keyframes dp-sync-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
}
.dp-sync-spin {
    animation: dp-sync-spin 0.8s linear infinite;
}
.dp-sync-header-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 4px;
    background: transparent;
    cursor: pointer;
}
.dp-sync-header-btn:hover:not(:disabled) {
    background: #e2e8f0;
    border-color: #cbd5e1;
}
.dp-sync-header-btn:disabled {
    cursor: wait;
    opacity: 0.7;
}
html body .dp-compact-stub-grid .k-grid-table td.dp-var-id-cell {
    padding: 0 8px !important;
}
html body .dp-compact-stub-grid.dp-excel-grid-v2 tbody tr.dp-row-sync-added td:not(.dp-cell-disabled) {
    background-color: #ecfdf5 !important;
}
html body .dp-compact-stub-grid.dp-excel-grid-v2 tbody tr.dp-row-sync-deleted td {
    background-color: #fef2f2 !important;
    color: #94a3b8 !important;
}
html body .dp-compact-stub-grid.dp-excel-grid-v2 tbody tr.dp-row-sync-deleted td:not([data-field="recoded_var_id"]) {
    pointer-events: none !important;
    opacity: 0.6;
}
.dp-stub-detail-btn {
    padding: 2px 8px;
    border: 1px solid var(--srt-primary-500);
    background: #ffffff;
    color: var(--srt-primary-500);
    border-radius: 3px;
    font-size: 11px;
    cursor: pointer;
    font-weight: 500;
    white-space: nowrap;
}
.dp-stub-detail-btn:hover {
    background: var(--srt-primary-50);
}
.stub-cell-selected {
    background-color: var(--srt-secondary-100) !important;
}
.stub-cell-selected .dp-mini-dropdown,
td.stub-cell-selected .dp-mini-dropdown {
    background-color: var(--srt-secondary-100) !important;
}
.dp-mini-dropdown-popup .k-list-item,
.dp-mini-dropdown-popup .k-list-optionlabel {
    font-size: 12px !important;
    min-height: 24px !important;
}
.k-animation-container.dp-mini-dropdown-popup,
.k-animation-container:has(.dp-mini-dropdown-popup),
.k-animation-container.dp-custom-popup,
.k-animation-container:has(.dp-custom-popup) {
    border: none !important;
    box-shadow: none !important;
    background: transparent !important;
    background-color: transparent !important;
    outline: none !important;
}
.k-animation-container > .dp-mini-dropdown-popup.k-popup,
.dp-mini-dropdown-popup.k-popup,
.k-animation-container > .dp-custom-popup.k-popup,
.dp-custom-popup.k-popup {
    animation: none !important;
    transition: none !important;
    border-radius: 6px !important;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12), 0 2px 4px rgba(0, 0, 0, 0.04) !important;
    padding: 2px 0 !important;
    border: 1px solid var(--srt-primary-300, #93c5fd) !important;
    background: #ffffff !important;
    overflow: hidden !important;
}
.dp-mini-dropdown-popup .k-list,
.dp-mini-dropdown-popup .k-list-content,
.dp-mini-dropdown-popup .k-list-ul {
    border: none !important;
    box-shadow: none !important;
    background: transparent !important;
}
.dp-mini-dropdown-popup .k-list-item.k-selected,
.dp-mini-dropdown-popup .k-item.k-state-selected,
html .dp-mini-dropdown-popup .k-list-item.k-selected,
body .dp-mini-dropdown-popup .k-list-item.k-selected {
    background: var(--srt-primary-100) !important;
    color: var(--srt-primary-700) !important;
    font-weight: 600 !important;
}
.dp-mini-dropdown-popup .k-list-item:hover,
.dp-mini-dropdown-popup .k-item.k-state-hover,
html .dp-mini-dropdown-popup .k-list-item:hover,
body .dp-mini-dropdown-popup .k-list-item:hover {
    background: var(--srt-primary-50) !important;
    color: var(--srt-primary-600) !important;
}
body:not(:has(.ps-modal-overlay)):not(:has(.pp-modal-overlay)) .k-animation-container.k-animation-container-shown .k-popup.dp-tooltip-clean-popup,
body:not(:has(.ps-modal-overlay)):not(:has(.pp-modal-overlay)) .k-animation-container .k-popup.dp-tooltip-clean-popup,
html body .k-animation-container.k-animation-container-shown .k-popup.dp-tooltip-clean-popup,
html body .k-animation-container:has(.dp-tooltip-clean-popup),
html body .k-animation-container:has(.dp-tooltip-clean-popup) .k-popup,
html[data-theme] .k-animation-container .k-popup.dp-tooltip-clean-popup,
body[data-theme] .k-animation-container .k-popup.dp-tooltip-clean-popup,
html .k-animation-container .k-popup.dp-tooltip-clean-popup,
body .k-animation-container .k-popup.dp-tooltip-clean-popup,
.k-animation-container:has(.dp-tooltip-clean-popup),
.k-animation-container:has(.dp-tooltip-clean-popup) .k-popup,
.k-animation-container .dp-tooltip-clean-popup,
.dp-tooltip-clean-popup,
.dp-tooltip-clean-popup.k-animation-container,
.dp-tooltip-clean-popup .k-popup,
.dp-tooltip-clean-popup.k-popup,
.dp-tooltip-clean-popup .k-child-animation-container {
    background: transparent !important;
    background-color: transparent !important;
    border: none !important;
    box-shadow: none !important;
    padding: 0 !important;
    outline: none !important;
    overflow: visible !important;
    animation: none !important;
    transition: none !important;
}
.dp-custom-list-item {
    font-size: 12px !important;
    padding: 6px 12px !important;
    min-height: 24px !important;
    display: flex !important;
    align-items: center !important;
    cursor: pointer !important;
    white-space: normal !important;
    word-break: break-all !important;
    line-height: 1.4 !important;
}
.dp-custom-list-item:hover {
    background-color: #f1f5f9 !important;
}
.dp-mini-dropdown .k-input-inner,
.dp-mini-dropdown .k-dropdown-wrap {
    padding: 0 2px 0 4px !important;
}
.dp-mini-dropdown .k-input-button,
.dp-mini-dropdown .k-select {
    padding: 0 2px !important;
    width: 20px !important;
    min-width: 20px !important;
}
.dp-mini-dropdown .k-button-icon,
.dp-mini-dropdown .k-icon {
    font-size: 14px !important;
}
.dp-mini-dropdown svg,
.dp-mini-dropdown svg path,
.dp-compact-stub-grid .dp-mini-dropdown svg,
.dp-compact-stub-grid .dp-mini-dropdown svg path {
    fill: none !important;
    stroke: var(--srt-primary-600, #2563eb) !important;
    stroke-width: 2.2px !important;
}
`;
if (typeof document !== 'undefined') {
    let style = document.getElementById('stub-inline-style');
    if (!style) {
        style = document.createElement('style');
        style.id = 'stub-inline-style';
        document.head.appendChild(style);
    }
    if (style.innerHTML !== STUB_INLINE_STYLE) {
        style.innerHTML = STUB_INLINE_STYLE;
    }
}

// 자식 요소(Kendo DropdownList 등)가 클릭 이벤트를 받아 팝업을 여는 것을 막기 위한 캡처 핸들러
// td 래퍼에 부착되어 이벤트가 아래로(자식으로) 내려가기 전(Capture Phase)에 미리 낚아챕니다.
const preventCtrlEvent = (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
        e.stopPropagation(); // 이벤트를 낚아채서 소멸시킴 (자식은 클릭이 된지 모름)
        e.preventDefault();
    }
};

let stubDragCachedCells = null;
let stubDragCachedRowIds = null;
let stubDragCachedField = null;

const refreshStubDragCellCache = (field) => {
    const cells = Array.from(document.querySelectorAll(`td[data-field="${field}"]`));
    stubDragCachedCells = cells;
    stubDragCachedRowIds = cells.map(c => c.getAttribute('data-row-id'));
    stubDragCachedField = field;
    return cells;
};

// 마우스를 클릭했을 때 (Capture 단계에서 수신)
const handleStubPointerDownCapture = (e, rowId, field) => {
    // 1. [포탈 버블링 방어] 
    if (isInsideElement(e.target, '.k-popup') || isInsideElement(e.target, '.k-list-container') || isInsideElement(e.target, '.k-animation-container') || isInsideElement(e.target, '.dp-dropdown-popup') || isInsideElement(e.target, '.dp-custom-popup')) {
        return;
    }

    // 2. [열려있는 다른 스터브 드롭다운 강제 닫기]
    closeAllOpenStubDropdowns();

    // 3. [캡처 차단]
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
        e.stopPropagation();
    }

    // 3. 상태 저장 및 초기화
    const idStr = String(rowId);
    const prevEnteredField = stubDragLastEnteredField;
    isDraggingStubGrid = true;
    stubDragStartId = idStr;
    stubDragLastEnteredId = idStr;
    stubDragLastEnteredField = field;
    stubDragHasMoved = false;

    const cells = refreshStubDragCellCache(field);

    // Shift + 클릭 범위 선택 (가상 스크롤 영역 밖 행까지 포함하도록 전체 순서 배열 우선 참조)
    if (e.shiftKey && stubDragLastClickedId) {
        const orderedIds = latestFilteredRowIdsCache.length > 0 ? latestFilteredRowIdsCache : stubDragCachedRowIds;
        const startIdx = orderedIds.indexOf(String(stubDragLastClickedId));
        const currentIdx = orderedIds.indexOf(idStr);
        if (startIdx !== -1 && currentIdx !== -1) {
            const min = Math.min(startIdx, currentIdx);
            const max = Math.max(startIdx, currentIdx);

            if (!e.ctrlKey && !e.metaKey) {
                stubDragSelectedIds.clear();
                document.querySelectorAll('.stub-cell-selected').forEach(el => el.classList.remove('stub-cell-selected'));
            }

            for (let i = min; i <= max; i++) {
                const rId = orderedIds[i];
                if (rId) stubDragSelectedIds.add(rId);
            }
            cells.forEach(cellEl => {
                const rId = cellEl.getAttribute('data-row-id');
                if (rId && stubDragSelectedIds.has(rId)) {
                    cellEl.classList.add('stub-cell-selected');
                }
            });
            stubDragBaseSelectedIds = new Set(stubDragSelectedIds);
            return;
        }
    }

    // 4. 단일 / 다중 선택 로직 분기
    const isMultiSelect = e.ctrlKey || e.metaKey;
    if (!isMultiSelect) {
        // [단일 클릭의 경우] - 같은 컬럼에서 이미 다중선택으로 칠해진 영역 안을 클릭한 경우만 초기화 우회 (다른 컬럼 클릭 시 초기화)
        if (!stubDragSelectedIds.has(idStr) || (prevEnteredField && prevEnteredField !== field)) {
            stubDragSelectedIds.clear();
            document.querySelectorAll('.stub-cell-selected').forEach(el => el.classList.remove('stub-cell-selected'));
        }
    } else if (stubDragSelectedIds.has(idStr)) {
        // [다중 클릭의 경우] - Ctrl 누르고 이미 파랗게 칠해진 것을 클릭하면 토글(해제) 처리
        stubDragSelectedIds.delete(idStr);
        e.currentTarget.classList.remove('stub-cell-selected');
        isDraggingStubGrid = false;
        stubDragBaseSelectedIds = new Set(stubDragSelectedIds);
        return;
    }

    // 5. 선택 상태 갱신
    stubDragBaseSelectedIds = new Set(stubDragSelectedIds);
    stubDragSelectedIds.add(idStr);
    e.currentTarget.classList.add('stub-cell-selected');
    stubDragLastClickedId = idStr;
};

// 마우스가 눌린 상태로 다른 셀을 훑고 지나갈 때 (드래그 다중 범위 선택)
const handleStubPointerEnter = (e, rowId, field) => {
    if (isDraggingStubGrid && stubDragStartId && e.currentTarget) {
        const idStr = String(rowId);
        if (idStr !== stubDragStartId) {
            stubDragHasMoved = true; // 최초 클릭 지점을 벗어났음을 기록 (= 단순 클릭이 아님)
        }
        if (stubDragLastEnteredId === idStr && stubDragLastEnteredField === field) {
            return;
        }
        stubDragLastEnteredId = idStr;
        stubDragLastEnteredField = field;

        let cells = (stubDragCachedCells && stubDragCachedField === field) ? stubDragCachedCells : refreshStubDragCellCache(field);
        let rowIds = stubDragCachedRowIds || [];
        let startIndex = rowIds.indexOf(String(stubDragStartId));
        let currentIndex = rowIds.indexOf(idStr);
        if (startIndex === -1 || currentIndex === -1) {
            cells = refreshStubDragCellCache(field);
            rowIds = stubDragCachedRowIds || [];
            startIndex = rowIds.indexOf(String(stubDragStartId));
            currentIndex = rowIds.indexOf(idStr);
        }

        if (startIndex !== -1 && currentIndex !== -1) {
            const min = Math.min(startIndex, currentIndex);
            const max = Math.max(startIndex, currentIndex);

            stubDragSelectedIds.clear();
            stubDragBaseSelectedIds.forEach(id => stubDragSelectedIds.add(id));

            for (let i = 0; i < cells.length; i++) {
                const el = cells[i];
                const rId = rowIds[i];
                if (i >= min && i <= max) {
                    el.classList.add('stub-cell-selected');
                    if (rId) stubDragSelectedIds.add(rId);
                } else if (!stubDragBaseSelectedIds.has(rId)) {
                    el.classList.remove('stub-cell-selected');
                }
            }
        }
    }
};

const getStubDragClasses = (rowId, field) => {
    return (stubDragSelectedIds.has(String(rowId)) && stubDragLastEnteredField === field) ? 'stub-cell-selected' : '';
};

const StatSettingCell = React.memo(({ dataItem, selectedValues, onUpdate }) => {
    // 1. Parse outer props
    const getParsedValues = useCallback((vals) => {
        return Array.isArray(vals) ? vals : (vals ? String(vals).split(',').map(s => s.trim()).filter(Boolean) : []);
    }, []);

    // 2. Local state for fast toggling without triggering KendoGrid renders
    const [selected, setSelected] = useState(() => getParsedValues(selectedValues));
    const [show, setShow] = useState(false);
    const anchor = useRef(null);
    const latestSelectedRef = useRef(selected);

    const closeSelf = useCallback(() => {
        setShow(false);
    }, []);

    // Sync from parent if changed externally while closed
    useEffect(() => {
        if (!show) {
            const parsed = getParsedValues(selectedValues);
            setSelected(parsed);
            latestSelectedRef.current = parsed;
        }
    }, [selectedValues, show, getParsedValues]);

    // Handle local toggle lightning-fast!
    const handleChange = (id, checked) => {
        setSelected(prev => {
            const next = checked ? [...prev, id] : prev.filter(v => v !== id);
            latestSelectedRef.current = next;
            return next;
        });
    };

    // Flush changes to parent
    const handleClose = useCallback(() => {
        setShow(false);
        if (activeStubDropdownCloseFn === closeSelf) {
            activeStubDropdownCloseFn = null;
        }
        const currentStr = latestSelectedRef.current.join(',');
        const originalStr = getParsedValues(selectedValues).join(',');
        if (currentStr !== originalStr) {
            onUpdate(dataItem, 'stat_summary', currentStr);
        }
    }, [selectedValues, getParsedValues, dataItem, onUpdate, closeSelf]);

    const handleOpen = useCallback(() => {
        closeAllOpenStubDropdowns();
        registerActiveStubDropdown(closeSelf);
        setShow(true);
    }, [closeSelf]);

    // 팝업 외부 클릭 및 스크롤 시 닫기
    useEffect(() => {
        if (!show) return;
        const handleClickOutside = (e) => {
            if (isInsideElement(e.target, '.k-popup') || isInsideElement(e.target, '.dp-custom-popup')) return;
            if (anchor.current && !anchor.current.contains(e.target)) {
                handleClose();
            }
        };
        const handleScroll = (e) => {
            if (e.target && (
                (e.target.classList && e.target.classList.contains('k-list-scroller')) ||
                (e.target.closest && e.target.closest('.dp-custom-popup'))
            )) {
                return;
            }
            handleClose();
        };
        document.addEventListener('mousedown', handleClickOutside, true);
        document.addEventListener('pointerdown', handleClickOutside, true);
        window.addEventListener('scroll', handleScroll, true);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside, true);
            document.removeEventListener('pointerdown', handleClickOutside, true);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, [show, handleClose]);

    let displayText = <span style={{ color: '#94a3b8', fontSize: '13px' }}></span>;
    if (selected.length > 0) {
        displayText = <span style={{ color: '#1e293b', fontSize: '13px' }}>{selected.join(',')}</span>;
    }

    return (
        <td
            data-field="stat_summary"
            data-row-id={dataItem._row_id}
            onPointerDownCapture={e => handleStubPointerDownCapture(e, dataItem._row_id, 'stat_summary')}
            onPointerEnter={e => handleStubPointerEnter(e, dataItem._row_id, 'stat_summary')}
            onMouseDownCapture={preventCtrlEvent}
            onClickCapture={preventCtrlEvent}
            onMouseDown={e => e.stopPropagation()}
            draggable={true}
            onDragStart={e => { e.stopPropagation(); e.preventDefault(); }}
            className={getStubDragClasses(dataItem._row_id, 'stat_summary')}
            style={{ padding: '1px 4px', verticalAlign: 'middle', userSelect: 'none' }}
        >
            <div
                ref={anchor}
                className={`dp-mini-dropdown k-dropdownlist k-picker k-picker-md k-rounded-md k-picker-solid ${show ? 'k-focus' : ''}`}
                style={{ width: '100%', height: '22px', cursor: 'pointer', display: 'flex', alignItems: 'center', paddingRight: '2px' }}
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (show) handleClose();
                    else handleOpen();
                }}
            >
                <div className="k-input-inner" style={{ flex: 1, padding: '0 4px', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', justifyContent: 'flex-start', overflow: 'hidden' }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block', width: '100%', textAlign: 'left' }}>
                        {displayText}
                    </span>
                </div>
                <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', paddingRight: '2px', flexShrink: 0, pointerEvents: 'none' }}>
                    <ChevronDown size={14} strokeWidth={2.2} color="var(--srt-primary-600)" />
                </span>
            </div>
            {show && (
                <Popup anchor={anchor.current} show={show} animate={false} popupClass="k-list-container k-popup k-group k-reset dp-custom-popup" style={{ minWidth: anchor.current?.offsetWidth, marginTop: '4px', zIndex: 100000 }}>
                    <div className="k-list-scroller" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                        <ul className="k-list k-reset">
                            {STAT_OPTIONS.map(itemData => {
                                const isChecked = selected.includes(itemData.id);
                                return (
                                    <li
                                        key={itemData.id}
                                        className="k-list-item dp-custom-list-item"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleChange(itemData.id, !isChecked);
                                        }}
                                    >
                                        <label className="dp-checkbox-label" style={{ margin: '0 8px 0 0', pointerEvents: 'none', display: 'flex', alignItems: 'center' }}>
                                            <input type="checkbox" className="dp-checkbox-input" checked={isChecked} readOnly />
                                            <span className="dp-checkbox-box" />
                                        </label>
                                        <span style={{ fontSize: '12px', color: '#1e293b' }}>{itemData.label}</span>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                </Popup>
            )}
        </td>
    );
});

const getQuestionTypeInfo = (type) => {
    const rawType = type?.toLowerCase() || '';
    let color = 'dummy';
    let displayType = type;

    if (rawType === 'single') { color = 'single'; }
    else if (rawType === 'multi') { color = 'multi'; }
    else if (rawType === 'rank') { color = 'rank'; }
    else if (rawType === 'minrank') { color = 'minrank'; }
    else if (rawType === 'maxrank') { color = 'maxrank'; }
    else if (rawType === 'scale') { color = 'scale'; }
    else if (rawType === 'dummy') { color = 'dummy'; }
    else if (rawType === 'custom') { color = 'custom'; }
    else if (rawType.includes('문자')) { color = 'open-text'; displayType = 'open(문자)'; }
    else if (rawType.includes('숫자')) { color = 'open-num'; displayType = 'open(숫자)'; }
    else if (rawType.includes('open')) { color = 'open-text'; displayType = 'open'; }

    return { color, displayType };
};

const VAR_TYPE_OPTIONS = ['single', 'multi', 'rank', 'scale', 'open(문자)', 'open(숫자)'];

const canUseScalePreset = (type) => {
    const t = String(type || '').toLowerCase();
    if (t === 'summary' || t === 'custom') return false;
    return t === 'scale';
};

const canUseRankPreset = (type) => {
    const t = String(type || '').toLowerCase();
    if (t === 'summary' || t === 'custom') return false;
    return t === 'rank' || t === 'minrank' || t === 'maxrank' || t === 'multi';
};

const canUseStatPreset = (type) => {
    const t = String(type || '').toLowerCase();
    return t === 'open(숫자)' || t === 'double' || t === 'open-num';
};

const canUseGroupPreset = (type) => {
    const t = String(type || '').toLowerCase();
    if (t === 'summary' || t === 'custom') return false;
    return true;
};

// 막혀있는 셀을 위한 스타일
const DISABLED_CELL_STYLE = {
    textAlign: 'center',
    verticalAlign: 'middle',
    backgroundColor: '#eaedf1',
    color: '#94a3b8',
    userSelect: 'none'
};

// HMR 시 훅 개수 변경 없이 최신 프리셋 및 페이지별 base_variables 목록을 참조하기 위한 캐시
let latestRankPresetsCache = [];
let latestFilteredRowIdsCache = [];
const latestBaseVarIdsByPage = new Map();

// Undo/Redo 히스토리 직렬화 시 수천 개 하위 info 전체 JSON.stringify 병목 제거용 WeakMap 시그니처 캐시
const stubRowSigCache = new WeakMap();
const nestedObjUidCache = new WeakMap();
let nextNestedObjUid = 1;
const getNestedObjUid = (obj) => {
    if (!obj || typeof obj !== 'object') return String(obj ?? '');
    let uid = nestedObjUidCache.get(obj);
    if (!uid) {
        uid = nextNestedObjUid++;
        nestedObjUidCache.set(obj, uid);
    }
    return uid;
};
const computeStubsHistorySignature = (rows) => {
    if (!Array.isArray(rows) || rows.length === 0) return '';
    const parts = new Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!r || typeof r !== 'object') {
            parts[i] = '';
            continue;
        }
        let sig = stubRowSigCache.get(r);
        if (!sig) {
            const xStr = Array.isArray(r.x_info) ? r.x_info.join(',') : String(r.x_info ?? '');
            sig = `${r._row_id}|${r.recoded_var_id}|${r.var_label ?? ''}|${r.is_hidden ? 1 : 0}|${r._sync_status ?? ''}|${r.sort_mode ?? ''}|${r.var_type ?? ''}|${r.condition ?? ''}|${xStr}|${r.group_preset_name ?? ''}|${r.stat_summary ?? ''}|${r.scale_preset_name ?? ''}|${r.rank_preset_name ?? ''}|i:${getNestedObjUid(r.info)}|ro:${getNestedObjUid(r.rank_outputs)}`;
            stubRowSigCache.set(r, sig);
        }
        parts[i] = sig;
    }
    return parts.join('\n');
};

const addBaseVarIdToSet = (set, rawId) => {
    if (!rawId) return;
    const s = String(rawId).trim();
    if (!s) return;
    set.add(s);
    set.add(s.toUpperCase());
};

const hasBaseVarIdInSet = (set, rawId) => {
    if (!set || set.size === 0 || !rawId) return true;
    const s = String(rawId).trim();
    return set.has(s) || set.has(s.toUpperCase());
};

// 프리셋 배열/맵 정규화 (객체 맵 형태, preset_id/key 필드 호환 + table/detail 상세 조합 병합)
const normalizePresetList = (rawData, detailList = []) => {
    let baseList = [];
    if (Array.isArray(rawData)) {
        baseList = rawData.map(item => {
            if (typeof item === 'object' && item !== null) {
                const resolvedId = item.id ?? item.preset_id ?? item.key ?? item.code ?? item.value ?? item.name ?? item.label ?? '';
                const resolvedLabel = item.label ?? item.name ?? item.preset_name ?? item.title ?? item.text ?? resolvedId;
                return { ...item, id: String(resolvedId), label: String(resolvedLabel) };
            }
            return { id: String(item ?? ''), label: String(item ?? '') };
        });
    } else if (rawData && typeof rawData === 'object') {
        baseList = Object.entries(rawData).map(([k, v]) => {
            if (typeof v === 'object' && v !== null) {
                const resolvedId = v.id ?? v.preset_id ?? v.key ?? v.code ?? v.value ?? k;
                const resolvedLabel = v.label ?? v.name ?? v.preset_name ?? v.title ?? v.text ?? resolvedId;
                return { ...v, id: String(resolvedId), label: String(resolvedLabel) };
            }
            return { id: String(k), label: String(v ?? k) };
        });
    }

    const detailArr = Array.isArray(detailList) ? detailList : [];
    if (detailArr.length === 0) return baseList;

    const detailById = new Map();
    const detailByName = new Map();
    detailArr.forEach(d => {
        if (!d || typeof d !== 'object') return;
        const dId = String(d.id ?? d.preset_id ?? '').trim();
        const dName = String(d.name ?? d.label ?? d.preset_name ?? '').trim();
        if (dId) detailById.set(dId, d);
        if (dName) detailByName.set(dName, d);
    });

    if (baseList.length === 0) {
        return detailArr.map(d => {
            if (typeof d === 'object' && d !== null) {
                const resolvedId = d.id ?? d.preset_id ?? d.name ?? d.label ?? '';
                const resolvedLabel = d.label ?? d.name ?? d.preset_name ?? resolvedId;
                return { ...d, id: String(resolvedId), label: String(resolvedLabel) };
            }
            return d;
        });
    }

    return baseList.map(p => {
        if (!p || typeof p !== 'object') return p;
        const pId = String(p.id ?? p.preset_id ?? p.key ?? p.code ?? p.value ?? '').trim();
        const pName = String(p.label ?? p.name ?? p.preset_name ?? '').trim();
        const detail = (pId && detailById.get(pId)) || (pName && detailByName.get(pName));
        if (!detail) return p;
        const mergedId = p.id ?? p.preset_id ?? detail.id ?? pId;
        const mergedLabel = p.label ?? p.name ?? detail.label ?? detail.name ?? mergedId;
        return {
            ...detail,
            ...p,
            id: String(mergedId),
            label: String(mergedLabel),
            combinations: p.combinations ?? detail.combinations,
            ranks: p.ranks ?? detail.ranks,
            options: p.options ?? detail.options,
            groups: p.groups ?? detail.groups,
        };
    });
};

// 단일 rank_output 항목에서 순위 조합 문자열("1", "2", "1+2", "1+3" 등)과 시작/끝 순위를 손실 없이 추출
const parseRankOutputSpec = (out) => {
    if (!out || typeof out !== 'object') {
        return { rankIdStr: '1', startRank: 1, endRank: 1 };
    }

    if (out._manual_range && out.start_rank !== undefined && out.end_rank !== undefined) {
        const start = Math.min(Number(out.start_rank) || 1, Number(out.end_rank) || 1);
        const end = Math.max(Number(out.start_rank) || 1, Number(out.end_rank) || 1);
        const rankIdStr = start === end
            ? `${start}`
            : Array.from({ length: end - start + 1 }, (_, i) => start + i).join('+');
        return { rankIdStr, startRank: start, endRank: end };
    }

    const rawExpr = typeof out.rank_output === 'string' || typeof out.rank_output === 'number'
        ? String(out.rank_output).trim()
        : '';
    if (rawExpr && /^[0-9]+(\+[0-9]+)*$/.test(rawExpr)) {
        const nums = rawExpr.split('+').map(Number).filter(n => !isNaN(n) && n > 0);
        if (nums.length > 0) {
            return {
                rankIdStr: nums.join('+'),
                startRank: Math.min(...nums),
                endRank: Math.max(...nums),
            };
        }
    }

    const arrRanks = Array.isArray(out.ranks) ? out.ranks : (Array.isArray(out.values) ? out.values : null);
    if (arrRanks && arrRanks.length > 0) {
        const nums = arrRanks.map(Number).filter(n => !isNaN(n) && n > 0).sort((a, b) => a - b);
        if (nums.length > 0) {
            return {
                rankIdStr: nums.join('+'),
                startRank: nums[0],
                endRank: nums[nums.length - 1],
            };
        }
    }

    const sRank = Number(out.start_rank) || Number(out.rank) || 1;
    const eRank = Number(out.end_rank) || sRank;
    const start = Math.min(sRank, eRank);
    const end = Math.max(sRank, eRank);
    const rankIdStr = start === end
        ? `${start}`
        : Array.from({ length: end - start + 1 }, (_, i) => start + i).join('+');
    return { rankIdStr, startRank: start, endRank: end };
};

// 순위 프리셋 객체에서 조합 목록 추출 (정확한 조합이 정의된 경우 반환, 내장 누적 패턴 보조 지원)
const extractCombinationsFromRankPreset = (preset, fallbackValue = '') => {
    const rawCombos = preset && typeof preset === 'object'
        ? (Array.isArray(preset.combinations) && preset.combinations.length > 0
            ? preset.combinations
            : (Array.isArray(preset.rank_outputs) && preset.rank_outputs.length > 0
                ? preset.rank_outputs
                : (Array.isArray(preset.outputs) && preset.outputs.length > 0
                    ? preset.outputs
                    : (Array.isArray(preset.ranks) && preset.ranks.length > 0 ? preset.ranks : null))))
        : null;

    if (rawCombos) {
        const specs = [];
        rawCombos.forEach(entry => {
            if (typeof entry === 'string' || typeof entry === 'number') {
                const cleaned = String(entry).trim();
                const nums = cleaned.split('+').map(s => Number(s.trim())).filter(n => !isNaN(n) && n > 0);
                if (nums.length > 0) {
                    specs.push({
                        rankIdStr: nums.join('+'),
                        startRank: Math.min(...nums),
                        endRank: Math.max(...nums),
                    });
                }
            } else if (Array.isArray(entry)) {
                const nums = entry.map(Number).filter(n => !isNaN(n) && n > 0).sort((a, b) => a - b);
                if (nums.length > 0) {
                    specs.push({
                        rankIdStr: nums.join('+'),
                        startRank: nums[0],
                        endRank: nums[nums.length - 1],
                    });
                }
            } else if (entry && typeof entry === 'object') {
                specs.push(parseRankOutputSpec(entry));
            }
        });
        if (specs.length > 0) return specs;
    }

    // 내장 프리셋에 combinations가 생략되어 내려온 경우 이름 패턴("2순위 누적" ~ "10순위 누적") 보조 추론
    const nameCandidates = [
        preset && typeof preset === 'object' ? (preset.label ?? preset.name ?? preset.preset_name ?? '') : '',
        preset && typeof preset === 'object' ? (preset.id ?? preset.preset_id ?? '') : '',
        fallbackValue || ''
    ].map(v => String(v || '').trim()).filter(Boolean);

    for (const cand of nameCandidates) {
        const cumMatch = cand.match(/^([1-9]|10)\s*순위\s*누적$/);
        if (cumMatch) {
            const maxN = Number(cumMatch[1]);
            return Array.from({ length: maxN }, (_, k) => {
                const end = k + 1;
                const rankIdStr = end === 1 ? '1' : Array.from({ length: end }, (__, j) => j + 1).join('+');
                return { rankIdStr, startRank: 1, endRank: end };
            });
        }
    }

    return null;
};

const findMatchingPreset = (presets, value) => {
    if (!value || !Array.isArray(presets)) return null;
    const target = String(value);
    const targetTrimmed = target.trim();
    const targetCompact = targetTrimmed.replace(/\s+/g, '');
    return (
        presets.find(p => {
            if (!p || typeof p !== 'object') return String(p) === target || String(p).trim() === targetTrimmed;
            const pId = String(p.id ?? p.preset_id ?? p.key ?? p.code ?? p.value ?? '');
            const pName = String(p.label ?? p.name ?? p.preset_name ?? '');
            return pId === target || pId.trim() === targetTrimmed || pName === target || pName.trim() === targetTrimmed;
        }) ||
        presets.find(p => {
            if (!p || typeof p !== 'object') return String(p).replace(/\s+/g, '') === targetCompact;
            const pId = String(p.id ?? p.preset_id ?? p.key ?? p.code ?? p.value ?? '').replace(/\s+/g, '');
            const pName = String(p.label ?? p.name ?? p.preset_name ?? '').replace(/\s+/g, '');
            return (pId && pId === targetCompact) || (pName && pName === targetCompact);
        }) ||
        null
    );
};

// 순위 프리셋 변경 시 이전 프리셋의 rank_outputs(예: 3순위누적)가 남아 되돌아가는 문제 방지
const syncRowOnPresetUpdate = (row, field, value, rankPresetsList) => {
    const updated = { ...row, [field]: value };
    if (field === 'rank_preset_name') {
        updated._rank_preset_changed = true;
        updated._manual_rank_outputs = false;
        if (Array.isArray(updated.customized_fields) && updated.customized_fields.length > 0) {
            updated.customized_fields = updated.customized_fields.filter(
                f => f !== 'rank_outputs' && f !== 'rank_preset_id'
            );
        }
        const effRecodedId = String(updated.recoded_var_id || '').trim();
        if (!value) {
            updated.rank_outputs = [];
        } else {
            const matchedPreset = findMatchingPreset(rankPresetsList, value);
            const combos = extractCombinationsFromRankPreset(matchedPreset, value);
            if (combos && effRecodedId) {
                updated.rank_outputs = combos.map(spec => ({
                    start_rank: spec.startRank,
                    end_rank: spec.endRank,
                    rank_output: spec.rankIdStr,
                    recoded_var_id: `${effRecodedId}_(${spec.rankIdStr})`,
                    parent_stub_id: effRecodedId,
                    source_var_id: updated.source_var_id ?? null,
                }));
            } else {
                // 프리셋 조합 정보가 프론트에 없으면 빈 배열로 비워 이전 프리셋(3순위누적 등) 출력이 전송되지 않도록 함
                updated.rank_outputs = [];
            }
        }
    } else if (field === 'scale_preset_name' || field === 'group_preset_name' || field === 'stat_summary') {
        if (Array.isArray(updated.customized_fields) && updated.customized_fields.length > 0) {
            updated.customized_fields = updated.customized_fields.filter(f => f !== 'info');
        }
    }
    return updated;
};

const SELECTABLE_PRESET_FIELDS = new Set(['x_info', 'group_preset_name', 'scale_preset_name', 'rank_preset_name']);

const buildPresetMeta = (presets) => {
    const options = [{ text: "미설정", id: "" }];
    const exactMap = new Map([["", options[0]], ["미설정", options[0]]]);
    const trimmedMap = new Map();
    const compactMap = new Map();

    if (presets && Array.isArray(presets)) {
        presets.forEach(p => {
            const text = String(typeof p === 'object' ? (p.label ?? p.name ?? p.preset_name ?? p.id ?? p.preset_id ?? 'Unknown') : p);
            const id = String(typeof p === 'object' ? (p.id ?? p.preset_id ?? p.key ?? p.code ?? p.value ?? text) : p);
            const opt = { text, id };
            options.push(opt);

            if (!exactMap.has(id)) exactMap.set(id, opt);
            if (!exactMap.has(text)) exactMap.set(text, opt);

            const idTrim = id.trim();
            const textTrim = text.trim();
            if (idTrim && !trimmedMap.has(idTrim)) trimmedMap.set(idTrim, opt);
            if (textTrim && !trimmedMap.has(textTrim)) trimmedMap.set(textTrim, opt);

            const idComp = idTrim.replace(/\s+/g, '');
            const textComp = textTrim.replace(/\s+/g, '');
            if (idComp && !compactMap.has(idComp)) compactMap.set(idComp, opt);
            if (textComp && !compactMap.has(textComp)) compactMap.set(textComp, opt);
        });
    }
    return { options, exactMap, trimmedMap, compactMap };
};

// --- 공통 컴포넌트: 프리셋 드롭다운 셀 ---
const PresetDropdownCell = React.memo(({ field, dataItem, presetMeta, presets, onChange }) => {
    const [show, setShow] = useState(false);
    const anchor = useRef(null);
    const val = dataItem[field];

    const closeSelf = useCallback(() => {
        setShow(false);
    }, []);

    const handleOpen = useCallback(() => {
        closeAllOpenStubDropdowns();
        registerActiveStubDropdown(closeSelf);
        setShow(true);
    }, [closeSelf]);

    const handleClose = useCallback(() => {
        setShow(false);
        if (activeStubDropdownCloseFn === closeSelf) {
            activeStubDropdownCloseFn = null;
        }
    }, [closeSelf]);

    // 팝업 외부 클릭 및 스크롤 시 닫기
    useEffect(() => {
        if (!show) return;
        const handleClickOutside = (e) => {
            if (isInsideElement(e.target, '.k-popup') || isInsideElement(e.target, '.dp-custom-popup')) return;
            if (anchor.current && !anchor.current.contains(e.target)) {
                handleClose();
            }
        };
        const handleScroll = (e) => {
            if (e.target && (
                (e.target.classList && e.target.classList.contains('k-list-scroller')) ||
                (e.target.closest && e.target.closest('.dp-custom-popup'))
            )) {
                return;
            }
            handleClose();
        };
        document.addEventListener('mousedown', handleClickOutside, true);
        document.addEventListener('pointerdown', handleClickOutside, true);
        window.addEventListener('scroll', handleScroll, true);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside, true);
            document.removeEventListener('pointerdown', handleClickOutside, true);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, [show, handleClose]);

    const fallbackMeta = useMemo(() => (presetMeta ? null : buildPresetMeta(presets)), [presetMeta, presets]);
    const meta = presetMeta || fallbackMeta;
    const options = meta.options;

    const valStr = String(val ?? '');
    let selectedItem = meta.exactMap.get(valStr);
    if (!selectedItem && valStr) {
        const valTrimmed = valStr.trim();
        if (valTrimmed) {
            selectedItem = meta.trimmedMap.get(valTrimmed) || meta.compactMap.get(valTrimmed.replace(/\s+/g, ''));
        }
    }
    if (!selectedItem) selectedItem = options[0];
    const displayText = selectedItem && selectedItem.id ? selectedItem.text : '';

    const isSelectable = SELECTABLE_PRESET_FIELDS.has(field);

    return (
        <td
            data-field={field}
            data-row-id={dataItem._row_id}
            onPointerDownCapture={isSelectable ? e => handleStubPointerDownCapture(e, dataItem._row_id, field) : undefined}
            onPointerEnter={isSelectable ? e => handleStubPointerEnter(e, dataItem._row_id, field) : undefined}
            onMouseDownCapture={isSelectable ? preventCtrlEvent : undefined}
            onClickCapture={isSelectable ? preventCtrlEvent : undefined}
            onMouseDown={isSelectable ? e => { if (e.ctrlKey || e.metaKey || e.shiftKey) e.stopPropagation(); } : undefined}
            draggable={isSelectable ? true : undefined}
            onDragStart={isSelectable ? e => { e.stopPropagation(); e.preventDefault(); } : undefined}
            className={isSelectable ? getStubDragClasses(dataItem._row_id, field) : ''}
            style={{ padding: '1px 4px', verticalAlign: 'middle', userSelect: 'none' }}
        >
            <div
                ref={anchor}
                className={`dp-mini-dropdown k-dropdownlist k-picker k-picker-md k-rounded-md k-picker-solid ${show ? 'k-focus' : ''}`}
                style={{ width: '100%', height: '22px', cursor: 'pointer', display: 'flex', alignItems: 'center', paddingRight: '2px' }}
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (show) handleClose();
                    else handleOpen();
                }}
            >
                <div className="k-input-inner" style={{ flex: 1, padding: '0 4px', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', justifyContent: 'flex-start', overflow: 'hidden' }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block', width: '100%', textAlign: 'left', fontSize: '13px', color: displayText ? '#1e293b' : '#94a3b8' }}>
                        {displayText}
                    </span>
                </div>
                <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', paddingRight: '2px', flexShrink: 0, pointerEvents: 'none' }}>
                    <ChevronDown size={14} strokeWidth={2.2} color="var(--srt-primary-600)" />
                </span>
            </div>
            {show && (
                <Popup anchor={anchor.current} show={show} animate={false} popupClass="k-list-container k-popup k-group k-reset dp-custom-popup" style={{ minWidth: Math.max(anchor.current?.offsetWidth || 0, 160), maxWidth: '260px', marginTop: '4px', zIndex: 100000 }}>
                    <div className="k-list-scroller" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                        <ul className="k-list k-reset">
                            {options.map(item => {
                                const isSelected = String(item.id) === String(selectedItem.id);
                                return (
                                    <li
                                        key={item.id}
                                        className={`k-list-item dp-custom-list-item ${isSelected ? 'k-selected' : ''}`}
                                        style={{
                                            backgroundColor: isSelected ? 'var(--srt-primary-50)' : 'transparent',
                                            fontWeight: isSelected ? 600 : 400,
                                            color: isSelected ? 'var(--srt-primary-600)' : '#1e293b',
                                            whiteSpace: 'normal',
                                            wordBreak: 'break-all',
                                            lineHeight: 1.4,
                                            padding: '6px 10px'
                                        }}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onChange(dataItem, field, item.id);
                                            handleClose();
                                        }}
                                    >
                                        <span style={{ fontSize: '12px', whiteSpace: 'normal', wordBreak: 'break-all', display: 'block', width: '100%' }}>{item.text}</span>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                </Popup>
            )}
        </td>
    );
});

// --- 텍스트 편집 셀: 자체 로컬 state로 타이핑 즉각 반응, onBlur에만 stubs 업데이트 ---
const TextEditCell = React.memo(({ dataItem, field, onUpdate, align = 'left', placeholder = '', displayValue = '' }) => {
    const [isEditing, setIsEditing] = useState(false);
    const effectiveVal = displayValue || String(dataItem[field] ?? '');
    const [localVal, setLocalVal] = useState(effectiveVal);
    const context = useContext(TableStepContext);

    // 외부에서 dataItem 또는 displayValue가 바뀔 때만 동기화 (편집 중에는 무시)
    useEffect(() => {
        if (!isEditing) setLocalVal(displayValue || String(dataItem[field] ?? ''));
    }, [dataItem.source_var_id, dataItem[field], displayValue, isEditing]);

    const commit = () => {
        setIsEditing(false);
        const currentEffective = displayValue || String(dataItem[field] ?? '');
        if (localVal !== currentEffective) onUpdate(dataItem, field, localVal);
    };

    const handlePaste = (e) => {
        const clipboardData = e.clipboardData.getData('Text');
        if (!clipboardData) return;

        const hasNewline = /\r|\n/.test(clipboardData);
        const hasTab = clipboardData.includes('\t');

        // 단일 텍스트(줄바꿈이나 탭이 없는 일반 글자 붙여넣기)는 브라우저 기본 동작(커서 위치 삽입)에 맡김
        if (!hasNewline && !hasTab) {
            return;
        }

        e.preventDefault();

        let lines = clipboardData.split(/\r?\n/);
        if (lines.length > 0 && lines[lines.length - 1] === '') {
            lines.pop();
        }
        if (lines.length === 0) return;

        if (context && context.stubs) {
            const { stubs, setStubs, onUnsavedChange } = context;
            const startIdx = stubs.findIndex(item => item._row_id === dataItem._row_id);
            if (startIdx !== -1) {
                const updated = stubs.map((item, idx) => {
                    if (idx >= startIdx) {
                        const offset = idx - startIdx;
                        const lineVal = lines[offset];
                        if (lineVal !== undefined) {
                            return {
                                ...item,
                                [field]: lineVal.trim()
                            };
                        }
                    }
                    return item;
                });
                setStubs(updated);
                if (onUnsavedChange) onUnsavedChange(true);
                setIsEditing(false);
            }
        }
    };

    if (isEditing) {
        return (
            <td style={{ padding: '1px 4px', verticalAlign: 'middle' }}>
                <input
                    autoFocus
                    placeholder={placeholder}
                    value={localVal}
                    onChange={e => setLocalVal(e.target.value)}
                    onBlur={commit}
                    onPaste={handlePaste}
                    onKeyDown={e => {
                        if (e.key === 'Enter') e.target.blur();
                        if (e.key === 'Escape') { setLocalVal(displayValue || String(dataItem[field] ?? '')); setIsEditing(false); }
                    }}
                    style={{ width: '100%', border: '1px solid var(--srt-primary-500)', borderRadius: '2px', padding: '0 5px', fontSize: '13px', height: '22px', outline: 'none', boxSizing: 'border-box' }}
                />
            </td>
        );
    }

    return (
        <td
            title={displayValue || localVal}
            onClick={() => {
                setLocalVal(displayValue || String(dataItem[field] ?? ''));
                setIsEditing(true);
            }}
            style={{
                padding: '0 8px', fontSize: '13px', verticalAlign: 'middle', cursor: 'text', textAlign: align,
                color: (displayValue || localVal) ? '#1e293b' : '#94a3b8', userSelect: 'none',
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '1px',
                opacity: field === 'var_label' && dataItem.is_hidden ? 0.5 : 1
            }}
        >
            {displayValue || localVal || (placeholder ? <span style={{ fontSize: '11px', opacity: 0.7 }}>{placeholder}</span> : '-')}
        </td>
    );
});

// --- 유형 선택 드롭다운 셀 (Kendo DropDownList 연동) ---
const TypeEditCell = React.memo(({ dataItem, onUpdate }) => {
    const [show, setShow] = useState(false);
    const anchor = useRef(null);
    const val = dataItem.var_type || '';
    const isNew = String(dataItem.source_var_id).startsWith('new_');

    const closeSelf = useCallback(() => {
        setShow(false);
    }, []);

    const handleOpen = useCallback(() => {
        closeAllOpenStubDropdowns();
        registerActiveStubDropdown(closeSelf);
        setShow(true);
    }, [closeSelf]);

    const handleClose = useCallback(() => {
        setShow(false);
        if (activeStubDropdownCloseFn === closeSelf) {
            activeStubDropdownCloseFn = null;
        }
    }, [closeSelf]);

    useEffect(() => {
        if (!show) return;
        const handleClickOutside = (e) => {
            if (isInsideElement(e.target, '.k-popup') || isInsideElement(e.target, '.dp-custom-popup')) return;
            if (anchor.current && !anchor.current.contains(e.target)) {
                handleClose();
            }
        };
        const handleScroll = (e) => {
            if (e.target && (
                (e.target.classList && e.target.classList.contains('k-list-scroller')) ||
                (e.target.closest && e.target.closest('.dp-custom-popup'))
            )) {
                return;
            }
            handleClose();
        };
        document.addEventListener('mousedown', handleClickOutside, true);
        document.addEventListener('pointerdown', handleClickOutside, true);
        window.addEventListener('scroll', handleScroll, true);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside, true);
            document.removeEventListener('pointerdown', handleClickOutside, true);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, [show, handleClose]);

    if (isNew) {
        return (
            <td
                data-field="var_type"
                data-row-id={dataItem.source_var_id}
                style={{ padding: '1px 4px', verticalAlign: 'middle', userSelect: 'none' }}
            >
                <div
                    ref={anchor}
                    className={`dp-mini-dropdown k-dropdownlist k-picker k-picker-md k-rounded-md k-picker-solid ${show ? 'k-focus' : ''}`}
                    style={{ width: '100%', height: '22px', cursor: 'pointer', display: 'flex', alignItems: 'center', paddingRight: '2px' }}
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (show) handleClose();
                        else handleOpen();
                    }}
                >
                    <div className="k-input-inner" style={{ flex: 1, padding: '0 4px', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', justifyContent: 'flex-start', overflow: 'hidden' }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block', width: '100%', textAlign: 'left', fontSize: '13px', color: '#1e293b' }}>
                            {val}
                        </span>
                    </div>
                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', paddingRight: '2px', flexShrink: 0, pointerEvents: 'none' }}>
                        <ChevronDown size={14} strokeWidth={2.2} color="var(--srt-primary-600)" />
                    </span>
                </div>
                {show && (
                    <Popup anchor={anchor.current} show={show} animate={false} popupClass="k-list-container k-popup k-group k-reset dp-custom-popup" style={{ minWidth: anchor.current?.offsetWidth, marginTop: '4px', zIndex: 100000 }}>
                        <div className="k-list-scroller" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                            <ul className="k-list k-reset">
                                {VAR_TYPE_OPTIONS.map(opt => {
                                    const isSelected = opt === val;
                                    return (
                                        <li
                                            key={opt}
                                            className={`k-list-item dp-custom-list-item ${isSelected ? 'k-selected' : ''}`}
                                            style={{
                                                backgroundColor: isSelected ? 'var(--srt-primary-50)' : 'transparent',
                                                fontWeight: isSelected ? 600 : 400,
                                                color: isSelected ? 'var(--srt-primary-600)' : '#1e293b'
                                            }}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onUpdate(dataItem, 'var_type', opt);
                                                handleClose();
                                            }}
                                        >
                                            <span style={{ fontSize: '12px' }}>{opt}</span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    </Popup>
                )}
            </td>
        );
    }

    if (val === 'summary') {
        const sKind = dataItem.summary_kind || (String(dataItem.recoded_var_id || '').startsWith('summary_combo_') ? 'combo' : (dataItem.type === 'statistics' ? 'open' : 'scale'));
        const badgeLabel = sKind === 'combo' ? '조합요약' : (sKind === 'open' ? '숫자요약' : '척도요약');
        const badgeStyle = sKind === 'combo'
            ? { background: 'var(--srt-primary-50, #eff6ff)', color: 'var(--srt-primary-700, #1d4ed8)', border: '1px solid var(--srt-primary-200, #bfdbfe)' }
            : (sKind === 'open'
                ? { background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }
                : { background: '#f5f3ff', color: '#6d28d9', border: '1px solid #ddd6fe' });
        return (
            <td
                data-field="var_type"
                data-row-id={dataItem.source_var_id}
                style={{ textAlign: 'center', verticalAlign: 'middle', userSelect: 'none' }}
            >
                <span style={{
                    display: 'inline-block',
                    padding: '1px 7px',
                    borderRadius: '4px',
                    fontSize: '11px',
                    fontWeight: 700,
                    lineHeight: 1.35,
                    ...badgeStyle
                }}>
                    {badgeLabel}
                </span>
            </td>
        );
    }

    const { color, displayType } = getQuestionTypeInfo(val);

    return (
        <td
            data-field="var_type"
            data-row-id={dataItem.source_var_id}
            style={{ textAlign: 'center', verticalAlign: 'middle', userSelect: 'none' }}
        >
            <span className={`question-type-badge ${color}`}>{displayType}</span>
        </td>
    );
});

const VisibilityCell = React.memo(({ dataItem, onUpdate }) => {
    const isHidden = dataItem.is_hidden;
    const handleToggleVisibility = (e) => {
        e.preventDefault();
        e.stopPropagation();
        onUpdate(dataItem, 'is_hidden', !isHidden);
    };
    return (
        <td
            data-field="is_hidden"
            data-row-id={dataItem._row_id}
            onPointerDownCapture={e => handleStubPointerDownCapture(e, dataItem._row_id, 'is_hidden')}
            onPointerEnter={e => handleStubPointerEnter(e, dataItem._row_id, 'is_hidden')}
            onMouseDownCapture={preventCtrlEvent}
            onClickCapture={preventCtrlEvent}
            onMouseDown={e => e.stopPropagation()}
            draggable={true}
            onDragStart={e => { e.stopPropagation(); e.preventDefault(); }}
            className={getStubDragClasses(dataItem._row_id, 'is_hidden')}
            onClick={handleToggleVisibility}
            style={{
                textAlign: 'center',
                verticalAlign: 'middle',
                cursor: 'pointer',
                userSelect: 'none',
                padding: '1px 4px'
            }}
            title={isHidden ? "숨김 해제" : "숨김 처리"}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '24px', color: isHidden ? '#94a3b8' : 'var(--srt-primary-500)' }}>
                {isHidden ? <EyeOff size={16} /> : <Eye size={16} />}
            </div>
        </td>
    );
});

const VarIdCell = React.memo(({ displayId, isHidden, syncStatus }) => (
    <td
        data-field="recoded_var_id"
        className="dp-var-id-cell"
        title={syncStatus === 'deleted' ? `${displayId} (데이터맵에서 삭제됨 · 저장 시 반영)` : (syncStatus === 'added' ? `${displayId} (데이터맵 신규 추가 · 저장 시 반영)` : displayId)}
        style={{
            padding: '0 8px',
            fontSize: '13px',
            verticalAlign: 'middle',
            textAlign: 'left',
            color: syncStatus === 'deleted' ? '#dc2626' : '#1e293b',
            userSelect: 'text',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            maxWidth: '1px',
            opacity: isHidden ? 0.5 : 1
        }}
    >
        {syncStatus ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0, overflow: 'hidden' }}>
                <span style={{
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    paddingRight: '2px',
                    textDecoration: syncStatus === 'deleted' ? 'line-through' : 'none',
                    fontSize: '13px'
                }}>
                    {displayId || '-'}
                </span>
                {syncStatus === 'added' && (
                    <span style={{
                        flexShrink: 0,
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '1px 5px',
                        borderRadius: '3px',
                        backgroundColor: '#dcfce7',
                        color: '#15803d',
                        border: '1px solid #86efac',
                        lineHeight: 1.2
                    }}>
                        추가
                    </span>
                )}
                {syncStatus === 'deleted' && (
                    <span style={{
                        flexShrink: 0,
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '1px 5px',
                        borderRadius: '3px',
                        backgroundColor: '#fee2e2',
                        color: '#dc2626',
                        border: '1px solid #fca5a5',
                        lineHeight: 1.2
                    }}>
                        삭제예정
                    </span>
                )}
            </div>
        ) : (
            displayId || '-'
        )}
    </td>
));

const DetailBtnCell = React.memo(({ dataItem, onOpenModal, onJumpSummaryEditor, onDeleteSummary }) => {
    const isSummary = dataItem?.var_type === 'summary';
    return (
        <td style={{ textAlign: 'center', verticalAlign: 'middle', padding: '0 4px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
                <button
                    type="button"
                    className="dp-stub-detail-btn"
                    title={isSummary ? '요약표 즉시 편집' : '표 상세 설정'}
                    onClick={() => onOpenModal(dataItem)}
                >
                    {isSummary ? '편집' : '설정'}
                </button>
                {isSummary && onJumpSummaryEditor && (
                    <button
                        type="button"
                        title="요약표 전용 편집기로 이동"
                        onClick={(e) => {
                            e.stopPropagation();
                            onJumpSummaryEditor(dataItem);
                        }}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '20px',
                            height: '20px',
                            padding: 0,
                            border: '1px solid var(--srt-primary-200, #c7d2fe)',
                            borderRadius: '3px',
                            background: 'var(--srt-primary-50, #eef2ff)',
                            color: 'var(--srt-primary-700, #3730a3)',
                            cursor: 'pointer'
                        }}
                    >
                        <ArrowUpRight size={12} />
                    </button>
                )}
                {isSummary && onDeleteSummary && (
                    <button
                        type="button"
                        title="요약표 행 삭제 (저장 시 반영)"
                        onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSummary(dataItem);
                        }}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '20px',
                            height: '20px',
                            padding: 0,
                            border: '1px solid #fecaca',
                            borderRadius: '3px',
                            background: '#ffffff',
                            color: '#ef4444',
                            cursor: 'pointer'
                        }}
                    >
                        <Trash2 size={11} />
                    </button>
                )}
            </div>
        </td>
    );
});

const isComboSummaryStubRow = (item) =>
    item?.summary_kind === 'combo' || String(item?.recoded_var_id || '').startsWith('summary_combo_');

const SortModeCell = React.memo(({ dataItem, onUpdate }) => {
    const sortMode = dataItem.sort_mode || 'none';
    const isDesc = sortMode === 'n_desc';

    const handleToggleSort = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const nextSort = isDesc ? 'none' : 'n_desc';
        onUpdate(dataItem, 'sort_mode', nextSort);
    };

    return (
        <td
            data-field="sort_mode"
            data-row-id={dataItem._row_id}
            onPointerDownCapture={e => handleStubPointerDownCapture(e, dataItem._row_id, 'sort_mode')}
            onPointerEnter={e => handleStubPointerEnter(e, dataItem._row_id, 'sort_mode')}
            onMouseDownCapture={preventCtrlEvent}
            onClickCapture={preventCtrlEvent}
            onMouseDown={e => e.stopPropagation()}
            draggable={true}
            onDragStart={e => { e.stopPropagation(); e.preventDefault(); }}
            className={getStubDragClasses(dataItem._row_id, 'sort_mode')}
            onClick={handleToggleSort}
            style={{
                textAlign: 'center',
                verticalAlign: 'middle',
                cursor: 'pointer',
                userSelect: 'none',
                padding: '1px 4px'
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '24px' }}>
                {isDesc ? <ArrowDown size={15} color="var(--srt-primary-600)" strokeWidth={3} /> : <ArrowUp size={15} color="#94a3b8" strokeWidth={2} />}
            </div>
        </td>
    );
});

// --- 메인 컴포넌트 ---
const DpRequestTableStep = forwardRef(({ onUnsavedChange, onRefresh }, ref) => {
    const loadingSpinner = useContext(loadingSpinnerContext);
    const modal = useContext(modalContext);
    const auth = useSelector((store) => store.auth);
    const { getRecodedOverview, syncRecodedOverviewMap, syncRecodedLabels, saveRecodedOverview, getTableDetail, getBannerDetail, getBaseVariableList, reapplyPreset } = DpRequestPageApi();
    const [syncingColumn, setSyncingColumn] = useState(null);

    // 문항리스트 뷰어 새창 열기
    const handleOpenQuestionsInfo = useCallback(() => {
        const pageId = sessionStorage.getItem('pageId') || '';
        const pn = sessionStorage.getItem('merge_pn') || sessionStorage.getItem('projectnum') || '';
        const user = auth?.user?.userId || '';
        window.open(
            `/questions-info?pageId=${encodeURIComponent(pageId)}&pn=${encodeURIComponent(pn)}&user=${encodeURIComponent(user)}`,
            'questions_info_popup',
            'width=1320,height=880,scrollbars=yes,resizable=yes'
        );
    }, [auth?.user?.userId]);

    const [searchTerm, setSearchTerm] = useState('');
    const [stubs, setStubs] = useState([]);
    const [banners, setBanners] = useState([]);
    // 표출 전용: id → spss_name (저장/요청에는 사용하지 않음)
    const [displayNameMap, setDisplayNameMap] = useState({});
    const getStubDisplayId = useCallback((s) => {
        if (!s) return '';
        // 명시적 display_var_id가 있으면 최우선 사용
        if (s.display_var_id) return s.display_var_id;

        const rid = s.recoded_var_id;
        const sidRaw = s.source_var_id;
        const ridName = rid ? displayNameMap[rid] : '';
        // recoded spss_name 이 자기 id 또는 원본 id(_stub 제거값) 와 같으면 의미 없는 값으로 보고 건너뜀
        if (ridName && ridName !== rid && ridName !== sidRaw && ridName !== String(rid).replace(/_stub$/, '')) return ridName;

        const sid = s.source_var_id;

        // 복사된 행인 경우 (_copy_ 포함 또는 _origin === 'copied'):
        // 원본 변수의 spss_name에 연쇄 복사 체인(_copy1, _copy2_copy1 등)을 이어붙여 표출
        const isCopied = String(rid).includes('_copy_') || s._origin === 'copied';
        if (isCopied) {
            let baseName = '';
            if (sid && displayNameMap[sid] && displayNameMap[sid] !== sid) {
                baseName = displayNameMap[sid];
            }
            if (!baseName && rid) {
                const baseRid = String(rid).split('_copy_')[0];
                const cleanBaseId = baseRid.replace(/_stub$/, '');
                if (displayNameMap[baseRid] && displayNameMap[baseRid] !== baseRid) {
                    baseName = displayNameMap[baseRid];
                } else if (displayNameMap[cleanBaseId] && displayNameMap[cleanBaseId] !== cleanBaseId) {
                    baseName = displayNameMap[cleanBaseId];
                } else {
                    baseName = cleanBaseId || baseRid;
                }
            }
            if (baseName) {
                // split('_copy_')로 체인 분리하여 정규식 overlap 문제 방지
                const parts = String(rid).split('_copy_');
                if (parts.length > 1) {
                    const copyNums = parts.slice(1).map(p => p.split('_')[0]).filter(Boolean);
                    // 100 미만의 정수 번호들인 경우 계층적 번호 매핑
                    const isAllNumbered = copyNums.length > 0 && copyNums.every(n => /^\d+$/.test(n) && parseInt(n, 10) < 100);
                    if (isAllNumbered) {
                        return `${baseName}${copyNums.map(n => `_copy${n}`).join('')}`;
                    }
                    const copyCount = parts.length - 1;
                    return copyCount > 1 ? `${baseName}_copy${copyCount}` : `${baseName}_copy1`;
                }
                return `${baseName}_copy1`;
            }
        }

        if (sid && (rid === sid || rid === `${sid}_stub`) && displayNameMap[sid] && displayNameMap[sid] !== sid) return displayNameMap[sid];
        return rid || '';
    }, [displayNameMap]);
    const [originalRecodedIds, setOriginalRecodedIds] = useState([]);
    const [originalStubs, setOriginalStubs] = useState([]);
    const [modifiedPresetIds, setModifiedPresetIds] = useState(new Set());
    const gridRef = useRef(null);
    const [scalePresets, setScalePresets] = useState([]);
    const [rankPresets, setRankPresets] = useState([]);
    const [groupPresets, setGroupPresets] = useState([]);
    const [statPresets, setStatPresets] = useState([]);
    if (rankPresets && rankPresets.length > 0) {
        latestRankPresetsCache = rankPresets;
    }

    const bannerPresetMeta = useMemo(() => buildPresetMeta(banners), [banners]);
    const groupPresetMeta = useMemo(() => buildPresetMeta(groupPresets), [groupPresets]);
    const scalePresetMeta = useMemo(() => buildPresetMeta(scalePresets), [scalePresets]);
    const rankPresetMeta = useMemo(() => buildPresetMeta(rankPresets), [rankPresets]);

    const [selectedStubForModal, setSelectedStubForModal] = useState(null);
    const [selectedSummaryForQuickEdit, setSelectedSummaryForQuickEdit] = useState(null);
    const handleOpenDetailModal = useCallback((item) => {
        if (item?.var_type === 'summary') {
            setSelectedSummaryForQuickEdit(item);
            return;
        }
        setSelectedStubForModal(item);
    }, []);

    const handleDeleteSummaryStubRow = useCallback((item) => {
        if (!item) return;
        setStubs(prev => prev.filter(s => s._row_id !== item._row_id));
        if (onUnsavedChange) onUnsavedChange(true);
    }, [onUnsavedChange]);

    const handleJumpToSummaryEditor = useCallback((payloadOrItem) => {
        const item = payloadOrItem?.stubItem || payloadOrItem;
        const resolvedKind = payloadOrItem?.summaryKind || item?.summary_kind || (
            String(item?.recoded_var_id || '').startsWith('summary_combo_')
                ? 'combo'
                : (item?.type === 'statistics' ? 'open' : 'scale')
        );
        const resolvedRefId = payloadOrItem?.summaryRefId || item?.summary_ref_id || item?.source_var_id || item?.id || '';
        try {
            sessionStorage.setItem('dpSummaryJumpTarget', JSON.stringify({
                summaryKind: resolvedKind,
                summaryRefId: resolvedRefId,
                stubId: item?.recoded_var_id || '',
                ts: Date.now(),
            }));
        } catch { /* ignore storage errors */ }
        setSelectedSummaryForQuickEdit(null);
        window.dispatchEvent(new CustomEvent('dpChangeStepRequest', { detail: { targetKey: 'summary' } }));
    }, []);

    const history = useUpdateHistory('dp-table', { signature: computeStubsHistorySignature });
    const isHistoryAction = useRef(false);
    const stubsRef = useRef(stubs);
    stubsRef.current = stubs;

    const tableStepContextValue = useMemo(() => ({
        get stubs() {
            return stubsRef.current;
        },
        setStubs,
        onUnsavedChange
    }), [onUnsavedChange]);

    const [toast, setToast] = useState({ show: false, message: '' });
    const [isBulkEditModalOpen, setIsBulkEditModalOpen] = useState(false);

    const filteredStubsRef = useRef([]);

    const handleSortAllAsc = useCallback(() => {
        modal.showConfirm('알림', '전체 항목을 오름차순(기본)으로 일괄 정렬하시겠습니까?', {
            btns: [
                { title: '취소', click: () => { } },
                {
                    title: '확인', click: () => {
                        const targetIds = new Set(filteredStubsRef.current.map(s => s._row_id));
                        setStubs(prev => prev.map(p => (
                            targetIds.has(p._row_id) && !isComboSummaryStubRow(p) && p.sort_mode !== 'none'
                                ? { ...p, sort_mode: 'none' }
                                : p
                        )));
                        if (onUnsavedChange) onUnsavedChange(true);
                    }
                }
            ]
        });
    }, [modal, onUnsavedChange]);

    const handleSortAllDesc = useCallback(() => {
        modal.showConfirm('알림', '전체 항목을 내림차순으로 일괄 정렬하시겠습니까?', {
            btns: [
                { title: '취소', click: () => { } },
                {
                    title: '확인', click: () => {
                        const targetIds = new Set(filteredStubsRef.current.map(s => s._row_id));
                        setStubs(prev => prev.map(p => (
                            targetIds.has(p._row_id) && !isComboSummaryStubRow(p) && p.sort_mode !== 'n_desc'
                                ? { ...p, sort_mode: 'n_desc' }
                                : p
                        )));
                        if (onUnsavedChange) onUnsavedChange(true);
                    }
                }
            ]
        });
    }, [modal, onUnsavedChange]);

    const handleCopyGrid = async () => {
        try {
            if (!filteredStubs || filteredStubs.length === 0) {
                setToast({ show: true, message: '복사할 데이터가 없습니다.' });
                return;
            }
            const headers = ['변수', '라벨', '유형', '조건', '배너', '그룹', '통계 설정', '척도', '순위'].join('\t');
            const rows = filteredStubs.map(item => {
                const varId = String(getStubDisplayId(item) || item.recoded_var_id || '').trim();
                const label = String(item.var_label ?? '').trim();
                const type = String(item.var_type ?? '').trim();
                const condition = String(item.condition ?? '').trim();
                const banner = String(item.x_info ?? '').trim();
                const group = String(item.group_preset_name ?? '').trim();
                const stat = String(item.stat_summary ?? '').trim();
                const scale = String(item.scale_preset_name ?? '').trim();
                const rank = String(item.rank_preset_name ?? '').trim();
                return `${varId}\t${label}\t${type}\t${condition}\t${banner}\t${group}\t${stat}\t${scale}\t${rank}`;
            }).join('\n');

            const text = `${headers}\n${rows}`;
            await navigator.clipboard.writeText(text);
            setToast({ show: true, message: '복사 완료 (Ctrl+V)' });
        } catch (err) {
            console.error('Failed to copy grid:', err);
            setToast({ show: true, message: '복사 실패' });
        }
    };

    // 키보드 이벤트 (Undo/Redo)
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.ctrlKey || e.metaKey) {
                if (e.key.toLowerCase() === 'z') {
                    if (e.shiftKey) { // Redo (Ctrl+Shift+Z)
                        const redoData = history.redo();
                        if (redoData) {
                            isHistoryAction.current = true;
                            setStubs([...redoData]);
                        }
                    } else { // Undo (Ctrl+Z)
                        const undoData = history.undo();
                        if (undoData) {
                            isHistoryAction.current = true;
                            setStubs([...undoData]);
                        }
                    }
                } else if (e.key.toLowerCase() === 'y') { // Redo (Ctrl+Y)
                    const redoData = history.redo();
                    if (redoData) {
                        isHistoryAction.current = true;
                        setStubs([...redoData]);
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [history]);

    // 데이터 변경 감지 및 히스토리 커밋
    useEffect(() => {
        if (isHistoryAction.current) {
            isHistoryAction.current = false;
            return;
        }
        if (stubs.length > 0) {
            history.commit(stubs);
        }
    }, [stubs, history]);

    useImperativeHandle(ref, () => ({
        save: async () => await handleSave(),
        reset: async () => {
            const pageId = sessionStorage.getItem('pageId');
            const user = auth?.user?.userId;
            if (!pageId || !user) return;
            try {
                loadingSpinner.show();
                const requestData = {
                    pageid: pageId,
                    user: user,
                    dp_request_recoded_items: [],
                    summary_folders: [],
                    delete_ids: [],
                    auto_recode: true,
                    auto_generate_summary: false,
                    reset_to_default: true
                };
                const result = await saveRecodedOverview.mutateAsync(requestData);
                if (String(result?.success) === '777') {
                    if (onUnsavedChange) onUnsavedChange(false);
                    await fetchOverview();
                    if (typeof onRefresh === 'function') onRefresh();
                    modal.showAlert('알림', '세팅 초기화가 완료되었습니다.');
                } else {
                    modal.showAlert('오류', '초기화 작업에 실패했습니다.');
                }
            } catch (err) {
                console.error(err);
                modal.showAlert('오류', '초기화 중 문제가 발생했습니다.');
            } finally {
                loadingSpinner.hide();
            }
        },
        /*
        reapplyDefault: async () => {
            const targetIds = stubs.filter(s => {
                const isSummary = s.var_type === 'summary';
                const isCustom = s.stub_kind === 'custom' || (!s.stub_kind && !s.source_var_id);
                const isCopied = String(s.recoded_var_id).includes('_copy_');
                const hasCustomizedFields = s.customized_fields && s.customized_fields.length > 0;

                return !isSummary && !isCustom && !isCopied && s.preset_dirty && !hasCustomizedFields;
            }).map(s => s.recoded_var_id);

            if (targetIds.length === 0) {
                modal.showAlert('알림', '기본 재적용 대상 항목이 없습니다.');
                return;
            }

            await handleSave(targetIds);
        }
        */
    }));

    const fetchOverview = useCallback(async () => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) return;

        try {
            loadingSpinner.show();
            const payload = { user: user, pageid: pageId };
            const [response, bannerRes, tableRes, baseListRes] = await Promise.all([
                getRecodedOverview.mutateAsync(payload),
                getBannerDetail.mutateAsync({ pageid: pageId, user }).catch((e) => { console.error('Failed to fetch banner detail', e); return null; }),
                getTableDetail.mutateAsync({ pageid: pageId, user }).catch((e) => { console.error('Failed to fetch table detail', e); return null; }),
                getBaseVariableList.mutateAsync({ pageid: pageId, user }).catch(() => null)
            ]);
            const resultData = response?.data?.resultjson || response?.resultjson || response || {};

            let scalePresetList = normalizePresetList(resultData.presets?.scale || []);
            let rankPresetList = normalizePresetList(resultData.presets?.rank || []);
            let groupPresetList = normalizePresetList(resultData.presets?.group || []);
            const statPresetList = normalizePresetList(resultData.presets?.stat || []);

            let formattedBanners = [];
            try {
                if (!bannerRes || !tableRes) throw new Error('Supplementary detail missing');
                const tableDetailJson = tableRes?.resultjson || tableRes?.data?.resultjson || {};
                scalePresetList = normalizePresetList(resultData.presets?.scale || [], tableDetailJson.scale_presets || []);
                rankPresetList = normalizePresetList(resultData.presets?.rank || [], tableDetailJson.rank_presets || []);
                groupPresetList = normalizePresetList(resultData.presets?.group || [], tableDetailJson.group_presets || []);

                const bannerIds = bannerRes?.resultjson?.banner_ids || bannerRes?.data?.resultjson?.banner_ids || [];
                const recodedVars = tableDetailJson.recoded_variables || {};
                const recodesArr = Array.isArray(recodedVars)
                    ? recodedVars
                    : Object.entries(recodedVars).map(([key, val]) => ({ id: val.id || key, ...val }));
                const baseVarsForName = tableDetailJson.base_variables || {};

                const nextBaseVarIds = new Set();
                const baseListJson = baseListRes?.resultjson || baseListRes?.data?.resultjson;
                if (Array.isArray(baseListJson)) {
                    baseListJson.forEach(bv => {
                        if (bv) {
                            addBaseVarIdToSet(nextBaseVarIds, bv.id ?? bv.name);
                        }
                    });
                } else if (baseListJson && typeof baseListJson === 'object') {
                    Object.entries(baseListJson).forEach(([k, bv]) => {
                        if (k === 'count' || k === 'first') return;
                        if (true) {
                            addBaseVarIdToSet(nextBaseVarIds, k);
                            if (bv && typeof bv === 'object' && bv.id) addBaseVarIdToSet(nextBaseVarIds, bv.id);
                        }
                    });
                } else if (Array.isArray(baseVarsForName)) {
                    baseVarsForName.forEach(bv => {
                        if (bv) {
                            addBaseVarIdToSet(nextBaseVarIds, bv.id ?? bv.name);
                        }
                    });
                } else if (baseVarsForName && typeof baseVarsForName === 'object') {
                    Object.entries(baseVarsForName).forEach(([k, bv]) => {
                        if (true) {
                            addBaseVarIdToSet(nextBaseVarIds, k);
                            if (bv && typeof bv === 'object' && bv.id) addBaseVarIdToSet(nextBaseVarIds, bv.id);
                        }
                    });
                }
                if (nextBaseVarIds.size > 0) {
                    latestBaseVarIdsByPage.set(String(pageId), nextBaseVarIds);
                }

                setDisplayNameMap(buildDisplayNameMap(baseVarsForName, recodedVars));

                if (bannerIds.length > 0) {
                    formattedBanners = bannerIds.map(bid => {
                        const found = recodesArr.find(v => v.id === bid);
                        return { id: bid, label: found?.name || found?.label || bid };
                    });
                } else {
                    formattedBanners = recodesArr
                        .filter(v => String(v.id || '').toLowerCase().startsWith("banner"))
                        .sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')))
                        .map(v => ({ id: v.id, label: v.name || v.label || v.id }));
                }
                setBanners(formattedBanners);
            } catch (e) { console.error('Failed to fetch banners', e); }

            setScalePresets(scalePresetList);
            setRankPresets(rankPresetList);
            latestRankPresetsCache = rankPresetList;
            setGroupPresets(groupPresetList);
            setStatPresets(statPresetList);

            const stubItems = resultData.stub_grid_items || [];
            const summaryFolders = resultData.summary_folders || [];
            const orderIds = (resultData.order_ids && resultData.order_ids.length > 0)
                ? resultData.order_ids
                : (resultData.default_order_ids || []);
            const hiddenIds = resultData.hidden_stub_base_var_ids || [];

            const variablesMap = resultData.variables || {};

            // [호환성 처리] 과거 데이터나 API에서 rank_child를 stub_grid_items에 주고 variablesMap에 안 준 경우 복원
            const tempStubIdsSet = new Set([
                ...stubItems.map(s => s.recoded_var_id).filter(Boolean),
                ...Object.keys(variablesMap)
            ]);

            const applyRankChildFallback = (id, sourceItem) => {
                if (!id) return;
                const match = id.match(/^(.*)_\((.+)\)$/);
                if (match) {
                    const parentId = match[1];
                    // 부모가 존재하는 경우에만 자식으로 인정 (예기치 않은 이름 매칭 방지)
                    if (tempStubIdsSet.has(parentId)) {
                        if (!variablesMap[id]) {
                            variablesMap[id] = {
                                id: id,
                                source_var_id: sourceItem?.source_var_id || parentId.replace(/_stub$/, ''),
                                label: sourceItem?.label || sourceItem?.var_label || '',
                                generated_kind: 'rank_child',
                                parent_stub_id: parentId,
                                rank_output: match[2],
                                condition: sourceItem?.condition || sourceItem?.filter_expression || '',
                                info: sourceItem?.info || []
                            };
                        } else {
                            variablesMap[id].generated_kind = 'rank_child';
                            variablesMap[id].parent_stub_id = parentId;
                            variablesMap[id].rank_output = variablesMap[id].rank_output || match[2];
                        }
                    }
                }
            };

            stubItems.forEach(s => applyRankChildFallback(s.recoded_var_id, s));
            Object.keys(variablesMap).forEach(k => applyRankChildFallback(k, variablesMap[k]));

            // 서버에서 혹시 rank child를 메인 배열에 내려주는 경우를 대비해 메인 목록에서 강제 제외
            const parentOnlyStubItems = stubItems.filter(s => {
                const v = variablesMap[s.recoded_var_id];
                return !(v && (v.generated_kind === 'rank_child' || v.parent_stub_id));
            });

            // variables에서 custom stub도 보완 (stub_grid_items에 없는 경우)
            const stubItemIds = new Set(parentOnlyStubItems.map(s => s.recoded_var_id).filter(Boolean));
            const extraCustomStubs = Object.values(variablesMap).filter(v =>
                v.variable_role === 'stub' &&
                (v.stub_kind === 'custom' || !v.source_var_id) &&
                !stubItemIds.has(v.id) &&
                v.generated_kind !== 'rank_child' &&
                !v.parent_stub_id
            );

            const allStubItems = [...parentOnlyStubItems, ...extraCustomStubs.map(v => ({
                recoded_var_id: v.id,
                source_var_id: null, // custom stub은 source_var_id를 null 유지
                _is_custom: true,
                is_hidden: Boolean(v.is_hidden),
                label: v.label || '',
                type: v.type || 'custom',
                filter_expression: v.condition || null,
                banner: v.banner || [],
                scale_preset_id: v.scale_preset_id || null,
                rank_preset_id: v.rank_preset_id || null,
                group_preset_id: v.group_preset_id || null,
                stat_preset_id: v.stat_preset_id || null,
                info: v.info || [],
            }))];

            // 1. 모든 원본 식별자 수집 (추후 삭제 감지용)
            const allOriginalIds = new Set();
            stubItems.forEach(s => {
                if (s.recoded_var_id && variablesMap[s.recoded_var_id]?.generated_kind !== 'rank_child') {
                    allOriginalIds.add(s.recoded_var_id);
                }
            });
            Object.keys(variablesMap).forEach(k => {
                if (variablesMap[k]?.generated_kind !== 'rank_child') {
                    allOriginalIds.add(k);
                }
            });
            summaryFolders.forEach(s => s.stub_id && allOriginalIds.add(s.stub_id));
            setOriginalRecodedIds(Array.from(allOriginalIds));

            const mappedStubs = allStubItems.map(item => {
                const v = variablesMap[item.recoded_var_id] || {};
                const parentType = item.type || v.type || 'custom';
                const isRankParent = parentType === 'rank' || parentType === 'multi' || parentType === 'minrank' || parentType === 'maxrank';
                let infoArray = (item.info && item.info.length > 0) ? item.info : (v.info && v.info.length > 0 ? v.info : []);


                return {
                    ...item,
                    _row_id: `row_${Date.now()}_${Math.random()}`,
                    _is_custom: item._is_custom || false,
                    is_hidden: (() => {
                        if (item.is_hidden === true || v.is_hidden === true) return true;
                        const rid = String(item.recoded_var_id || '').trim();
                        const isCopiedOrCustom = Boolean(
                            item._is_custom ||
                            item._origin === 'copied' ||
                            v.stub_kind === 'custom' ||
                            parentType === 'custom' ||
                            rid.startsWith('custom_') ||
                            rid.includes('_copy_')
                        );
                        if (isCopiedOrCustom) {
                            if (rid && hiddenIds.includes(rid)) return true;
                            if (!rid.includes('_copy_') && !rid.startsWith('custom_') && rid.endsWith('_stub')) {
                                const baseFromRid = rid.replace(/_stub$/, '');
                                if (baseFromRid && hiddenIds.includes(baseFromRid)) return true;
                            }
                            return false;
                        }
                        let sid = String(item.source_var_id || rid).trim();
                        if (isRankParent && sid.endsWith('_stub')) sid = sid.replace(/_stub$/, '');
                        return Boolean((sid && hiddenIds.includes(sid)) || (rid && hiddenIds.includes(rid)));
                    })(),
                    source_var_id: (() => {
                        const vObj = variablesMap[item.recoded_var_id] || {};
                        if (item._is_custom || vObj.stub_kind === 'custom' || parentType === 'custom' || String(item.recoded_var_id).startsWith('custom_stub_')) return null;

                        let sid = item.source_var_id || item.recoded_var_id;
                        if (isRankParent && String(sid).endsWith('_stub')) {
                            return String(sid).replace(/_stub$/, '');
                        }
                        return sid;
                    })(),
                    recoded_var_id: item.recoded_var_id,
                    var_label: item.label || item.var_label || v.label || '',
                    var_type: parentType,
                    condition: item.filter_expression || item.condition || '',
                    x_info: (() => {
                        let b = Array.isArray(item.banner) ? item.banner[0] || '' : (item.banner || item.x_info || '');
                        if (!b && formattedBanners.length > 0) return formattedBanners[0].id;
                        return b;
                    })(),
                    stat_summary: (item.stat_preset_id || v.stat_preset_id) === 'default_double' ? '' : (item.stat_preset_id || v.stat_preset_id || ''),
                    scale_preset_name: (item.scale_preset_id || v.scale_preset_id) === 'default_double' ? '' : (item.scale_preset_id || v.scale_preset_id || ''),
                    rank_preset_name: (() => {
                        const rawRankPreset = item.rank_preset_id || v.rank_preset_id || '';
                        if (!rawRankPreset) return '';
                        const matched = findMatchingPreset(rankPresetList, rawRankPreset);
                        return matched?.id ? String(matched.id) : String(rawRankPreset);
                    })(),
                    group_preset_name: item.group_preset_id || v.group_preset_id || '',
                    info: infoArray,
                    sort_mode: item.sort_mode ?? v.sort_mode ?? null,
                    customized_fields: Array.isArray(item.customized_fields) ? item.customized_fields : (Array.isArray(v.customized_fields) ? v.customized_fields : []),
                    rank_outputs: v.rank_outputs || item.rank_outputs || []
                };
            });

            const mappedSummaries = summaryFolders.map(folder => {
                const varObj = variablesMap[folder.stub_id] || {};
                const getFallbackLabel = (id) => {
                    if (!id) return '';
                    const parts = id.split('_');
                    if (parts.length >= 3 && parts[0] === 'summary') {
                        const prefix = parts[1].toUpperCase();
                        const suffix = parts[2].toUpperCase();
                        let suffixText = suffix;
                        if (suffix === 'TOP') suffixText = 'Top';
                        if (suffix === 'MID') suffixText = 'Mid';
                        if (suffix === 'BOT') suffixText = 'Bot';
                        if (suffix === 'MEAN') suffixText = '평균';
                        return `${prefix} - ${suffixText} 요약`;
                    }
                    return id;
                };

                const resolvedSummaryKind = folder.summary_kind || (
                    String(folder.stub_id || '').startsWith('summary_combo_')
                        ? 'combo'
                        : (folder.type === 'statistics' ? 'open' : 'scale')
                );

                return {
                    ...folder,
                    _row_id: `row_${Date.now()}_${Math.random()}`,
                    source_var_id: folder.id || folder.summary_ref_id || folder.stub_id,
                    recoded_var_id: folder.stub_id,
                    summary_kind: resolvedSummaryKind,
                    summary_ref_id: folder.summary_ref_id || folder.id || folder.stub_id,
                    is_hidden: Boolean(folder.is_hidden || hiddenIds.includes(folder.stub_id) || (folder.id && hiddenIds.includes(folder.id))),
                    var_label: folder.label || varObj.label || folder.name || folder.var_label || getFallbackLabel(folder.stub_id),
                    var_type: 'summary',
                    condition: '',
                    x_info: (() => {
                        let bArr = folder.banner ?? folder.x_info ?? [];
                        if (!Array.isArray(bArr)) bArr = [bArr];
                        if ((!bArr || bArr.length === 0 || !bArr[0]) && formattedBanners.length > 0) return [formattedBanners[0].id];
                        return bArr;
                    })(),
                    stat_summary: '',
                    scale_preset_name: '',
                    rank_preset_name: '',
                    group_preset_name: '',
                };
            });

            const allItems = [...mappedStubs, ...mappedSummaries];
            const itemMap = new Map(allItems.map(item => [item.recoded_var_id, item]));

            const sorted = [];
            const seenParent = new Set();
            orderIds.forEach(id => {
                const childVar = variablesMap[id];
                if (childVar && childVar.generated_kind === 'rank_child' && childVar.parent_stub_id) {
                    const parentId = childVar.parent_stub_id;
                    if (!seenParent.has(parentId) && itemMap.has(parentId)) {
                        sorted.push(itemMap.get(parentId));
                        itemMap.delete(parentId);
                        seenParent.add(parentId);
                    }
                } else if (itemMap.has(id)) {
                    sorted.push(itemMap.get(id));
                    itemMap.delete(id);
                }
            });

            itemMap.forEach(item => sorted.push(item));

            setStubs(sorted);
            setOriginalStubs(sorted);
            setModifiedPresetIds(new Set());
            history.reset(sorted);
            if (onUnsavedChange) onUnsavedChange(false);
        } catch (err) {
            console.error(err);
            modal.showAlert('오류', '데이터 호출 실패');
        } finally {
            loadingSpinner.hide();
        }
    }, [getRecodedOverview, history, loadingSpinner, modal, onUnsavedChange]);

    useEffect(() => {
        fetchOverview();
        const handlePageUpdate = () => fetchOverview();
        window.addEventListener("pageSelected", handlePageUpdate);
        return () => window.removeEventListener("pageSelected", handlePageUpdate);
    }, [auth?.user?.userId]);

    // 현재 검색 상태에서 추가/복사한 행은 검색어와 무관하게 표시 (검색어 바뀌면 초기화)
    const [searchPinnedIds, setSearchPinnedIds] = useState(() => new Set());
    useEffect(() => { setSearchPinnedIds(new Set()); }, [searchTerm]);
    const pinIfSearching = (rowId) => {
        if (searchTerm) setSearchPinnedIds(prev => new Set(prev).add(rowId));
    };

    const deferredSearchTerm = useDeferredValue(searchTerm);

    const filteredStubs = useMemo(() => {
        if (!deferredSearchTerm) return stubs;
        const q = deferredSearchTerm.toLowerCase();
        return stubs.filter(s => searchPinnedIds.has(s._row_id) || s.recoded_var_id?.toLowerCase().includes(q) || s.var_label?.toLowerCase().includes(q) || String(getStubDisplayId(s)).toLowerCase().includes(q));
    }, [stubs, deferredSearchTerm, searchPinnedIds, getStubDisplayId]);

    filteredStubsRef.current = filteredStubs;
    useMemo(() => {
        latestFilteredRowIdsCache = filteredStubs.map(s => String(s._row_id));
    }, [filteredStubs]);

    const scrollPosToRestore = useRef(null);
    // 스크롤 유지는 KendoGridV2 내부(virtual 모드)에서 처리합니다.

    // onDataChange는 행추가/삭제 시에만 호출됨 (텍스트 편집은 TextEditCell의 onBlur에서 처리)
    const handleDataChange = useCallback((newData) => {
        setStubs(newData);
        if (onUnsavedChange) onUnsavedChange(true);
    }, [onUnsavedChange]);

    const PRESET_FIELDS = ['group_preset_name', 'stat_summary', 'scale_preset_name', 'rank_preset_name'];

    const handleCellUpdate = useCallback((item, field, value) => {
        const targetId = item._row_id;
        const isPresetModified = PRESET_FIELDS.includes(field);

        if (stubDragSelectedIds.size > 1 && stubDragSelectedIds.has(String(item._row_id))) {
            setStubs(prev => {
                const changedVarIds = [];
                const nextStubs = prev.map(s => {
                    if (stubDragSelectedIds.has(String(s._row_id))) {
                        if (field === 'sort_mode' && isComboSummaryStubRow(s)) return s;
                        if (field === 'group_preset_name' && !canUseGroupPreset(s.var_type)) return s;
                        if (field === 'stat_summary' && !canUseStatPreset(s.var_type)) return s;
                        if (field === 'scale_preset_name' && !canUseScalePreset(s.var_type)) return s;
                        if (field === 'rank_preset_name' && !canUseRankPreset(s.var_type)) return s;

                        if (field !== 'recoded_var_id' && s[field] !== value) {
                            const updated = syncRowOnPresetUpdate(s, field, value, latestRankPresetsCache);
                            if (isPresetModified && updated.recoded_var_id) {
                                changedVarIds.push(updated.recoded_var_id);
                            }
                            return updated;
                        }
                        return s;
                    }
                    return s;
                });
                if (changedVarIds.length > 0) {
                    setModifiedPresetIds(old => {
                        const next = new Set(old);
                        changedVarIds.forEach(id => next.add(id));
                        return next;
                    });
                }
                return nextStubs;
            });
        } else {
            if (isPresetModified && item[field] !== value && item.recoded_var_id) {
                setModifiedPresetIds(old => new Set(old).add(item.recoded_var_id));
            }
            setStubs(prev => prev.map(s => {
                if (s._row_id === targetId) {
                    if (field === 'recoded_var_id') return s; // 변수 컬럼 편집 불가
                    if (s[field] === value) return s;
                    let updated = syncRowOnPresetUpdate(s, field, value, latestRankPresetsCache);
                    if (field === 'recoded_var_id' && updated.rank_outputs && Array.isArray(updated.rank_outputs)) {
                        updated.rank_outputs = updated.rank_outputs.map(out => {
                            const { rankIdStr, startRank, endRank } = parseRankOutputSpec(out);
                            return {
                                ...out,
                                start_rank: startRank,
                                end_rank: endRank,
                                rank_output: rankIdStr,
                                recoded_var_id: `${value}_(${rankIdStr})`
                            };
                        });
                    }
                    return updated;
                }
                return s;
            }));
        }
        if (onUnsavedChange) onUnsavedChange(true);
    }, [onUnsavedChange]);
    const handleRowAdd = (insertAfterIdx) => {
        let customId = '';
        do {
            const rand4 = Math.floor(1000 + Math.random() * 9000);
            customId = `custom_${rand4}`;
        } while (stubs.some(s => s.recoded_var_id === customId));

        const newRow = {
            _row_id: `row_${Date.now()}_${Math.random()}`,
            source_var_id: null,
            recoded_var_id: customId,
            var_label: '새 스터브',
            var_type: 'custom',
            _is_custom: true,
            _is_new: true,
            condition: '',
            x_info: banners.length > 0 ? banners[0].id : '',
            stat_summary: '',
            scale_preset_name: '',
            rank_preset_name: '',
            group_preset_name: '',
            info: [],
            banner: banners.length > 0 ? [banners[0].id] : []
        };

        const scrollPos = gridRef.current?.getScrollPosition?.();
        if (scrollPos) scrollPosToRestore.current = scrollPos;
        pinIfSearching(newRow._row_id);

        setStubs(prev => {
            const next = [...prev];
            if (insertAfterIdx !== undefined && insertAfterIdx !== null) {
                const targetItem = filteredStubs[insertAfterIdx];
                const realIdx = targetItem ? next.findIndex(item => item._row_id === targetItem._row_id) : -1;
                if (realIdx !== -1) {
                    next.splice(realIdx + 1, 0, newRow);
                } else {
                    next.push(newRow);
                }
            } else {
                next.push(newRow);
            }
            return next;
        });

        if (onUnsavedChange) onUnsavedChange(true);
    };

    const handleRowCopy = (idx) => {
        if (idx === undefined || idx === null) return;

        const scrollPos = gridRef.current?.getScrollPosition?.();
        if (scrollPos) scrollPosToRestore.current = scrollPos;
        const copiedRowId = `row_${Date.now()}_${Math.random()}`;
        pinIfSearching(copiedRowId);

        setStubs(prev => {
            const targetItem = filteredStubs[idx];
            if (!targetItem) return prev;

            const realIdx = prev.findIndex(item => item._row_id === targetItem._row_id);
            if (realIdx === -1) return prev;

            const target = prev[realIdx];
            const next = [...prev];

            // 대상 행의 표시명 및 라벨 (예: A8_n4, A8_n4_copy1, A8_n4_copy2 등)
            const targetDisplay = getStubDisplayId(target) || String(target.recoded_var_id || 'var');
            const targetLabel = String(target.var_label || '').trim();

            // 현재 목록의 표시명들을 수집하여 다음 copy 번호(1, 2, 3...) 결정 (절대 겹치지 않음)
            const existingDisplayNames = new Set(prev.map(item => getStubDisplayId(item)));
            let copyNum = 1;
            while (existingDisplayNames.has(`${targetDisplay}_copy${copyNum}`)) {
                copyNum += 1;
            }

            const newDisplayName = `${targetDisplay}_copy${copyNum}`;
            const newLabel = `${targetLabel}_copy${copyNum}`;

            // recoded_var_id: 직계 베이스 ID 뒤에 _copy_${copyNum}_[랜덤난수]
            const targetRecodedBase = String(target.recoded_var_id).replace(/_\d+$/, '');
            const newRecodedId = `${targetRecodedBase}_copy_${copyNum}_${Math.floor(Math.random() * 1000)}`;

            const newRow = {
                ...target,
                _row_id: copiedRowId,
                recoded_var_id: newRecodedId,
                var_label: newLabel,
                display_var_id: newDisplayName,
                _origin: 'copied',
                _is_new: true
            };

            // rank_outputs가 있다면 복사본에 맞게 recoded_var_id 변경
            if (newRow.rank_outputs && Array.isArray(newRow.rank_outputs)) {
                newRow.rank_outputs = newRow.rank_outputs.map(out => {
                    const { rankIdStr, startRank, endRank } = parseRankOutputSpec(out);
                    return {
                        ...out,
                        start_rank: startRank,
                        end_rank: endRank,
                        rank_output: rankIdStr,
                        recoded_var_id: `${newRecodedId}_(${rankIdStr})`,
                        parent_stub_id: newRecodedId,
                        source_var_id: target.source_var_id
                    };
                });
            }

            next.splice(realIdx + 1, 0, newRow);
            return next;
        });

        if (onUnsavedChange) onUnsavedChange(true);
    };

    const handleRowToggleHide = (targetItem) => {
        if (!targetItem) return;

        const scrollPos = gridRef.current?.getScrollPosition?.();
        if (scrollPos) scrollPosToRestore.current = scrollPos;

        setStubs(prev => prev.map(item =>
            item._row_id === targetItem._row_id
                ? { ...item, is_hidden: !item.is_hidden }
                : item
        ));

        if (onUnsavedChange) onUnsavedChange(true);
    };

    const handleReapplyPreset = async (stubItem) => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) {
            modal.showAlert('알림', '사용자 정보나 페이지 정보를 확인할 수 없습니다.');
            return;
        }
        const varId = stubItem.recoded_var_id;
        if (!varId) return;

        modal.showConfirm('알림', `[${getStubDisplayId(stubItem)}] 설정을 재적용하시겠습니까?\n해당 스터브의 수동 수정값이 현재 프리셋 기준으로 덮어씌워집니다.`, {
            btns: [
                { title: '취소', click: () => { } },
                {
                    title: '재적용', click: async () => {
                        try {
                            const res = await reapplyPreset.mutateAsync({ pageid: pageId, user, recoded_var_ids: [varId] });
                            if (String(res?.success) === '777' || String(res?.success) === '777') {
                                // 성공 후 그리드 데이터 재조회 및 상단 컨텍스트 갱신
                                await fetchOverview();
                                if (typeof onRefresh === 'function') onRefresh();
                                modal.showAlert('완료', `[${getStubDisplayId(stubItem)}] 설정이 재적용되었습니다.`);
                            } else {
                                modal.showAlert('오류', res?.message || '설정 재적용에 실패했습니다.');
                            }
                        } catch (err) {
                            console.error('reapplyPreset error', err);
                            modal.showAlert('오류', err?.message || '설정 재적용 중 오류가 발생했습니다.');
                        }
                    }
                }
            ]
        });
    };

    const handleSave = async (forceReapplyIds = []) => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) {
            modal.showAlert('알림', '사용자 정보나 페이지 정보를 확인할 수 없습니다.');
            return false;
        }

        // HMR 등으로 해당 pageId의 base_variables 캐시가 비어 있는 상태에서 바로 저장을 누른 경우 즉시 보충
        let pageBaseVarSet = latestBaseVarIdsByPage.get(String(pageId));
        if (!pageBaseVarSet || pageBaseVarSet.size === 0) {
            try {
                const baseListRes = await getBaseVariableList.mutateAsync({ pageid: pageId, user }).catch(() => null);
                const baseListJson = baseListRes?.resultjson || baseListRes?.data?.resultjson;
                const nextBase = new Set();
                if (Array.isArray(baseListJson)) {
                    baseListJson.forEach(bv => {
                        if (bv) {
                            addBaseVarIdToSet(nextBase, bv.id ?? bv.name);
                        }
                    });
                } else if (baseListJson && typeof baseListJson === 'object') {
                    Object.entries(baseListJson).forEach(([k, bv]) => {
                        if (k === 'count' || k === 'first') return;
                        if (true) {
                            addBaseVarIdToSet(nextBase, k);
                            if (bv && typeof bv === 'object' && bv.id) addBaseVarIdToSet(nextBase, bv.id);
                        }
                    });
                }
                if (nextBase.size > 0) {
                    latestBaseVarIdsByPage.set(String(pageId), nextBase);
                    pageBaseVarSet = nextBase;
                }
            } catch (e) {
                console.error('Failed to preflight base variable list', e);
            }
        }

        // 2. 저장용 데이터 구성 (stubs -> dp_request_recoded_items & variables)
        const stubItems = [];
        const summaryFolders = [];
        const variablesMap = {};
        const origStubMap = new Map((originalStubs || []).map(o => [String(o.recoded_var_id || '').trim(), o]));
        const presetChangedVarIds = new Set(modifiedPresetIds);
        const resolvedRankOutputsByParent = new Map();

        const activeStubs = stubs.filter(s => s._sync_status !== 'deleted');
        const deletedSyncStubs = stubs.filter(s => s._sync_status === 'deleted');

        for (const stub of activeStubs) {
            // summary 타입은 summary_folders로 분리
            if (stub.var_type === 'summary') {
                const bannerArr = stub.x_info
                    ? (Array.isArray(stub.x_info) ? stub.x_info : [stub.x_info])
                    : [];

                summaryFolders.push({
                    id: stub.id || stub.source_var_id || undefined,
                    stub_id: stub.recoded_var_id,
                    summary_kind: stub.summary_kind || undefined,
                    summary_ref_id: stub.summary_ref_id || stub.source_var_id || undefined,
                    split_metric_key: stub.split_metric_key || undefined,
                    name: stub.var_label || '',
                    label: stub.var_label || '',
                    items: Array.isArray(stub.items) ? stub.items : [],
                    banner: bannerArr,
                    is_hidden: Boolean(stub.is_hidden)
                });
                continue;
            }

            let effSourceId = stub.source_var_id;
            let effRecodedId = stub.recoded_var_id;

            // 새로 추가한 항목인 경우 (이제 API로 추가되므로 이 로직은 사실상 쓰이지 않지만 복사/수동 추가를 위해 남김)
            if (!stub.recoded_var_id || !stub.recoded_var_id.trim()) {
                modal.showAlert('알림', '모든 열의 "변수" 필드를 입력해주세요.');
                return false;
            }
            effRecodedId = stub.recoded_var_id.trim();
            effSourceId = stub.source_var_id ?? null;

            const rawRankType = stub.var_type === 'rank' || stub.var_type === 'multi' || stub.var_type === 'minrank' || stub.var_type === 'maxrank';
            const hasKnownBaseVars = Boolean(pageBaseVarSet && pageBaseVarSet.size > 0);
            const candidateBaseId = effSourceId || (effRecodedId.endsWith('_stub') ? effRecodedId.replace(/_stub$/, '') : null);
            const isExplicitCustomStub = Boolean(
                stub.var_type === 'custom' ||
                effRecodedId.startsWith('custom_') ||
                stub._is_custom ||
                stub._origin === 'copied' ||
                effRecodedId.includes('_copy_')
            );
            const isCandidateMissingFromBase = Boolean(
                !isExplicitCustomStub &&
                hasKnownBaseVars &&
                candidateBaseId &&
                !hasBaseVarIdInSet(pageBaseVarSet, candidateBaseId)
            );

            // base_variables에 존재하지 않는 ADD_Q* 등 파생/삭제 문항은 custom 스터브로 안전 저장 (703 에러 방지)
            const isNonBaseComputedStub = isCandidateMissingFromBase;
            if (isNonBaseComputedStub) {
                presetChangedVarIds.delete(effRecodedId);
            }
            const isRankParent = rawRankType && !isNonBaseComputedStub;
            const isMissingFromBaseVars = Boolean(isNonBaseComputedStub || (effSourceId && (effSourceId === effRecodedId || (hasKnownBaseVars && !hasBaseVarIdInSet(pageBaseVarSet, effSourceId)))));

            // 커스텀 스터브, 복제된 스터브, 또는 base_variables에 존재하지 않는 파생 변수 기반 스터브는 source_var_id 제거
            const isCustomLike = isMissingFromBaseVars || !effSourceId || (!isRankParent && (stub.var_type === 'custom' || effRecodedId.startsWith('custom_stub_') || stub._is_custom || stub._origin === 'copied'));
            if (isCustomLike) {
                effSourceId = null;
            }

            const hasStubCondition = stub.condition !== undefined && stub.condition !== null && String(stub.condition).trim() !== '';
            let filterExp = hasStubCondition ? String(stub.condition).trim() : null;
            let infoArray = undefined;

            if (stub.info) {
                let rankChildCount = 0;
                infoArray = stub.info.map((opt, i) => {
                    const isBase = opt.type === 'base';
                    const isStat = ["mean", "median", "mode", "min", "max", "var", "std", "sum", "variance", "rse"].includes(opt.type);
                    const rowRole = isBase ? 'base' : (isStat ? "stat" : (opt.row_role || "option"));

                    if (isBase) {
                        if (!hasStubCondition && opt.logic && String(opt.logic).trim() !== '') {
                            filterExp = String(opt.logic).trim();
                        }
                    }

                    // ID 보정 (임시 ID 제거 및 rank parent 형식 맞춤)
                    const isTempId = opt.id && (String(opt.id).startsWith('combo-item-') || String(opt.id).startsWith('opt_'));
                    let finalId = (!isTempId && opt.id) ? opt.id : undefined;

                    if (isRankParent && opt.type === 'rank') {
                        const rankVal = opt.value !== undefined && opt.value !== null && opt.value !== '' ? opt.value : (rankChildCount + 1);
                        finalId = `${effRecodedId}_(${rankVal})`;
                        rankChildCount++;
                    } else if (!finalId) {
                        finalId = `opt_${Date.now()}_${i}`;
                    }

                    let mappedLine = null;
                    if (opt.line === "일반선") mappedLine = "thin";
                    else if (opt.line === "굵은선") mappedLine = "thick";
                    else if (opt.line === "이중선") mappedLine = "double";
                    else if (opt.line && opt.line !== "선택 안함") mappedLine = opt.line;

                    const rowLogic = isBase ? (filterExp || '') : (opt.logic || '');

                    return {
                        ...opt,
                        id: finalId,
                        index: i + 1,
                        label: opt.label ? opt.label.replace(/^\s*/, '') : '',
                        type: opt.type,
                        row_role: rowRole,
                        target_var: opt.target_var || null,
                        line: mappedLine || "",
                        color: opt.color || null,
                        bottom_pinned: !!opt.bottom_pinned,
                        bottom_order: opt.bottom_pinned && opt.bottom_order !== undefined && opt.bottom_order !== null && opt.bottom_order !== '' ? Number(opt.bottom_order) : null,
                        group_id: opt.group_id ?? null,
                        group_label: opt.group_label ?? null,
                        tier: opt.tier !== undefined && opt.tier !== null && opt.tier !== '' ? Number(opt.tier) : null,
                        parent_group_id: opt.parent_group_id ?? null,
                        round: opt.round !== undefined && opt.round !== '' ? Number(opt.round) : (isStat ? 2 : null),
                        logic: rowLogic,
                        value: opt.value !== undefined && opt.value !== null && String(opt.value).trim() !== '' && !isNaN(Number(opt.value)) ? Number(opt.value) : null
                    };
                });
            }

            // banner 값: 항상 배열로
            const bannerArr = stub.x_info
                ? (Array.isArray(stub.x_info) ? stub.x_info : [stub.x_info])
                : [];

            // 1) dp_request_recoded_items: 원본 base variable 기반인 경우만
            // 주의: rank child는 dp_request_recoded_items에 들어가면 안 됩니다 (백엔드 에러 원인).
            // 안전장치로 _(숫자) 패턴인 경우 제외.
            const isRankChildFormat = /_\([0-9+]+\)$/.test(effRecodedId);
            if (effSourceId && effSourceId !== effRecodedId && !isRankChildFormat) {
                stubItems.push({
                    source_var_id: effSourceId,
                    recoded_var_id: effRecodedId,
                    label: stub.var_label || '',
                    scale_preset_id: stub.scale_preset_name || null,
                    rank_preset_id: stub.rank_preset_name || null,
                    group_preset_id: stub.group_preset_name || null,
                    stat_preset_id: stub.stat_summary || null,
                    filter_expression: filterExp || null,
                    banner: bannerArr,
                    sort_mode: stub.sort_mode || 'none',
                    is_hidden: Boolean(stub.is_hidden)
                });
            }

            const origStub = origStubMap.get(effRecodedId);
            const isRankPresetChanged = !isCustomLike && Boolean(
                stub._rank_preset_changed ||
                (origStub && String(origStub.rank_preset_name || '').trim() !== String(stub.rank_preset_name || '').trim())
            );
            const isScaleOrGroupOrStatChanged = !isCustomLike && Boolean(
                origStub && (
                    String(origStub.scale_preset_name || '').trim() !== String(stub.scale_preset_name || '').trim() ||
                    String(origStub.group_preset_name || '').trim() !== String(stub.group_preset_name || '').trim() ||
                    String(origStub.stat_summary || '').trim() !== String(stub.stat_summary || '').trim()
                )
            );
            const isAnyPresetChanged = !isCustomLike && Boolean(
                presetChangedVarIds.has(effRecodedId) ||
                isRankPresetChanged ||
                isScaleOrGroupOrStatChanged ||
                (stub._sync_status === 'added' && (stub.scale_preset_name || stub.rank_preset_name || stub.group_preset_name || stub.stat_summary))
            );
            if (isAnyPresetChanged) {
                presetChangedVarIds.add(effRecodedId);
            }

            let finalRankOutputs = undefined;
            if (isRankParent) {
                if (isRankPresetChanged && !stub._manual_rank_outputs) {
                    if (!stub.rank_preset_name) {
                        finalRankOutputs = [];
                    } else {
                        // 프리셋이 변경된 경우 이전 프리셋(3순위누적 등)의 rank_outputs를 보내지 않고 백엔드가 새 rank_preset_id 기준으로 생성하도록 위임
                        finalRankOutputs = undefined;
                    }
                } else if (stub.rank_outputs && Array.isArray(stub.rank_outputs) && stub.rank_outputs.length > 0) {
                    const outputById = new Map();
                    stub.rank_outputs.forEach(out => {
                        const { rankIdStr, startRank, endRank } = parseRankOutputSpec(out);
                        const childId = `${effRecodedId}_(${rankIdStr})`;
                        if (!outputById.has(childId)) {
                            const cleanedOut = { ...out };
                            delete cleanedOut._manual_range;
                            outputById.set(childId, {
                                ...cleanedOut,
                                start_rank: startRank,
                                end_rank: endRank,
                                rank_output: rankIdStr,
                                recoded_var_id: childId,
                                parent_stub_id: effRecodedId,
                                source_var_id: effSourceId
                            });
                        }
                    });
                    finalRankOutputs = Array.from(outputById.values());
                } else if (Array.isArray(stub.rank_outputs) && stub.rank_outputs.length === 0 && !stub.rank_preset_name) {
                    finalRankOutputs = [];
                }
            }
            resolvedRankOutputsByParent.set(effRecodedId, finalRankOutputs);

            let effectiveCustomizedFields = Array.isArray(stub.customized_fields) ? [...stub.customized_fields] : [];
            if (isRankPresetChanged && !stub._manual_rank_outputs) {
                effectiveCustomizedFields = effectiveCustomizedFields.filter(
                    f => f !== 'rank_outputs' && f !== 'rank_preset_id'
                );
            }
            if (isScaleOrGroupOrStatChanged) {
                effectiveCustomizedFields = effectiveCustomizedFields.filter(f => f !== 'info');
            }

            // 2) variables: 상세 속성 전체 (info는 base 포함 전체)
            const effectiveVarType = isNonBaseComputedStub ? 'custom' : (stub.var_type || 'single');
            variablesMap[effRecodedId] = {
                id: effRecodedId,
                source_var_id: effSourceId,
                label: stub.var_label || '',
                type: effectiveVarType,
                stub_kind: isCustomLike ? 'custom' : 'source_based',
                variable_role: 'stub',
                managed_by: 'recoded_editor',
                metadata_status: 'explicit',
                scale_preset_id: isNonBaseComputedStub ? null : (stub.scale_preset_name || null),
                rank_preset_id: isRankParent ? (stub.rank_preset_name || null) : null,
                group_preset_id: isNonBaseComputedStub ? null : (stub.group_preset_name || null),
                stat_preset_id: isNonBaseComputedStub ? null : (stub.stat_summary || null),
                condition: filterExp || null,
                banner: bannerArr,
                info: infoArray ? infoArray.filter(opt => !isRankParent || opt.type !== 'rank') : undefined,
                sort_mode: stub.sort_mode && stub.sort_mode !== 'none' ? stub.sort_mode : null,
                customized_fields: effectiveCustomizedFields,
                is_hidden: Boolean(stub.is_hidden),
                ...(isRankParent && finalRankOutputs !== undefined ? { rank_outputs: finalRankOutputs } : {})
            };
        }

        // 3. 데이터맵 동기화(변수 새로고침) 삭제예정 행 + 스터브 그리드에서 제거된 기존 행(분리 요약표 부분삭제 등)을 delete_ids로 수집
        const activeRecodedIdSet = new Set(activeStubs.map(s => String(s.recoded_var_id || '').trim()).filter(Boolean));
        const deletedIdSet = new Set();
        originalRecodedIds.forEach(origId => {
            const cleanOrig = String(origId || '').trim();
            if (cleanOrig && !activeRecodedIdSet.has(cleanOrig)) {
                deletedIdSet.add(cleanOrig);
            }
        });
        deletedSyncStubs.forEach(s => {
            const rid = String(s.recoded_var_id || '').trim();
            if (!rid) return;
            deletedIdSet.add(rid);
            if (Array.isArray(s.rank_outputs)) {
                s.rank_outputs.forEach(out => {
                    const { rankIdStr } = parseRankOutputSpec(out);
                    if (rankIdStr) deletedIdSet.add(`${rid}_(${rankIdStr})`);
                });
            }
            originalRecodedIds.forEach(origId => {
                if (origId.startsWith(`${rid}_(`)) {
                    deletedIdSet.add(origId);
                }
            });
        });
        const deletedIds = Array.from(deletedIdSet);

        // 숨김 처리된 모든 스터브(원본·문항추가·커스텀·복제 포함, 삭제예정 제외)의 식별자를 hidden_stub_base_var_ids로 수집
        const hiddenStubSet = new Set();
        activeStubs.forEach(s => {
            if (!s.is_hidden) return;
            const rid = String(s.recoded_var_id || '').trim();
            const isCopiedOrCustom = Boolean(
                s._is_custom ||
                s._origin === 'copied' ||
                s.var_type === 'custom' ||
                rid.startsWith('custom_') ||
                rid.includes('_copy_') ||
                !s.source_var_id
            );
            const hiddenKey = isCopiedOrCustom ? rid : String(s.source_var_id || rid).trim();
            if (hiddenKey) hiddenStubSet.add(hiddenKey);
        });
        const hiddenStubBaseVarIds = Array.from(hiddenStubSet);

        // 4. 현재 순서 배열 (order_ids, 삭제예정 제외)
        // 자식 rank item도 순서에 명시적으로 추가해야 합니다. (이전 프리셋의 잔여 child ID가 포함되지 않도록 확정된 finalRankOutputs 기준 사용)
        const orderIds = [];
        for (const s of activeStubs) {
            if (s.recoded_var_id) {
                const effRecodedId = s.recoded_var_id.trim();
                orderIds.push(effRecodedId);

                const effectiveOutputs = resolvedRankOutputsByParent.get(effRecodedId);
                if (Array.isArray(effectiveOutputs) && effectiveOutputs.length > 0) {
                    effectiveOutputs.forEach(out => {
                        const { rankIdStr } = parseRankOutputSpec(out);
                        const childId = `${effRecodedId}_(${rankIdStr})`;
                        orderIds.push(childId);
                    });
                }
            }
        }

        const effectiveForceReapplyIds = Array.from(new Set([
            ...(Array.isArray(forceReapplyIds) ? forceReapplyIds : []),
            ...presetChangedVarIds
        ]));

        const requestData = {
            pageid: pageId,
            user: user,
            dp_request_recoded_items: stubItems,
            summary_folders: summaryFolders,
            order_ids: orderIds,
            delete_ids: deletedIds,
            hidden_stub_base_var_ids: hiddenStubBaseVarIds,
            variables: variablesMap,
            force_reapply_preset_ids: effectiveForceReapplyIds,
            auto_recode: true,
            auto_generate_summary: false,
            reset_to_default: false
        };

        let isSuccess = false;
        loadingSpinner.show();
        try {
            const result = await saveRecodedOverview.mutateAsync(requestData);
            if (String(result?.success) === '777') {
                if (onUnsavedChange) onUnsavedChange(false);

                // 가이드라인 13번: 임시 스터브 ID 교체
                const payload = result?.resultjson || result?.data?.resultjson || {};
                if (payload.created_custom_stubs && Array.isArray(payload.created_custom_stubs)) {
                    const idMap = {};
                    payload.created_custom_stubs.forEach(mapping => {
                        if (mapping.client_id && mapping.recoded_var_id) {
                            idMap[mapping.client_id] = mapping.recoded_var_id;
                        }
                    });

                    setStubs(prevStubs => prevStubs.map(stub => {
                        if (idMap[stub.recoded_var_id]) {
                            return {
                                ...stub,
                                _row_id: idMap[stub.recoded_var_id],
                                recoded_var_id: idMap[stub.recoded_var_id],
                                _is_custom: false
                            };
                        }
                        return stub;
                    }));

                    if (selectedStubForModal && idMap[selectedStubForModal]) {
                        setSelectedStubForModal(idMap[selectedStubForModal]);
                    }
                }

                let idsToReapply = Array.from(presetChangedVarIds);
                if (payload.created_custom_stubs && Array.isArray(payload.created_custom_stubs)) {
                    const idMap = {};
                    payload.created_custom_stubs.forEach(mapping => {
                        if (mapping.client_id && mapping.recoded_var_id) {
                            idMap[mapping.client_id] = mapping.recoded_var_id;
                        }
                    });
                    idsToReapply = idsToReapply.map(id => idMap[id] || id);
                }

                if (idsToReapply.length > 0) {
                    const reapplyResult = await reapplyPreset.mutateAsync({
                        pageid: pageId,
                        user: user,
                        recoded_var_ids: idsToReapply
                    });
                    if (String(reapplyResult?.success ?? reapplyResult?.data?.success) === '777' || reapplyResult?.status === 'success') {
                        setModifiedPresetIds(new Set());
                    } else {
                        console.error('Failed to reapply presets:', reapplyResult);
                    }
                }

                await fetchOverview(); // 저장 후 목록 최신화
                await onRefresh?.();
                isSuccess = true;
            } else {
                modal.showAlert('오류', result?.message || result?.Message || '저장 처리에 실패했습니다.');
                return false;
            }
        } catch (err) {
            console.error(err);
            modal.showAlert('오류', err?.response?.data?.message || err?.message || '저장 중 서버 오류가 발생했습니다.');
            return false;
        } finally {
            loadingSpinner.hide();
        }

        if (isSuccess) {
            setTimeout(() => {
                modal.showAlert('알림', '스터브가 저장되었습니다.');
            }, 100);
            return true;
        }
    };





    // 데이터맵 기준 실시간 동기화 오버뷰 조회 공통 헬퍼 (POST /dp-request/recoded/overview?syncMap=true)
    const fetchSyncedMapData = useCallback(async () => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) {
            modal.showAlert('알림', '사용자 정보나 페이지 정보를 확인할 수 없습니다.');
            return null;
        }

        const [syncRes, tableRes] = await Promise.all([
            syncRecodedOverviewMap.mutateAsync({ user, pageid: pageId, syncMap: true, sync_map: true }),
            getTableDetail.mutateAsync({ pageid: pageId, user }).catch(() => null)
        ]);
        const resultData = syncRes?.data?.resultjson || syncRes?.resultjson || syncRes || {};
        const tableDetailJson = tableRes?.resultjson || tableRes?.data?.resultjson || {};

        const nextScalePresets = normalizePresetList(resultData.presets?.scale || scalePresets, tableDetailJson.scale_presets || []);
        const nextRankPresets = normalizePresetList(resultData.presets?.rank || rankPresets, tableDetailJson.rank_presets || []);
        const nextGroupPresets = normalizePresetList(resultData.presets?.group || groupPresets, tableDetailJson.group_presets || []);
        const nextStatPresets = normalizePresetList(resultData.presets?.stat || statPresets, []);

        const rawBaseVars = resultData.base_variables ?? tableDetailJson.base_variables ?? {};
        const baseVarByLower = new Map();
        const orderedBaseVarIds = [];
        const nextBaseVarSet = new Set();

        const registerBaseVar = (fallbackKey, bvObj) => {
            if (!bvObj || typeof bvObj !== 'object') return;
            const resolvedId = String(bvObj.id ?? bvObj.name ?? fallbackKey ?? '').trim();
            if (!resolvedId || resolvedId === 'count' || resolvedId === 'first') return;
            const lower = resolvedId.toLowerCase();
            if (!baseVarByLower.has(lower)) {
                baseVarByLower.set(lower, { id: resolvedId, bv: bvObj });
                orderedBaseVarIds.push(resolvedId);
            }
            addBaseVarIdToSet(nextBaseVarSet, resolvedId);
        };

        if (Array.isArray(rawBaseVars)) {
            rawBaseVars.forEach(bv => registerBaseVar(bv?.id ?? bv?.name, bv));
        } else if (rawBaseVars && typeof rawBaseVars === 'object') {
            Object.entries(rawBaseVars).forEach(([k, bv]) => {
                if (k === 'count' || k === 'first') return;
                registerBaseVar(k, bv);
            });
        }

        if (nextBaseVarSet.size > 0) {
            latestBaseVarIdsByPage.set(String(pageId), nextBaseVarSet);
        }

        const syncVarsMap = resultData.variables || tableDetailJson.recoded_variables || {};
        setDisplayNameMap(prev => ({
            ...prev,
            ...buildDisplayNameMap(rawBaseVars, syncVarsMap)
        }));

        const syncStubItems = Array.isArray(resultData.stub_grid_items) ? resultData.stub_grid_items : [];
        const syncStubBySourceLower = new Map();
        const syncStubByRecodedLower = new Map();
        const syncParentStubItems = [];

        syncStubItems.forEach(it => {
            if (!it || typeof it !== 'object') return;
            const rid = String(it.recoded_var_id || '').trim();
            const vMeta = rid ? syncVarsMap[rid] : null;
            if (vMeta && (vMeta.generated_kind === 'rank_child' || vMeta.parent_stub_id)) return;
            if (/_\([0-9+]+\)$/.test(rid)) return;

            const isCustomRow = Boolean(
                it._is_custom ||
                vMeta?.stub_kind === 'custom' ||
                it.type === 'custom' ||
                rid.startsWith('custom_') ||
                rid.includes('_copy_')
            );
            let sid = String(it.source_var_id || '').trim();
            if (!sid && !isCustomRow && rid) {
                sid = rid.endsWith('_stub') ? rid.replace(/_stub$/, '') : rid;
            }

            if (rid && !syncStubByRecodedLower.has(rid.toLowerCase())) {
                syncStubByRecodedLower.set(rid.toLowerCase(), it);
            }
            if (sid && !isCustomRow && !syncStubBySourceLower.has(sid.toLowerCase())) {
                syncStubBySourceLower.set(sid.toLowerCase(), it);
                syncParentStubItems.push({ ...it, _resolved_source_id: sid });
            }
        });

        const rawAutoGroupMap = resultData.auto_group_map || {};
        const autoGroupLowerMap = new Map();
        if (rawAutoGroupMap && typeof rawAutoGroupMap === 'object') {
            Object.entries(rawAutoGroupMap).forEach(([k, val]) => {
                if (val === undefined || val === null || val === '') return;
                const presetId = typeof val === 'object'
                    ? String(val.preset_id ?? val.id ?? val.group_preset_id ?? val.name ?? val.label ?? '').trim()
                    : String(val).trim();
                if (presetId) {
                    autoGroupLowerMap.set(String(k).trim().toLowerCase(), presetId);
                }
            });
        }

        const resolveAutoGroup = (sid, rid) => {
            if (sid) {
                const hit = autoGroupLowerMap.get(String(sid).trim().toLowerCase());
                if (hit) return hit;
            }
            if (rid) {
                const cleanRid = String(rid).trim().toLowerCase();
                const hitRid = autoGroupLowerMap.get(cleanRid);
                if (hitRid) return hitRid;
                if (cleanRid.endsWith('_stub')) {
                    const hitBase = autoGroupLowerMap.get(cleanRid.replace(/_stub$/, ''));
                    if (hitBase) return hitBase;
                }
            }
            return '';
        };

        return {
            resultData,
            baseVarByLower,
            orderedBaseVarIds,
            syncVarsMap,
            syncStubBySourceLower,
            syncStubByRecodedLower,
            syncParentStubItems,
            resolveAutoGroup,
            nextScalePresets,
            nextRankPresets,
            nextGroupPresets,
            nextStatPresets
        };
    }, [auth?.user?.userId, getTableDetail, groupPresets, modal, rankPresets, scalePresets, statPresets, syncRecodedOverviewMap]);

    const resolveStubMapBaseId = useCallback((stub, baseVarByLower) => {
        if (!stub || stub.var_type === 'summary') return null;
        const rid = String(stub.recoded_var_id || '').trim();
        if (
            stub._is_custom ||
            stub._origin === 'copied' ||
            stub.var_type === 'custom' ||
            rid.startsWith('custom_') ||
            rid.includes('_copy_')
        ) {
            return null;
        }
        if (stub.source_var_id) {
            return String(stub.source_var_id).trim();
        }
        if (rid.endsWith('_stub')) {
            const cand = rid.replace(/_stub$/, '');
            if (cand && (!baseVarByLower || baseVarByLower.size === 0 || baseVarByLower.has(cand.toLowerCase()))) {
                return cand;
            }
        }
        return null;
    }, []);

    // 1) 변수 새로고침: 데이터맵의 추가문항 생성 및 삭제될 문항 UI 구분 (저장 시 반영)
    const handleSyncVariables = useCallback(async () => {
        setSyncingColumn('var');
        loadingSpinner.show();
        let alertMessage = '';
        try {
            const syncData = await fetchSyncedMapData();
            if (!syncData) return;

            const {
                baseVarByLower,
                orderedBaseVarIds,
                syncVarsMap,
                syncStubBySourceLower,
                syncParentStubItems,
                resolveAutoGroup,
                nextScalePresets,
                nextRankPresets,
                nextGroupPresets,
                nextStatPresets
            } = syncData;

            if (nextScalePresets.length > 0) setScalePresets(nextScalePresets);
            if (nextRankPresets.length > 0) {
                setRankPresets(nextRankPresets);
                latestRankPresetsCache = nextRankPresets;
            }
            if (nextGroupPresets.length > 0) setGroupPresets(nextGroupPresets);
            if (nextStatPresets.length > 0) setStatPresets(nextStatPresets);

            const currentStubs = stubsRef.current || [];
            const representedBaseLower = new Set();
            const representedRecodedLower = new Set();
            let newlyMarkedDeleted = 0;
            let totalDeletedPending = 0;
            let restoredCount = 0;

            const updatedExisting = [];
            currentStubs.forEach(s => {
                const rid = String(s.recoded_var_id || '').trim();
                const baseId = resolveStubMapBaseId(s, baseVarByLower);
                if (!baseId) {
                    if (rid) representedRecodedLower.add(rid.toLowerCase());
                    updatedExisting.push(s);
                    return;
                }

                const lowerBase = baseId.toLowerCase();
                const existsInMap = baseVarByLower.size > 0
                    ? baseVarByLower.has(lowerBase)
                    : syncStubBySourceLower.has(lowerBase);

                if (!existsInMap) {
                    // 이전에 저장되지 않은 임시 추가 행이 다시 맵에서 사라진 경우 즉시 제거
                    if (s._sync_status === 'added' && s._is_new && !originalRecodedIds.includes(rid)) {
                        restoredCount++;
                        return;
                    }
                    totalDeletedPending++;
                    if (s._sync_status !== 'deleted') {
                        newlyMarkedDeleted++;
                        updatedExisting.push({ ...s, _sync_status: 'deleted' });
                    } else {
                        updatedExisting.push(s);
                    }
                } else {
                    const canonicalBaseId = baseVarByLower.get(lowerBase)?.id || baseId;
                    representedBaseLower.add(lowerBase);
                    if (rid) representedRecodedLower.add(rid.toLowerCase());
                    if (s._sync_status === 'deleted') {
                        restoredCount++;
                        updatedExisting.push({ ...s, source_var_id: canonicalBaseId, _sync_status: null });
                    } else if (!s.source_var_id) {
                        updatedExisting.push({ ...s, source_var_id: canonicalBaseId });
                    } else {
                        updatedExisting.push(s);
                    }
                }
            });

            // 데이터맵 기준 후보 순서 구성 (syncParentStubItems 우선 + base_variables 보충)
            const candidateOrder = [];
            const seenCandLower = new Set();
            syncParentStubItems.forEach(it => {
                const sid = String(it._resolved_source_id || it.source_var_id || '').trim();
                if (!sid) return;
                const lower = sid.toLowerCase();
                if (baseVarByLower.size > 0 && !baseVarByLower.has(lower)) return;
                if (!seenCandLower.has(lower)) {
                    seenCandLower.add(lower);
                    candidateOrder.push(sid);
                }
            });
            orderedBaseVarIds.forEach(bid => {
                const lower = bid.toLowerCase();
                if (lower === 'pid' && !syncStubBySourceLower.has(lower)) return;
                if (!seenCandLower.has(lower)) {
                    seenCandLower.add(lower);
                    candidateOrder.push(bid);
                }
            });

            const defaultBannerId = banners[0]?.id || '';
            let addedCount = 0;
            const workingList = [...updatedExisting];

            candidateOrder.forEach((candBaseId, candIdx) => {
                const lowerBase = candBaseId.toLowerCase();
                const syncItem = syncStubBySourceLower.get(lowerBase);
                const bvEntry = baseVarByLower.get(lowerBase);
                const bv = bvEntry?.bv || {};
                const canonicalBaseId = bvEntry?.id || candBaseId;
                const candRecodedId = String(syncItem?.recoded_var_id || `${canonicalBaseId}_stub`).trim();

                if (representedBaseLower.has(lowerBase) || representedRecodedLower.has(candRecodedId.toLowerCase())) {
                    return;
                }

                const syncVarObj = syncVarsMap[candRecodedId] || {};
                const vType = syncItem?.type || syncVarObj.type || bv.type || 'single';
                const autoGrp = resolveAutoGroup(canonicalBaseId, candRecodedId);
                const rawBanner = Array.isArray(syncItem?.banner) ? (syncItem.banner[0] || '') : (syncItem?.banner || '');
                const rawStat = syncItem?.stat_preset_id || syncVarObj.stat_preset_id || '';
                const rawScale = syncItem?.scale_preset_id || syncVarObj.scale_preset_id || '';
                const rawRank = syncItem?.rank_preset_id || syncVarObj.rank_preset_id || '';

                let newStubRow = {
                    _row_id: `row_${Date.now()}_${Math.random()}`,
                    _is_custom: false,
                    _is_new: true,
                    _sync_status: 'added',
                    is_hidden: false,
                    source_var_id: canonicalBaseId,
                    recoded_var_id: candRecodedId,
                    var_label: syncItem?.label || syncItem?.var_label || bv.label || bv.var_label || '',
                    var_type: vType,
                    condition: syncItem?.filter_expression || syncItem?.condition || '',
                    x_info: rawBanner || defaultBannerId,
                    group_preset_name: canUseGroupPreset(vType) ? (autoGrp || syncItem?.group_preset_id || syncVarObj.group_preset_id || '') : '',
                    stat_summary: canUseStatPreset(vType) ? (rawStat === 'default_double' ? '' : rawStat) : '',
                    scale_preset_name: canUseScalePreset(vType) ? (rawScale === 'default_double' ? '' : (rawScale || nextScalePresets[0]?.id || '')) : '',
                    rank_preset_name: canUseRankPreset(vType) ? (rawRank || nextRankPresets[0]?.id || '') : '',
                    sort_mode: syncItem?.sort_mode || 'none',
                    info: (Array.isArray(syncItem?.info) && syncItem.info.length > 0) ? syncItem.info : (Array.isArray(bv.info) ? bv.info : []),
                    banner: (rawBanner || defaultBannerId) ? [rawBanner || defaultBannerId] : []
                };

                if (canUseRankPreset(vType) && newStubRow.rank_preset_name) {
                    newStubRow = syncRowOnPresetUpdate(newStubRow, 'rank_preset_name', newStubRow.rank_preset_name, nextRankPresets);
                }

                // 직전 데이터맵 문항 바로 뒤에 삽입하여 설문 순서 유지
                let insertIdx = -1;
                for (let p = candIdx - 1; p >= 0; p--) {
                    const prevLower = candidateOrder[p].toLowerCase();
                    const foundIdx = workingList.findIndex(row => {
                        const rowBase = resolveStubMapBaseId(row, baseVarByLower);
                        return rowBase && rowBase.toLowerCase() === prevLower;
                    });
                    if (foundIdx !== -1) {
                        insertIdx = foundIdx + 1;
                        break;
                    }
                }
                if (insertIdx !== -1) {
                    workingList.splice(insertIdx, 0, newStubRow);
                } else {
                    workingList.push(newStubRow);
                }

                representedBaseLower.add(lowerBase);
                representedRecodedLower.add(candRecodedId.toLowerCase());
                addedCount++;
            });

            if (addedCount > 0 || newlyMarkedDeleted > 0 || restoredCount > 0) {
                setStubs(workingList);
                if (onUnsavedChange) onUnsavedChange(true);
                const summaryParts = [];
                if (addedCount > 0) summaryParts.push(`추가 ${addedCount}건`);
                if (totalDeletedPending > 0) summaryParts.push(`삭제예정 ${totalDeletedPending}건`);
                if (restoredCount > 0 && addedCount === 0 && totalDeletedPending === 0) summaryParts.push(`복구/정리 ${restoredCount}건`);
                alertMessage = `변수 동기화 완료 (${summaryParts.join(', ')}) · 저장 시 반영됩니다.`;
            } else if (totalDeletedPending > 0) {
                alertMessage = `현재 삭제예정 ${totalDeletedPending}건이 대기 중입니다. (저장 시 반영)`;
            } else {
                alertMessage = '데이터맵과 변수 구성이 동일합니다.';
            }
        } catch (err) {
            console.error('handleSyncVariables error:', err);
            modal.showAlert('오류', err?.response?.data?.message || err?.message || '변수 동기화 중 오류가 발생했습니다.');
        } finally {
            setSyncingColumn(null);
            loadingSpinner.hide();
        }
        if (alertMessage) {
            setTimeout(() => {
                modal.showAlert('알림', alertMessage);
            }, 50);
        }
    }, [banners, fetchSyncedMapData, loadingSpinner, modal, onUnsavedChange, originalRecodedIds, resolveStubMapBaseId]);

    // 2) 라벨 새로고침: POST /dp-request/recoded/sync-labels 기반 라벨 및 그룹 프리셋 동기화
    const handleSyncLabels = useCallback(async () => {
        const pageId = sessionStorage.getItem('pageId');
        const user = auth?.user?.userId;
        if (!pageId || !user) {
            modal.showAlert('알림', '사용자 정보나 페이지 정보를 확인할 수 없습니다.');
            return;
        }

        setSyncingColumn('label');
        loadingSpinner.show();
        let alertMessage = '';
        try {
            const syncRes = await syncRecodedLabels.mutateAsync({ pageid: pageId, user });
            if (syncRes?.success !== undefined && String(syncRes.success) !== '777' && syncRes?.status !== 'success') {
                modal.showAlert('오류', syncRes?.message || syncRes?.Message || '라벨 동기화에 실패했습니다.');
                return;
            }

            const resultData = syncRes?.data?.resultjson || syncRes?.resultjson || syncRes?.data || syncRes || {};
            const rawBaseVars = resultData.base_variables || {};
            const baseVarByLower = new Map();
            const nextBaseVarSet = new Set();

            const registerBaseVar = (fallbackKey, bvObj) => {
                if (!bvObj || typeof bvObj !== 'object') return;
                const resolvedId = String(bvObj.id ?? bvObj.name ?? fallbackKey ?? '').trim();
                if (!resolvedId || resolvedId === 'count' || resolvedId === 'first') return;
                const lower = resolvedId.toLowerCase();
                if (!baseVarByLower.has(lower)) {
                    baseVarByLower.set(lower, { id: resolvedId, bv: bvObj });
                }
                addBaseVarIdToSet(nextBaseVarSet, resolvedId);
            };

            if (Array.isArray(rawBaseVars)) {
                rawBaseVars.forEach(bv => registerBaseVar(bv?.id ?? bv?.name, bv));
            } else if (rawBaseVars && typeof rawBaseVars === 'object') {
                Object.entries(rawBaseVars).forEach(([k, bv]) => {
                    if (k === 'count' || k === 'first') return;
                    registerBaseVar(k, bv);
                });
            }

            if (nextBaseVarSet.size > 0) {
                latestBaseVarIdsByPage.set(String(pageId), nextBaseVarSet);
            }

            setDisplayNameMap(prev => ({
                ...prev,
                ...buildDisplayNameMap(rawBaseVars, {})
            }));

            // 서버 응답의 group_presets 그대로 반영
            const presetsChanged = Boolean(resultData.presets_changed);
            let validGroupPresetIdSet = null;

            if (Array.isArray(resultData.group_presets)) {
                const nextGroupPresets = normalizePresetList(resultData.group_presets);
                setGroupPresets(nextGroupPresets);
                validGroupPresetIdSet = new Set(nextGroupPresets.map(p => String(p.id)));
            }

            // 서버 응답의 auto_group_map 그대로 매핑
            const rawAutoGroupMap = resultData.auto_group_map || {};
            const autoGroupLowerMap = new Map();
            if (rawAutoGroupMap && typeof rawAutoGroupMap === 'object') {
                Object.entries(rawAutoGroupMap).forEach(([k, val]) => {
                    if (val === undefined || val === null || val === '') return;
                    const presetId = typeof val === 'object'
                        ? String(val.preset_id ?? val.id ?? val.group_preset_id ?? val.name ?? val.label ?? '').trim()
                        : String(val).trim();
                    if (presetId) {
                        autoGroupLowerMap.set(String(k).trim().toLowerCase(), presetId);
                    }
                });
            }

            const resolveMappedGroup = (sid, rid) => {
                if (sid) {
                    const hit = autoGroupLowerMap.get(String(sid).trim().toLowerCase());
                    if (hit) return hit;
                }
                if (rid) {
                    const cleanRid = String(rid).trim().toLowerCase();
                    const hitRid = autoGroupLowerMap.get(cleanRid);
                    if (hitRid) return hitRid;
                    if (cleanRid.endsWith('_stub')) {
                        const hitBase = autoGroupLowerMap.get(cleanRid.replace(/_stub$/, ''));
                        if (hitBase) return hitBase;
                    }
                }
                return '';
            };

            const currentStubs = stubsRef.current || [];
            let labelUpdatedCount = 0;
            let optionUpdatedCount = 0;
            let groupUpdatedCount = 0;
            const presetReapplyIds = [];

            const nextStubs = currentStubs.map(s => {
                if (s._sync_status === 'deleted') return s;
                const baseId = resolveStubMapBaseId(s, baseVarByLower);
                if (!baseId) return s;

                const lowerBase = baseId.toLowerCase();
                const rid = String(s.recoded_var_id || '').trim();
                const bv = baseVarByLower.get(lowerBase)?.bv;

                // 1) 문항 라벨 비교
                const mapLabel = bv?.label ?? bv?.var_label;
                const isVarLabelDiff = mapLabel !== undefined && mapLabel !== null && String(mapLabel) !== String(s.var_label ?? '');

                // 2) 그룹 프리셋(auto_group_map) 매핑 비교
                const currentGroup = String(s.group_preset_name || '').trim();
                let targetGroup = currentGroup;
                let groupPresetContentChanged = false;

                if (canUseGroupPreset(s.var_type)) {
                    const mappedGrp = resolveMappedGroup(baseId, rid);
                    if (mappedGrp) {
                        targetGroup = mappedGrp;
                        if (currentGroup === mappedGrp && presetsChanged) {
                            groupPresetContentChanged = true;
                        }
                    } else if (currentGroup && validGroupPresetIdSet && !validGroupPresetIdSet.has(currentGroup)) {
                        targetGroup = '';
                    }
                }
                const isGroupDiff = targetGroup !== currentGroup;

                // 3) 보기 라벨 및 보기 항목(info) 데이터맵 기준 동기화
                const bvOptMap = new Map();
                const bvOrderedOpts = [];
                if (Array.isArray(bv?.info)) {
                    bv.info.forEach(cat => {
                        if (!cat || typeof cat !== 'object') return;
                        const rawVal = cat.value ?? cat.code ?? cat.val;
                        const rawLbl = cat.label ?? cat.name ?? cat.text;
                        if (rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '' && rawLbl !== undefined && rawLbl !== null) {
                            const valKey = String(rawVal).trim();
                            if (!bvOptMap.has(valKey)) {
                                bvOptMap.set(valKey, String(rawLbl));
                                bvOrderedOpts.push({ valKey, rawVal, rawLabel: String(rawLbl) });
                            }
                        }
                    });
                }

                let isOptionDiff = false;
                let nextInfo = s.info;
                const lowerType = String(s.var_type || '').toLowerCase();
                const isOpenType = lowerType === 'open(문자)' || lowerType === 'open(숫자)' || lowerType === 'double' || lowerType === 'open-num' || lowerType === 'open-text';

                if (bvOrderedOpts.length > 0 && !isOpenType) {
                    const currentInfo = Array.isArray(s.info) ? s.info : [];
                    const isStandardOptionRow = (opt) => {
                        if (!opt || typeof opt !== 'object') return false;
                        const isBase = opt.type === 'base' || opt.row_role === 'base';
                        const isStat = ["mean", "median", "mode", "min", "max", "var", "std", "sum", "variance", "rse"].includes(opt.type) || opt.row_role === 'stat';
                        if (isBase || isStat || opt.type === 'rank' || opt.group_id || opt.row_role === 'group') return false;
                        return opt.value !== undefined && opt.value !== null && String(opt.value).trim() !== '';
                    };

                    const existingOptByVal = new Map();
                    let templateOpt = null;
                    let existingOptionCount = 0;
                    const hasGroupRows = currentInfo.some(opt => opt && (opt.group_id || opt.row_role === 'group'));

                    currentInfo.forEach(opt => {
                        if (isStandardOptionRow(opt)) {
                            existingOptionCount++;
                            if (!templateOpt) templateOpt = opt;
                            const vk = String(opt.value).trim();
                            if (!existingOptByVal.has(vk)) {
                                existingOptByVal.set(vk, opt);
                            }
                        }
                    });

                    const isMultiLike = ['multi', 'rank', 'minrank', 'maxrank'].includes(lowerType);
                    const leadingPrefix = templateOpt ? (String(templateOpt.label ?? '').match(/^_+/) || [''])[0] : '';
                    const optType = templateOpt?.type || (isMultiLike ? 'multi' : 'option');
                    const usesInSyntax = templateOpt?.logic ? /\bin\s*\[/i.test(String(templateOpt.logic)) : isMultiLike;
                    let logicVar = baseId;
                    if (templateOpt?.logic) {
                        const mVar = String(templateOpt.logic).trim().match(/^([A-Za-z0-9_]+)\s*(?:==|in\b)/i);
                        if (mVar && mVar[1]) logicVar = mVar[1];
                    }

                    const createNewOptionRow = ({ valKey, rawVal, rawLabel }) => {
                        const cleanLabel = rawLabel.replace(/^_+/, '');
                        const parsedVal = !isNaN(Number(valKey)) ? Number(valKey) : rawVal;
                        return {
                            id: `opt_${Date.now()}_${valKey}_${Math.random().toString(36).slice(2, 6)}`,
                            label: `${leadingPrefix}${cleanLabel}`,
                            type: optType,
                            row_role: 'option',
                            logic: usesInSyntax ? `${logicVar} in [${valKey}]` : `${logicVar} == ${valKey}`,
                            value: parsedVal,
                            target_var: null,
                            line: '',
                            color: null,
                            bottom_pinned: false,
                            bottom_order: null,
                            group_id: null,
                            group_label: null,
                            tier: null,
                            parent_group_id: null,
                            round: null
                        };
                    };

                    if (currentInfo.length === 0) {
                        isOptionDiff = true;
                        nextInfo = [
                            {
                                id: `opt_base_${Date.now()}`,
                                label: 'Base',
                                type: 'base',
                                row_role: 'base',
                                logic: s.condition || `${logicVar} is not null`,
                                value: null,
                                round: 0
                            },
                            ...bvOrderedOpts.map(createNewOptionRow)
                        ];
                    } else if (!hasGroupRows) {
                        const rebuiltOptionRows = bvOrderedOpts.map(item => {
                            const { valKey, rawLabel } = item;
                            const expectedClean = rawLabel.replace(/^_+/, '');
                            const origOpt = existingOptByVal.get(valKey);
                            if (!origOpt) {
                                isOptionDiff = true;
                                return createNewOptionRow(item);
                            }
                            const curLabel = String(origOpt.label ?? '');
                            const curClean = curLabel.replace(/^_+/, '');
                            if (curClean !== expectedClean) {
                                isOptionDiff = true;
                                const pfx = (curLabel.match(/^_+/) || [leadingPrefix])[0];
                                return { ...origOpt, label: `${pfx}${expectedClean}` };
                            }
                            return origOpt;
                        });

                        if (existingOptionCount !== bvOrderedOpts.length) {
                            isOptionDiff = true;
                        }

                        if (isOptionDiff) {
                            const leadingRows = [];
                            const trailingRows = [];
                            let seenFirstOption = false;
                            currentInfo.forEach(opt => {
                                if (isStandardOptionRow(opt)) {
                                    seenFirstOption = true;
                                    return;
                                }
                                if (!seenFirstOption) {
                                    leadingRows.push(opt);
                                } else {
                                    trailingRows.push(opt);
                                }
                            });
                            nextInfo = [...leadingRows, ...rebuiltOptionRows, ...trailingRows];
                        }
                    } else {
                        const seenValKeys = new Set();
                        const updatedInPlace = [];
                        currentInfo.forEach(opt => {
                            if (!isStandardOptionRow(opt)) {
                                updatedInPlace.push(opt);
                                return;
                            }
                            const valKey = String(opt.value).trim();
                            if (!bvOptMap.has(valKey)) {
                                isOptionDiff = true;
                                return;
                            }
                            seenValKeys.add(valKey);
                            const expectedClean = bvOptMap.get(valKey).replace(/^_+/, '');
                            const curLabel = String(opt.label ?? '');
                            const curClean = curLabel.replace(/^_+/, '');
                            if (curClean !== expectedClean) {
                                isOptionDiff = true;
                                const pfx = (curLabel.match(/^_+/) || [leadingPrefix])[0];
                                updatedInPlace.push({ ...opt, label: `${pfx}${expectedClean}` });
                            } else {
                                updatedInPlace.push(opt);
                            }
                        });
                        bvOrderedOpts.forEach(item => {
                            if (!seenValKeys.has(item.valKey)) {
                                isOptionDiff = true;
                                updatedInPlace.push(createNewOptionRow(item));
                            }
                        });
                        if (isOptionDiff) {
                            nextInfo = updatedInPlace;
                        }
                    }
                }

                if (!isVarLabelDiff && !isGroupDiff && !groupPresetContentChanged && !isOptionDiff) {
                    return s;
                }

                if (isVarLabelDiff) labelUpdatedCount++;
                if (isOptionDiff) optionUpdatedCount++;
                if (isGroupDiff || groupPresetContentChanged) groupUpdatedCount++;

                let updatedRow = { ...s };
                if (isVarLabelDiff) {
                    updatedRow.var_label = String(mapLabel);
                }
                if (isOptionDiff) {
                    updatedRow.info = nextInfo;
                    if (Array.isArray(updatedRow.customized_fields)) {
                        updatedRow.customized_fields = updatedRow.customized_fields.filter(f => f !== 'info');
                    }
                }
                if (isGroupDiff) {
                    updatedRow = syncRowOnPresetUpdate(updatedRow, 'group_preset_name', targetGroup, rankPresets);
                } else if (groupPresetContentChanged && Array.isArray(updatedRow.customized_fields)) {
                    updatedRow.customized_fields = updatedRow.customized_fields.filter(f => f !== 'info');
                }

                if (rid && (isGroupDiff || groupPresetContentChanged || isOptionDiff)) {
                    presetReapplyIds.push(rid);
                }
                return updatedRow;
            });

            const hasStubUpdates = labelUpdatedCount > 0 || optionUpdatedCount > 0 || groupUpdatedCount > 0;
            if (hasStubUpdates || presetsChanged) {
                if (presetReapplyIds.length > 0) {
                    setModifiedPresetIds(prev => {
                        const next = new Set(prev);
                        presetReapplyIds.forEach(id => next.add(id));
                        return next;
                    });
                }
                if (hasStubUpdates) {
                    setStubs(nextStubs);
                }
                if (onUnsavedChange) onUnsavedChange(true);

                const msgParts = [];
                if (labelUpdatedCount > 0) msgParts.push(`문항 라벨 ${labelUpdatedCount}건`);
                if (optionUpdatedCount > 0) msgParts.push(`보기 라벨 ${optionUpdatedCount}건`);
                if (groupUpdatedCount > 0) {
                    msgParts.push(`그룹 프리셋 ${groupUpdatedCount}건`);
                } else if (presetsChanged) {
                    msgParts.push('그룹 프리셋 목록 갱신');
                }
                alertMessage = `데이터맵 기준으로 ${msgParts.join(', ')} 업데이트되었습니다.`;
            } else {
                alertMessage = '데이터맵과 다른 라벨이 없습니다.';
            }
        } catch (err) {
            console.error('handleSyncLabels error:', err);
            modal.showAlert('오류', err?.response?.data?.message || err?.message || '라벨 동기화 중 오류가 발생했습니다.');
        } finally {
            setSyncingColumn(null);
            loadingSpinner.hide();
        }
        if (alertMessage) {
            setTimeout(() => {
                modal.showAlert('알림', alertMessage);
            }, 50);
        }
    }, [auth?.user?.userId, loadingSpinner, modal, onUnsavedChange, rankPresets, resolveStubMapBaseId, syncRecodedLabels]);

    // 3) 유형 새로고침: 데이터맵 기준 유형 업데이트 및 유형에 따른 프리셋(auto_group_map 포함) 자동 업데이트
    const handleSyncTypes = useCallback(async () => {
        setSyncingColumn('type');
        loadingSpinner.show();
        let alertMessage = '';
        try {
            const syncData = await fetchSyncedMapData();
            if (!syncData) return;

            const {
                baseVarByLower,
                syncVarsMap,
                syncStubBySourceLower,
                syncStubByRecodedLower,
                resolveAutoGroup,
                nextScalePresets,
                nextRankPresets,
                nextGroupPresets,
                nextStatPresets
            } = syncData;

            if (nextScalePresets.length > 0) setScalePresets(nextScalePresets);
            if (nextRankPresets.length > 0) {
                setRankPresets(nextRankPresets);
                latestRankPresetsCache = nextRankPresets;
            }
            if (nextGroupPresets.length > 0) setGroupPresets(nextGroupPresets);
            if (nextStatPresets.length > 0) setStatPresets(nextStatPresets);

            const currentStubs = stubsRef.current || [];
            let typeChangedCount = 0;
            let presetChangedCount = 0;
            const presetModifiedRecodedIds = [];

            const nextStubs = currentStubs.map(s => {
                if (s._sync_status === 'deleted') return s;
                const baseId = resolveStubMapBaseId(s, baseVarByLower);
                if (!baseId) return s;

                const lowerBase = baseId.toLowerCase();
                const rid = String(s.recoded_var_id || '').trim();
                const ridLower = rid.toLowerCase();
                const bv = baseVarByLower.get(lowerBase)?.bv;
                const syncItem = syncStubBySourceLower.get(lowerBase) || (ridLower ? syncStubByRecodedLower.get(ridLower) : null);
                const syncVarObj = rid ? (syncVarsMap[rid] || {}) : {};

                const mapType = bv?.type || syncItem?.type || syncVarObj.type || s.var_type;
                const typeChanged = String(mapType || '').trim().toLowerCase() !== String(s.var_type || '').trim().toLowerCase();

                // 1) 그룹 프리셋 결정 (auto_group_map 최우선, 이후 syncItem.group_preset_id)
                let targetGroup = '';
                if (canUseGroupPreset(mapType)) {
                    const autoGrp = resolveAutoGroup(baseId, rid);
                    const syncGrp = syncItem?.group_preset_id ?? syncVarObj.group_preset_id ?? '';
                    if (autoGrp) {
                        targetGroup = autoGrp;
                    } else if (syncGrp) {
                        targetGroup = syncGrp;
                    } else {
                        targetGroup = s.group_preset_name || '';
                    }
                }

                // 2) 척도 프리셋 결정
                let targetScale = '';
                if (canUseScalePreset(mapType)) {
                    const rawSyncScale = syncItem?.scale_preset_id ?? syncVarObj.scale_preset_id ?? '';
                    const syncScale = rawSyncScale === 'default_double' ? '' : rawSyncScale;
                    if (typeChanged) {
                        targetScale = syncScale || nextScalePresets[0]?.id || '';
                    } else {
                        targetScale = s.scale_preset_name || syncScale || nextScalePresets[0]?.id || '';
                    }
                }

                // 3) 순위 프리셋 결정
                let targetRank = '';
                if (canUseRankPreset(mapType)) {
                    const syncRank = syncItem?.rank_preset_id ?? syncVarObj.rank_preset_id ?? '';
                    if (typeChanged) {
                        targetRank = syncRank || nextRankPresets[0]?.id || '';
                    } else {
                        targetRank = s.rank_preset_name || syncRank || nextRankPresets[0]?.id || '';
                    }
                }

                // 4) 통계 설정 결정
                let targetStat = '';
                if (canUseStatPreset(mapType)) {
                    const rawSyncStat = syncItem?.stat_preset_id ?? syncVarObj.stat_preset_id ?? '';
                    const syncStat = rawSyncStat === 'default_double' ? '' : rawSyncStat;
                    if (typeChanged) {
                        targetStat = syncStat || '';
                    } else {
                        targetStat = s.stat_summary || syncStat || '';
                    }
                }

                const groupDiff = String(targetGroup ?? '') !== String(s.group_preset_name ?? '');
                const scaleDiff = String(targetScale ?? '') !== String(s.scale_preset_name ?? '');
                const rankDiff = String(targetRank ?? '') !== String(s.rank_preset_name ?? '');
                const statDiff = String(targetStat ?? '') !== String(s.stat_summary ?? '');
                const anyPresetDiff = groupDiff || scaleDiff || rankDiff || statDiff;

                if (!typeChanged && !anyPresetDiff) {
                    return s;
                }

                if (typeChanged) typeChangedCount++;
                if (anyPresetDiff) presetChangedCount++;

                let updatedRow = {
                    ...s,
                    var_type: mapType
                };

                if (typeChanged) {
                    const freshInfo = (Array.isArray(syncItem?.info) && syncItem.info.length > 0)
                        ? syncItem.info
                        : (Array.isArray(bv?.info) && bv.info.length > 0 ? bv.info : updatedRow.info);
                    updatedRow.info = freshInfo;
                    if (Array.isArray(updatedRow.customized_fields)) {
                        updatedRow.customized_fields = updatedRow.customized_fields.filter(
                            f => f !== 'info' && f !== 'rank_outputs' && f !== 'rank_preset_id'
                        );
                    }
                }

                if (groupDiff) updatedRow = syncRowOnPresetUpdate(updatedRow, 'group_preset_name', targetGroup, nextRankPresets);
                if (scaleDiff) updatedRow = syncRowOnPresetUpdate(updatedRow, 'scale_preset_name', targetScale, nextRankPresets);
                if (statDiff) updatedRow = syncRowOnPresetUpdate(updatedRow, 'stat_summary', targetStat, nextRankPresets);
                if (rankDiff || (typeChanged && !canUseRankPreset(mapType))) {
                    updatedRow = syncRowOnPresetUpdate(updatedRow, 'rank_preset_name', targetRank, nextRankPresets);
                }

                if (rid && (typeChanged || anyPresetDiff)) {
                    presetModifiedRecodedIds.push(rid);
                }
                return updatedRow;
            });

            if (typeChangedCount > 0 || presetChangedCount > 0) {
                if (presetModifiedRecodedIds.length > 0) {
                    setModifiedPresetIds(prev => {
                        const next = new Set(prev);
                        presetModifiedRecodedIds.forEach(id => next.add(id));
                        return next;
                    });
                }
                setStubs(nextStubs);
                if (onUnsavedChange) onUnsavedChange(true);
                const msgParts = [];
                if (typeChangedCount > 0) msgParts.push(`유형 ${typeChangedCount}건`);
                if (presetChangedCount > 0) msgParts.push(`프리셋 ${presetChangedCount}건`);
                alertMessage = `데이터맵 기준으로 ${msgParts.join(', ')} 업데이트되었습니다.`;
            } else {
                alertMessage = '데이터맵과 다른 유형 또는 자동 프리셋 변경사항이 없습니다.';
            }
        } catch (err) {
            console.error('handleSyncTypes error:', err);
            modal.showAlert('오류', err?.response?.data?.message || err?.message || '유형 및 프리셋 동기화 중 오류가 발생했습니다.');
        } finally {
            setSyncingColumn(null);
            loadingSpinner.hide();
        }
        if (alertMessage) {
            setTimeout(() => {
                modal.showAlert('알림', alertMessage);
            }, 50);
        }
    }, [fetchSyncedMapData, loadingSpinner, modal, onUnsavedChange, resolveStubMapBaseId]);

    const handleStubRowRender = useCallback((trElement, trProps) => {
        if (trProps.dataItem?._sync_status === 'deleted') {
            return React.cloneElement(trElement, {
                ...trElement.props,
                className: `${trElement.props.className || ''} dp-row-sync-deleted`.trim()
            }, trElement.props.children);
        }
        if (trProps.dataItem?.is_hidden) {
            return React.cloneElement(trElement, {
                ...trElement.props,
                className: `${trElement.props.className || ''} dp-row-hidden`.trim(),
                style: {
                    ...trElement.props.style,
                    backgroundColor: '#f1f5f9',
                    color: '#94a3b8'
                }
            }, trElement.props.children);
        }
        if (trProps.dataItem?._sync_status === 'added') {
            return React.cloneElement(trElement, {
                ...trElement.props,
                className: `${trElement.props.className || ''} dp-row-sync-added`.trim()
            }, trElement.props.children);
        }
        if (trProps.dataItem?._is_new) {
            return React.cloneElement(trElement, {
                ...trElement.props,
                className: `${trElement.props.className || ''} dp-row-new`.trim()
            }, trElement.props.children);
        }
        return trElement;
    }, []);

    const renderVisibilityCell = useCallback((p) => (
        <VisibilityCell dataItem={p.dataItem} onUpdate={handleCellUpdate} />
    ), [handleCellUpdate]);

    const renderVarIdHeaderCell = useCallback((props) => (
        <SyncColumnHeaderCell
            title={props.title}
            tooltip="변수 새로고침: 데이터맵 기준 추가/삭제 문항 구분 (저장 시 반영)"
            onSync={handleSyncVariables}
            isSyncing={syncingColumn === 'var'}
        />
    ), [handleSyncVariables, syncingColumn]);

    const renderVarLabelHeaderCell = useCallback((props) => (
        <SyncColumnHeaderCell
            title={props.title}
            tooltip="라벨 새로고침: 데이터맵 기준 업데이트"
            onSync={handleSyncLabels}
            isSyncing={syncingColumn === 'label'}
        />
    ), [handleSyncLabels, syncingColumn]);

    const renderVarTypeHeaderCell = useCallback((props) => (
        <SyncColumnHeaderCell
            title={props.title}
            tooltip="유형 새로고침: 데이터맵 기준 유형 및 프리셋 자동 업데이트"
            onSync={handleSyncTypes}
            isSyncing={syncingColumn === 'type'}
        />
    ), [handleSyncTypes, syncingColumn]);

    const renderVarIdCell = useCallback((p) => (
        <VarIdCell displayId={getStubDisplayId(p.dataItem)} isHidden={p.dataItem.is_hidden} syncStatus={p.dataItem._sync_status} />
    ), [getStubDisplayId]);

    const renderVarLabelCell = useCallback((p) => (
        <TextEditCell dataItem={p.dataItem} field="var_label" onUpdate={handleCellUpdate} />
    ), [handleCellUpdate]);

    const renderDetailBtnCell = useCallback((p) => (
        <DetailBtnCell
            dataItem={p.dataItem}
            onOpenModal={handleOpenDetailModal}
            onJumpSummaryEditor={handleJumpToSummaryEditor}
            onDeleteSummary={handleDeleteSummaryStubRow}
        />
    ), [handleOpenDetailModal, handleJumpToSummaryEditor, handleDeleteSummaryStubRow]);

    const renderSortHeaderCell = useCallback((props) => (
        <SortMultiSelectHeaderCell {...props} handleSortAllAsc={handleSortAllAsc} handleSortAllDesc={handleSortAllDesc} />
    ), [handleSortAllAsc, handleSortAllDesc]);

    const renderSortModeCell = useCallback((p) => {
        if (isComboSummaryStubRow(p.dataItem)) {
            return (
                <td
                    className="dp-cell-disabled"
                    style={DISABLED_CELL_STYLE}
                    title="문항 조합 요약표는 즉시 편집 또는 문항 조합 탭의 '행 정렬 기준'에서 정렬을 설정합니다."
                >
                    -
                </td>
            );
        }
        return <SortModeCell dataItem={p.dataItem} onUpdate={handleCellUpdate} />;
    }, [handleCellUpdate]);

    const renderVarTypeCell = useCallback((p) => (
        <TypeEditCell dataItem={p.dataItem} onUpdate={handleCellUpdate} />
    ), [handleCellUpdate]);

    const renderConditionCell = useCallback((p) => (
        <TextEditCell dataItem={p.dataItem} field="condition" onUpdate={handleCellUpdate} />
    ), [handleCellUpdate]);

    const renderBannerCell = useCallback((p) => (
        <PresetDropdownCell field="x_info" dataItem={p.dataItem} presetMeta={bannerPresetMeta} onChange={handleCellUpdate} />
    ), [bannerPresetMeta, handleCellUpdate]);

    const renderGroupPresetCell = useCallback((p) => {
        if (!canUseGroupPreset(p.dataItem.var_type)) {
            return <td className="dp-cell-disabled" style={DISABLED_CELL_STYLE}>-</td>;
        }
        return <PresetDropdownCell field="group_preset_name" dataItem={p.dataItem} presetMeta={groupPresetMeta} onChange={handleCellUpdate} />;
    }, [groupPresetMeta, handleCellUpdate]);

    const renderStatPresetCell = useCallback((p) => {
        if (!canUseStatPreset(p.dataItem.var_type)) {
            return <td className="dp-cell-disabled" style={DISABLED_CELL_STYLE}>-</td>;
        }
        return <StatSettingCell dataItem={p.dataItem} selectedValues={p.dataItem.stat_summary} onUpdate={handleCellUpdate} />;
    }, [handleCellUpdate]);

    const renderScalePresetCell = useCallback((p) => {
        if (!canUseScalePreset(p.dataItem.var_type)) {
            return <td className="dp-cell-disabled" style={DISABLED_CELL_STYLE}>-</td>;
        }
        return <PresetDropdownCell field="scale_preset_name" dataItem={p.dataItem} presetMeta={scalePresetMeta} onChange={handleCellUpdate} />;
    }, [scalePresetMeta, handleCellUpdate]);

    const renderRankPresetCell = useCallback((p) => {
        if (!canUseRankPreset(p.dataItem.var_type)) {
            return <td className="dp-cell-disabled" style={DISABLED_CELL_STYLE}>-</td>;
        }
        return <PresetDropdownCell field="rank_preset_name" dataItem={p.dataItem} presetMeta={rankPresetMeta} onChange={handleCellUpdate} />;
    }, [rankPresetMeta, handleCellUpdate]);

    if (typeof window !== 'undefined') {
        window.__dpTableStepActions = {
            save: async () => await handleSave()
        };
    }

    return (
        <TableStepContext.Provider value={tableStepContextValue}>
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
                <div style={{ flex: 1, border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
                    <div style={{ padding: '8px 16px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontSize: '13px', flexShrink: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                            <div>
                                전체 <span style={{ color: 'var(--srt-primary-600)', fontWeight: 600 }}>{filteredStubs.length.toLocaleString()}</span>건
                            </div>
                            <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 500, userSelect: 'none' }}>
                                💡 입력창 중 하나를 선택해 엑셀 열을 붙여넣기(Ctrl+V)하면 아래로 자동 채워집니다.
                            </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button
                                type="button"
                                onClick={handleOpenQuestionsInfo}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: '28px',
                                    height: '28px',
                                    color: 'var(--srt-primary-700, #3730a3)',
                                    backgroundColor: 'var(--srt-primary-50, #eef2ff)',
                                    border: '1px solid var(--srt-primary-200, #c7d2fe)',
                                    borderRadius: '6px',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease',
                                    boxSizing: 'border-box'
                                }}
                                title="문항리스트 뷰어 (새창)"
                                onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--srt-primary-100, #e0e7ff)'}
                                onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'var(--srt-primary-50, #eef2ff)'}
                            >
                                <ClipboardList size={14} />
                            </button>
                            <button
                                onClick={() => setIsBulkEditModalOpen(true)}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    height: '28px',
                                    padding: '0 12px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    color: '#475569',
                                    background: '#FFFFFF',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    transition: 'all 0.15s',
                                    boxSizing: 'border-box'
                                }}
                                onMouseOver={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#94a3b8'; }}
                                onMouseOut={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                            >
                                라벨 일괄 편집
                            </button>
                            <button
                                onClick={handleCopyGrid}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    height: '28px',
                                    padding: '0 12px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    color: '#475569',
                                    background: '#FFFFFF',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    transition: 'all 0.15s',
                                    boxSizing: 'border-box'
                                }}
                                onMouseOver={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#94a3b8'; }}
                                onMouseOut={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                            >
                                그리드 복사
                            </button>
                            <div style={{ position: 'relative', width: '300px' }}>
                                <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                                <input
                                    type="text"
                                    placeholder="변수 또는 라벨 검색"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    style={{
                                        width: '100%', height: '28px', padding: '0 30px',
                                        border: '1px solid #cbd5e1', borderRadius: '4px',
                                        fontSize: '12px', outline: 'none',
                                        boxSizing: 'border-box'
                                    }}
                                />
                                {searchTerm && (
                                    <button
                                        onClick={() => setSearchTerm('')}
                                        style={{
                                            position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)',
                                            background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                                            display: 'flex', alignItems: 'center', color: '#94a3b8'
                                        }}
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                    <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
                        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
                            <KendoGridV2
                                ref={gridRef}
                                className="dp-compact-stub-grid"
                                data={filteredStubs}
                                virtualTake={100}
                                rowHeight={24}
                                onDataChange={handleDataChange}
                                style={{ height: '100%', width: '100%' }}
                                scrollable="virtual"
                                dataItemKey="_row_id"
                                addable={true}
                                copyable={true}
                                deletable={false}
                                reorderable={!searchTerm}
                                deletePos="start"
                                onAdd={handleRowAdd}
                                onCopy={handleRowCopy}
                                rowRender={handleStubRowRender}
                            >
                                <Column title="표출" width="50px" headerClassName="k-text-center"
                                    headerCell={MultiSelectHeaderCell}
                                    cell={renderVisibilityCell}
                                />

                                <Column field="recoded_var_id" title="변수" width="130px" headerClassName="k-text-center"
                                    headerCell={renderVarIdHeaderCell}
                                    cell={renderVarIdCell}
                                />
                                <Column field="var_label" title="라벨" width="210px" headerClassName="k-text-center"
                                    headerCell={renderVarLabelHeaderCell}
                                    cell={renderVarLabelCell}
                                />
                                <Column title="상세 설정" width="96px" headerClassName="k-text-center"
                                    cell={renderDetailBtnCell}
                                />
                                <Column field="sort_mode" title="정렬" width="65px" headerClassName="k-text-center"
                                    headerCell={renderSortHeaderCell}
                                    cell={renderSortModeCell}
                                />
                                <Column field="var_type" title="유형" width="100px" headerClassName="k-text-center"
                                    headerCell={renderVarTypeHeaderCell}
                                    cell={renderVarTypeCell}
                                />
                                <Column field="condition" title="조건" width="150px" headerClassName="k-text-center"
                                    headerCell={ConditionHeaderCell}
                                    cell={renderConditionCell}
                                />
                                <Column field="x_info" title="배너" width="125px" headerClassName="k-text-center"
                                    headerCell={MultiSelectHeaderCell}
                                    cell={renderBannerCell}
                                />

                                <Column field="group_preset_name" title="그룹" width="125px" headerClassName="k-text-center"
                                    headerCell={MultiSelectHeaderCell}
                                    cell={renderGroupPresetCell}
                                />
                                <Column field="stat_summary" title="통계 설정" width="125px" headerClassName="k-text-center"
                                    headerCell={MultiSelectHeaderCell}
                                    cell={renderStatPresetCell}
                                />
                                <Column field="scale_preset_name" title="척도" width="125px" headerClassName="k-text-center"
                                    headerCell={MultiSelectHeaderCell}
                                    cell={renderScalePresetCell}
                                />
                                <Column field="rank_preset_name" title="순위" width="125px" headerClassName="k-text-center"
                                    headerCell={MultiSelectHeaderCell}
                                    cell={renderRankPresetCell}
                                />
                            </KendoGridV2>
                        </div>
                    </div>
                </div>

                {/* 상세설정 팝업 렌더링 */}
                {!!selectedStubForModal && (
                    <DpRequestStubSettingModal
                        show={true}
                        onClose={() => setSelectedStubForModal(null)}
                        rowData={selectedStubForModal}
                        displayVarId={getStubDisplayId(selectedStubForModal)}
                        displayBanner={(Array.isArray(selectedStubForModal?.x_info) ? selectedStubForModal.x_info : (selectedStubForModal?.x_info ? [selectedStubForModal.x_info] : [])).map(b => (displayNameMap[b] && displayNameMap[b] !== b) ? displayNameMap[b] : b).join(', ')}
                        variables={stubs} // 임시로 전체 stubs를 넘겨줍니다. 나중에 필요에 따라 수정
                        onApply={(rules, rankOutputs, sortMode) => {
                            // 그리드 내부 필드 정리 + 필수 필드 정규화
                            const STAT_TYPES = ["mean", "median", "mode", "min", "max", "var", "std", "sum", "variance", "rse"];
                            const normalizedRules = rules.map((opt, i) => {
                                const isBase = opt.type === 'base';
                                const isStat = STAT_TYPES.includes(opt.type);
                                const rowRole = isBase ? 'base' : (isStat ? 'stat' : (opt.row_role || 'option'));
                                // 그리드 내부 필드(inEdit 등) 제거, 필수 필드 보충
                                return {
                                    index: i + 1,
                                    label: opt.label || '',
                                    label2: opt.label2 || '',
                                    label3: opt.label3 || '',
                                    logic: opt.logic || '',
                                    type: opt.type || 'option',
                                    row_role: rowRole,
                                    is_internal: opt.is_internal ?? null,
                                    prefix: opt.prefix || null,
                                    postfix: opt.postfix || null,
                                    hide: opt.hide || null,
                                    round: opt.round !== undefined && opt.round !== '' ? Number(opt.round) : (isBase ? 0 : (isStat ? 2 : null)),
                                    value: opt.value !== '' && opt.value !== undefined && opt.value !== null ? opt.value : null,
                                    stat_type: opt.stat_type || null,
                                    target_var: opt.target_var || null,
                                    line: opt.line || "",
                                    color: opt.color || null,
                                    // 그룹 계층 / 정렬고정 필드 보존
                                    bottom_pinned: !!opt.bottom_pinned,
                                    bottom_order: opt.bottom_pinned ? (opt.bottom_order ?? null) : null,
                                    group_id: opt.group_id ?? null,
                                    group_label: opt.group_label ?? null,
                                    tier: opt.tier ?? null,
                                    parent_group_id: opt.parent_group_id ?? null,
                                };
                            });
                            // info가 수동 변경되었는지 비교 → customized_fields에 "info" 추가 (프리셋 자동 덮어쓰기 방지)
                            const pickCompare = (arr) => JSON.stringify((arr || []).map(o => [o.label || '', o.logic || '', o.type || '', o.row_role || '', o.value ?? null, !!o.bottom_pinned, o.bottom_order ?? null, o.hide || null, o.line || '', o.color || null, o.prefix || null, o.postfix || null, o.round ?? null, o.label2 || '', o.label3 || '', o.target_var || null]));
                            const infoChanged = pickCompare(selectedStubForModal?.info) !== pickCompare(normalizedRules);
                            const pickRankCompare = (arr) => JSON.stringify((arr || []).map(o => {
                                const spec = parseRankOutputSpec(o);
                                return [spec.rankIdStr, o.banner || '', !!o.hide];
                            }));
                            const rankOutputsChanged = rankOutputs ? (pickRankCompare(selectedStubForModal?.rank_outputs) !== pickRankCompare(rankOutputs)) : false;
                            // 해당 stub의 info 및 rank_outputs 업데이트
                            setStubs(prev => prev.map(s => {
                                if (s.recoded_var_id === selectedStubForModal?.recoded_var_id) {
                                    const baseRule = normalizedRules.find(r => r.type === 'base');
                                    return {
                                        ...s,
                                        info: normalizedRules,
                                        sort_mode: sortMode,
                                        ...(infoChanged ? { customized_fields: Array.from(new Set([...(Array.isArray(s.customized_fields) ? s.customized_fields : []), 'info'])) } : {}),
                                        ...(baseRule && baseRule.logic !== undefined ? { condition: baseRule.logic } : {}),
                                        ...(rankOutputs ? { rank_outputs: rankOutputs } : {}),
                                        ...(rankOutputsChanged ? { _manual_rank_outputs: true } : {})
                                    };
                                }
                                return s;
                            }));
                            if (onUnsavedChange) onUnsavedChange(true);
                        }}
                    />
                )}
                <SummaryQuickEditModal
                    show={Boolean(selectedSummaryForQuickEdit)}
                    stubItem={selectedSummaryForQuickEdit}
                    onClose={() => setSelectedSummaryForQuickEdit(null)}
                    onJumpToSummaryEditor={handleJumpToSummaryEditor}
                    onSaved={async () => {
                        await fetchOverview();
                        await onRefresh?.();
                    }}
                />
                <BulkEditLabelsModal
                    show={isBulkEditModalOpen}
                    currentInfo={filteredStubs}
                    onClose={() => setIsBulkEditModalOpen(false)}
                    onApply={(lines) => {
                        const updated = stubs.map(item => {
                            const idx = filteredStubs.findIndex(x => x.recoded_var_id === item.recoded_var_id);
                            if (idx !== -1 && lines[idx] !== undefined) {
                                return {
                                    ...item,
                                    var_label: lines[idx]
                                };
                            }
                            return item;
                        });
                        setStubs(updated);
                        if (onUnsavedChange) onUnsavedChange(true);
                    }}
                />
                <Toast
                    show={toast.show}
                    message={toast.message}
                    onClose={() => setToast({ ...toast, show: false })}
                />
            </div>
        </TableStepContext.Provider>
    );
});

export default DpRequestTableStep;
