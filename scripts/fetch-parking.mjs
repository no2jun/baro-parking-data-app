// 공공데이터포털에서 전국 주차장을 받아 docs/parking.json 을 갱신한다.
// 실행: node scripts/fetch-parking.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { toLots } from './build-parking-data.mjs'

// 공식 오픈 API(api.data.go.kr)는 GitHub 서버에서 연결되지 않아, 포털의 CSV 버튼이 쓰는 주소에서 받는다.
// shortcut: 문서화되지 않은 주소라 포털이 바뀌면 실패한다, 그때는 PC에서 API로 받는 방식으로 바꾼다.
const BASE = 'https://www.data.go.kr/download'
const PK = '15012896'
const PAGE_SIZE = 10000

/**
 * JSON 을 받는다. 간헐적 실패에 대비해 3번까지 시도한다.
 *
 * @author Claude
 * @since 2026-12-29
 */
async function getJson(url, fetchFn, waitMs) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetchFn(url, { signal: AbortSignal.timeout(120_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (error) {
      if (attempt === 3) throw new Error(`${url.split('?')[0]} 실패: ${error.message} ${error.cause?.code ?? ''}`)
      await new Promise((resolve) => setTimeout(resolve, waitMs * attempt))
    }
  }
}

/**
 * 전체 행을 CSV 와 같은 한글 항목명으로 받는다. 일부만 받은 경우는 실패로 처리한다.
 *
 * @author Claude
 * @since 2026-12-29
 */
export async function fetchRows(fetchFn = fetch, waitMs = 5_000) {
  const head = await getJson(`${BASE}/columList.json?pk=${PK}&ext=CSV`, fetchFn, waitMs)
  const total = Number(head.totalCount)
  if (!(total > 0)) throw new Error(`전체 건수를 알 수 없습니다: ${head.totalCount}`)
  const items = []
  for (let page = 1; page <= Math.ceil(total / PAGE_SIZE); page++) {
    const query = new URLSearchParams({ publicDataPk: PK, totalCount: total, svcTableNm: head.tableVO.svcTableNm, perPage: PAGE_SIZE, page })
    for (const column of head.tableVO.colNmList) query.append('colNmList', column)
    items.push(...(await getJson(`${BASE}/standard.json?${query}`, fetchFn, waitMs)))
  }
  if (items.length < total) throw new Error(`전체 ${total}건 중 ${items.length}건만 받았습니다`)
  return items.map((item) =>
    Object.fromEntries(head.columList.map((c) => [c.columNm, String(item[c.columCode] ?? '').trim()])),
  )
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
  const lots = toLots(await fetchRows())
  const file = new URL('../docs/parking.json', import.meta.url)
  checkCount(lots.length, JSON.parse(readFileSync(file, 'utf8')).length)
  writeFileSync(file, JSON.stringify(lots))
  // 실행할 때마다 커밋이 생겨 예약 실행이 꺼지지 않게 갱신 시각을 남긴다.
  writeFileSync(new URL('../docs/meta.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), count: lots.length }))
  process.stdout.write(`${lots.length}곳 저장\n`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
