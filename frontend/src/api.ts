export type Mechanism = 'fiat-backed' | 'crypto-backed' | 'algorithmic' | ''
export type Coin = { id: number; symbol: string; name: string; mechanism: Mechanism; price: number | null; supply: number; gecko_id?: string | null; peg?: 'USD' | 'EUR' }

export type Level = 0 | 1 | 2

export type Day = {
  date: string
  price: number
  supply: number
  deviation_pct: number
  supply_change_pct: number
  level: Level
  reason: string
}

export type CoinDetail = { coin: Coin; latest: Day; history: Day[] }

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url).catch(() => { throw new Error('Không kết nối được máy chủ. Kiểm tra mạng của bạn.') })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    // status đi kèm để giao diện phân biệt "không có" (4xx, thử lại vô ích) với "đang hỏng" (5xx)
    if (typeof body?.detail === 'string') throw Object.assign(new Error(body.detail), { status: res.status })
    // 502–504: proxy của Vite không gọi được backend; 500: backend lỗi, thường do DefiLlama không phản hồi
    throw Object.assign(new Error(res.status >= 502 ? 'Không kết nối được backend. Cửa sổ chạy uvicorn có thể đã bị tắt.'
      : res.status === 500 ? 'Backend gặp lỗi, có thể do DefiLlama đang không phản hồi.'
      : `Lỗi ${res.status}`), { status: res.status })
  }
  return res.json()
}

export type OverviewRow = Coin & Partial<Day> & { level: Level | null; spark?: number[]; error?: string }

export const fetchCoins = () => get<Coin[]>('/api/coins')
export const fetchOverview = () => get<OverviewRow[]>('/api/overview')
export const fetchEur = () => get<OverviewRow[]>('/api/eur') // phần phụ: đồng neo EUR
export type LiveRow = { price: number; deviation_pct: number; updated_at: number | null; volume?: number | null; image?: string | null }
export type Live = Record<string, LiveRow> // khóa là id DefiLlama
export const fetchLive = () => get<Live>('/api/live')
export type Vcb = { transfer: number; sell: number; eur_transfer: number | null; eur_sell: number | null; updated: string }
export const fetchVcb = () => get<Vcb>('/api/vcb')

// Tải bảng thành file CSV. BOM để Excel đọc đúng tiếng Việt.
export function downloadCsv(name: string, header: string[], rows: unknown[][]) {
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v)
    if (/^[=+@]/.test(s)) s = `'${s}` // chặn Excel hiểu nhầm thành công thức
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const fetchCoin = (id: number) => get<CoinDetail>(`/api/coins/${id}`)
export const fetchLogos = (ids: number[]) => get<Record<string, string>>(`/api/logos?ids=${ids.join(',')}`)
export type Contract = { chain: string; address: string; url: string | null }
export const fetchContracts = (id: number) => get<Contract[]>(`/api/coins/${id}/contracts`)

export const LEVELS: Record<Level, { label: string; key: string }> = {
  0: { label: 'Ổn định', key: 'ok' },
  1: { label: 'Theo dõi', key: 'watch' },
  2: { label: 'Báo động', key: 'alarm' },
}

export const fmtDate = (iso: string) => iso.split('-').reverse().join('/')
// sym: ký hiệu đồng tiền được neo ($ cho đồng neo USD, € cho đồng neo EUR)
export const symOf = (peg?: string) => (peg === 'EUR' ? '€' : '$')
export const fmtPrice = (v: number, digits = 4, sym = '$') =>
  `${sym}${v.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
export const fmtSupply = (v: number, sym = '$') =>
  v === 0 ? `${sym}0` : v >= 1e9 ? `${sym}${(v / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ` : `${sym}${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`
export const fmtVnd = (v: number) => `${Math.round(v).toLocaleString('vi-VN')} đ`
// 0 thì ghi "0%"; rất nhỏ (< 0,005%) thì thêm chữ số thay vì "-0,00%"; thiếu dữ liệu thì "N/A"
export const fmtPct = (v: number | null | undefined, sign = false) => {
  if (v == null || !Number.isFinite(v)) return 'N/A'
  if (v === 0) return '0%'
  if (Math.abs(v) < 0.005) return '<0,01%' // màu (xanh/đỏ) đã cho biết chiều
  const opt = { maximumFractionDigits: 2, minimumFractionDigits: 2 }
  return `${sign && v > 0 ? '+' : ''}${v.toLocaleString('vi-VN', opt)}%`
}
// Độ lệch tính từ đúng con số giá đang hiển thị (4 chữ số), để $0,9994 luôn đi với 0,06% chứ không phải 0,07%
export const signedDev = (price: number) => (Math.round(price * 1e4) / 1e4 - 1) * 100 // âm: dưới $1, dương: trên $1
export const devOf = (price: number) => Math.abs(signedDev(price))
export const DEPEG = 1 // % lệch khỏi $1 coi là mất peg: dưới $0,99 hoặc trên $1,01
export const isDepeg = (price: number) => devOf(price) >= DEPEG

// Đọc số kiểu Việt: "1.000.000", "1,5", "2tr", "1 tỷ 200 triệu", "1tr5" (= 1,5 triệu), "26k"
const UNITS: Record<string, number> = { k: 1e3, nghin: 1e3, ngan: 1e3, tr: 1e6, trieu: 1e6, m: 1e6, ty: 1e9, ti: 1e9, b: 1e9 }
const num = (t: string): number | null => {
  if (/^\d{1,3}(\.\d{3})*,\d+$|^\d+,\d+$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.')) // 1.234,5
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, '')) // 1.000.000
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t) // 1000 hoặc 1.5 (như 1.5tr)
  return null
}
export function parseAmount(raw: string): number | null {
  const s = raw.toLowerCase().replace(/đồng|đ|vnd/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '')
  const parts = [...s.matchAll(/(\d[\d.,]*)([a-z]*)/g)]
  if (!parts.length || parts.map((p) => p[0]).join('') !== s) return null
  let total = 0, unit = 0
  for (const [k, [, t, u]] of parts.entries()) {
    if (u) {
      const n = num(t), m = UNITS[u]
      if (n === null || !m || (unit && m >= unit)) return null // đơn vị phải giảm dần: tỷ → triệu → nghìn
      total += n * m; unit = m
    } else if (k === 0 && parts.length === 1) {
      return num(t)
    } else if (unit && k === parts.length - 1 && /^\d+$/.test(t)) {
      total += Number(`0.${t}`) * unit // "1tr5": số lẻ sau đơn vị là phần thập phân của đơn vị đó
    } else return null
  }
  return total
}
export const fmtNum = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 4 })

// Tự chèn dấu chấm hàng nghìn khi đang gõ. caret = số ký tự trước con trỏ; trả về chuỗi mới và vị trí con trỏ mới.
// Chỉ áp dụng khi chuỗi toàn số (có thể có ",phần lẻ"); có chữ như "2tr" thì để nguyên.
export function groupLive(v: string, caret: number): [string, number] {
  if (!/^[\d.]*(,\d*)?$/.test(v)) return [v, caret]
  const keep = v.slice(0, caret).replace(/\./g, '').length // số ký tự không phải dấu chấm trước con trỏ
  const [int, dec] = v.split(',')
  const g = int.replace(/\./g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const out = dec === undefined ? g : `${g},${dec}`
  let n = 0, pos = 0
  while (pos < out.length && n < keep) { if (out[pos] !== '.') n++; pos++ }
  return [out, pos]
}

// Gộp các ngày bị đánh dấu liền nhau (cách nhau 1 ngày) thành một sự kiện. days phải xếp theo ngày tăng dần.
export type SignalEvent = { days: Day[]; from: string; to: string; level: Level; worst: Day; tags: string[]; depeg: boolean }
export function groupSignals(days: Day[]): SignalEvent[] {
  const groups: Day[][] = []
  for (const d of days) {
    const g = groups[groups.length - 1]
    if (g && Date.parse(d.date) - Date.parse(g[g.length - 1].date) === 864e5) g.push(d)
    else groups.push([d])
  }
  return groups.map((g) => {
    const worst = g.reduce((a, d) => (d.level > a.level || (d.level === a.level && devOf(d.price) > devOf(a.price)) ? d : a))
    const has = (t: string) => g.some((d) => d.reason.includes(t))
    const tags = [has('Lệch peg') && 'Giá lệch', has('Nguồn cung') && 'Nguồn cung', has('Isolation Forest') && 'Isolation Forest'].filter(Boolean) as string[]
    return { days: g, from: g[0].date, to: g[g.length - 1].date, level: worst.level, worst, tags, depeg: g.some((d) => isDepeg(d.price)) }
  })
}
