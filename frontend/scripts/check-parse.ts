// Chạy: node scripts/check-parse.ts
import assert from 'node:assert/strict'
import { fmtNum, parseAmount } from '../src/api.ts'
const ok: [string, number][] = [
  ['1000', 1000], ['1.000.000', 1e6], ['1,5', 1.5], ['1.234,5', 1234.5], ['0,99', 0.99],
  ['2tr', 2e6], ['2 triệu', 2e6], ['2 trieu', 2e6], ['1,5tr', 1.5e6], ['1.5tr', 1.5e6], ['1tr5', 1.5e6], ['1tr25', 1.25e6],
  ['1 tỷ', 1e9], ['1 tỉ', 1e9], ['1ty', 1e9], ['2 ti', 2e9], ['1 tỷ 200 triệu', 1.2e9], ['1 tỷ 2', 1.2e9],
  ['26k', 26000], ['26 nghìn', 26000], ['26 ngàn', 26000], ['500 TRIỆU', 5e8], ['26.000đ', 26000], ['26000 vnd', 26000],
  ['1.500', 1500], ['1 000 000', 1e6], ['1 tỷ 200 triệu 500 nghìn', 1200500000],
]
for (const [s, v] of ok) assert.equal(parseAmount(s), v, s)
for (const s of ['', 'abc', '1,000,000', '2 trăm', '1tr 2tỷ', '-5', '1..2', 'tr'])
  assert.equal(parseAmount(s), null, s)
for (const v of [1e6, 1.5, 1234.5, 26000, 1200500000]) assert.equal(parseAmount(fmtNum(v)), v, `roundtrip ${v}`)
console.log('parseAmount: ok', ok.length, 'cases')

import { groupLive } from '../src/api.ts'
const live: [string, number, string, number][] = [
  ['1000', 4, '1.000', 5], ['1.0000', 6, '10.000', 6], ['100.0000', 8, '1.000.000', 9],
  ['1000,5', 6, '1.000,5', 7], ['1000,', 5, '1.000,', 6], ['2tr', 3, '2tr', 3],
  ['1.000', 0, '1.000', 0], ['11.000', 1, '11.000', 1], // gõ chèn ở đầu, con trỏ giữ sau chữ số vừa gõ
  ['', 0, '', 0], ['100', 3, '100', 3],
]
for (const [v, c, out, pos] of live) assert.deepEqual(groupLive(v, c), [out, pos], `${v}|${c}`)
console.log('groupLive: ok', live.length, 'cases')

import { devOf, fmtPct, isDepeg } from '../src/api.ts'
assert.equal(fmtPct(0), '0%'); assert.equal(fmtPct(-0.0024, true), '<0,01%'); assert.equal(fmtPct(0.0042, true), '<0,01%')
assert.equal(fmtPct(-1.234, true), '-1,23%'); assert.equal(fmtPct(NaN), 'N/A'); assert.equal(fmtPct(null), 'N/A')
assert.equal(devOf(0.99935).toFixed(2), '0.06'); assert.equal(devOf(0.9994).toFixed(2), '0.06') // giá 0,99935 hiện $0,9994 → 0,06%
assert.ok(isDepeg(0.99) && isDepeg(1.0101) && !isDepeg(0.99006))
console.log('fmtPct/devOf: ok')

import { groupSignals } from '../src/api.ts'
const day = (date: string, level: 0 | 1 | 2, price: number, reason: string) =>
  ({ date, level, price, reason, supply: 1, deviation_pct: 0, supply_change_pct: 0 })
const ev = groupSignals([
  day('2023-03-11', 1, 0.9976, 'Nguồn cung -2,26%/ngày'), day('2023-03-12', 2, 0.9611, 'Lệch peg -3,89% · Isolation Forest: x'),
  day('2023-03-13', 2, 0.9919, 'Lệch peg -0,81%'), day('2023-03-19', 1, 1.005, 'Lệch peg +0,50%'),
  day('2023-03-20', 1, 1.006, 'Lệch peg +0,60%'),
])
assert.equal(ev.length, 2)
assert.deepEqual([ev[0].from, ev[0].to, ev[0].days.length, ev[0].level, ev[0].worst.date, ev[0].depeg], ['2023-03-11', '2023-03-13', 3, 2, '2023-03-12', true])
assert.deepEqual(ev[0].tags, ['Giá lệch', 'Nguồn cung', 'Isolation Forest'])
assert.deepEqual([ev[1].from, ev[1].to, ev[1].level, ev[1].depeg], ['2023-03-19', '2023-03-20', 1, false])
assert.deepEqual(groupSignals([]), [])
console.log('groupSignals: ok')
