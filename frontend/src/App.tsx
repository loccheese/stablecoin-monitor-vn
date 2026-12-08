import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import Landing, { Mark } from './landing/index'
import Avatar from './Avatar'
import {
  LEVELS, downloadCsv, fetchVcb, fmtNum, groupLive, parseAmount, fetchCoin, fetchCoins, fetchContracts, fetchEur, fetchOverview, devOf, symOf, groupSignals, signedDev, fmtDate, isDepeg, fmtPct, fmtPrice, fmtSupply, fmtVnd,
  fetchLive, type Coin, type Contract, type CoinDetail, type Day, type Level, type Live, type LiveRow, type Mechanism, type OverviewRow, type Vcb,
} from './api'
import { EVENTS, MECHANISMS, SEEN, aroundDay, type ReplayEvent } from './content'
import { LineChart, ZoomBar } from './LineChart'

const RANGES = [
  { label: '7 ngày', days: 7 },
  { label: '30 ngày', days: 30 },
  { label: '3 tháng', days: 90 },
  { label: '6 tháng', days: 180 },
  { label: '1 năm', days: 365 },
  { label: 'Tất cả', days: 0 },
]
// Chỉ số để vẽ. Khai báo cố định ở đây để biểu đồ không phải vẽ lại khi không cần.
// Tạo sẵn 1 bộ cho mỗi ký hiệu tiền ở ngoài component: hàm format cố định thì biểu đồ không phải vẽ lại vô ích
const makeMetrics = (sym: string) => [
  { key: 'price', label: 'Giá', value: (d: Day) => d.price, format: (v: number) => fmtPrice(v, 4, sym), ref: 1, base: 1, // 4 số lẻ: khoảng 7 ngày chỉ lệch vài phần nghìn
    hint: `Giá theo ngày. Đường đứt = ${sym}1. Ở kiểu cột, cột đỏ là ngày giá dưới ${sym}1.` },
  { key: 'deviation', label: 'Độ lệch', value: (d: Day) => d.deviation_pct, format: (v: number) => fmtPct(v), ref: 0.5, base: 0,
    hint: `Giá lệch khỏi ${sym}1 bao nhiêu phần trăm. Đường đứt = ngưỡng báo động 0,5%.` },
  { key: 'supply', label: 'Nguồn cung', value: (d: Day) => d.supply, format: (v: number) => fmtSupply(v, sym), ref: undefined, base: 0,
    hint: 'Tổng giá trị token đang lưu hành.' },
  { key: 'change', label: 'Cung / ngày', value: (d: Day) => d.supply_change_pct, format: (v: number) => fmtPct(v, true), ref: 0, base: 0,
    hint: 'Trên 0: phát hành thêm. Dưới 0 (cột đỏ): người dùng rút tiền ra.' },
] as const
const METRICS_BY: Record<string, ReturnType<typeof makeMetrics>> = { '$': makeMetrics('$'), '€': makeMetrics('€') }
const METRICS = METRICS_BY['$']
type MetricKey = (typeof METRICS)[number]['key']
const KINDS = [
  { label: 'Đường', v: 'line' },
  { label: 'Vùng', v: 'area' },
  { label: 'Cột', v: 'bar' },
] as const
type ChartKind = (typeof KINDS)[number]['v']
const FILTERS = [
  { label: 'Tất cả', value: 0 },
  { label: 'Báo động', value: 2 },
  { label: 'Theo dõi', value: 1 },
]
const LEVEL_HINT: Record<Level, string> = {
  0: 'Không model nào báo',
  1: '1 trong 2 model báo',
  2: 'Cả 2 model cùng báo',
}

type Theme = 'dark' | 'light'
const loadTheme = (): Theme => {
  try { return localStorage.getItem('theme') === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}

// Chuyển cảnh bằng View Transitions (chỉ opacity/transform). `kind` chọn phần nào được chuyển cảnh
// (xem styles.css), để phần không đổi đứng yên. Trình duyệt không hỗ trợ / tắt chuyển động thì đổi ngay.
type Kind = 'coin' | 'range' | 'filter'
function scene(update: () => void, kind: Kind) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update()
  const root = document.documentElement
  root.dataset.vt = kind
  const t = document.startViewTransition(() => flushSync(update))
  t.ready.catch(() => { /* chuyển trang dồn dập: hiệu ứng cũ bị bỏ qua, dữ liệu vẫn cập nhật đúng */ })
  t.finished.finally(() => {
    if (root.dataset.vt === kind) delete root.dataset.vt
  })
}

function LevelIcon({ level }: { level: Level }) {
  const d = {
    0: 'M5 10.5l3 3 7-7',
    1: 'M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5zM10 12a2 2 0 100-4 2 2 0 000 4z',
    2: 'M10 3l8 14H2L10 3zM10 8.5v3.5M10 14.6v.1',
  }[level]
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}


function ThemeIcon({ theme }: { theme: Theme }) {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
      {theme === 'dark'
        ? <path d="M16 12.5A6.5 6.5 0 117.5 4a5 5 0 008.5 8.5z" />
        : <><circle cx="10" cy="10" r="3.5" /><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4" /></>}
    </svg>
  )
}

function Pills<T>({ items, value, onChange, label }: {
  items: { label: string; v: T }[]; value: T; onChange: (v: T) => void; label: string
}) {
  return (
    <div className="sm-pills" role="group" aria-label={label}>
      {items.map((it) => (
        <button key={it.label} aria-pressed={value === it.v} onClick={() => onChange(it.v)}>{it.label}</button>
      ))}
    </div>
  )
}

// Khung xương có hình dạng giống trang thật, để lúc dữ liệu về không bị giật bố cục
function Skeleton({ label, table = false }: { label: string; table?: boolean }) {
  return (
    <div className="sm-skel" role="status">
      {!table && <><i style={{ width: 150, height: 36 }} /><i style={{ width: '55%', height: 28 }} /></>}
      <div className="sm-skel-row">{[0, 1, 2, 3].map((k) => <i key={k} style={{ height: table ? 20 : 52 }} />)}</div>
      {[0, 1, 2, 3].map((k) => <i key={k} style={{ height: table ? 48 : 64 }} />)}
      <p className="sm-fine">{label}</p>
    </div>
  )
}

function ErrorBox({ title, msg, onRetry, hint }: { title: string; msg: string; onRetry?: () => void; hint?: string }) {
  return (
    <div className="sm-error" role="alert">
      <p><b>{title}</b> {msg}</p>
      {hint && <p className="sm-fine">{hint}</p>}
      {onRetry && <button className="sm-pill-btn" onClick={onRetry}>Thử lại</button>}
    </div>
  )
}

// Giá ngay lúc này: hỏi backend mỗi phút, chỉ khi tab đang mở (backend giữ kết quả CoinGecko 60 giây)
function useLive(): Live {
  const [live, setLive] = useState<Live>({})
  useEffect(() => {
    let stop = false
    const load = () => {
      if (document.visibilityState === 'visible') fetchLive().then((l) => !stop && setLive(l)).catch(() => { /* nguồn phụ: lỗi thì giữ nguyên */ })
    }
    load()
    const t = setInterval(load, 60_000)
    document.addEventListener('visibilitychange', load)
    return () => { stop = true; clearInterval(t); document.removeEventListener('visibilitychange', load) }
  }, [])
  return live
}

const LIVE_OFF = 0.5 // cùng ngưỡng lệch giá với model
const clock = (t: number | null) => (t ? new Date(t * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '')

// Giá là thông tin chính; trạng thái là nhãn phụ. Có giá CoinGecko thì dùng giá hiện tại, không thì giá chốt ngày.
function Status({ day, live, compact = false, sym = '$' }: { day: Day; live?: LiveRow; compact?: boolean; sym?: string }) {
  const price = live?.price ?? day.price
  const dev = devOf(price)
  const off = !!live && dev > LIVE_OFF
  return (
    <section className="sm-status" data-level={day.level} aria-live="polite">
      <div className="sm-status-top">
        <p className="sm-price sm-num">{fmtPrice(price, 4, sym)}</p>
        <span className="sm-badge" title={LEVEL_HINT[day.level]}><LevelIcon level={day.level} />{LEVELS[day.level].label}</span>
      </div>
      <p className="sm-now" data-off={off || undefined} data-live={live ? '' : undefined}>
        <i aria-hidden="true" />
        <span>Lệch <b className="sm-num">{fmtPct(signedDev(price), true)}</b> so với {sym}1</span>
        <span className="sm-fine sm-src">{live ? `Giá hiện tại · CoinGecko ${clock(live.updated_at)}` : `Giá chốt ngày ${fmtDate(day.date)} · DefiLlama`}</span>
      </p>
      {day.level > 0 && <p className="sm-reason">{day.reason}</p>}
      {compact && !live && Date.now() - Date.parse(day.date) > 7 * 864e5 && (
        <p className="sm-now-warn sm-stale">DefiLlama ngừng cập nhật đồng này từ {fmtDate(day.date)}, có thể nó đã ngừng hoạt động. Mọi con số trên trang là của ngày đó.</p>
      )}
      {off && day.level === 0 && <p className="sm-now-warn">Giá hiện tại lệch quá 0,5%. Trạng thái tính theo dữ liệu ngày nên chưa kịp đổi.</p>}
      {!compact && <dl className="sm-metrics">
        {live && <div><dt>Giá chốt ngày {fmtDate(day.date)}</dt><dd>{fmtPrice(day.price)}</dd></div>}
        <div><dt>Nguồn cung</dt><dd>{fmtSupply(day.supply)}</dd></div>
        <div><dt>Nguồn cung thay đổi (1 ngày)</dt><dd><Change v={day.supply_change_pct} /></dd></div>
      </dl>}
    </section>
  )
}

// Tính năng 1: quy rủi ro ra tiền VND trong túi người dùng
function MyMoney({ symbol, today, history, peg = 'USD' }: { symbol: string; today: Day; history: Day[]; peg?: 'USD' | 'EUR' }) {
  const [amount, setAmount] = useState('1.000')
  const manualDot = useRef<Record<string, boolean>>({})
  // null: chưa lấy · 'loading' · chuỗi khác: lời báo lỗi · object: tỷ giá VCB. Sửa tay thì dòng nguồn tự ẩn (r khác giá VCB)
  const [vcb, setVcb] = useState<Vcb | string | null>(null)
  const getVcb = () => {
    setVcb('loading')
    fetchVcb()
      .then((v) => { setVcb(v); setRate(fmtNum(peg === 'EUR' ? v.eur_transfer ?? NaN : v.transfer)) })
      .catch((e: Error) => setVcb(e.message))
  }
  const [rate, setRate] = useState('26.000') // tỷ giá tham khảo, người dùng tự sửa
  const worst = useMemo(() => history.reduce((a, d) => (d.price < a.price ? d : a)), [history])
  const a = parseAmount(amount) ?? NaN
  const r = parseAmount(rate) ?? NaN
  const amountErr = !(a >= 0) ? 'Nhập số, ví dụ 1.000, 2tr hoặc 1 tỷ 200 triệu' : null
  const rateErr = !(r > 0) ? 'Nhập tỷ giá, ví dụ 26.000 hoặc 26k' : null
  const loss = Math.max(today.price - worst.price, 0) * a * r
  // Có chữ (tr, tỷ, k…) thì hiện số đã quy đổi; rời ô thì viết lại thành 1.000.000
  const field = (label: string, raw: string, set: (v: string) => void, v: number, err: string | null, unit: string) => (
    <label className="sm-field">
      <span>{label}</span>
      <div className="sm-input"><input type="text" autoComplete="off" spellCheck={false} value={raw}
        onChange={(e) => {
          const el = e.target, ev = e.nativeEvent as InputEvent
          let v = el.value, c = el.selectionStart ?? v.length
          if (ev.data === '.') manualDot.current[label] = true // người dùng tự gõ chấm (vd "1.5tr") thì không tự chèn nữa
          if (!v.includes('.')) manualDot.current[label] = false
          // Xóa lùi/tới trúng dấu chấm: xóa luôn chữ số cạnh nó, như ô số của ngân hàng
          if (v.replace(/\./g, '') === raw.replace(/\./g, '') && v.length < raw.length) {
            if (ev.inputType === 'deleteContentBackward' && c > 0) { v = v.slice(0, c - 1) + v.slice(c); c-- }
            else if (ev.inputType === 'deleteContentForward') v = v.slice(0, c) + v.slice(c + 1)
          }
          if (manualDot.current[label]) return set(v)
          const [out, pos] = groupLive(v, c)
          set(out)
          requestAnimationFrame(() => el.setSelectionRange(pos, pos))
        }} onBlur={() => { manualDot.current[label] = false; if (!err) set(fmtNum(v)) }} aria-invalid={!!err} /><em>{unit}</em></div>
      {err ? <small className="sm-err">{err}</small>
        : /[^\d.,\s]/.test(raw) && <small className="sm-num">= {fmtNum(v)} {unit}</small>}
    </label>
  )

  return (
    <section className="sm-side-card sm-o-money">
      <h2 className="sm-h">Tiền của tôi</h2>
      <div className="sm-money">
        {field('Tôi đang giữ', amount, setAmount, a, amountErr, symbol)}
        <div className="sm-field-wrap">
          {field(`Tỷ giá ${peg}/VND`, rate, setRate, r, rateErr, 'đ')}
          <div className="sm-vcb">
            <button type="button" className="sm-link-btn" onClick={getVcb} disabled={vcb === 'loading'}>
              {vcb === 'loading' ? 'Đang lấy…' : 'Lấy tỷ giá Vietcombank'}
            </button>
            {typeof vcb === 'object' && vcb && r === (peg === 'EUR' ? vcb.eur_transfer : vcb.transfer) && (
              <small>Giá VCB mua chuyển khoản lúc {vcb.updated} · VCB bán ra {fmtNum((peg === 'EUR' ? vcb.eur_sell : vcb.sell) ?? NaN)} đ</small>
            )}
            {typeof vcb === 'string' && vcb !== 'loading' && <small className="sm-err" role="status">{vcb}</small>}
            {!(typeof vcb === 'object' && vcb && r === (peg === 'EUR' ? vcb.eur_transfer : vcb.transfer)) && typeof vcb !== 'string' && <small>Đang dùng tỷ giá nhập tay</small>}
          </div>
        </div>
      </div>
      {!amountErr && !rateErr && (
        <dl className="sm-metrics sm-money-out">
          <div><dt>Giá trị hôm nay</dt><dd>{fmtVnd(a * today.price * r)}</dd></div>
          <div>
            <dt>Có thể mất nếu rớt như ngày tệ nhất ({fmtDate(worst.date)}, {fmtPrice(worst.price, 4, symOf(peg))})</dt>
            <dd data-level={loss > 0 ? 2 : 0}>{loss > 0 ? `−${fmtVnd(loss)}` : 'Không mất thêm'}</dd>
          </div>
        </dl>
      )}
      {history.length < 365 && (
        <p className="sm-young">
          Stablecoin này mới có dữ liệu từ {fmtDate(history[0].date)} ({history.length} ngày), nên mức "ngày tệ nhất" chỉ tính
          trong khoảng ngắn này và có thể chưa phản ánh hết rủi ro.
        </p>
      )}
      <p className="sm-fine sm-note">
        Dữ liệu theo ngày, nên mức rớt thật trong ngày có thể sâu hơn. Thông tin tham khảo, không phải lời khuyên mua bán.
      </p>
    </section>
  )
}

// Tính năng 2: đồng này được giữ giá bằng gì
function Backing({ mechanism }: { mechanism: Mechanism }) {
  const m = mechanism ? MECHANISMS[mechanism] : null
  if (!m) return null
  return (
    <section className="sm-side-card sm-o-backing">
      <h2 className="sm-h">Cơ chế bảo chứng</h2>
      <dl className="sm-kv sm-kv-text">
        <div><dt>Cơ chế</dt><dd><span className="sm-chip">{m.label}</span> <span className="sm-fine">{m.vn}</span></dd></div>
        <div><dt>Dự trữ</dt><dd>{m.reserve}</dd></div>
        <div><dt>Rủi ro chính</dt><dd>{m.risk}</dd></div>
        <div><dt>Phân loại</dt><dd>DefiLlama</dd></div>
      </dl>
      <p className="sm-fine">Mô tả chung cho nhóm. Dự trữ cụ thể của từng đồng xem báo cáo của bên phát hành.</p>
    </section>
  )
}

// Địa chỉ hợp đồng: cách duy nhất phân biệt token thật với token giả cùng tên, cùng logo
function Contracts({ coinId, symbol }: { coinId: number; symbol: string }) {
  const [rows, setRows] = useState<Contract[]>([])
  const [all, setAll] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    setRows([]); setAll(false)
    fetchContracts(coinId).then((r) => live && setRows(r)).catch(() => { /* nguồn phụ: lỗi thì ẩn thẻ */ })
    return () => { live = false }
  }, [coinId])
  if (!rows.length) return null
  const copy = (r: Contract) => navigator.clipboard?.writeText(r.address).then(() => setCopied(r.address), () => {})
  return (
    <section className="sm-side-card sm-o-contracts">
      <h2 className="sm-h">Địa chỉ hợp đồng</h2>
      <ul className="sm-ca">
        {(all ? rows : rows.slice(0, 4)).map((r) => (
          <li key={r.chain + r.address}>
            <span className="sm-ca-chain">{r.chain.split(' (')[0]}{r.chain.includes(' (') && <small>{r.chain.split(' (')[1].slice(0, -1)}</small>}</span>
            <code className="sm-ca-addr" title={r.address}>{r.address.length > 16 ? `${r.address.slice(0, 6)}…${r.address.slice(-4)}` : r.address}</code>
            <button type="button" className="sm-link-btn" onClick={() => copy(r)} aria-label={`Chép địa chỉ ${symbol} trên ${r.chain}`}>
              {copied === r.address ? 'Đã chép' : 'Chép'}
            </button>
            {r.url && <a className="sm-ca-link" href={r.url} target="_blank" rel="noopener noreferrer" aria-label={`Xem ${symbol} trên ${r.chain} tại GeckoTerminal`}>↗</a>}
          </li>
        ))}
      </ul>
      {rows.length > 4 && <button type="button" className="sm-link-btn" onClick={() => setAll((a) => !a)}>{all ? 'Thu gọn' : `Xem thêm ${rows.length - 4} chuỗi`}</button>}
      <p className="sm-fine">Token cùng tên {symbol} nhưng khác địa chỉ là token giả. Chuỗi không có ở đây có thể là bản do bên thứ ba phát hành, không phải bên phát hành gốc. Nguồn: CoinGecko.</p>
    </section>
  )
}

// Chỉ số ở cột phải: số liệu chốt ngày, khối lượng, đáy/đỉnh lịch sử, link sang CoinGecko để xem website/contract
function CoinStats({ coin, day, history, live, sym }: { coin: Coin; day: Day; history: Day[]; live?: LiveRow; sym: string }) {
  const lo = useMemo(() => history.reduce((a, d) => (d.price < a.price ? d : a)), [history])
  const hi = useMemo(() => history.reduce((a, d) => (d.price > a.price ? d : a)), [history])
  return (
    <section className="sm-side-card sm-o-stats">
      <h2 className="sm-h">Chỉ số</h2>
      <dl className="sm-kv sm-kv-num">
        <div><dt>Giá chốt ngày {fmtDate(day.date)}</dt><dd>{fmtPrice(day.price, 4, sym)}</dd></div>
        <div><dt>Nguồn cung</dt><dd>{fmtSupply(day.supply, sym)}</dd></div>
        <div><dt>Nguồn cung 1 ngày</dt><dd><Change v={day.supply_change_pct} /></dd></div>
        <div><dt>Khối lượng 24h</dt><dd>{live?.volume != null ? fmtSupply(live.volume, sym) : 'N/A'}</dd></div>
        <div><dt>Thấp nhất lịch sử</dt><dd>{fmtPrice(lo.price, 4, sym)} <small>{fmtDate(lo.date)}</small></dd></div>
        <div><dt>Cao nhất lịch sử</dt><dd>{fmtPrice(hi.price, 4, sym)} <small>{fmtDate(hi.date)}</small></dd></div>
        <div><dt>Dữ liệu từ</dt><dd>{fmtDate(history[0].date)} <small>{history.length} ngày</small></dd></div>
      </dl>
      {coin.gecko_id && (
        <a className="sm-ext" href={`https://www.coingecko.com/en/coins/${coin.gecko_id}`} target="_blank" rel="noopener noreferrer">
          Website, whitepaper trên CoinGecko <span aria-hidden="true">↗</span>
        </a>
      )}
    </section>
  )
}

// Tính năng 3: tua lại một vụ sụp đổ từng ngày
function Replay({ event, onExit, onSymbol }: { event: ReplayEvent; onExit: () => void; onSymbol?: (s: string) => void }) {
  const [sym, setSym] = useState('$') // đồng neo EUR thì hiện €
  const [days, setDays] = useState<Day[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [ms, setMs] = useState(700) // thời gian mỗi ngày khi phát
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    setDays(null); setErr(null); setI(0); setPlaying(false)
    fetchCoin(event.coin)
      .then((d) => { if (!live) return; onSymbol?.(d.coin.symbol); setSym(symOf(d.coin.peg)); setDays(d.history.filter((x) => x.date >= event.from && x.date <= event.to)) })
      .catch((e: Error) => live && setErr(e.message))
    return () => { live = false }
  }, [event, attempt])

  // Mỗi bước là 1 lần đổi state (ms/ngày), không phải mỗi khung hình
  useEffect(() => {
    if (!playing || !days) return
    if (i >= days.length - 1) { setPlaying(false); return }
    const t = setTimeout(() => setI(i + 1), ms)
    return () => clearTimeout(t)
  }, [playing, i, days, ms])

  const day = days?.[i]
  const beats = days ? Object.entries(event.beats).filter(([d]) => day && d <= day.date) : []
  const go = (n: number) => { setPlaying(false); setI(Math.min(Math.max(n, 0), (days?.length ?? 1) - 1)) }

  return (
    <div className="sm-view">
      <div className="sm-sec-head">
        <h2 className="sm-h">{event.title}</h2>
        <button className="sm-pill-btn" onClick={onExit}>Thoát dòng thời gian</button>
      </div>

      {err && <ErrorBox title="Không tải được dữ liệu vụ này." msg={err} onRetry={() => setAttempt((a) => a + 1)} />}
      {!days && !err && <Skeleton label="Đang tải dữ liệu vụ việc…" />}
      {days && days.length === 0 && <ErrorBox title="Không có dữ liệu" msg="DefiLlama không có dữ liệu cho khoảng thời gian này." />}

      {day && days && (
        <>
          <div className="sm-player">
            <button className="sm-round" aria-label="Về ngày đầu" onClick={() => go(0)}><PlayerIcon d="M5 4v12M16 4l-8 6 8 6z" /></button>
            <button className="sm-round" aria-label="Lùi 1 ngày" onClick={() => go(i - 1)}><PlayerIcon d="M13 4l-7 6 7 6" /></button>
            <button className="sm-round sm-round-main" aria-label={playing ? 'Tạm dừng' : 'Phát'}
              onClick={() => (i >= days.length - 1 ? (setI(0), setPlaying(true)) : setPlaying(!playing))}>
              <PlayerIcon d={playing ? 'M7 4v12M13 4v12' : 'M6 4l10 6-10 6z'} />
            </button>
            <button className="sm-round" aria-label="Tới 1 ngày" onClick={() => go(i + 1)}><PlayerIcon d="M7 4l7 6-7 6" /></button>
            <input type="range" className="sm-scrub" min={0} max={days.length - 1} value={i}
              onChange={(e) => go(Number(e.target.value))} aria-label="Chọn ngày" aria-valuetext={fmtDate(day.date)} />
            <b className="sm-num">{fmtDate(day.date)}</b>
            <Pills label="Tốc độ phát" value={ms} onChange={setMs}
              items={[{ label: '0,5×', v: 1400 }, { label: '1×', v: 700 }, { label: '2×', v: 350 }]} />
          </div>

          <Status day={day} sym={sym} />

          <section className="sm-sec">
            <p className="sm-k">Giá · đường đứt = {sym}1</p>
            <LineChart data={days} upto={i} value={(d) => d.price} format={(v) => fmtPrice(v, 3, sym)} refLine={1} label="Giá trong vụ việc" />
            <p className="sm-k">Nguồn cung</p>
            <LineChart data={days} upto={i} value={(d) => d.supply} format={(v) => fmtSupply(v, sym)} label="Nguồn cung trong vụ việc" height={140} />
          </section>

          <section className="sm-sec">
            <h2 className="sm-h">Diễn biến</h2>
            <ol className="sm-beats">
              {Object.keys(event.beats).length === 0
                ? <li className="sm-muted">Chưa ghi nhận lời kể cho khoảng thời gian này. Hãy theo dõi đèn trạng thái và lý do ở trên, chúng được tính từ dữ liệu từng ngày.</li>
                : beats.length === 0 && <li className="sm-muted">Chưa có gì bất thường. Bấm phát để xem tiếp.</li>}
              {beats.map(([d, text], k) => (
                <li key={d} aria-current={k === beats.length - 1 || undefined}>
                  <span className="sm-num">{fmtDate(d)}</span><p>{text}</p>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  )
}

function PlayerIcon({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}


// ---- Trang tổng quan ----

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null
  const lo = Math.min(...values, 0.995), hi = Math.max(...values, 1.005) // giữ $1 trong khung để so được giữa các đồng
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 96},${(1 - (v - lo) / (hi - lo)) * 26 + 1}`).join(' ')
  const y1 = (1 - (1 - lo) / (hi - lo)) * 26 + 1
  return (
    <svg width="96" height="28" viewBox="0 0 96 28" aria-hidden="true" className="sm-spark">
      <line x1="0" x2="96" y1={y1} y2={y1} className="sm-ref" />
      <polyline points={pts} className="sm-line" />
    </svg>
  )
}

// Bảng kiểu Binance Markets: bấm tiêu đề cột để sắp xếp, tab theo cơ chế, 3 thẻ nổi bật ở đầu
type Col = 'symbol' | 'price' | 'dev' | 'change' | 'supply' | 'volume' | 'level'
const TABS = [
  { label: 'Tất cả', v: '' },
  { label: 'Fiat-backed', v: 'fiat-backed' },
  { label: 'Crypto-backed', v: 'crypto-backed' },
  { label: 'Algorithmic', v: 'algorithmic' },
] as const

// Logo từ CoinGecko; chưa có hoặc tải lỗi thì dùng phần đặc trưng sau "USD" (USDT → T, USDGO → GO)
// Số % có màu kiểu sàn: tăng xanh, giảm đỏ
// nguyên nhân ngắn cho cột Mức: Giá / Cung / IF
const causeOf = (reason: string) => [reason.includes('Lệch peg') && 'Giá', reason.includes('Nguồn cung') && 'Cung', reason.includes('Isolation Forest') && 'IF'].filter(Boolean).join(' + ')

function Change({ v }: { v: number | null | undefined }) {
  return <span className="sm-chg" data-dir={v == null || v === 0 ? undefined : v > 0 ? 'up' : 'down'}>{fmtPct(v, true)}</span>
}

// Hàng chỉ số tóm tắt cho nhóm đồng neo EUR: tổng nguồn cung, tổng khối lượng, đồng lệch peg xa nhất
function EurKpis({ rows, live }: { rows: OverviewRow[]; live: Live }) {
  const supply = rows.reduce((a, r) => a + (r.supply || 0), 0)
  const vols = rows.map((r) => live[r.id]?.volume).filter((v): v is number => v != null)
  const devs = rows.map((r) => {
    const p = live[r.id]?.price ?? (r.date ? r.price : null)
    return p != null ? { sym: r.symbol, d: signedDev(p) } : null
  }).filter((x): x is { sym: string; d: number } => x !== null)
  const far = devs.reduce<{ sym: string; d: number } | null>((a, x) => (!a || Math.abs(x.d) > Math.abs(a.d) ? x : a), null)
  return (
    <dl className="sm-kpis">
      <div><dt>Tổng nguồn cung</dt><dd>{fmtSupply(supply, '€')}</dd></div>
      <div><dt>Khối lượng 24h</dt><dd>{vols.length ? fmtSupply(vols.reduce((a, v) => a + v, 0), '€') : 'N/A'}</dd></div>
      <div><dt>Lệch peg xa nhất</dt><dd>{far ? <>{fmtPct(far.d, true)} <small>{far.sym}</small></> : 'N/A'}</dd></div>
    </dl>
  )
}

// simple: bảng gọn cho trang phụ (đồng neo EUR), không có thẻ nổi bật và tab cơ chế
function Overview({ rows, live, simple = false }: { rows: OverviewRow[]; live: Live; simple?: boolean }) {
  const [sort, setSort] = useState<{ col: Col; desc: boolean }>({ col: 'supply', desc: true })
  const [tab, setTab] = useState<string>('')
  const data = useMemo(() => rows.map((r) => {
    const now = live[r.id]
    // Đồng neo EUR lỗi tải: r.price là giá USD của DefiLlama (~$1,085), không được hiện như giá €
    const price = now?.price ?? (r.peg === 'EUR' && !r.date ? null : r.price) ?? null
    return { ...r, now, price, dev: price != null ? devOf(price) : null, sdev: price != null ? signedDev(price) : null, volume: now?.volume ?? null }
  }), [rows, live])
  const val = (r: (typeof data)[number], c: Col): number | string | null =>
    c === 'symbol' ? r.symbol : c === 'price' ? r.price : c === 'dev' ? r.dev : c === 'change' ? r.supply_change_pct ?? null : c === 'supply' ? r.supply : c === 'volume' ? r.volume : r.level
  const shown = useMemo(() => data.filter((r) => !tab || r.mechanism === tab).sort((a, b) => {
    const x = val(a, sort.col), y = val(b, sort.col)
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1 // thiếu dữ liệu luôn xuống cuối
    const d = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
    return sort.desc ? -d : d
  }), [data, tab, sort]) // eslint-disable-line react-hooks/exhaustive-deps
  const top = (key: (r: (typeof data)[number]) => number | null | undefined, dir: 1 | -1) =>
    data.filter((r) => key(r) != null && dir * (key(r) as number) > 0).sort((a, b) => dir * ((key(b) as number) - (key(a) as number))).slice(0, 3)
  const hasLive = Object.keys(live).length > 0
  const cards = [
    { title: 'Lệch peg nhiều nhất', when: hasLive ? 'giá hiện tại' : 'giá chốt ngày', rows: top((r) => r.dev, 1), v: (r: (typeof data)[number]) => <span className="sm-dev" data-off={r.dev != null && r.dev > LIVE_OFF || undefined}>{fmtPct(r.sdev, true)}</span> },
    { title: 'Nguồn cung tăng mạnh', when: '1 ngày', rows: top((r) => r.supply_change_pct, 1), v: (r: (typeof data)[number]) => <Change v={r.supply_change_pct} /> },
    { title: 'Nguồn cung giảm mạnh', when: '1 ngày', rows: top((r) => r.supply_change_pct, -1), v: (r: (typeof data)[number]) => <Change v={r.supply_change_pct} /> },
  ]
  const count = (lv: Level) => rows.filter((r) => r.level === lv).length
  const head = (col: Col, label: string, cls = '') => (
    <th className={cls} aria-sort={sort.col === col ? (sort.desc ? 'descending' : 'ascending') : undefined}>
      <button className="sm-th" onClick={() => scene(() => setSort({ col, desc: sort.col === col ? !sort.desc : col !== 'symbol' }), 'filter')}>
        {label}<span aria-hidden="true">{sort.col === col ? (sort.desc ? '▼' : '▲') : '↕'}</span>
      </button>
    </th>
  )

  return (
    <div className="sm-view">
      {!simple && <section className="sm-hl" aria-label="Nổi bật">
        {cards.map((c) => (
          <div className="sm-hl-card" key={c.title}>
            <h2>{c.title} <span>· {c.when}</span></h2>
            {c.rows.length === 0 && <p className="sm-fine">Chưa có dữ liệu</p>}
            {c.rows.map((r) => (
              <a key={r.id} href={`#/coin/${r.id}`} className="sm-hl-row">
                <span className="sm-name"><Avatar symbol={r.symbol} image={r.now?.image} /><b>{r.symbol}</b></span>
                <span className="sm-num">{r.price != null ? fmtPrice(r.price, 4, symOf(r.peg)) : '—'}</span>
                {c.v(r)}
              </a>
            ))}
          </div>
        ))}
      </section>}

      <section className="sm-sec">
        {!simple && <div className="sm-tabs" role="group" aria-label="Lọc theo cơ chế">
          {TABS.map((t) => (
            <button key={t.v} aria-pressed={tab === t.v} onClick={() => scene(() => setTab(t.v), 'filter')}>{t.label}</button>
          ))}
        </div>}
        <p className="sm-counts sm-fine">
          <span data-level="0" className="sm-tip-word" title="Không mô hình nào ghi nhận bất thường trên dữ liệu ngày gần nhất">{count(0)} Ổn định</span>
          <span data-level="1" className="sm-tip-word" title="1/2 mô hình phát hiện biến động bất thường">{count(1)} Theo dõi</span>
          <span data-level="2" className="sm-tip-word" title="Cả 2 mô hình đều ghi nhận bất thường">{count(2)} Báo động</span>
          <span className="sm-legend-note">{hasLive ? 'Giá cập nhật mỗi phút' : 'Chưa có giá trực tiếp, đang dùng giá chốt ngày'}</span>
        </p>
        <div className="sm-table-wrap">
        <table className="sm-table" id="ledger">
          <thead>
            <tr>
              {head('symbol', 'Tên')}{head('price', 'Giá hiện tại', 'sm-r')}{head('dev', 'Độ lệch peg', 'sm-r')}
              {head('change', 'Cung 1 ngày', 'sm-r sm-wide')}{head('supply', 'Nguồn cung', 'sm-r sm-wide')}{head('volume', 'KL 24h', 'sm-r sm-wide')}
              <th className="sm-r sm-wide sm-spark-col">30 ngày</th>{head('level', 'Trạng thái', 'sm-r sm-wide')}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={8} className="sm-fine">Không có stablecoin nào trong nhóm này.</td></tr>}
            {shown.map((r) => (
              <tr key={r.id}>
                <td>
                  <a href={`#/coin/${r.id}`} className="sm-row-link sm-name"><Avatar symbol={r.symbol} image={r.now?.image} /><b>{r.symbol}</b>{!!r.level && <i className="sm-flag sm-flag-m" data-level={r.level} role="img" aria-label={LEVELS[r.level].label} />}<span className="sm-fine">{r.name}</span></a>
                </td>
                <td className="sm-r sm-num" title={r.now ? `Giá hiện tại, ${clock(r.now.updated_at)} theo CoinGecko` : 'Giá chốt ngày'}>
                  {r.price != null ? fmtPrice(r.price, 4, symOf(r.peg)) : '—'}
                </td>
                <td className="sm-r"><span className="sm-dev" data-off={r.dev != null && r.dev > LIVE_OFF || undefined} data-na={r.dev == null || undefined}>{fmtPct(r.sdev, true)}</span></td>
                <td className="sm-r sm-wide"><Change v={r.supply_change_pct} /></td>
                <td className="sm-r sm-num sm-wide">{fmtSupply(r.supply, symOf(r.peg))}</td>
                <td className="sm-r sm-num sm-wide">{r.volume != null ? fmtSupply(r.volume, symOf(r.peg)) : '—'}</td>
                <td className="sm-r sm-wide sm-spark-col">{r.spark && <Sparkline values={r.spark} />}</td>
                <td className="sm-r sm-wide">
                  {r.level === null
                    ? <span className="sm-fine" title={r.error}>Không tải được</span>
                    : <span className="sm-led-lv" data-level={r.level}><LevelIcon level={r.level} />{LEVELS[r.level].label}</span>}
                  {r.now && devOf(r.now.price) > LIVE_OFF && r.level === 0 && <small className="sm-now-flag sm-block">Giá đang lệch</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </section>
    </div>
  )
}

// ---- Trang danh sách các vụ để tua lại ----

function ReplayIndex() {
  const sorted = [...EVENTS].sort((a, b) => Object.keys(a.beats)[0].localeCompare(Object.keys(b.beats)[0]))
  return (
    <div className="sm-view">
      <section className="sm-sec sm-tl">
        <ul className="sm-cards">
          {sorted.map((ev) => (
            <li key={ev.key}>
              <a href={`#/replay/${ev.key}`} className="sm-ev">
                <span className="sm-ev-top"><b>{ev.symbol}</b><span className="sm-fine sm-num">{fmtDate(Object.keys(ev.beats)[0]).slice(3)}</span></span>
                <span className="sm-ev-title">{ev.title.replace(/, \d+\/\d{4}$/, '')}</span>
                <span className="sm-ev-foot">
                  {ev.low && <span className="sm-fine">Thấp nhất <b className="sm-num">${ev.low}</b> <span className="sm-num">· {fmtPct((Number(ev.low.replace(',', '.')) - 1) * 100, true)}</span></span>}
                  {ev.seen && <span className="sm-seen" data-seen={ev.seen}>{SEEN[ev.seen].label}</span>}
                </span>
              </a>
            </li>
          ))}
          <li className="sm-ev sm-ev-sum" aria-label="Tỷ lệ bắt tín hiệu">
            <span className="sm-ev-top"><b>Tỷ lệ bắt tín hiệu</b><span className="sm-fine sm-num">{EVENTS.length} sự kiện</span></span>
            {(Object.keys(SEEN) as (keyof typeof SEEN)[]).map((k) => {
              const n = EVENTS.filter((e) => e.seen === k).length
              return (
                <span key={k} className="sm-sum-row">
                  <span className="sm-seen" data-seen={k}>{SEEN[k].label}</span>
                  <span className="sm-sum-bar" aria-hidden="true"><i data-seen={k} style={{ transform: `scaleX(${n / EVENTS.length})` }} /></span>
                  <b className="sm-num">{n}/{EVENTS.length}</b>
                </span>
              )
            })}
          </li>
        </ul>
        <details className="sm-helper">
          <summary>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" />
            </svg>
            <span>Muốn xem dòng thời gian của stablecoin khác?</span> <b>Xem cách sử dụng <span aria-hidden="true">→</span></b>
          </summary>
          <p>Mở trang stablecoin đó → bấm vào một ngày trên biểu đồ → chọn "Dòng thời gian quanh ngày này".</p>
        </details>
      </section>
    </div>
  )
}

// ---- Đường dẫn: #/ giới thiệu, #/tong-quan tổng quan, #/coin/2 chi tiết, #/replay/usdc-2023 tua lại ----

type Route = { page: 'landing' } | { page: 'overview' } | { page: 'eur' } | { page: 'coin'; id: number } | { page: 'replays' } | { page: 'replay'; event: ReplayEvent }
function parseRoute(hash: string): Route {
  if (hash === '#/tong-quan') return { page: 'overview' }
  if (hash === '#/replay') return { page: 'replays' }
  if (hash === '#/eur') return { page: 'eur' }
  const coin = hash.match(/^#\/coin\/(\d+)$/)
  if (coin) return { page: 'coin', id: Number(coin[1]) }
  const any = hash.match(/^#\/replay\/coin\/(\d+)\/(\d{4}-\d{2}-\d{2})$/)
  if (any && !Number.isNaN(Date.parse(any[2]))) return { page: 'replay', event: aroundDay(Number(any[1]), any[2]) } // ngày sai (vd 2099-99-99) thì về trang giới thiệu
  const ev = EVENTS.find((e) => hash === `#/replay/${e.key}`)
  return ev ? { page: 'replay', event: ev } : { page: 'landing' }
}

const HISTORY_CSV = ['date', 'price', 'supply', 'deviation_pct', 'supply_change_pct', 'level', 'status', 'reason']

export default function App() {
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const live = useLive()
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash))
  const [coins, setCoins] = useState<Coin[] | null>(null)
  const [overview, setOverview] = useState<OverviewRow[] | null>(null)
  const [eurRows, setEurRows] = useState<OverviewRow[] | null>(null)
  const [detail, setDetail] = useState<CoinDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<(Error & { status?: number }) | null>(null)
  const [range, setRange] = useState(0) // mặc định "Tất cả": thấy ngay đồng này có lịch sử dài hay ngắn
  const [filter, setFilter] = useState(0)
  const [order, setOrder] = useState<'new' | 'old'>('new')
  const [more, setMore] = useState({ key: '', n: 8 })
  const [zoom, setZoom] = useState<{ key: string; from: number; to: number } | null>(null)
  const liveWin = useRef({ from: 0, to: 0 })
  const [attempt, setAttempt] = useState(0)
  const retry = () => { setErr(null); setAttempt((a) => a + 1) }
  const [metricKey, setMetricKey] = useState<MetricKey>('price')
  const [kind, setKind] = useState<ChartKind>('area') // vùng tô màu như biểu đồ giá trên Binance
  const [picked, setPicked] = useState<Day | null>(null)
  const [replaySymbol, setReplaySymbol] = useState('')

  const sel = route.page === 'coin' ? route.id : null
  // Chấm nhỏ ở sidebar, chỉ hiện khi đáng chú ý: mức Theo dõi/Báo động (dữ liệu ngày) hoặc giá hiện tại lệch quá 0,5%
  const flagOf = (id: number): { level: 1 | 2; label: string } | null => {
    const lv = overview?.find((r) => r.id === id)?.level ?? 0
    if (lv) return { level: lv as 1 | 2, label: LEVELS[lv as Level].label }
    const now = live[id]
    return now && devOf(now.price) > LIVE_OFF ? { level: 1, label: 'Giá đang lệch' } : null
  }
  const current = detail && detail.coin.id === sel ? detail : null // không hiện nhầm đồng cũ khi vừa đổi trang
  const sym = symOf(current?.coin.peg)
  const metric = METRICS_BY[sym].find((m) => m.key === metricKey)!

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('theme', theme) } catch { /* trình duyệt chặn lưu trữ: bỏ qua */ }
  }, [theme])

  useEffect(() => {
    const on = () => { scene(() => setRoute(parseRoute(location.hash)), 'coin'); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  // Chuyển trang thì đưa focus về tiêu đề, để người dùng bàn phím / trình đọc màn hình biết đã sang trang mới
  const h1 = useRef<HTMLHeadingElement>(null)
  const prevRoute = useRef(route) // so sánh với trang trước, không dùng cờ "lần đầu": StrictMode chạy effect 2 lần
  useEffect(() => {
    if (prevRoute.current === route) return
    prevRoute.current = route
    h1.current?.focus({ preventScroll: true })
  }, [route])

  useEffect(() => {
    fetchCoins().then(setCoins).catch(() => { /* thanh bên trống; trang chính tự báo lỗi */ })
  }, [])

  // Trang phụ đồng neo EUR: chỉ tải khi mở trang, để không tốn lượt gọi CoinGecko của phần chính
  useEffect(() => {
    if (route.page !== 'eur' || eurRows) return
    let live = true
    setErr(null)
    fetchEur()
      .then((o) => live && scene(() => setEurRows(o), 'coin'))
      .catch((e: Error) => live && setErr(e))
    return () => { live = false }
  }, [route, eurRows, attempt])

  useEffect(() => {
    if (route.page !== 'overview' || overview) return
    let live = true
    setErr(null)
    fetchOverview()
      .then((o) => live && scene(() => setOverview(o), 'coin'))
      .catch((e: Error) => live && setErr(e))
    return () => { live = false }
  }, [route, overview, attempt])

  // Giữ màn cũ trong lúc tải; dữ liệu về thì mới chuyển cảnh, không chớp trắng.
  useEffect(() => {
    if (sel === null) return
    let live = true
    setLoading(true)
    setErr(null)
    fetchCoin(sel)
      .then((d) => live && scene(() => setDetail(d), 'coin'))
      .catch((e: Error) => live && setErr(e))
      .finally(() => live && setLoading(false))
    return () => { live = false }
  }, [sel, attempt])

  const shown = current ? (range ? current.history.slice(-range) : current.history) : []
  const zoomKey = `${sel}-${range}` // đổi đồng hoặc khoảng thời gian thì bỏ zoom
  const z = zoom && zoom.key === zoomKey && zoom.to < shown.length ? zoom : null
  const visible = z ? shown.slice(z.from, z.to + 1) : shown
  // Thanh trượt đổi liên tục khi kéo: cập nhật thẳng. Chỉ thao tác một lần (kéo chọn, Xem toàn bộ) mới có hiệu ứng chuyển cảnh.
  const zoomTo = (from: number, to: number, animate = false) => {
    liveWin.current = { from, to }
    const next = () => setZoom(from === 0 && to === shown.length - 1 ? null : { key: zoomKey, from, to })
    if (animate) scene(next, 'range'); else next()
  }
  const win = { from: z?.from ?? 0, to: z?.to ?? shown.length - 1 }
  liveWin.current = win
  const panBase = useRef(win)
  const panBy = (d: number) => {
    const b = panBase.current, span = b.to - b.from
    const a = Math.min(Math.max(b.from + d, 0), shown.length - 1 - span)
    zoomTo(a, a + span)
  }
  // Lăn chuột: giữ nguyên ngày dưới con trỏ, co giãn hai bên quanh nó (ít nhất 10 ngày). Trả false nếu đã chạm giới hạn.
  const zoomAt = (i: number, f: number) => {
    const cur = liveWin.current // lăn nhanh: nhiều cú lăn trong 1 khung hình, mỗi cú tính từ đoạn mới nhất
    const span = cur.to - cur.from
    let ns = Math.round(span * f)
    if (ns === span) ns += f > 1 ? 1 : -1 // touchpad lăn rất nhẹ: vẫn nhích ít nhất 1 ngày thay vì đứng yên
    ns = Math.min(Math.max(ns, 10), shown.length - 1)
    if (ns === span) return false
    const a = Math.min(Math.max(Math.round(cur.from + i - (i / span) * ns), 0), shown.length - 1 - ns)
    zoomTo(a, a + ns)
    return true
  }
  // Ngày bị đánh dấu liền nhau gộp thành 1 sự kiện, lọc theo mức cao nhất của sự kiện
  const events = groupSignals(shown.filter((d) => d.level > 0))
  const flaggedDays = events.reduce((n, e) => n + e.days.length, 0)
  const evShown = events.filter((e) => !filter || e.level === filter)
  const flagged = order === 'new' ? [...evShown].reverse() : evShown
  const listKey = `${sel}-${range}-${filter}-${order}` // đổi đồng/khoảng/lọc/sắp xếp thì quay lại 20 dòng đầu
  const limit = more.key === listKey ? more.n : 8 // mặc định 8 sự kiện gần nhất cho trang khỏi dài
  const pickDay = (d: Day) => {
    setPicked(d)
    if (z && !visible.includes(d)) setZoom(null) // ngày nằm ngoài đoạn đang phóng to thì mở lại toàn bộ
    document.getElementById('history')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const shownPicked = picked && current && shown.includes(picked) ? picked : null // đổi đồng/khoảng thời gian thì tự ẩn
  const pi = shownPicked && current ? current.history.indexOf(shownPicked) : -1
  const around = pi >= 0 && current ? current.history.slice(Math.max(0, pi - 3), pi + 4) : []
  const symbolOf = (id: number) => coins?.find((c) => c.id === id)?.symbol
  const heading = route.page === 'landing' ? 'Giới thiệu' : route.page === 'overview' ? 'Tổng quan' : route.page === 'eur' ? 'Neo EUR' : route.page === 'replays' ? 'Dòng thời gian biến động' : route.page === 'replay' ? route.event.symbol || symbolOf(route.event.coin) || replaySymbol || '…' : current?.coin.symbol ?? symbolOf(route.id) ?? (err?.status === 404 ? 'Không tìm thấy' : '…')
  useEffect(() => {
    document.title = `${heading === '…' ? 'Đang tải' : heading}${route.page === 'replay' ? ' · Dòng thời gian' : ''} · Stablecoin Monitor`
  }, [heading, route.page])


  const csv = route.page === 'overview' && overview
    ? () => downloadCsv(`stablecoin-tong-quan-${overview.find((r) => r.date)?.date ?? 'hom-nay'}.csv`,
        ['symbol', 'name', 'mechanism', ...HISTORY_CSV],
        overview.map((r) => [r.symbol, r.name, r.mechanism, r.date, r.price, r.supply, r.deviation_pct, r.supply_change_pct,
          r.level, r.level === null ? r.error : LEVELS[r.level].label, r.reason]))
    : current
      ? () => downloadCsv(`${current.coin.symbol}-lich-su.csv`, HISTORY_CSV,
          current.history.map((d) => [d.date, d.price, d.supply, d.deviation_pct, d.supply_change_pct, d.level, LEVELS[d.level].label, d.reason]))
      : null

  const themeButton = (
    <button className="sm-round" aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
      <ThemeIcon theme={theme} />
    </button>
  )
  if (route.page === 'landing') return <Landing themeButton={themeButton} coins={coins ?? []} live={live} />

  return (
    <div className="sm-app">
      {/* nút thay cho <a href="#main">, vì phần # của đường dẫn đang dùng để chuyển trang */}
      <button className="sm-skip" onClick={() => document.getElementById('main')?.focus()}>Bỏ qua tới nội dung</button>
      <aside className="sm-side">
        <a href="#/" className="sm-brand"><Mark /> Stablecoin Monitor</a>
        <nav className="sm-coins" aria-label="Điều hướng">
          <a href="#/tong-quan" className="sm-coin" aria-current={route.page === 'overview' ? 'page' : undefined}><span>Tổng quan</span></a>
        </nav>
        <nav className="sm-coins sm-coin-list" aria-label="Chọn stablecoin">
          {coins?.map((c) => (
            <a key={c.id} href={`#/coin/${c.id}`} className="sm-coin" aria-current={c.id === sel ? 'page' : undefined}>
              <span className="sm-coin-name"><Avatar symbol={c.symbol} image={live[c.id]?.image} />{c.symbol}</span>
              <small>{flagOf(c.id) && <i className="sm-flag" data-level={flagOf(c.id)!.level} role="img" aria-label={flagOf(c.id)!.label} title={flagOf(c.id)!.label} />}{fmtSupply(c.supply)}</small>
            </a>
          ))}
        </nav>
        <nav className="sm-coins" aria-label="Dòng thời gian biến động">
          <a href="#/replay" className="sm-coin" aria-current={route.page === 'replays' || route.page === 'replay' ? 'page' : undefined}>
            <span>Dòng thời gian<span className="sm-long"> biến động</span></span>
          </a>
          <a href="#/eur" className="sm-coin" aria-current={route.page === 'eur' ? 'page' : undefined}>
            <span>Neo EUR</span><small>phụ</small>
          </a>
        </nav>
        <ul className="sm-source" aria-label="Nguồn dữ liệu">
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></svg>
            <span>Lịch sử: <a href="https://defillama.com/stablecoins" target="_blank" rel="noopener noreferrer"><b>DefiLlama</b></a></span>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M3 21v-5h5" /></svg>
            <span>Giá: <a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer"><b>CoinGecko</b></a> · 1 phút</span>
          </li>
        </ul>
      </aside>

      <main className="sm-main" id="main" tabIndex={-1} aria-busy={loading}>
        <header className={route.page === 'replays' ? 'sm-top sm-top-light' : 'sm-top'}>
          <h1 ref={h1} tabIndex={-1}>{route.page === 'coin' && current && <Avatar symbol={current.coin.symbol} image={live[current.coin.id]?.image} />}{heading}</h1>
          {route.page === 'overview' && <span className="sm-fine" title="Vốn hóa = số token lưu hành × giá. Đồng đã sụp hẳn (DefiLlama ngừng định giá) không được tính.">15 stablecoin neo USD lớn nhất theo vốn hóa</span>}
          {route.page === 'coin' && current && <span className="sm-fine">{current.coin.name} · dữ liệu ngày {fmtDate(current.latest.date)}</span>}
          {route.page === 'replay' && <span className="sm-fine">Dòng thời gian</span>}
          {route.page === 'replays' && <span className="sm-fine">{String(EVENTS.length).padStart(2, '0')} sự kiện depeg</span>}
          {route.page === 'eur' && <span className="sm-fine">Theo dõi peg so với €1 · Giá: CoinGecko</span>}
          {loading && <span className="sm-spin" aria-label="Đang tải" />}
          <div className="sm-top-actions">
            {csv && (
              <button className="sm-pill-btn" onClick={csv}
                title={route.page === 'overview' ? '15 hàng: trạng thái hôm nay của mỗi stablecoin' : `Mỗi ngày một hàng, ${current?.history.length ?? ''} ngày`}>
                {route.page === 'overview' ? `Tải CSV · ${overview?.length ?? 15} stablecoin` : `Tải CSV · ${current?.history.length ?? ''} ngày`}
              </button>
            )}
            {themeButton}
          </div>
          {route.page === 'replays' && (
            <>
              <p className="sm-intro">Đánh giá độ trễ tín hiệu của mô hình trên các sự kiện depeg lịch sử.</p>
              <ul className="sm-seen-legend">
                {(Object.keys(SEEN) as (keyof typeof SEEN)[]).map((k) => (
                  <li key={k}><span className="sm-seen" data-seen={k}>{SEEN[k].label}</span><span>{SEEN[k].hint}</span></li>
                ))}
              </ul>
            </>
          )}
        </header>

        {route.page !== 'replay' && route.page !== 'replays' && err && (
          err.status && err.status < 500 // 4xx: dữ liệu không có, bấm thử lại cũng vô ích
            ? <ErrorBox title={err.status === 404 ? 'Đường dẫn không đúng.' : 'Không xem được stablecoin này.'} msg={err.message}
                hint="Chọn stablecoin khác ở thanh bên hoặc về Tổng quan." />
            : <ErrorBox title="Không lấy được dữ liệu." msg={err.message} onRetry={retry}
                hint="Nếu lỗi lặp lại, kiểm tra cửa sổ backend còn chạy không (python -m uvicorn api:app)." />
        )}

        {route.page === 'replays' && <ReplayIndex />}
        {route.page === 'replay' && <Replay event={route.event} onSymbol={setReplaySymbol} onExit={() => { location.hash = route.event.key.startsWith('coin-') ? `#/coin/${route.event.coin}` : '#/replay' }} />}

        {route.page === 'overview' && !overview && !err && (
          <Skeleton table label="Đang chạy model cho 15 stablecoin… lần đầu có thể mất khoảng nửa phút." />
        )}
        {route.page === 'overview' && overview && <Overview rows={overview} live={live} />}

        {route.page === 'eur' && !eurRows && !err && <Skeleton table label="Đang tải giá EUR từ CoinGecko…" />}
        {route.page === 'eur' && eurRows && (
          <div className="sm-view">
            {eurRows.length === 0
              ? <p className="sm-fine">Chưa có dữ liệu đồng neo EUR (chế độ offline không hỗ trợ phần này).</p>
              : <>
                  <EurKpis rows={eurRows} live={live} />
                  <Overview rows={eurRows} live={live} simple />
                  <p className="sm-fine sm-eur-note">Giá thị trường tính bằng EUR từ CoinGecko · lịch sử 365 ngày.</p>
                </>}
          </div>
        )}

        {route.page === 'coin' && !current && !err && <Skeleton label="Đang tải dữ liệu và chạy model…" />}
        {route.page === 'coin' && current && (
          <div className="sm-view sm-coinpage">
            <div className="sm-coin-grid">
              <div className="sm-coin-main">
                <Status day={current.latest} live={live[current.coin.id]} compact sym={sym} />

                <section className="sm-sec sm-history" id="history">
                  <div className="sm-sec-head">
                    <h2 className="sm-h">Biểu đồ</h2>
                    {visible.length > 0 && <span className="sm-fine sm-num">{fmtDate(visible[0].date)} – {fmtDate(visible[visible.length - 1].date)}</span>}
                  </div>
                  <div className="sm-controls">
                    <Pills label="Chỉ số" value={metricKey} onChange={(v) => scene(() => setMetricKey(v), 'range')}
                      items={METRICS.map((m) => ({ label: m.label, v: m.key }))} />
                    <Pills label="Khoảng thời gian" value={range} onChange={(v) => scene(() => setRange(v), 'range')}
                      items={RANGES.map((r) => ({ label: r.label, v: r.days }))} />
                  </div>
                  <LineChart data={visible} value={metric.value} format={metric.format} refLine={metric.ref} base={metric.base}
                    kind={kind} height={280} label={`Biểu đồ ${metric.label.toLowerCase()} theo ngày`}
                    onPick={setPicked} picked={shownPicked?.date}
                    onPanStart={() => { panBase.current = win }} onPan={z ? panBy : undefined}
                    onZoomAt={shown.length > 30 ? zoomAt : undefined} pannable={!!z} />
                  {shown.length > 30 && (
                    <div className="sm-zoom">
                      <ZoomBar data={shown} value={metric.value} from={z?.from ?? 0} to={z?.to ?? shown.length - 1} onChange={(a, b) => zoomTo(a, b)} />
                      {z ? <button className="sm-pill-btn" onClick={() => zoomTo(0, shown.length - 1, true)}>Xem toàn bộ</button>
                        : <span className="sm-fine"><span className="sm-hint-mouse">Lăn chuột trên biểu đồ để phóng to, kéo biểu đồ để dời, hoặc kéo 2 đầu thanh này</span><span className="sm-hint-touch">Kéo 2 đầu thanh này để phóng to, kéo giữa thanh để dời</span></span>}
                    </div>
                  )}
                  <div className="sm-chart-foot">
                    <p className="sm-fine">{metric.hint}</p>
                    <Pills label="Kiểu biểu đồ" value={kind} onChange={(v) => scene(() => setKind(v), 'range')}
                      items={KINDS.map((k) => ({ label: k.label, v: k.v }))} />
                  </div>
                  {shownPicked ? (
                    <div className="sm-pick" aria-live="polite" key={shownPicked.date}>
                      <div className="sm-pick-head">
                        <b className="sm-num">{fmtDate(shownPicked.date)}</b>
                        <span className="sm-led-lv" data-level={shownPicked.level}><LevelIcon level={shownPicked.level} />{LEVELS[shownPicked.level].label}</span>
                        <a className="sm-pill-btn sm-pick-btn sm-pick-replay" href={`#/replay/coin/${current!.coin.id}/${shownPicked.date}`}>Dòng thời gian quanh ngày này</a>
                        <button className="sm-pill-btn sm-pick-btn" onClick={() => setPicked(null)}>Đóng</button>
                      </div>
                      {shownPicked.level > 0 && <ul className="sm-why">{shownPicked.reason.split(' · ').map((r) => <li key={r}>{r}</li>)}</ul>}
                      <table className="sm-cmp">
                        <caption className="sm-fine">So với 3 ngày trước và sau</caption>
                        <thead><tr><th>Ngày</th><th>Giá</th><th>Lệch</th><th>Nguồn cung / ngày</th><th>Mức</th></tr></thead>
                        <tbody>
                          {around.map((d) => (
                            <tr key={d.date} aria-current={d === shownPicked || undefined} title={d.level > 0 ? d.reason : undefined}>
                              <td>{fmtDate(d.date)}</td>
                              <td>{fmtPrice(d.price, 4, sym)}</td>
                              <td>{fmtPct(signedDev(d.price), true)}</td>
                              <td><Change v={d.supply_change_pct} /></td>
                              <td><span className="sm-led-lv" data-level={d.level}>{LEVELS[d.level].label}</span>{isDepeg(d.price) && <span className="sm-depeg">Depeg</span>}{d.level > 0 && <small className="sm-cause">{causeOf(d.reason)}</small>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="sm-fine sm-pick-hint">Bấm vào một ngày trên biểu đồ để xem chi tiết và so với các ngày xung quanh.</p>
                  )}
                </section>

                <section className="sm-sec sm-o-signals">
                  <div className="sm-defs-card">
                    <h2 className="sm-h">Tín hiệu bất thường <small>{events.length} sự kiện · {flaggedDays} ngày</small></h2>
                    <ul className="sm-defs">
                      <li><span className="sm-led-lv" data-level="1">Theo dõi</span> 1/2 mô hình phát hiện bất thường</li>
                      <li><span className="sm-led-lv" data-level="2">Báo động</span> 2/2 mô hình phát hiện bất thường</li>
                      <li><span className="sm-depeg">Depeg</span> Giá thực tế lệch từ 1% so với peg {sym}1</li>
                    </ul>
                  </div>
                  <details className="sm-helper sm-models">
                    <summary><b>2 mô hình là gì?</b></summary>
                    <p>
                      <b>Mô hình quy tắc</b> báo khi giá lệch quá 0,5% hoặc nguồn cung thay đổi gấp hơn 3 lần mức dao động thường thấy
                      trong 30 ngày trước. <b>Isolation Forest</b> báo khi ngày đó khác hẳn phần lớn lịch sử của chính đồng này.
                      Tín hiệu bất thường chưa chắc là mất peg: chỉ sự kiện có nhãn Depeg mới là giá thật sự rời {sym}1.
                    </p>
                  </details>
                  <div className="sm-controls">
                    <Pills label="Lọc theo mức" value={filter} onChange={(v) => scene(() => setFilter(v), 'filter')}
                      items={FILTERS.map((f) => ({ label: `${f.label} ${f.value ? events.filter((e) => e.level === f.value).length : events.length}`, v: f.value }))} />
                    <Pills label="Sắp xếp" value={order} onChange={(v) => scene(() => setOrder(v), 'filter')}
                      items={[{ label: 'Mới nhất', v: 'new' as const }, { label: 'Cũ nhất', v: 'old' as const }]} />
                  </div>
                  <ul className="sm-feed" id="ledger">
                    {flagged.length === 0 && <li className="sm-empty">Không có tín hiệu nào trong khoảng thời gian này.</li>}
                    {flagged.slice(0, limit).map((e) => {
                      const big = e.days.reduce((a, d) => (Math.abs(d.supply_change_pct) > Math.abs(a.supply_change_pct) ? d : a))
                      return (
                        <li key={e.from}>
                          <button className="sm-ev-row" aria-current={!!shownPicked && e.days.includes(shownPicked) || undefined} onClick={() => pickDay(e.worst)}>
                            <span className="sm-ev-when">
                              <b className="sm-num">{e.from === e.to ? fmtDate(e.from) : `${fmtDate(e.from).slice(0, 5)} – ${fmtDate(e.to)}`}</b>
                              <small>{e.days.length} ngày</small>
                            </span>
                            <span className="sm-ev-what">
                              <span className="sm-ev-tags">
                                <span className="sm-led-lv" data-level={e.level}>{LEVELS[e.level].label}</span>
                                {e.depeg && <span className="sm-depeg">Depeg</span>}
                                {e.tags.map((t) => <span key={t} className="sm-tag">{t}</span>)}
                              </span>
                              <span className="sm-ev-fig">
                                Giá xa {sym}1 nhất <b className="sm-num">{fmtPrice(e.worst.price, 4, sym)}</b>
                                <span aria-hidden="true"> · </span>cung mạnh nhất <Change v={big.supply_change_pct} />
                              </span>
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  {flagged.length > 0 && (
                    <div className="sm-more">
                      <span className="sm-fine">Đang hiện {Math.min(limit, flagged.length)} / {flagged.length} sự kiện · bấm để xem ngày nặng nhất trên biểu đồ</span>
                      {limit < flagged.length && (
                        <button className="sm-pill-btn" onClick={() => setMore({ key: listKey, n: limit + 20 })}>Xem thêm 20</button>
                      )}
                    </div>
                  )}
                </section>
              </div>

              <aside className="sm-coin-side" aria-label="Thông tin stablecoin">
                <CoinStats coin={current.coin} day={current.latest} history={current.history} live={live[current.coin.id]} sym={sym} />
                <Contracts coinId={current.coin.id} symbol={current.coin.symbol} />
                <Backing mechanism={current.coin.mechanism} />
                <MyMoney symbol={current.coin.symbol} today={current.latest} history={current.history} peg={current.coin.peg ?? 'USD'} />
              </aside>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
