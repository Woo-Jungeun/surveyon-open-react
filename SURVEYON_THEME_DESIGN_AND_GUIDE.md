# 설문온(SulmunOn) 공통 테마 · 통합 사이드바 설계안 및 개발 연동 가이드

> **문서 목적**: 담당자별 독립 개발·배포(멀티 IIS/웹서버) 환경에서 설문온 전체 화면의 UI/UX 통일성, 로그인/프로젝트 세션 유지, 대메뉴 간 자연스러운 URL 이동을 보장하기 위한 **`surveyon-theme.git` (`surveyon-common`) 아키텍처 설계 및 실무 연동 가이드**입니다.

---

## 1. 아키텍처 개요 및 역할 분담

설문온 프론트엔드는 **「공통 프레임(껍데기)은 중앙 단일 저장소에서 통합 관리하고, 서비스 화면(알맹이)은 각 담당자가 독립 개발·배포」** 하는 구조로 운영합니다.

```mermaid
flowchart TB
    subgraph Common["공통 마스터 저장소: surveyon-theme.git (surveyon-common)"]
        Sidebar["통합 메뉴 사이드바 (AppSidebar)"]
        Layout["공통 프레임 (AppLayout · SubSidebar · Header · Footer · 챗봇)"]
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
surveyon-common/  (중앙 Bare Git: J:\01. 각 부서 내 자료\15. 솔루션본부\Z. AI솔루션팀\프로젝트-설문온\Git\surveyon-theme.git)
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
│   │   ├── layout/                  # AppLayout, PageContainer, PageHeader, PageFooter, SubSidebar, StandaloneLoginGate(로컬 내장 로그인)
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

## 4. 사내 J방 로컬 Git 기반 설치(`install`) · 업데이트(`update`) · 마스터 배포 방법

> **사내 로컬 Git 구조 안내**  
> 테마 마스터(우)가 중앙 Bare 저장소(`J:\...\Git\surveyon-theme.git`)에 `main` 브랜치를 Push하면, 저장소 훅(`post-receive`)이 자동으로 **`J:\01. 각 부서 내 자료\15. 솔루션본부\Z. AI솔루션팀\프로젝트-설문온\Git\_browse\surveyon-theme\main`** 폴더에 최신 패키지를 펼쳐 놓습니다.  
> Windows `npm`은 한글·공백이 포함된 `git+file://` 경로에서 파싱 오류가 발생하므로, 각 파트 개발자는 반드시 아래 **`--install-links "file:J:/.../_browse/surveyon-theme/main"`** 표준 명령어로 로컬 `node_modules`에 실제 파일 복사 설치를 수행합니다.

### 1) [각 파트 개발자] 신규 프로젝트 초기 설치
> 최초 1회 PC 환경 설정(`git config --global --add safe.directory '*'` 등 로컬 Git 지침 3장)이 완료된 상태에서, 반드시 **본인 로컬 PC(`D:\dev\...` 등)** 에서 실행합니다.  
> - **React 18 & `lucide-react` 최신 버전 고정 필수**: 최신 Vite의 React 19 방지뿐만 아니라, 사내 백엔드+프론트 공용 템플릿(`설문온_NewProject`의 `WebUI/`) 위에 세팅할 때 기존 `package.json`에 남아 있는 구버전 `"lucide-react": "^0.330.0"` 때문에 아이콘 크기가 찌그러지거나 최신 아이콘 import 에러가 발생하는 것을 막기 위해 **`lucide-react@^0.554.0`을 반드시 함께 설치**합니다.  
> - **`.npmrc` (`install-links=true`) 생성 필수**: 추후 다른 라이브러리를 `npm install <패키지>`로 추가 설치할 때 `--install-links` 옵션을 빼먹어도 `surveyon-common` 복사본이 풀리지 않도록 루트에 `.npmrc`를 먼저 만들어 둡니다.

```powershell
# 1. 본인 로컬 PC 작업 폴더에서 Vite React 프로젝트 생성 (또는 공용 템플릿 WebUI 폴더 진입)
npm create vite@latest my-surveyon-service -- --template react
cd my-surveyon-service

# 2. 추후 npm install <패키지> 추가 설치 시에도 --install-links 누락 사고가 나지 않도록 .npmrc 고정
Set-Content -Path .npmrc -Value "install-links=true" -Encoding UTF8

# 3. React 18 및 lucide-react 버전 강제 고정 (React 19 금지 + 공용 템플릿 구버전 lucide-react ^0.330.0 덮어쓰기)
npm install react@^18.2.0 react-dom@^18.2.0 lucide-react@^0.554.0

# 4. 사내 J방 공통 테마/사이드바 패키지 복사 설치 (--install-links 필수: 심볼릭 링크 대신 로컬 실제 폴더로 복사)
npm install --install-links "file:J:/01. 각 부서 내 자료/15. 솔루션본부/Z. AI솔루션팀/프로젝트-설문온/Git/_browse/surveyon-theme/main"

# 5. J방(J:\01. 각 부서 내 자료\15. 솔루션본부\Z. AI솔루션팀\KendoReact)의 telerik-license.txt 를 프로젝트 루트에 넣은 뒤 활성화
npx kendo-ui-license activate
```

### 2) [각 파트 개발자] 공통 테마/사이드바 업데이트 반영 방법
테마 마스터로부터 **`surveyon-theme.git` 업데이트 배포 공지**를 받았을 때, 로컬 `file:` 패키지는 기존 `node_modules/surveyon-common` 캐시 폴더를 지우고 재설치해야 버전 번호 변경 없이도 J방 최신 파일이 100% 덮어써집니다:

```powershell
# [방법 A] AI 초기 세팅 프롬프트로 생성한 프로젝트 (package.json 에 theme:update 스크립트 자동 내장)
npm run theme:update

# [방법 B] PowerShell 직접 실행 (스크립트 미등록 프로젝트 공통)
Remove-Item -Recurse -Force node_modules/surveyon-common -ErrorAction SilentlyContinue; npm install --install-links "file:J:/01. 각 부서 내 자료/15. 솔루션본부/Z. AI솔루션팀/프로젝트-설문온/Git/_browse/surveyon-theme/main"

# 업데이트 직후 Vite 캐시를 비우며 로컬 개발 서버 재시작
npx vite --force
```

### 3) [테마 마스터(우)] 공통 소스 수정 후 J방 커밋 · 배포 절차
```powershell
cd surveyon-common

# (최초 1회만) 사내 J방 Bare 저장소 원격 연결
git remote add jdrive "J:\01. 각 부서 내 자료\15. 솔루션본부\Z. AI솔루션팀\프로젝트-설문온\Git\surveyon-theme.git"

# 1. 변경 파일 확인 및 스테이징
git status
git add .

# 2. 커밋 및 J방 중앙 저장소(surveyon-theme.git) 푸시
#    -> Push 즉시 post-receive 훅이 J:\...\Git\_browse\surveyon-theme\main 폴더를 자동 최신화합니다!
git commit -m "feat: 설문관리 신규 상세메뉴 URL 연결 및 테마 업데이트"
git push jdrive main
```
푸시 완료 후 팀 채널에 **`[변경 요약 / npm run theme:update 업데이트 안내]`** 를 공지합니다.

---

## 5. 새 프로젝트 생성부터 초기 설치·세팅까지 한 번에 끝내는 AI 프롬프트 (복사용)

빈 폴더 또는 사내 백엔드+프론트 공용 템플릿(`설문온_NewProject`의 `WebUI/` 등)에서 Cursor, Antigravity, Claude Code 등 AI 코딩 도구를 열고 **아래 프롬프트를 통째로 복사해 첫 지시로 입력**하면 **프로젝트 생성 → `.npmrc`(`install-links=true`) 고정 → React 18 & `lucide-react` 최신 버전 정렬 → `surveyon-theme.git` 설치 → J방 Kendo 라이선스 활성화 → 표준 환경 세팅 → 빌드 검증**까지 한 번에 완료됩니다.  
*(맨 위 `[프로젝트 정보]` 4줄만 본인 담당 파트에 맞게 바꿔서 입력하세요.)*

```text
[AI 초기 세팅 프롬프트]
너는 지금 설문온(SulmunOn) 신규 프론트엔드 프로젝트를 처음부터 초기 세팅하는 역할이야.
임의로 추측해서 코드를 짜지 말고, 반드시 아래 1단계~4단계 순서를 정확히 지켜서 세팅해 줘.

[프로젝트 정보]
- 담당 서비스 키(service): surveyManagement  # (선택: surveyManagement | hsrt | dataManagement | fieldManagement | aiOpen 중 택1)
- 서비스 베이스 경로(base): /survey_management  # (본인 IIS 배포 하위 경로, 예: /survey_management, /field_management, /data_management, /data_status, /ai_open_analysis 등)
- 첫 화면 컴포넌트 및 기본 경로: SamplePage / 경로: /survey_management/setting
- 2차 세부메뉴(SubSidebar) 사용 여부: 사용 (preset="surveySetting", activeKey="overview")  # (불필요 시 '미사용' 으로 변경)

[1단계: 프로젝트 생성, .npmrc 고정 및 사내 J방 공통 패키지 설치]
1. 현재 폴더에 package.json이 없다면 Vite + React 프로젝트를 생성해.
   - 프로젝트 루트(./.npmrc, package.json과 같은 위치)에 아래 한 줄짜리 `.npmrc` 파일을 반드시 생성해 두어라 (나중에 담당자가 다른 패키지를 `npm install <패키지>`로 추가 설치할 때 `--install-links` 옵션을 빼먹어서 `surveyon-common` 연결이 풀려버리는 사고를 원천 방지하기 위함이며, `.gitignore`에 넣지 말고 유지할 것):
     install-links=true
   - 빈 폴더든 백엔드+프론트 공용 템플릿(설문온_NewProject의 WebUI/ 등 기존 package.json이 있는 폴더)이든 상관없이, React 19 충돌 및 기존 템플릿 package.json에 박혀 있던 구버전 `"lucide-react": "^0.330.0"`으로 인한 아이콘 크기 찌그러짐·최신 아이콘 import 에러를 막기 위해 반드시 아래 명령어로 버전을 명시해 강제 설치(덮어쓰기)할 것:
     npm install react@^18.2.0 react-dom@^18.2.0 lucide-react@^0.554.0
2. 사내 공용 J드라이브에 배포된 공통 테마/사이드바 패키지(surveyon-theme.git 자동 펼침 경로)를 아래 명령어로 복사 설치해 (`--install-links` 옵션 필수 — Windows 한글/공백 경로에서 `git+file://` 은 사용하지 말 것):
   npm install --install-links "file:J:/01. 각 부서 내 자료/15. 솔루션본부/Z. AI솔루션팀/프로젝트-설문온/Git/_browse/surveyon-theme/main"
   그리고 추후 테마 업데이트 공지 시 한 줄로 최신 파일을 덮어쓸 수 있도록 package.json의 "scripts"에 아래 스크립트도 함께 등록해 줘:
   "theme:update": "node -e \"require('fs').rmSync('node_modules/surveyon-common',{recursive:true,force:true})\" && npm install --install-links \"file:J:/01. 각 부서 내 자료/15. 솔루션본부/Z. AI솔루션팀/프로젝트-설문온/Git/_browse/surveyon-theme/main\""

[2단계: 공식 가이드 문서 · Kendo 라이선스 복사 및 필독 (코드 작성 전 필수)]
3. 방금 설치된 node_modules/surveyon-common/ 폴더 안에 있는 아래 공식 가이드 문서 3개를 프로젝트 최상위 루트(./)로 복사해:
   - DEVELOPER_QUICK_START.md
   - AI_CODING_RULES.md
   - THEME_DEVELOPMENT_GUIDE.md
   그리고 사내 공용 드라이브 `J:\01. 각 부서 내 자료\15. 솔루션본부\Z. AI솔루션팀\KendoReact\telerik-license.txt` 파일을 프로젝트 최상위 루트(`./telerik-license.txt`)로 복사해. (만약 J드라이브에 접근할 수 없는 환경이라면 사용자에게 루트에 telerik-license.txt 배치를 안내할 것)
4. 설정 파일이나 화면 코드를 한 줄이라도 작성하기 전에, 반드시 복사한 DEVELOPER_QUICK_START.md (1순위) -> AI_CODING_RULES.md (2순위) -> THEME_DEVELOPMENT_GUIDE.md (3순위) 순서로 전문을 읽고 모든 제약조건(특히 loading/modal 의존성 배열 무한루프 절대 금지, Kendo React Grid & ThemedKendoChart 필수 사용, SubSidebar 규격, API resultjson 응답 구조, showErrorAlert(status, msg) 인자 규격, 서비스별 라우팅·멀티 IIS 연동 규칙)을 숙지해.

[3단계: 가이드 규격 기준 초기 환경 세팅]
읽은 문서(DEVELOPER_QUICK_START.md, AI_CODING_RULES.md)의 표준 템플릿을 100% 준수해서 아래 항목을 구성해:
5. Kendo 라이선스 등록 및 활성화:
   - 루트의 telerik-license.txt 내용을 바탕으로 .env에 TELERIK_LICENSE 환경변수를 설정하고, .gitignore에 .env와 telerik-license.txt를 반드시 추가해.
   - src/main.jsx 최상단 첫 줄에 import '@progress/kendo-licensing'; 을 추가한 후, npx kendo-ui-license activate 를 실행해 워터마크를 제거해.
6. vite.config.js 설정:
   - 통합 도메인 하위 IIS 폴더 배포 시 JS/CSS 에셋 경로가 충돌하지 않도록 base: '[위에서 지정한 서비스 베이스 경로]/' (예: '/survey_management/')를 설정해.
   - ESM 환경 호환을 위해 fileURLToPath(new URL('./src', import.meta.url))로 '@' 별칭을 설정하고, 백엔드 프록시(^/APIs, ^/o -> https://stest.hrc.kr 및 프로젝트 신규 등록 POF 조회용 /api -> https://hpropublic.hrcglobal.com) 설정을 적용해.
   - Git 원본 소스 패키지 연동 시 훅/Context 분리, 아이콘 중복 로드, CJS default export 에러가 나지 않도록 아래 설정을 반드시 그대로 포함해:
     * resolve.dedupe: ['react', 'react-dom', 'react-router-dom', 'react-redux', 'lucide-react']
     * optimizeDeps.exclude: ['surveyon-common']
     * optimizeDeps.include: ['prop-types', 'crypto-js', 'moment', 'html2canvas', 'axios', 'react-cookie', 'redux', 'redux-persist', '@reduxjs/toolkit']
7. index.html 파비콘, 글로벌 CSS 정리 및 import 순서 엄수 (중요):
   - node_modules/surveyon-common/assets/images/favicon.svg 파일을 public/favicon.svg로 복사하고, index.html의 <head>에 <link rel="icon" type="image/svg+xml" href="/favicon.svg" /> 와 <title>설문온</title>을 설정해 (`href="data:,"` 같은 빈 아이콘 금지).
   - Vite 초기 템플릿의 src/index.css, src/App.css에 들어있는 기본 스타일(button padding, 배경색, 임의의 font-family !important 등)은 모두 비워서, surveyon-common/assets/css/surveyon-theme.css 내장 폰트(SpoqaHanSansNeo)와 reset.css, kendo_custom.css가 깨지지 않게 해.
   - src/main.jsx에서 반드시 '@progress/kendo-theme-default/dist/all.css'를 먼저 import하고, 그 아래에 'surveyon-common/assets/css/surveyon-theme.css'를 import해 (순서가 바뀌면 Kendo 기본 다홍색이 대메뉴 테마 선택색을 덮어씀).
8. 엔트리포인트(src/main.jsx, src/App.jsx), 1·2차 사이드바 및 표준 화면 구성:
   - main.jsx에 Redux(store, persistor), Kendo 한글 로케일 및 CLDR 데이터, QueryClientProvider, LoadingProvider, ModalProvider를 문서 표준 그대로 연결해.
   - App.jsx에 <AppLayout service="[위에서 지정한 서비스 키]"> 를 적용하고, 루트('/'), 서비스 베이스 경로, 그리고 공통 사이드바에서 넘어올 때를 대비한 와일드카드('[서비스 베이스 경로]/*') 진입 시 첫 화면 경로로 <Navigate replace /> 처리해.
   - <AppLayout>에는 이미 로컬 단독 개발용 내장 로그인 게이트(StandaloneLoginGate — localhost 미로그인 시 자동 표시, 운영 배포 시 메인 세션 자동 공유), 프로젝트 선택/등록 모달(ProjectSelectionModal), 우측 하단 플로팅 AI 챗봇(SurveyonAssistant), 설문온 파비콘 및 타이틀이 기본 내장되어 있으므로 로그인 화면(/login)이나 모달을 별도로 중복 구현하지 마.
   - 1차 사이드바(AppSidebar) 및 2차 세부메뉴(SubSidebar)는 node_modules 원본을 수정하지 마. (로컬 임시 1차 메뉴 테스트가 필요할 때만 App.jsx에서 sidebarProps={{ brand, menuGroups }}를 쓰고, 화면 내부 2차 세부메뉴가 필요하면 개별 CSS 작성 없이 <PageContainer subSidebar={<SubSidebar ... />}>를 사용해. 세부메뉴별로도 담당자/IIS가 나뉘는 설문관리 화면은 preset="surveySetting" 등 마스터 프리셋과 activeKey를 사용하고, 단일 화면 전용 세부메뉴는 items 배열을 전달해.)
   - 같은 프로젝트 내부 이동은 React Router의 navigate()를 쓰고, 메인 홈('/')이나 타 담당자/타 대메뉴 IIS 경로 이동은 로그인 쿠키(TOKEN)와 sessionStorage(선택 프로젝트 정보)가 유지되도록 새 창(window.open)이 아닌 같은 창 이동(window.location.href, 공통 Sidebar/SubSidebar 기본 내장) 규칙을 유지해.
   - <PageContainer>(경로형 제목은 title="셋팅 > 셋팅 현황" 형식 지원), Kendo React Grid(<Grid>, <GridColumn>, <GridDataCount>, height: '100%' 규격, 일반 HTML <table> 금지), 차트 컴포넌트(<ThemedKendoChart> + useSurveyonChartTheme(), 시리즈 색상 하드코딩 금지), cmn-btn 버튼, 크롤링용 고유 id, CSS 변수(var(--primary-color) 등, Hex 하드코딩 금지) 규칙을 지킨 기본 샘플 화면 1개를 연결해.

[4단계: 빌드 검증 및 규칙 숙지 보고]
- npm run build 를 실행해서 의존성 누락이나 빌드 에러가 0건인지 직접 확인하고 결과를 알려줘.
- 세팅 완료 후 앞으로 이 프로젝트에서 코드를 짤 때 AI_CODING_RULES.md 핵심 규칙(loading/modal 의존성 배열 제외, Kendo Grid & ThemedKendoChart, PageContainer & SubSidebar, cmn-btn, CSS 변수, api + resultjson 응답 규격, showErrorAlert(status, msg) 인자 규격 등)을 항상 준수하겠다고 요약 보고해 줘.
```

---

## 6. Kendo Grid · Kendo Chart · 2차 세부메뉴(`SubSidebar`) 표준 사용법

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

### 3) 2차 세부메뉴 사이드바 사용법 (`SubSidebar`)
1차 대메뉴 사이드바(`AppSidebar`) 우측에 **화면별 2차 세부메뉴 패널**(예: 설문관리 `② 셋팅`의 `셋팅 현황`, `조사방법 구성`, `안내문`, `쿼터표` 등)이 필요한 경우, 개별 CSS를 만들지 않고 `surveyon-common`의 **`<SubSidebar>`** 를 `<PageContainer subSidebar={...}>`에 전달합니다.
- **방식 A (세부메뉴별로도 담당자·IIS 서버가 나뉘는 경우 — 마스터 프리셋 연동)**:
  - `<SubSidebar preset="surveySetting" activeKey="quota" />` 처럼 `preset`(`surveyCreate` | `surveySetting` | `surveyTest`)과 본인 메뉴 키(`activeKey`)만 지정하면 공통 2차 메뉴가 즉시 표시됩니다.
  - 추후 각 담당자의 배포 URL이 확정되면 **테마 마스터(우)가 `surveyon-theme.git`의 `SubSidebar` 프리셋에 URL을 일괄 등록·배포**하여 타 담당자 세부메뉴 클릭 시 같은 창 이동이 자동 연결됩니다.
- **방식 B (단일 담당자 화면 내부 세부메뉴인 경우 — 자율 `items` 구성)**:
  - 개발자가 `items` 배열을 직접 넘기면 **대메뉴 테마 하이라이트 색상(`#A24D66` 등), 접기/펼치기(`«` / `»`), 완료 체크(`status: 'done'`), 배지(`badge`) 공통 디자인**이 그대로 적용됩니다.

```jsx
import React, { useState } from 'react';
import { PageContainer, SubSidebar } from 'surveyon-common';
import { FileCheck2, GitFork, FileText, Table2 } from 'lucide-react';

// [예시 1] 세부메뉴별로 담당자(IIS)가 나뉘어 추후 마스터가 URL을 연동하는 화면 (예: 쿼터표 담당자)
export const QuotaSettingPage = () => (
  <PageContainer
    title="셋팅 > 쿼터표"
    subSidebar={
      <SubSidebar
        preset="surveySetting"
        activeKey="quota"
        statusMap={{ overview: 'done', method: 'done', quota: 'done' }}
      />
    }
    contentPadding={true}
  >
    <div className="ds-card" style={{ padding: '16px', height: '100%' }}>쿼터표 본문 화면</div>
  </PageContainer>
);

// [예시 2] 본인 프로젝트 내부에서만 자율적으로 세부메뉴(items)를 구성하는 화면
export const CustomSubMenuPage = () => {
  const [activeMenu, setActiveMenu] = useState('step1');
  const subMenuItems = [
    { key: 'step1', label: '기본 설정', icon: FileCheck2, status: 'done' },
    { key: 'step2', label: '상세 규칙', icon: GitFork, badge: '필수' },
    { key: 'step3', label: '안내 문구', icon: FileText },
    { key: 'step4', label: '결과 미리보기', icon: Table2 },
  ];

  return (
    <PageContainer
      title="세부 설정"
      subSidebar={
        <SubSidebar
          title="세부 단계"
          items={subMenuItems}
          activeKey={activeMenu}
          onSelect={(key) => setActiveMenu(key)}
        />
      }
      contentPadding={true}
    >
      <div className="ds-card" style={{ padding: '16px', height: '100%' }}>
        현재 선택된 세부메뉴: {activeMenu}
      </div>
    </PageContainer>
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

- **로컬 단독 개발(`localhost`) vs 서버 배포 시 로그인·프로젝트 연동 (`StandaloneLoginGate` 기본 내장)**
  - **내 PC 로컬 개발 (`http://localhost:5173`)**: 단독 프로젝트에는 별도 `/login` 라우트가 없으므로, 미로그인 상태에서 `<AppLayout>`이 **내장 로그인 화면(`StandaloneLoginGate`)**을 자동으로 띄워줍니다. 본인 **설문온 계정(ID/PW)**으로 로그인하면 `vite.config.js` 프록시(`^/APIs -> https://stest.hrc.kr`)를 통해 실제 `TOKEN`·`X-Auth-Token` 발급과 **좌측 상단 조사(프로젝트) 선택 팝업(`ProjectSelectionModal`)**이 즉시 활성화됩니다. *(네트워크 없이 화면 디자인만 확인할 때는 하단 `[로그인 없이 UI 레이아웃만 미리보기]` 버튼을 사용할 수 있습니다.)*
  - **서버 배포 후 (`https://stest.hrc.kr/...`)**: 메인 포털에서 이미 로그인된 상태이면 내장 로그인 창은 뜨지 않고 즉시 본문 화면이 열리며, 미로그인 상태로 직접 URL에 진입한 경우에만 메인 `/login`으로 자동 이동합니다.

- **표준 연동 방식 두 가지**
  1. **독립 하위 경로 배포 + 공통 사이드바 URL 이동 (기본 표준)**
     - 담당자 프로젝트를 IIS 하위 가상 디렉터리(또는 Nginx 경로 분기, 예: `/data_management/`, `/field_management/` 등)에 배포합니다.
     - 본인 서비스 내부 메뉴 이동은 React Router `navigate()`로 즉시 전환되고, 타 개발자 서비스 간 이동은 공통 사이드바(`AppSidebar`)가 통합 URL로 같은 창 이동(`window.location.href`)을 처리합니다.
  2. **Vite Module Federation 원격 모듈 연동 (필요 시 무새로고침 SPA 통합)**
     - 호스트 앱에서 하위 경로의 `/assets/remoteEntry.js`를 원격 연결하면 페이지 새로고침 없이 단일 SPA처럼 마운트할 수도 있습니다.

### 2) 각 서비스 개발자가 배포 전 맞춰야 할 3가지 체크리스트
1. **`vite.config.js`의 `base` 경로를 본인 IIS 가상 디렉터리와 반드시 일치**:
   - 본인 화면을 배포할 IIS 폴더 주소가 `https://stest.hrc.kr/내폴더명/` 이라면, `vite.config.js`에도 반드시 `base: '/내폴더명/'` 을 지정해야 합니다. *(예: `base: '/field_management/'` 또는 모듈별 독립 IIS 폴더 사용 시 해당 폴더 경로 그대로 지정)*
   - `base`를 기본값 `'/'`로 둔 채 하위 IIS 폴더에 배포하면 JS/CSS 정적 파일을 최상위 루트(`/assets/...`)에서 찾게 되어 404 빈 화면이 발생하므로 주의하세요.
   - 같은 대메뉴(예: 설문관리) 안에서 여러 담당자가 각자 다른 IIS 폴더로 배포하더라도, 공통 사이드바(`Sidebar.jsx`)가 내 `base` 폴더 밖의 타 담당자 메뉴 URL 클릭 시 자동으로 같은 창 서버 이동(`window.location.href`)을 수행하므로 세부 화면 URL은 각자 자유롭게 만든 뒤 마스터(우)에게 전달만 하면 됩니다.
2. **라우트 기본 진입점 & 와일드카드 처리**: 공통 사이드바(☰)나 메뉴 링크로 진입했을 때 첫 화면으로 연결되도록 `<Navigate to="..." replace />` 처리
3. **IIS `web.config` SPA 라우팅(URL Rewrite) 적용**: 하위 경로에서 `F5` 새로고침 시 404가 나지 않도록 본인 가상 디렉터리의 `index.html`로 fallback 처리

### 3) 메뉴 추가 · URL 연동 시 팀 소통 프로세스 (개발 후 마스터 일괄 연동)
1차 사이드바(`AppSidebar`)뿐만 아니라 2차 세부메뉴(`SubSidebar`) 역시 세부 메뉴별로 담당자(독립 IIS 서버)가 나뉠 수 있으므로, **초기 개발 단계에서 타 담당자의 URL을 미리 알 필요가 없습니다.**  
각 담당자는 본인 화면을 먼저 개발·배포한 뒤 확정된 접속 URL을 **`surveyon-theme.git` 테마 마스터(우)** 에게 전달하면 마스터가 1차·2차 사이드바 링크를 중앙에서 일괄 연동합니다.

```mermaid
sequenceDiagram
    participant Dev as 각 상세메뉴 담당자
    participant Master as 테마 마스터 (우)
    participant Git as surveyon-theme.git

    Dev->>Master: 1. 본인 IIS 배포 완료 후 확정 URL 전달 (1차/2차 메뉴 위치 · URL · 권한)
    Master->>Git: 2. AppSidebar / SubSidebar 프리셋 URL 매핑 반영 · J방 Push (_browse 자동 갱신)
    Master-->>Dev: 3. 팀 채널 배포 공지
    Dev->>Git: 4. npm run theme:update 로 최신 사이드바 반영 (전 담당자 메뉴 자동 연결)
```

- **배포 URL 확정 후 마스터(우)에게 전달할 양식 (메신저로 간단히 전달)**:
  - **① 대상 대메뉴 및 1차 / 2차 메뉴 위치**: (예: `설문관리 > ② 셋팅 > 쿼터표` 또는 `실사관리 > 쿼터관리`)
  - **② 연결할 최종 URL 경로**: (예: 본인 IIS 배포 후 확정된 접속 경로)
  - **③ 메뉴 노출 조건/권한**: (예: 전체 공개 / 관리자만 / 준비중 `isPending` 표시 여부)
- *(참고)* 개발 중 본인 로컬에서만 임시로 메뉴를 붙여 테스트해 보고 싶을 때는 `node_modules`를 고치지 말고 `<AppLayout service="..." sidebarProps={{ menuGroups }} />` prop으로 로컬 테스트하신 뒤, 확정되면 테마 마스터에게 위 양식으로 전달해 주시면 전체 서비스 공통 사이드바에 정식 반영됩니다.

