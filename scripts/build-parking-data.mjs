// 주차장 원본 행을 앱이 읽는 배열로 바꾼다. 계산식은 앱의 scripts/build-parking-data.mjs 와 같다.
// 행의 키는 표준데이터 CSV 의 한글 항목명이다.
/**
 * 1시간 주차 요금(원). 무료는 0, 계산할 수 없으면 null.
 * 유료인데 결과가 0원이면 '무료'로 잘못 보이지 않도록 null 로 둔다.
 *
 * @author Claude
 * @since 2026-12-29
 */
export function hourFee(row) {
  if (row['요금정보'] === '무료') return 0
  const num = (key) => (row[key] === '' ? NaN : Number(row[key]))
  const baseMin = num('주차기본시간')
  const baseFee = num('주차기본요금')
  const unitMin = num('추가단위시간')
  const unitFee = num('추가단위요금')
  if (!(baseMin >= 0) || !(baseFee >= 0)) return null
  let total = baseFee
  if (baseMin < 60) {
    if (!(unitMin > 0) || !(unitFee >= 0)) return null
    total += Math.ceil((60 - baseMin) / unitMin) * unitFee
  }
  return total > 0 ? total : null
}

/**
 * 운영시간 표시 문자열. 시작과 종료가 같으면(00:00~00:00 등) 알 수 없는 값으로 본다.
 *
 * @author Claude
 * @since 2026-12-29
 */
export function hoursText(open, close) {
  if (open === '00:00' && (close === '23:59' || close === '24:00')) return '24시간'
  return open && close && open !== close ? `${open}~${close}` : ''
}

const LONG_SIDO = { 충청북: '충북', 충청남: '충남', 전라북: '전북', 전라남: '전남', 경상북: '경북', 경상남: '경남' }
const SIDO = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주', '전남광주']

/**
 * 주소에서 '시도 시군구'를 뽑는다. 시도를 알 수 없으면 빈 문자열(지역 선택에서 제외).
 *
 * @author Claude
 * @since 2026-12-29
 */
export function regionOf(address) {
  const [first = '', second = ''] = address.split(/\s+/)
  const sido = first.startsWith('전남광주') ? '전남광주' : (LONG_SIDO[first.slice(0, 3)] ?? first.slice(0, 2))
  if (!SIDO.includes(sido)) return ''
  return `${sido} ${/[시군구]$/.test(second) ? second : '전체'}`
}

/**
 * 공영이고 좌표가 국내인 주차장만 남겨 앱의 Row 순서로 만든다.
 *
 * @author Claude
 * @since 2026-12-29
 */
export function toLots(rows) {
  const seen = new Set()
  const lots = []
  for (const row of rows) {
    const lat = Number(row['위도'])
    const lng = Number(row['경도'])
    // 공영이고 좌표가 국내 범위인 곳만 남긴다.
    if (row['주차장구분'] !== '공영' || !(lat >= 33 && lat <= 39 && lng >= 124 && lng <= 132)) continue
    const key = `${row['주차장명']}|${lat}|${lng}`
    if (seen.has(key)) continue
    seen.add(key)
    const address = row['소재지도로명주소'] || row['소재지지번주소']
    // 순서는 앱 src/parking.ts 의 Row 타입과 같아야 한다.
    lots.push([
      row['주차장명'],
      lat,
      lng,
      hourFee(row),
      hoursText(row['평일운영시작시각'], row['평일운영종료시각']),
      hoursText(row['토요일운영시작시각'], row['토요일운영종료시각']),
      hoursText(row['공휴일운영시작시각'], row['공휴일운영종료시각']),
      address,
      regionOf(address),
      row['데이터기준일자'],
    ])
  }
  return lots
}
