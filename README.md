# 세종 학교급식 대시보드

세종시 초·중·고·특수·각종학교 전체(초 55 · 중 28 · 고 22 · 특수 2 · 각종 2, 총 109곳)의 2026학년도 급식 정보를 학교별로 조회하는 웹 대시보드입니다.
학교 정보와 식단·열량·영양소는 **NEIS 교육정보 개방 포털** 자료이고, GitHub Actions가 매일 새로 받아옵니다.

| 항목 | 출처 |
|---|---|
| 학교 정보 (주소·설립·남녀공학·홈페이지) | NEIS `schoolInfo` |
| 식단·알레르기·열량·영양소·원산지·급식인원, 조식/중식/석식 | NEIS `mealServiceDietInfo` |
| 월별 잔반량, 선호메뉴 | **가상** (NEIS 미제공) → `data/extra/<학교코드>.json` 넣으면 실제 값으로 대체 |

## 기능
- 학교급(전체/초/중/고/특수/각종) 선택, 학교 검색, `?school=<학교코드>` 주소로 바로 공유
- 월간 식단 달력, 날짜 클릭 → 조식/중식/석식 탭, 알레르기, 기준 대비 영양소, 원산지
- 일별 열량 추이, 월평균 영양소·에너지 구성비, 월별 잔반량, 선호메뉴 TOP 5
- 규모(하루 평균 급식인원)가 비슷한 같은 학교급 9곳과 잔반량 비교(막대 클릭 시 학교 전환)
- 상단 교육청 로고(`img/logo.png`), 라이트/다크 테마, 모바일 대응

## 자동 갱신·배포 (GitHub Actions)
`.github/workflows/update-and-deploy.yml`
- 매일 06:17(KST) NEIS 수집 → 바뀐 데이터 커밋 → GitHub Pages 배포
- `main`에 push하면 수집 없이 바로 배포, **Actions → 워크플로 → Run workflow**로 수동 수집도 가능

필요 설정 (최초 1회)
1. **Settings → Secrets and variables → Actions → New repository secret**: `NEIS_API_KEY` = NEIS 인증키
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**

> 인증키는 절대 코드나 JSON 파일에 넣지 마세요. 저장소가 공개되어 있어 누구나 볼 수 있습니다.

## 대상 학교·학년도 바꾸기
`config.json`
```json
{ "schoolYear": 2026, "target": "all", "schools": [] }
```
- `target`: `"all"` = 세종시 초·중·고·특수·각종학교 전체(신설·폐교 자동 반영), `"list"` = `schools`에 적은 학교코드(NEIS `SD_SCHUL_CODE`)만
- `schoolYear`: 학년도(3월 1일 ~ 다음 해 2월 말일).

## 지도에서 찾기 (카카오맵)
`map.html` — 학교를 지도에 표시하고, 마우스를 올리면 기본 정보, **정보 보기**를 누르면 대시보드(`index.html?school=학교코드`)로 이동합니다.

설정
1. [카카오 디벨로퍼스](https://developers.kakao.com) → 내 애플리케이션 → 애플리케이션 추가
2. **앱 설정 → 플랫폼 → Web**에 사이트 도메인 등록: `https://silent0419.github.io` (로컬 시험용 `http://localhost:8000`도 가능)
3. **카카오맵** 사용 설정을 켬 (앱 설정 화면의 제품 설정)
4. **앱 키 → JavaScript 키**를 `js/config.js`의 `kakaoJsKey`에 입력 (도메인 제한이 걸리는 공개용 키)
5. (선택) **REST API 키**를 GitHub Secret `KAKAO_REST_API_KEY`로 등록하면 매일 수집 때 학교 좌표를 미리 계산해 `data/geo.json`에 저장합니다. 없으면 지도 페이지가 브라우저에서 주소→좌표 변환 후 캐시합니다.

### 학급수·학생수·교직원수 (지도 정보 카드)
- 학급수: NEIS `classInfo`(학급정보) 실제 값
- 학생수·교직원수: **학교알리미 OpenAPI** (GitHub Secret `SCHOOLINFO_KEY`)
  - 09 학년별·학급별 학생수(`COL_S_SUM`), 22 직위별 교원 현황(`COL_S`), 68 직원 현황(`SUM_1~3`), 세종 `sidoCode=36`·`sggCode=36110`
  - 올해 공시가 없으면 전년도 자료 사용, 학교명으로 NEIS 학교와 연결
  - 수집 결과 요약(키 미포함): `data/extra/schoolinfo_status.json`
  - 우선순위: `data/extra/stats.json`(수동 입력) > 학교알리미 > 가상 추정

## 로고
원본은 `img/logo.png`이고, 화면에는 배경을 투명하게 만든 `img/logo-light.png`(라이트 모드)와 글자를 밝게 바꾼 `img/logo-dark.png`(다크 모드)가 테마에 맞춰 표시됩니다.

## 실제 잔반량·선호메뉴 넣기
`data/extra/<학교코드>.json` 파일을 만들면 가상값 대신 사용합니다.
```json
{
  "waste": [{ "month": 3, "ym": "2026-03", "servingDays": 20, "servedTotal": 12880, "perPersonG": 95.2, "totalKg": 1226.2 }],
  "preference": { "surveyDate": "2026-10-15", "respondents": 420, "note": "", "top": [{ "rank": 1, "menu": "치킨까스", "votes": 120, "share": 28.6 }] }
}
```
(이 파일이 있는 학교는 화면의 "가상" 표시가 "학교 자료"로 자동으로 바뀝니다.)

## 로컬 실행
```bash
NEIS_API_KEY=발급받은키 python3 scripts/fetch_neis.py   # 데이터 받기 (선택)
python3 -m http.server 8000                              # http://localhost:8000
```

## 폴더 구조
```
index.html, css/, js/app.js        화면
data/schools.json                  학교 목록·업데이트 시각
data/meals/<학교코드>.json          학교별 식단·영양·잔반·선호도
scripts/fetch_neis.py              NEIS 수집 스크립트
config.json                        대상 학교·학년도
```

## 참고
- 특수학교·각종학교(대안학교)는 중학교, 각종학교(고)는 고등학교 영양 기준량을 적용합니다.
- 같은 학교급이 5곳 미만인 특수·각종학교는 잔반량 비교를 전체 학교급에서 규모가 비슷한 학교와 합니다.
- 온세종학교는 NEIS에 급식 자료가 없어 '급식 자료 없음'으로 표시됩니다.
