// 실행: node test/check.mjs  (네트워크 없이 동작)
import assert from 'node:assert/strict'
import { toLots } from '../scripts/build-parking-data.mjs'
import { checkCount, fetchRows } from '../scripts/fetch-parking.mjs'

const row = {
  주차장명: '시청 앞', 주차장구분: '공영', 소재지도로명주소: '서울특별시 중구 세종대로 110', 위도: '37.5665', 경도: '126.978',
  평일운영시작시각: '09:00', 평일운영종료시각: '18:00', 토요일운영시작시각: '00:00', 토요일운영종료시각: '23:59',
  공휴일운영시작시각: '00:00', 공휴일운영종료시각: '00:00', 요금정보: '유료',
  주차기본시간: '30', 주차기본요금: '1000', 추가단위시간: '10', 추가단위요금: '500', 데이터기준일자: '2026-12-01',
}
assert.deepEqual(toLots([row, row, { ...row, 주차장구분: '민영' }]), [
  ['시청 앞', 37.5665, 126.978, 2500, '09:00~18:00', '24시간', '', '서울특별시 중구 세종대로 110', '서울 중구', '2026-12-01'],
])

// 가짜 포털: 첫 요청은 항목 정보, 이후는 데이터 쪽.
const portal = (totalCount, pages) => async (url) => ({
  ok: true,
  json: async () =>
    url.includes('columList')
      ? { totalCount, tableVO: { svcTableNm: 't', colNmList: ['A'] }, columList: [{ columCode: 'A', columNm: '주차장명' }] }
      : (pages[Number(new URL(url).searchParams.get('page')) - 1] ?? []),
})
assert.deepEqual(await fetchRows(portal(10001, [Array(10000).fill({ A: ' x ' }), [{ A: 'y' }]]), 0).then((r) => [r.length, r[0], r.at(-1)]), [
  10001, { 주차장명: 'x' }, { 주차장명: 'y' },
])
await assert.rejects(fetchRows(portal(3, [[{}]]), 0), /1건만/)
await assert.rejects(fetchRows(portal(0, []), 0), /전체 건수/)
await assert.rejects(fetchRows(async () => ({ ok: false, status: 500 }), 0), /HTTP 500/)

checkCount(17000, 17495)
assert.throws(() => checkCount(9999, 0), /뿐이라/)
assert.throws(() => checkCount(15000, 17495), /10%/)
process.stdout.write('ok\n')
