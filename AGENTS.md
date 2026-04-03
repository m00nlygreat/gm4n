# AGENTS.md

## 프로젝트 개요

* 프로젝트명: **Gm4n**
* 성격: Gmail 사이드패널 기반 HTTP Client / API 실행기
* 목적:

  * Gmail 메일을 입력으로 사용해
  * 선언형으로 정의된 HTTP 요청(API)을 실행
  * 개발자·비개발자 모두가 "메일 → API 호출"을 수행할 수 있게 함

***

## 개발 환경 원칙

### 1. 실행 환경

* Google Workspace Add-on (Gmail Add-on)
* UI는 **CardService 기반 선언형 UI**만 사용
* HTML / CSS / DOM / localStorage 사용 불가

### 2. 코드 관리

* 로컬 개발을 기본으로 함
* `clasp` 또는 Codex CLI 기반 워크플로우 사용
* Apps Script GUI 편집기는 **최소한으로만 사용**

### 2.1 `clasp` / 배포 메모

* 로컬 파일 확장자: `.clasp.json`의 `scriptExtensions`에 따라 `.gs`/`.js` 모두 푸시 가능(프로젝트 관례로는 `.gs` 권장)
* Apps Script API: `clasp push`가 `User has not enabled the Apps Script API`로 실패하면 `https://script.google.com/home/usersettings`에서 활성화 필요
* 런타임/문법: `clasp push` 중 `Missing ; before statement`가 나면 `let/const` 등 ES6 문법이 원인일 수 있어 ES5(`var`)로 맞추거나 `appsscript.json`의 V8 런타임 설정을 검토
* Add-on 배포 요건: `UrlFetchApp`를 쓰는 Google Workspace Add-on은 `appsscript.json`에 `urlFetchWhitelist`가 필요하며, `https://*/*` 같은 와일드카드는 허용되지 않음(허용 도메인만 명시)
* manifest 강제 반영: manifest 변경이 반영되지 않으면 `clasp push -f` 사용
* 배포 흐름:
  * 배포 목록 확인: `clasp deployments`
  * 새 배포 생성: `clasp deploy -d "desc"`
  * 기존 배포 재배포: `clasp deploy -i <deploymentId> -d "desc"`
  * `Read-only deployments may not be modified.`가 나오면 해당 배포는 재배포 불가이므로 새 배포를 만들어야 함

### 3. 파일 구조 원칙

* 하나의 거대한 `Code.gs`를 지양
* 기능 단위로 `.gs` 파일 분리

예시:

```
src/
  ui_list.gs        # 목록 화면 (List Card)
  ui_form.gs        # 생성/수정 폼
  handlers.gs       # 버튼 액션 핸들러
  storage_props.gs  # UserProperties 접근
  storage_drive.gs  # App Data Folder 접근
```

Apps Script는 `.gs` 파일을 자동 병합하므로 네임스페이스 충돌에 주의한다.

### 3.1 UI 화면/요소 명명 규칙

* `SCREENS.md`에 CardService UI의 **화면/섹션/컨트롤** 구조를 문서화한다.
* 화면/요소 이름은 코드 리뷰/대화에서 참조하기 위한 식별자이며, 실제 함수명/필드명과 1:1일 필요는 없지만 의미가 유지되도록 관리한다.
* 조건부 노출은 `조건 ? 요소` 형태(삼항 표기, `: null` 생략)로 표기한다.

## 상태 관리 원칙

### 1. UserProperties

역할:

* 사용자 상태 저장 (가볍고 빠른 데이터)

저장 대상 예:

* `gm12n.user_id`
* `gm12n.initialized`
* `gm12n.default_api`

제한:

* 문자열만 가능
* 용량은 유저당 수 KB 수준
* OpenAPI 원문, 히스토리, 대용량 JSON 저장 금지

### 2. App Data Folder

역할:

* 정의 저장소 (무겁고 구조화된 데이터)

저장 대상 예:

* HTTP 요청 정의(JSON)
* OpenAPI 스키마
* 메일 → 파라미터 매핑 DSL

접근 방식:

* **DriveApp 사용 금지**
* Advanced Drive API 사용
* `spaces=appData` 필수

***

## HTTP Client 설계 원칙

### 1. 유저 입력 최소화

유저가 직접 입력해야 하는 것:

* 요청 이름
* HTTP Method
* Endpoint URL
* 인증 방식 선택
* 메일 데이터 사용 여부

### 2. 선언형 정의

* HTTP 요청은 "정의"로 저장
* 실제 실행 로직은 시스템이 담당

***

## 메일 컨텍스트 사용 규칙

* Gmail 메일은 **입력 데이터**일 뿐
* 메일 본문/제목/첨부는 직접 수정하지 않음
* 메일 → API 파라미터 매핑은 선언적으로 정의

## AGENTS.md

* 개발과정에서 변경된 의사결정이 있는지 확인하여 적극적으로 수정하고 업데이트함
* 수정이 있을 때마다 `VERSION.md`를 함께 갱신하고 현재 버전의 기준 파일로 참고함
* 첫 화면의 제목 아래 서브텍스트에 현재 버전을 표시하며, 배포 시마다 `VERSION.md` 기준으로 함께 갱신함
