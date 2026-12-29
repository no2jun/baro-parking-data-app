// 실행: node test/check.mjs  (네트워크와 인증키 없이 동작)
import assert from 'node:assert/strict'
import { toLots } from '../scripts/build-parking-data.mjs'
import { checkCount, fetchAll, toRow } from '../scripts/fetch-parking.mjs'

const item = {
  prkplceNm: '시청 앞', prkplceSe: '공영', rdnmadr: '서울특별시 중구 세종대로 110', latitude: '37.5665', longitude: '126.978',
  weekdayOperOpenHhmm: '09:00', weekdayOperColseHhmm: '18:00', satOperOperOpenHhmm: '00:00', satOperCloseHhmm: '23:59',
  holidayOperOpenHhmm: '00:00', holidayCloseOpenHhmm: '00:00', parkingchrgeInfo: '유료',
  basicTime: '30', basicCharge: '1000', addUnitTime: '10', addUnitCharge: '500', referenceDate: '2026-12-01',
}
assert.deepEqual(toLots([item, item, { ...item, prkplceSe: '민영' }].map(toRow)), [
  ['시청 앞', 37.5665, 126.978, 2500, '09:00~18:00', '24시간', '', '서울특별시 중구 세종대로 110', '서울 중구', '2026-12-01'],
])

const reply = (items, totalCount, resultCode = '00') => async () => ({
  status: 200,
  text: async () => JSON.stringify({ response: { header: { resultCode }, body: { items, totalCount } } }),
})
let page = 0
const paged = (url) => reply([++page], '3')(url)
assert.deepEqual(await fetchAll('a+b=', paged, 0), [1, 2, 3])
await assert.rejects(fetchAll('k', reply([], '3'), 0), /0건만/)
await assert.rejects(fetchAll('k', reply([], 0, '30'), 0), /API 오류 30/)
await assert.rejects(fetchAll('secretkey', async () => ({ status: 401, text: async () => '<e>secretkey</e>' }), 0), (e) => !e.message.includes('secretkey'))

checkCount(17000, 17495)
assert.throws(() => checkCount(9999, 0), /뿐이라/)
assert.throws(() => checkCount(15000, 17495), /10%/)
process.stdout.write('ok\n')
