# 설문온(SulmunOn) 공통 테마 · 통합 사이드바 설계안 및 개발 연동 가이드

> **문서 목적**: 담당자별 독립 개발·배포(멀티 IIS/웹서버) 환경에서 설문온 전체 화면의 UI/UX 통일성, 로그인/프로젝트 세션 유지, 대메뉴 간 자연스러운 URL 이동을 보장하기 위한 **`surveyon-theme.git` (`surveyon-common`) 아키텍처 설계 및 실무 연동 가이드**입니다.

---

## 1. 아키텍처 개요 및 역할 분담

설문온 프론트엔드는 **「공통 프레임(껍데기)은 중앙 단일 저장소에서 통합 관리하고, 서비스 화면(알맹이)은 각 담당자가 독립 개발·배포」** 하는 구조로 운영합니다.

```mermaid
flowchart TB
    subgraph Common["공통 마스터 저장소: surveyon-theme.git (surveyon-common)"]
        Sidebar["통합 메뉴 사이드바 (AppSidebar)"]
        Layout["공통 프레임 (AppLayout · Header · Footer · 챗봇)"]
        Theme["5대 대메뉴 테마 CSS · Kendo Grid/Chart 테마 · 테마 API"]
    end

    subgraph Services["담당자별 독립 개발 · 독립 IIS/웹서버 배포 (동일 도메인 하위 경로)"]
        S1["H-SRT (/data_status/)"]
        S2["데이터관리 (/data_management/)"]
        S3["실사관리 (/field_management/)"]
        S4["AI오픈분석 (/ai_open_analysis/)"]
        S5["설문관리 (/survey_management/)"]
    end

    Common -->|"npm install (공통 패키지 참조)"| S1
    Common -->|"npm install (공통 패키지 참조)"| S2
    Common -->|"npm install (공통 패키지 참조)"| S3
    Common -->|"npm install (공통 패키지 참조)"| S4
    Common -->|"npm install (공통 패키지 참조)"| S5
```

### 역할 및 책임 (R&R)

| 구분 | 담당 | 핵심 역할 |
| :--- | :--- | :--- |
| **테마 / 사이드바 마스터** | **우** | • **`surveyon-theme.git` (`surveyon-common`) 전담 관리** (통합 메뉴 사이드바 + 공통 레이아웃 + 테마 CSS/차트 테마 + 테마 API)<br>• 담당자별 독립 IIS/웹서버 URL을 공통 메뉴 사이드바 링크로 연결·유지<br>• 사이드바/메뉴·공통 테마 변경 배포 시 팀 전체 공지 |
| **각 서비스 파트 개발자** | 파트별 담당자 | • `surveyon-common` 패키지를 설치하여 `<AppLayout>`·`<PageContainer>` 안쪽의 **본인 담당 본문 화면만 집중 개발·독립 배포**<br>• 신규 메뉴 추가 또는 본인 IIS URL 경로 확정/변경 시 **테마 마스터(우)에게 연결 요청**<br>• 마스터 업데이트 공지 시 최신 패키지 업데이트 반영 |

> [!IMPORTANT]
> **사이드바 · 공통 테마 개별 수정 금지**  
> 각자 프로젝트에서 사이드바나 공통 테마를 임의로 복사·수정하면 서비스마다 메뉴 구성이 달라지거나 업데이트 시 충돌이 발생합니다. 마스터 사이드바(`surveyon-theme.git`)에 한 번 반영·배포하면 모든 담당자 화면에 공통 반영됩니다.

---

## 2. `surveyon-common/` (`surveyon-theme.git`) 패키지 구성

패키지를 설치하면(`node_modules/surveyon-common`) 레이아웃·사이드바·인증·모달·Kendo 표준 래퍼가 한 번에 제공됩니다.

```text
surveyon-common/  (Git: https://github.com/woojungeun97/surveyon-theme.git)
├── index.js                         # 패키지 통합 엔트리 (모든 공통 컴포넌트·훅·API export)
├── package.json                     # 공통 의존성 정의 (Kendo React v7.3, Redux 등)
├── assets/
│   ├── css/
│   │   ├── surveyon-theme.css       # [핵심] 5대 대메뉴 테마 토큰 + Kendo Grid/Form/Button/Chart 통합 테마
│   │   ├── reset.css                # 글로벌 리셋 및 SpoqaHanSansNeo 표준 폰트 로드
│   │   ├── common.css               # 공통 기본 유틸 스타일
│   │   └── kendo_custom.css         # Kendo UI 설문온 커스텀 오버라이드
│   ├── fonts/                       # SpoqaHanSansNeo 웹폰트 내장
│   └── images/                      # 설문온 공식 파비콘(favicon.svg) 및 공통 에셋
├── components/
│   ├── common/
│   │   ├── layout/                  # AppLayout, PageContainer, PageHeader, PageFooter
│   │   ├── sidebar/                 # AppSidebar(통합 사이드바), 프로젝트 선택/등록/권한/페이지 모달 내장
│   │   ├── grid/                    # GridData, ExcelColumnMenu(엑셀 필터), GridDataCount(건수 표시)
│   │   ├── Modal.jsx                # 전역 알림/확인/오류 팝업 (ModalProvider, modalContext)
│   │   └── LoadingSpinner.jsx       # 전역 로딩 스피너 (LoadingProvider, loadingSpinnerContext)
│   ├── assistant/                   # 우측 하단 플로팅 설문온 AI 챗봇 (AppLayout에 기본 내장)
│   └── kendo/
│       ├── KendoGrid.jsx / V2 / V3  # 설문온 표준 Kendo Grid 래퍼
│       └── KendoChartTheme.jsx      # 대메뉴/브랜드 색상 자동 연동 Kendo Chart 래퍼 & 팔레트 훅
├── common/
│   ├── redux/                       # 로그인/권한 싱글톤 Store & redux-persist
│   ├── queries/                     # 토큰 자동 주입 api 모듈(api.get/post) 및 공통 API 훅
│   └── utils/                       # AES256(hrc 헤더 암호화), Validation, 정렬 유틸
├── config/
│   ├── axios/Axios.jsx              # TOKEN · X-Auth-Token · X-User-Id · hrc 헤더 자동 주입 인터셉터
│   └── kendo/language.json          # Kendo UI 한국어 언어팩
├── DEVELOPER_QUICK_START.md         # 5분 초기 세팅 가이드 (필독 1순위)
├── AI_CODING_RULES.md               # AI 코딩 툴(Cursor/Antigravity/Claude) 전용 제약 규칙
└── THEME_DEVELOPMENT_GUIDE.md       # 테마 변수·크롤링 표준 ID·배포 심화 레퍼런스
```

### 대메뉴별 자동 테마 매핑 (`<AppLayout service="...">`)

| 서비스명 | `service` prop 값 | 표준 베이스 경로 (`base`) | 시그니처 테마 색상 | 비고 |
| :--- | :--- | :--- | :--- | :--- |
| **설문관리** | `'surveyManagement'` | `'/survey_management/'` | 로즈 버건디 (`#A24D66`) | 설문 제작·셋팅·테스트 (`--sm`, `--sm-dk`, `--sm-bg`, `--sm-soft`, `--sm-line`) |
| **H-SRT** | `'hsrt'` | `'/data_status/'` | 블루 (`#2563EB`) | 고객사 브랜드 화이트라벨(`--srt-brand`) 자동 대응 |
| **데이터관리** | `'dataManagement'` | `'/data_management/'` | 그린 (`#16A34A`) | 데이터 맵·클리닝·QA |
| **실사관리** | `'fieldManagement'` | `'/field_management/'` | 딥 네이비 (`#1E3A8A`) | 실사 진행 현황·집계·쿼터 |
| **AI오픈분석** | `'aiOpen'` | `'/ai_open_analysis/'` | 오렌지 (`#F97316`) | 오픈 응답 AI 코딩·분석 |

---

## 3. Kendo UI 라이선스 파일 배치 및 활성화 (필수)

설문온은 `@progress/kendo-react-*` 상용 컴포넌트를 사용합니다. 라이선스 미등록 시 화면 상단 배너 및 컴포넌트 워터마크가 노출됩니다.

### 1) 사내 공용 드라이브(J방)에서 라이선스 파일 복사
- 사내 공용 J드라이브 아래 경로에서 **`telerik-license.txt`** 파일을 가져와 **본인 프로젝트 최상위 루트 폴더(`package.json`과 같은 위치)에 그대로 복사해 넣습니다.**
  ```text
  J:\01. 각 부서 내 자료\15. 솔루션본부\Z. AI솔루션팀\KendoReact
  ```

### 2) 로컬 개발 PC 활성화 순서
1. 위 J방 경로의 **`telerik-license.txt`** 파일을 프로젝트 루트 폴더에 넣습니다. (또는 `.env` 파일에 `TELERIK_LICENSE=<파일 내 전체 문자열>` 등록)
2. `src/main.jsx` 최상단 첫 줄에 `import '@progress/kendo-licensing';`을 추가합니다.
3. 터미널에서 아래 활성화 명령을 **1회 실행**합니다:
   ```bash
   npx kendo-ui-license activate
   ```
4. **주의**: 개발 서버(`npm run dev`)가 켜져 있는 상태에서 활성화하면 Vite 캐시 때문에 워터마크가 남습니다. **반드시 개발 서버를 종료(`Ctrl + C`)한 뒤 다시 `npm run dev`를 실행**하세요.

### 3) 빌드 / 배포 서버 (Jenkins · IIS 배포 머신)
- 빌드 워크스페이스 루트에 `telerik-license.txt`를 배치하거나, 빌드 서버 시스템 환경변수에 `TELERIK_LICENSE`를 등록한 뒤 `npx kendo-ui-license activate && npm run build`가 실행되도록 구성합니다.

---

## 4. 설치(`install`) · 업데이트(`update`) · 마스터 배포 방법

### 1) [각 파트 개발자] 신규 프로젝트 초기 설치
> 최신 Vite(`npm create vite@latest`)는 React 19를 기본 설치하므로, Kendo UI 및 공통 스토어 호환을 위해 **반드시 React 18(`^18.2.0`)로 고정**한 뒤 `surveyon-theme.git`을 설치합니다.

```bash
# 1. Vite React 프로젝트 생성
npm create vite@latest my-surveyon-service -- --template react
cd my-surveyon-service

# 2. React 18 버전 고정 (React 19 사용 금지)
npm install react@^18.2.0 react-dom@^18.2.0

# 3. 설문온 공통 테마/사이드바 패키지 설치
npm install git+https://github.com/woojungeun97/surveyon-theme.git

# 4. J방(J:\01. 각 부서 내 자료\15. 솔루션본부\Z. AI솔루션팀\KendoReact)의 telerik-license.txt 를 프로젝트 루트에 넣은 뒤 활성화
npx kendo-ui-license activate
```

### 2) [각 파트 개발자] 공통 테마/사이드바 업데이트 반영 방법
테마 마스터로부터 **`surveyon-theme.git` 업데이트 배포 공지**를 받으면 본인 프로젝트 터미널에서 아래 명령어를 실행합니다:

```bash
# Git 저장소 기반 패키지는 install 명령어를 다시 실행해야 최신 커밋을 가장 확실하게 가져옵니다.
npm install git+https://github.com/woojungeun97/surveyon-theme.git

# 로컬 개발 서버 재시작 (캐시 강제 갱신 권장)
npx vite --force
```

### 3) [테마 마스터(우)] 공통 소스 수정 후 커밋 · 배포 절차
```bash
cd surveyon-common

# 1. 변경 파일 확인 및 스테이징
git status
git add .

# 2. 커밋 및 원격 저장소(surveyon-theme.git) 푸시
git commit -m "feat: 실사관리 신규 상세메뉴 URL 연결 및 Kendo Chart 테마 추가"
git push origin main
```
푸시 완료 후 팀 채널에 **`[변경 요약 / 업데이트 명령어 1줄]`** 을 공지합니다.

---

## 5. 새 프로젝트 생성 직후 AI 프롬프트 입력 템플릿 (복사용)

Cursor, Antigravity, Claude Code 등 AI 코딩 도구를 쓰시는 경우, **4번 초기 설치(`npm install`)를 마친 직후 아래 프롬프트를 통째로 복사해 첫 지시로 입력**하면 표준 세팅이 한 번에 완료됩니다. *(대괄호 `[ ]` 부분만 본인 파트에 맞게 바꿔서 입력하세요.)*

```text
현재 프로젝트에 사내 공통 패키지 `surveyon-common`(surveyon-theme.git)이 설치되어 있어.
코드를 작성하기 전에 반드시 아래 3개 문서를 순서대로 먼저 읽고 모든 제약 규칙을 100% 준수해서 초기 프로젝트 세팅을 구성해 줘.

1. `node_modules/surveyon-common/DEVELOPER_QUICK_START.md`
2. `node_modules/surveyon-common/AI_CODING_RULES.md`
3. `node_modules/surveyon-common/THEME_DEVELOPMENT_GUIDE.md`

[내 담당 서비스 정보]
- 서비스 키 (`AppLayout` service prop): `[예: surveyManagement]`  (surveyManagement | hsrt | dataManagement | fieldManagement | aiOpen 중 택1)
- 서비스 베이스 경로 (`vite.config.js` base): `[예: /survey_management/]`
- 기본 진입 라우트 경로: `[예: /survey_management/setting]`
- 첫 화면 제목: `[예: 셋팅 현황]`

[초기 세팅 작업 지시]
1) `vite.config.js`: 가이드 표준 템플릿 그대로 `base`, ESM `@` alias, React 중복 방지 `resolve.dedupe`, `optimizeDeps` (`exclude: ['surveyon-common']` 및 CJS `include` 목록), `https://stest.hrc.kr` API 프록시(`^/APIs`, `^/o`)를 설정해 줘.
2) `index.html` & 기본 CSS 정리: `node_modules/surveyon-common/assets/images/favicon.svg`를 `public/favicon.svg`로 복사해 연결하고 `<title>설문온</title>`로 맞춘 뒤, Vite 기본 `index.css` / `App.css`의 불필요한 기본 스타일(폰트·버튼 패딩 등)을 비워 줘.
3) `src/main.jsx`: `@progress/kendo-licensing`, Redux `store`/`persistor`, Kendo 한글 로케일(CLDR), `LoadingProvider`, `ModalProvider`를 연결하고, 반드시 `@progress/kendo-theme-default/dist/all.css`를 먼저 import한 다음 `surveyon-common/assets/css/surveyon-theme.css`를 import해 줘.
4) `src/App.jsx`: `<AppLayout service="[예: fieldManagement]">`로 라우트를 감싸고, `/` 및 와일드카드(`/*`) 진입 시 기본 진입 경로로 리다이렉트되게 구성해 줘. (프로젝트 선택 모달과 AI 챗봇은 AppLayout에 이미 내장되어 있으니 중복 구현하지 마.)
5) 샘플 첫 화면: `<PageContainer>` 안에 표준 `cmn-btn` 버튼, Kendo `<Grid>`(height 100% fit), `<ThemedKendoChart>` 샘플을 하나씩 배치하고, Hex 색상 하드코딩 없이 CSS 변수(`var(--primary-color)` 등)만 사용해 줘. 또한 `useEffect` 의존성 배열에 `loading`, `modal`을 절대 넣지 마.
```

---

## 6. Kendo Grid & Kendo Chart 간단 표준 사용법

> **필수 전제**: `src/main.jsx`에서 **`@progress/kendo-theme-default/dist/all.css`를 먼저**, 그 아래 줄에 **`surveyon-common/assets/css/surveyon-theme.css`를 나중에** import해야 대메뉴별 테마 색상(로즈 버건디·초록·네이비·블루·오렌지)이 정상 반영됩니다.

### 1) Kendo Grid 사용법 (화면 높이 100% Fit + 테마 자동 연동)
별도 색상 지정 없이 `<Grid>`(또는 `surveyon-common`의 `KendoGridV2`)를 쓰면 **헤더, 행 호버, 선택 행(`.k-selected`), 체크박스, 정렬 아이콘, `GridDataCount` 건수 색상**이 담당 대메뉴 테마로 자동 적용됩니다.

```jsx
import React, { useState } from 'react';
import { PageContainer, GridDataCount } from 'surveyon-common';
import { Grid, GridColumn } from '@progress/kendo-react-grid';

const SampleGridPage = () => {
  const [rows] = useState([
    { id: 1, projectNo: 'q261001', title: '2026 브랜드 인지도 조사', count: 509 },
    { id: 2, projectNo: 'q260714', title: '고객 만족도 정례 조사', count: 115 },
  ]);

  return (
    <PageContainer
      title="조사 목록"
      headerActions={<button type="button" className="cmn-btn cmn-btn-primary">+ 신규 등록</button>}
    >
      <div style={{ height: '100%', width: '100%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <GridDataCount total={rows.length} />
        <div style={{ flex: 1, minHeight: 0 }}>
          <Grid data={rows} style={{ height: '100%' }} pageable={true} sortable={true}>
            <GridColumn field="id" title="No" width="70px" />
            <GridColumn field="projectNo" title="설문번호" width="120px" />
            <GridColumn field="title" title="조사명" />
            <GridColumn field="count" title="응답수" width="110px" />
          </Grid>
        </div>
      </div>
    </PageContainer>
  );
};
```

### 2) Kendo Chart 사용법 (`ThemedKendoChart` + `useSurveyonChartTheme`)
Kendo `<Chart>`는 SVG로 그려져 CSS만으로는 막대·선 색상이 바뀌지 않으므로, `surveyon-common`에서 제공하는 **`<ThemedKendoChart>`** 와 **`useSurveyonChartTheme()`** 을 사용합니다. 대메뉴 테마 팔레트(및 H-SRT 고객사 화이트라벨 색상)가 자동으로 주입됩니다.

```jsx
import React from 'react';
import { ThemedKendoChart, useSurveyonChartTheme } from 'surveyon-common';
import {
  ChartSeries, ChartSeriesItem,
  ChartCategoryAxis, ChartCategoryAxisItem,
  ChartValueAxis, ChartValueAxisItem,
  ChartLegend, ChartTooltip
} from '@progress/kendo-react-charts';

const SampleStatusChart = () => {
  const { axisDefaults, legendDefaults } = useSurveyonChartTheme();

  return (
    <div className="surveyon-chart-card">
      <div className="surveyon-chart-card__header">
        <h4 className="surveyon-chart-card__title">일자별 완료 응답 추이</h4>
      </div>
      <div className="surveyon-chart-card__body">
        <ThemedKendoChart>
          <ChartTooltip visible={true} />
          <ChartLegend {...legendDefaults} />
          <ChartCategoryAxis>
            <ChartCategoryAxisItem categories={['12/06', '12/07', '12/08', '12/09', '12/10']} {...axisDefaults} />
          </ChartCategoryAxis>
          <ChartValueAxis>
            <ChartValueAxisItem {...axisDefaults} />
          </ChartValueAxis>
          <ChartSeries>
            <ChartSeriesItem type="column" name="완료" data={[82, 115, 94, 128, 90]} />
            <ChartSeriesItem type="line" name="목표" data={[100, 100, 100, 100, 100]} />
          </ChartSeries>
        </ThemedKendoChart>
      </div>
    </div>
  );
};
```

---

## 7. URL 이동 아키텍처 및 멀티 서버 연동 · 협업 소통 규칙

### 1) 동일 도메인 기반 멀티 서버(IIS / 프록시) 연동 구조
설문온은 담당자별로 서버(IIS 가상 디렉터리 / 리버스 프록시 하위 경로)를 분리 배포하더라도 **반드시 동일한 상위 도메인(예: `https://stest.hrc.kr/...`) 아래 하위 경로로 마운트**합니다.

- **왜 동일 도메인 하위 경로인가? (로그인 & 선택 프로젝트 100% 무손실 공유)**
  - 설문온의 인증 쿠키(`TOKEN`, `X-Auth-Token`, `path=/`), `localStorage`(`redux-persist` 사용자 정보), `sessionStorage`(`projectnum`, `merge_pn`, `groupcode` 등 현재 선택한 프로젝트)는 모두 **동일 Origin + 같은 브라우저 탭(창)** 기준으로 즉시 공유됩니다.
  - 따라서 새 창을 띄우지 않고 **같은 창에서 대메뉴·상세메뉴 URL을 이동해도 로그인이 풀리거나 선택한 프로젝트가 초기화되지 않습니다.**

- **표준 연동 방식 두 가지**
  1. **독립 하위 경로 배포 + 공통 사이드바 URL 이동 (기본 표준)**
     - 담당자 프로젝트를 IIS 하위 가상 디렉터리(또는 Nginx 경로 분기, 예: `/data_management/`, `/field_management/` 등)에 배포합니다.
     - 본인 서비스 내부 메뉴 이동은 React Router `navigate()`로 즉시 전환되고, 타 개발자 서비스 간 이동은 공통 사이드바(`AppSidebar`)가 통합 URL로 같은 창 이동(`window.location.href`)을 처리합니다.
  2. **Vite Module Federation 원격 모듈 연동 (필요 시 무새로고침 SPA 통합)**
     - 호스트 앱에서 하위 경로의 `/assets/remoteEntry.js`를 원격 연결하면 페이지 새로고침 없이 단일 SPA처럼 마운트할 수도 있습니다.

### 2) 각 서비스 개발자가 배포 전 맞춰야 할 3가지 체크리스트
1. **`vite.config.js`의 `base` 경로 일치**: 본인 IIS 가상 디렉터리/하위 경로와 동일하게 지정 (예: `base: '/field_management/'`)
2. **라우트 기본 진입점 & 와일드카드 처리**: 공통 사이드바(☰)에서 대메뉴 기본 경로(예: `/field_management`)로 진입했을 때 첫 화면으로 연결되도록 `<Navigate to="..." replace />` 처리
3. **IIS `web.config` SPA 라우팅(URL Rewrite) 적용**: 하위 경로에서 `F5` 새로고침 시 404가 나지 않도록 본인 가상 디렉터리의 `index.html`로 fallback 처리

### 3) 메뉴 추가 · URL 변경 시 팀 소통 프로세스
공통 사이드바의 메뉴 트리와 각 담당자 IIS/웹서버 이동 URL은 **`surveyon-theme.git` (담당: 우)** 에서 단일 관리합니다.

```mermaid
sequenceDiagram
    participant Dev as 각 파트 개발자
    participant Master as 테마 마스터 (우)
    participant Git as surveyon-theme.git

    Dev->>Master: 1. 신규 메뉴 / IIS 경로 연결 요청 (메뉴명 · URL · 권한)
    Master->>Git: 2. AppSidebar 메뉴 및 URL 매핑 반영 · Push
    Master-->>Dev: 3. 팀 채널 배포 공지
    Dev->>Git: 4. npm install 로 최신 사이드바 반영 후 배포
```

- **요청 시 전달해 주실 양식 (메신저로 간단히 전달)**:
  - **① 대상 대메뉴**: (예: 설문관리 / 실사관리 / 데이터관리)
  - **② 메뉴명 및 그룹 위치**: (예: `진행 관리 > 쿼터 현황`)
  - **③ 연결할 URL 경로**: (예: `/field_management/quota/status`)
  - **④ 메뉴 노출 조건/권한**: (예: 전체 공개 / 관리자만 / 준비중 `isPending` 표시 여부)
- *(참고)* 개발 중 본인 로컬에서만 임시로 메뉴를 붙여 테스트해 보고 싶을 때는 `node_modules`를 고치지 말고 `<AppLayout service="..." sidebarProps={{ menuGroups }} />` prop으로 로컬 테스트하신 뒤, 확정되면 테마 마스터에게 위 양식으로 전달해 주시면 전체 서비스 공통 사이드바에 정식 반영됩니다.

