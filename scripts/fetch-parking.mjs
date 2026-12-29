// 공공데이터 API 에서 전국 주차장을 받아 docs/parking.json 을 갱신한다.
// 실행: DATA_GO_KR_KEY=인증키 node scripts/fetch-parking.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { toLots } from './build-parking-data.mjs'

const API = 'https://api.data.go.kr/openapi/tn_pubr_prkplce_info_api'
const PAGE_SIZE = 1000

// 앱이 쓰는 항목만: API 영문 이름 → CSV 한글 이름. (Colse, OperOper 는 API 원래 철자다)
const FIELDS = {
  prkplceNm: '주차장명',
  prkplceSe: '주차장구분',
  rdnmadr: '소재지도로명주소',
  lnmadr: '소재지지번주소',
  weekdayOperOpenHhmm: '평일운영시작시각',
  weekdayOperColseHhmm: '평일운영종료시각',
  satOperOperOpenHhmm: '토요일운영시작시각',
  satOperCloseHhmm: '토요일운영종료시각',
  holidayOperOpenHhmm: '공휴일운영시작시각',
  holidayCloseOpenHhmm: '공휴일운영종료시각',
  parkingchrgeInfo: '요금정보',
  basicTime: '주차기본시간',
  basicCharge: '주차기본요금',
  addUnitTime: '추가단위시간',
  addUnitCharge: '추가단위요금',
  latitude: '위도',
  longitude: '경도',
  referenceDate: '데이터기준일자',
}

/**
 * API 항목 하나를 CSV 행 모양으로 바꾼다. 항목이 하나도 안 맞으면 이후 검사에서 걸린다.
 *
 * @author Claude
 * @since 2026-12-29
 */
export function toRow(item) {
  return Object.fromEntries(Object.entries(FIELDS).map(([en, ko]) => [ko, String(item[en] ?? '').trim()]))
}

/**
 * 한 페이지를 받는다. 공공 API 는 간헐적으로 실패하므로 3번까지 시도한다.
 * 인증키가 로그에 남지 않도록 요청 주소는 어디에도 출력하지 않는다.
 *
 * @author Claude
 * @since 2026-12-29
 */
async function fetchPage(key, pageNo, fetchFn, waitMs) {
  // 'Encoding' 키(%가 있음)는 그대로, 'Decoding' 키는 인코딩해서 보낸다.
  const serviceKey = key.includes('%') ? key : encodeURIComponent(key)
  const url = `${API}?serviceKey=${serviceKey}&pageNo=${pageNo}&numOfRows=${PAGE_SIZE}&type=json`
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetchFn(url, { signal: AbortSignal.timeout(60_000) })
      const text = await res.text()
      let data
      try {
        data = JSON.parse(text)
      } catch {
        // 키 오류 등은 XML 로 온다.
        throw new Error(`HTTP ${res.status}, JSON 이 아닌 응답: ${text.slice(0, 200).replaceAll(serviceKey, '***')}`)
      }
      const { header, body } = data.response ?? {}
      if (header?.resultCode !== '00') throw new Error(`API 오류 ${header?.resultCode}: ${header?.resultMsg}`)
      return body
    } catch (error) {
      if (attempt === 3) throw new Error(`${pageNo}쪽 실패: ${error.message} ${error.cause?.code ?? ''}`)
      await new Promise((resolve) => setTimeout(resolve, waitMs * attempt))
    }
  }
}

/**
 * 전체 페이지를 받는다. 중간에 끊겨 일부만 받은 경우는 실패로 처리한다.
 *
 * @author Claude
 * @since 2026-12-29
 */
export async function fetchAll(key, fetchFn = fetch, waitMs = 5_000) {
  const items = []
  for (let pageNo = 1; ; pageNo++) {
    const body = await fetchPage(key, pageNo, fetchFn, waitMs)
    const total = Number(body.totalCount)
    items.push(...(body.items ?? []))
    if (total > 0 && items.length >= total) return items
    if (!body.items?.length || !(total > 0)) throw new Error(`전체 ${body.totalCount}건 중 ${items.length}건만 받았습니다`)
  }
}

/**
 * 원본이 깨졌을 때 앱 데이터를 덮어쓰지 않게 막는다.
 *
 * @author Claude
 * @since 2026-12-29
 */
export function checkCount(count, previous) {
  if (count < 10000) throw new Error(`주차장이 ${count}곳뿐이라 저장하지 않았습니다`)
  if (count < previous * 0.9) throw new Error(`지난번 ${previous}곳보다 10% 넘게 줄어(${count}곳) 저장하지 않았습니다`)
}

async function main() {
  const key = process.env.DATA_GO_KR_KEY?.trim()
  if (!key) throw new Error('DATA_GO_KR_KEY 가 없습니다')
  const lots = toLots((await fetchAll(key)).map(toRow))
  const file = new URL('../docs/parking.json', import.meta.url)
  checkCount(lots.length, JSON.parse(readFileSync(file, 'utf8')).length)
  writeFileSync(file, JSON.stringify(lots))
  // 실행할 때마다 커밋이 생겨 예약 실행이 꺼지지 않게 갱신 시각을 남긴다.
  writeFileSync(new URL('../docs/meta.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), count: lots.length }))
  process.stdout.write(`${lots.length}곳 저장\n`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
