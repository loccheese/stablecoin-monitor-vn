import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { LEVELS, fmtDate, type Day } from './api'

type Props = {
  data: Day[]
  value: (d: Day) => number
  format: (v: number) => string
  label: string
  refLine?: number
  height?: number
  upto?: number // chế độ tua lại: chỉ vẽ tới ngày này, trục giữ nguyên để không nhảy
  kind?: 'line' | 'area' | 'bar'
  base?: number // mốc của cột/vùng (0, hoặc $1 với giá): luôn nằm trong trục, không cắt trục để phóng đại
  onPick?: (d: Day) => void // bấm vào một ngày
  picked?: string // ngày đang chọn, vẽ vạch đánh dấu
  onPanStart?: () => void // nhấn chuột trên biểu đồ: ghi lại đoạn đang xem
  onPan?: (delta: number) => void // kéo: dời đoạn đang xem bao nhiêu ngày so với lúc nhấn
  onZoomAt?: (index: number, factor: number) => boolean // lăn chuột / chụm touchpad quanh ngày index; factor > 1 là thu nhỏ. Trả false nếu đã chạm giới hạn
  pannable?: boolean // đang phóng to: hiện con trỏ bàn tay
}

const PAD = { t: 14, r: 14, b: 24, l: 70 }

export function LineChart({ data, value, format, label, refLine, height = 190, upto, kind = 'line', base = 0, onPick, picked, onPanStart, onPan, onZoomAt, pannable }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(640)
  const [hover, setHover] = useState<number | null>(null)
  const last = useRef(0) // ngày cuối cùng được trỏ: lớp phủ mờ dần tại đó thay vì nhảy về mép trái
  const wasOn = useRef(false)
  const drag = useRef<{ x: number; moved: boolean } | null>(null) // vị trí lúc nhấn chuột, để kéo dời biểu đồ
  const [dragging, setDragging] = useState(false)
  const skipClick = useRef(false) // vừa kéo xong thì cú click đi kèm không tính là chọn ngày
  const wheel = useRef<(e: WheelEvent) => void>(() => {})
  const lastPx = useRef<number | null>(null) // vị trí chuột trong biểu đồ: zoom xong thì tính lại ngày dưới con trỏ
  // React gắn onWheel ở chế độ passive nên không chặn được cuộn trang: tự gắn listener để lăn chuột zoom biểu đồ
  useEffect(() => {
    const el = box.current!, h = (e: WheelEvent) => wheel.current(e)
    el.addEventListener('wheel', h, { passive: false })
    return () => el.removeEventListener('wheel', h)
  }, [])
  useEffect(() => { wasOn.current = hover !== null }, [hover])

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])

  // Phần tĩnh (đường giá tới 3.000 điểm) chỉ tính lại khi dữ liệu hoặc kích thước đổi,
  // để rê chuột chỉ vẽ lại đường dóng + tooltip.
  const chart = useMemo(() => {
    if (data.length < 2) return null
    const vals = data.map(value)
    const filled = kind !== 'line'
    let lo = Math.min(...vals, refLine ?? Infinity, filled ? base : Infinity)
    let hi = Math.max(...vals, refLine ?? -Infinity, filled ? base : -Infinity)
    const pad = (hi - lo || 1) * 0.08
    lo -= pad
    hi += pad
    const innerW = Math.max(w - PAD.l - PAD.r, 10)
    const x = (i: number) => PAD.l + (i / (data.length - 1)) * innerW
    const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (height - PAD.t - PAD.b)
    const end = upto ?? data.length - 1
    const path = vals.slice(0, end + 1).map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
    const layer = (
      <>
        {[hi - pad, (hi + lo) / 2, lo + pad].map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} className="sm-grid" />
            <text x={PAD.l - 10} y={y(t)} className="sm-axis" textAnchor="end" dominantBaseline="central">{format(t)}</text>
          </g>
        ))}
        {refLine !== undefined && <line x1={PAD.l} x2={w - PAD.r} y1={y(refLine)} y2={y(refLine)} className="sm-ref" />}
        {kind === 'area' && (
          <path d={`${path}L${x(end).toFixed(1)},${y(base).toFixed(1)}L${x(0).toFixed(1)},${y(base).toFixed(1)}Z`} className="sm-area" />
        )}
        {kind === 'bar'
          ? vals.slice(0, end + 1).map((v, i) => {
              const bw = Math.max((innerW / data.length) * 0.7, 1)
              return <rect key={i} x={x(i) - bw / 2} y={Math.min(y(v), y(base))} width={bw} height={Math.max(Math.abs(y(v) - y(base)), 0.5)}
                className={v < base ? 'sm-bar sm-bar-neg' : 'sm-bar'} />
            })
          : <path d={path} className="sm-line" />}
        {data.map((d, i) => d.level > 0 && i <= end && (
          <circle key={d.date} cx={x(i)} cy={y(vals[i])} r={d.level === 2 ? 4 : 3} className={`sm-dot sm-dot-${d.level}`} />
        ))}
        <text x={PAD.l} y={height - 6} className="sm-axis">{fmtDate(data[0].date)}</text>
        <text x={w - PAD.r} y={height - 6} className="sm-axis" textAnchor="end">{fmtDate(data[data.length - 1].date)}</text>
        {upto !== undefined && <circle cx={x(end)} cy={y(vals[end])} r={5} className="sm-head" />}
      </>
    )
    return { vals, innerW, x, y, layer, end }
  }, [data, value, format, w, height, refLine, upto, kind, base]) // value/format nên là hàm cố định (khai báo ngoài component)

  // Dữ liệu đổi (zoom/dời) mà chuột đứng yên: đặt lại tooltip theo đúng điểm dưới con trỏ
  useEffect(() => {
    if (lastPx.current === null || !chart) return
    setHover((h) => h === null ? h : Math.min(Math.max(Math.round(((lastPx.current! - PAD.l) / chart.innerW) * (data.length - 1)), 0), chart.end))
  }, [chart, data.length])

  if (!chart) return <div ref={box} className="sm-chart sm-fine">Chưa đủ dữ liệu để vẽ.</div>
  const { vals, innerW, x, y, layer, end } = chart

  const indexAt = (e: React.MouseEvent) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    return Math.min(Math.max(Math.round(((px - PAD.l) / innerW) * (data.length - 1)), 0), end)
  }
  const onMove = (e: React.PointerEvent) => {
    const g = drag.current
    if (g && onPan) {
      const dx = e.clientX - g.x
      if (Math.abs(dx) > 3) { g.moved = true; setDragging(true) }
      if (g.moved) onPan(-Math.round((dx / innerW) * (data.length - 1))) // kéo sang phải = xem ngày cũ hơn
      return
    }
    lastPx.current = e.clientX - e.currentTarget.getBoundingClientRect().left
    setHover(indexAt(e)) // cùng chỉ số thì React bỏ qua, không vẽ lại
  }
  const onDown = (e: React.PointerEvent) => {
    setHover(indexAt(e))
    if (onPan && e.pointerType === 'mouse' && e.button === 0) {
      drag.current = { x: e.clientX, moved: false }
      onPanStart?.()
      e.currentTarget.setPointerCapture(e.pointerId)
    }
  }
  const onUp = () => {
    if (drag.current?.moved) skipClick.current = true
    drag.current = null
    setDragging(false)
  }
  wheel.current = (e: WheelEvent) => {
    if (!onZoomAt || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return // vuốt ngang trên touchpad: để trình duyệt xử lý
    const px = e.clientX - box.current!.getBoundingClientRect().left
    const i = Math.min(Math.max(Math.round(((px - PAD.l) / innerW) * (data.length - 1)), 0), data.length - 1)
    // Chỉ chặn cuộn trang khi thật sự zoom được; đã thu nhỏ hết cỡ mà vẫn lăn xuống thì trang cuộn tiếp, không bị kẹt
    if (onZoomAt(i, Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.12 : 0.004)))) e.preventDefault()
  }
  const pi = picked ? data.findIndex((d) => d.date === picked) : -1
  const hv = hover === null ? null : Math.min(hover, end) // tua lại: không lộ ngày chưa tới
  if (hv !== null) last.current = hv
  const k = Math.min(last.current, end)
  const on = hv !== null
  const snap = on && !wasOn.current // vừa hiện lên: đặt ngay tại chỗ, không trượt từ vị trí cũ sang
  const hx = x(k)
  const plot = { top: PAD.t, height: height - PAD.t - PAD.b }

  // Đường dóng, chấm, tooltip, vạch chọn nằm ở lớp HTML phủ lên SVG và chỉ di chuyển bằng transform:
  // trình duyệt đẩy cho GPU, không phải tính lại bố cục hay vẽ lại cả biểu đồ mỗi khung hình.
  return (
    <div ref={box} className="sm-chart" data-pick={onPick ? '' : undefined} data-pan={pannable ? (dragging ? 'on' : '') : undefined}
      onPointerMove={onMove}
      onPointerDown={onDown} // điện thoại không có rê chuột: chạm là hiện tooltip
      onPointerUp={onUp}
      onPointerLeave={(e) => e.pointerType === 'mouse' && drag.current === null && setHover(null)} // chạm xong thì giữ tooltip, không tắt ngay
      onClick={onPick && ((e) => { if (skipClick.current) { skipClick.current = false; return } onPick(data[indexAt(e)]) })}>
      <svg width={w} height={height} role="img" aria-label={label}>{layer}</svg>
      {pi >= 0 && pi <= end && <i className="sm-ov-pick" aria-hidden="true" style={{ ...plot, transform: `translateX(${x(pi)}px)` }} />}
      <div className="sm-ov" data-on={(on && !dragging) || undefined} data-snap={snap || undefined} aria-hidden="true">
        <i className="sm-ov-cross" style={{ ...plot, transform: `translateX(${hx}px)` }} />
        <i className="sm-ov-dot" style={{ transform: `translate(${hx}px, ${y(vals[k])}px)` }} />
        <div className="sm-tip" style={{ transform: `translateX(${Math.min(Math.max(hx, 90), w - 90)}px) translateX(-50%)` }}>
          <span>{fmtDate(data[k].date)}</span>
          <b>{format(vals[k])}</b>
          <em data-level={data[k].level}>{LEVELS[data[k].level].label}</em>
        </div>
      </div>
    </div>
  )
}

// Thanh trượt dưới biểu đồ (kiểu dataZoom của DefiLlama): đường thu nhỏ của cả chuỗi + cửa sổ đang xem.
// Hai tay nắm là ô trượt gốc của trình duyệt nên dùng được bằng bàn phím và cảm ứng; kéo phần giữa để dời cửa sổ.
export function ZoomBar({ data, value, from, to, onChange }: {
  data: Day[]; value: (d: Day) => number; from: number; to: number; onChange: (from: number, to: number) => void
}) {
  const n = data.length - 1
  const pan = useRef<{ x: number; from: number; to: number; w: number } | null>(null)
  const line = useMemo(() => {
    const v = data.map(value), lo = Math.min(...v), hi = Math.max(...v)
    return v.map((y, i) => `${((i / n) * 100).toFixed(2)},${(30 - ((y - lo) / (hi - lo || 1)) * 26 - 2).toFixed(1)}`).join(' ')
  }, [data, value, n])
  const set = (a: number, b: number) => onChange(Math.max(0, Math.min(a, n - 2)), Math.min(n, Math.max(b, a + 2)))
  return (
    <div className="sm-zb">
      <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points={line} className="sm-zb-line" /></svg>
      <div className="sm-zb-win" style={{ left: `${(from / n) * 100}%`, right: `${100 - (to / n) * 100}%` }}
        onPointerDown={(e) => { pan.current = { x: e.clientX, from, to, w: e.currentTarget.parentElement!.clientWidth }; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={(e) => {
          const p = pan.current
          if (!p) return
          const d = Math.round(((e.clientX - p.x) / p.w) * n)
          const span = p.to - p.from
          const a = Math.max(0, Math.min(p.from + d, n - span))
          onChange(a, a + span)
        }}
        onPointerUp={() => { pan.current = null }} />
      <input type="range" min={0} max={n} value={from} aria-label="Ngày bắt đầu" aria-valuetext={fmtDate(data[from].date)}
        onChange={(e) => set(Math.min(Number(e.target.value), to - 2), to)} />
      <input type="range" min={0} max={n} value={to} aria-label="Ngày kết thúc" aria-valuetext={fmtDate(data[to].date)}
        onChange={(e) => set(from, Math.max(Number(e.target.value), from + 2))} />
    </div>
  )
}
