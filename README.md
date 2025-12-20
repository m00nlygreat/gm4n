# Gm4n

Gm4n은 Gmail 사이드패널(Google Workspace Add-on)에서 동작하는 **선언형 HTTP Client / API 실행기**입니다. 메일(제목/본문/메타데이터)을 입력으로 삼아, 미리 저장해 둔 요청 정의를 선택해 API를 호출합니다.

## 특징

- **CardService 기반 UI**(Gmail Add-on 사이드패널)
- 요청을 **정의(Definition)** 로 저장하고, 실행은 시스템이 담당
- 메일은 “입력 데이터”로만 사용(메일 내용 수정/변조 없음)
- 정의 저장소는 **Drive App Data Folder**(Advanced Drive API 사용)

## 개발/실행 환경 제약

- HTML/CSS/DOM/localStorage 사용 불가(선언형 CardService UI만 사용)
- 대용량 데이터(UserProperties에 OpenAPI 원문/히스토리 저장 등) 금지
- App Data 접근은 `DriveApp` 금지 → **Advanced Drive API(v2)** 사용

## 로컬 개발(Clasp)

1) 사전 준비
- Node.js 설치
- `clasp` 설치: `npm i -g @google/clasp`
- Apps Script API 활성화: https://script.google.com/home/usersettings

2) 로그인/푸시
- 로그인: `clasp login`
- 푸시: `clasp push` (manifest 변경 반영이 안 되면 `clasp push -f`)

3) 배포
- 배포 목록: `clasp deployments`
- 새 배포: `clasp deploy -d "desc"`

## 매니페스트(appsscript.json) 주의사항

- `UrlFetchApp` 사용 시 `urlFetchWhitelist`에 **허용 도메인만** 명시해야 합니다(와일드카드 불가).
- Drive App Data Folder 접근을 위해 `drive.appdata` 스코프 및 Advanced Drive API가 필요합니다.

## 파일 구성

- `Code.gs`: CardService UI 및 핸들러(목록/편집/실행)
- `storage_drive.gs`: App Data Folder 기반 정의 저장/조회
- `appsscript.json`: Add-on/권한/화이트리스트/Advanced Service 설정

## 라이선스

- (필요 시 여기에 추가)
