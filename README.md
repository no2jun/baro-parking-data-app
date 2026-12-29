# baro-parking-data-app

알뜰 바로주차 앱이 읽는 전국 공영주차장 데이터입니다.

- 출처: 공공데이터포털 [전국주차장정보표준데이터](https://www.data.go.kr/data/15012896/standard.do)
- 결과 파일: `docs/parking.json` (GitHub Pages 로 게시), 갱신 시각은 `docs/meta.json`
- 갱신: 매월 1회 GitHub Actions. 1만 곳 미만이거나 직전보다 10% 넘게 줄면 게시하지 않습니다.
- 검사: `node test/check.mjs`
- 실제 요금·운영시간은 현장과 다를 수 있습니다.
