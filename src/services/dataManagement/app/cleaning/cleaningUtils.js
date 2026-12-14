/**
 * 클리닝 탭 공통 상수 및 데이터 정규화 유틸리티
 * - 서버 문장은 절대 변형하지 않고 그대로 표시합니다.
 */

export const BRANCH_ORDER = ["time", "shape", "open", "contra", "copy"];

export const BRANCH_DEFAULT_NAMES = {
    time: "응답 시간",
    shape: "응답 패턴",
    open: "주관식 응답",
    contra: "응답 일관성",
    copy: "복사 · 중복",
};

/**
 * 확인 필요 판별식
 * IS_CHECK(p) = p.verdict === "check" || (counts.profaneAsCheck !== false && p.verdict === "normal" && p.profane > 0)
 */
export function isCheckPerson(p, counts) {
    if (!p) return false;
    if (p.verdict === "check") return true;
    const profaneAsCheck = counts?.profaneAsCheck !== false;
    return profaneAsCheck && p.verdict === "normal" && Number(p.profane) > 0;
}

/**
 * 판정 표시명 (서버 verdictName 우선)
 */
export function getVerdictDisplayName(p) {
    if (p?.verdictName) return p.verdictName;
    if (p?.verdict === "exclude") return "제외 후보";
    if (p?.verdict === "check") return "확인 필요";
    return "정상";
}

/**
 * 확인 결과 표시명 (서버 decisionName 우선)
 */
export function getDecisionDisplayName(decision, decisionName) {
    if (decisionName) return decisionName;
    if (decision === "exclude") return "제외";
    if (decision === "keep") return "유지";
    return "확인 전";
}

/**
 * branches[] 에서 key → 서버 표시 이름 맵 생성
 */
export function buildBranchNameMap(branches) {
    const map = { ...BRANCH_DEFAULT_NAMES };
    if (Array.isArray(branches)) {
        branches.forEach((b) => {
            if (b?.key && b?.name) {
                map[b.key] = b.name;
            }
        });
    }
    return map;
}

/**
 * 사람별 감점 항목 배열 추출 (ded > 0 인 항목만)
 * - p.ded 가 객체({ time: 15, shape: 12 }) 또는 배열([{ key, name, ded }]) 모두 지원
 */
export function extractPersonDeductions(p, branchNameMap = BRANCH_DEFAULT_NAMES) {
    const raw = p?.ded;
    if (!raw) return [];
    if (Array.isArray(raw)) {
        return raw
            .map((item) => {
                const key = item?.key || item?.branch || "";
                const val = Math.abs(Number(item?.ded ?? item?.value ?? item?.points ?? 0));
                return {
                    key,
                    name: item?.name || branchNameMap[key] || key,
                    ded: val,
                };
            })
            .filter((x) => x.ded > 0);
    }
    if (typeof raw === "object") {
        const keys = [
            ...BRANCH_ORDER.filter((k) => Object.prototype.hasOwnProperty.call(raw, k)),
            ...Object.keys(raw).filter((k) => !BRANCH_ORDER.includes(k)),
        ];
        return keys
            .map((key) => {
                const val = Math.abs(Number(raw[key] ?? 0));
                return {
                    key,
                    name: branchNameMap[key] || BRANCH_DEFAULT_NAMES[key] || key,
                    ded: val,
                };
            })
            .filter((x) => x.ded > 0);
    }
    return [];
}

/**
 * quota.cells 정규화 (배열 / 객체 맵 모두 대응)
 * - 서버 표준 필드명 c.quota ("quota1:q25*q35/1*1" 등) 최우선 매핑
 * 반환: { list: [{ key, quota, label, target, complete, cleaned }], map: Map<key, cell> }
 */
export function normalizeQuotaCells(quota) {
    const rawCells = quota?.cells;
    const list = [];
    const map = new Map();
    if (!rawCells) return { list, map };

    if (Array.isArray(rawCells)) {
        rawCells.forEach((c, idx) => {
            if (!c) return;
            const rawKey =
                c.quota ??
                c.key ??
                c.cellKey ??
                c.quotaKey ??
                c.id ??
                c.cell ??
                c.code ??
                idx;
            const key = String(rawKey).trim();
            const item = {
                key,
                quota: key,
                label: c.label ?? c.name ?? key,
                target: Number(c.target ?? 0),
                complete: Number(c.complete ?? 0),
                cleaned: Number(c.cleaned ?? 0),
            };
            list.push(item);
            map.set(key, item);
        });
    } else if (typeof rawCells === "object") {
        Object.entries(rawCells).forEach(([k, c]) => {
            if (!c || typeof c !== "object") return;
            const key = String(
                c.quota ?? c.key ?? c.cellKey ?? c.quotaKey ?? k
            ).trim();
            const item = {
                key,
                quota: key,
                label: c.label ?? c.name ?? key,
                target: Number(c.target ?? 0),
                complete: Number(c.complete ?? 0),
                cleaned: Number(c.cleaned ?? 0),
            };
            list.push(item);
            map.set(key, item);
        });
    }
    return { list, map };
}

/**
 * quota.people 에서 특정 PID 항목({ cells: [...], warn: ... }) 조회
 * - PID 키가 문자열/숫자/공백 포함인 경우 및 배열 형태 모두 안전 대응
 */
export function getPersonQuotaEntry(quota, pid) {
    const qp = quota?.people;
    if (!qp || pid == null) return null;
    const pidStr = String(pid).trim();
    if (!pidStr) return null;

    if (Array.isArray(qp)) {
        return (
            qp.find((item) => String(item?.pid ?? "").trim() === pidStr) || null
        );
    }
    if (typeof qp === "object") {
        if (qp[pid] !== undefined) return qp[pid];
        if (qp[pidStr] !== undefined) return qp[pidStr];
    }
    return null;
}

/**
 * 특정 PID가 속한 쿼터 칸 key(quota) 배열 반환
 */
export function getPersonQuotaCellKeys(quota, pid) {
    const entry = getPersonQuotaEntry(quota, pid);
    if (!entry) return [];
    const rawList = Array.isArray(entry)
        ? entry
        : Array.isArray(entry.cells)
            ? entry.cells
            : Array.isArray(entry.quotas)
                ? entry.quotas
                : entry.quota
                    ? [entry.quota]
                    : [];
    return rawList
        .map((item) => {
            if (item == null) return "";
            if (typeof item === "object") {
                return String(
                    item.quota ?? item.key ?? item.cellKey ?? item.id ?? ""
                ).trim();
            }
            return String(item).trim();
        })
        .filter(Boolean);
}

/**
 * 특정 PID의 쿼터 경고 문구(people[pid].warn) 반환 (없으면 null)
 */
export function getPersonQuotaWarn(quota, pid) {
    const entry = getPersonQuotaEntry(quota, pid);
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    return entry.warn ? String(entry.warn) : null;
}

/**
 * 신뢰도 문항 짝 문항 글에서 앞쪽 중복 문항 번호 제거
 * - 예: qCode="C7 (2)", label="C7. 평소 이용 빈도" -> "평소 이용 빈도"
 */
export function stripLeadingQuestionCode(qCode, rawLabel) {
    const label = String(rawLabel ?? "").trim();
    const fullCode = String(qCode ?? "").trim();
    if (!label || !fullCode) return label;

    // 끝에 붙은 " (2)" 같은 순번 제거한 기본 번호
    const baseCode = fullCode.replace(/\s*\(\d+\)\s*$/, "").trim();
    const candidates = Array.from(new Set([fullCode, baseCode].filter(Boolean)));

    for (const code of candidates) {
        const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(
            `^(?:\\[${escaped}\\]|\\(${escaped}\\)|${escaped})(?:\\s*\\(\\d+\\))?\\s*[.:)\\-\\]]?\\s*`,
            "i"
        );
        if (re.test(label)) {
            const stripped = label.replace(re, "").trim();
            if (stripped) return stripped;
        }
    }
    return label;
}

/**
 * 기록 탭 한 줄 요약 포맷터 (사양서 §⑦ 규칙 준수)
 */
export function formatHistoryDetail(row) {
    const kind = row?.kind;
    const d = row?.detail;
    if (!d) return "";
    if (typeof d === "string") return d;

    const mapDecisionWord = (val, nameVal) => {
        if (nameVal) return nameVal;
        if (!val) return "아직 안 정함";
        if (val === "exclude") return "제외";
        if (val === "keep") return "유지";
        return String(val);
    };

    switch (kind) {
        case "run": {
            const ex = d.criteria?.excludeBelow ?? "-";
            const ck = d.criteria?.checkBelow ?? "-";
            return `${d.people ?? 0}명 검사 — 제외 후보 ${d.exclude ?? 0}명 · 확인 필요 ${d.check ?? 0}명 (기준 ${ex}점 · ${ck}점)`;
        }
        case "decide": {
            const changes = Array.isArray(d.changes) ? d.changes : [];
            return changes
                .map((c) => {
                    const fromTxt = mapDecisionWord(c?.from, c?.fromName);
                    const toTxt = mapDecisionWord(c?.to, c?.toName);
                    const codeSuffix = c?.code ? `(${c.code})` : "";
                    return `${c?.pid ?? ""}: ${fromTxt} → ${toTxt}${codeSuffix}`;
                })
                .join(" · ");
        }
        case "pairs": {
            const onLen = Array.isArray(d.on) ? d.on.length : Number(d.onCount ?? 0);
            const offLen = Array.isArray(d.off) ? d.off.length : Number(d.offCount ?? 0);
            return `짝 ${onLen}개 켬 · ${offLen}개 끔`;
        }
        case "settings": {
            const to = d.to || d;
            const offLen = Array.isArray(to?.off) ? to.off.length : 0;
            return `기준 저장 — ${to?.excludeBelow ?? "-"}점 · ${to?.checkBelow ?? "-"}점 · 끈 항목 ${offLen}개`;
        }
        case "summary": {
            return `요약 받기 — 클리닝 전 ${d.before ?? 0} − 제외 ${d.excluded ?? 0} = 최종 ${d.final ?? 0} (${d.ratePct ?? 0}%)`;
        }
        default:
            return d.message || "";
    }
}

