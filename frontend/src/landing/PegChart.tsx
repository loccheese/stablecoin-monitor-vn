import { useState } from 'react'

// USDC quanh vụ SVB: giá chốt ngày DefiLlama và mức mô hình chấm (lấy từ /api/coins/2 ở chế độ offline)
const USDC: [string, number, 0 | 1 | 2][] = [['28/02', 1, 0], ['01/03', .9999, 0], ['02/03', .9999, 0], ['03/03', .9999, 1], ['04/03', .9997, 0], ['05/03', 1, 0],
  ['06/03', 1, 0], ['07/03', 1, 0], ['08/03', 1, 0], ['09/03', 1, 0], ['10/03', 1, 0], ['11/03', .9976, 1], ['12/03', .9611, 2], ['13/03', .9919, 2],
  ['14/03', .9994, 2], ['15/03', .9972, 0], ['16/03', 1.002, 0], ['17/03', 1.004, 0], ['18/03', 1.003, 0], ['19/03', 1.005, 1], ['20/03', 1.004, 0],
  ['21/03', 1.006, 2], ['22/03', 1.002, 0], ['23/03', 1.004, 0], ['24/03', 1.002, 0]]
const W = 480, H = 300, X0 = 16, X1 = 464, LO = .955, HI = 1.012 // hẹp để chữ trong biểu đồ còn đọc được trên điện thoại
const x = (i: number) => X0 + (i / (USDC.length - 1)) * (X1 - X0)
const y = (p: number) => 24 + ((HI - p) / (HI - LO)) * (H - 64)
const LINE = USDC.map(([, p], i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p).toFixed(1)}`).join(' ')
const GAP = `${LINE} L${X1} ${y(1)} L${X0} ${y(1)} Z` // vùng giữa giá và $1; cắt chỉ lấy nửa dưới = tiền người giữ đang mất
const DRAW = 1.6 // giây vẽ đường giá; chấm hiện đúng lúc nét vẽ đi qua

export default function PegChart() {
  const [run, setRun] = useState(0)
  const low = USDC.findIndex(([, p]) => p === .9611)
  const warn = low - 1
  return (
    <figure className="ld-peg" key={run}>
      <figcaption className="ld-peg-head">
        <b>USDC, tháng 3/2023</b>
        <button type="button" className="ld-ghost ld-replay" onClick={() => setRun((r) => r + 1)}>Phát lại</button>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Giá USDC từ 28/02 đến 24/03/2023: giữ quanh 1 đô, rơi xuống 0,9611 đô ngày 12/03. Mô hình bật Theo dõi ngày 11/03, một ngày trước đáy.">
        <line className="ld-one" x1={X0} x2={X1} y1={y(1)} y2={y(1)} />
        <text className="ld-axis ld-one-label" x={X0} y={y(1) - 8}>$1,00</text>
        <clipPath id="ld-below"><rect x={0} y={y(1)} width={W} height={H} /></clipPath>
        {/* hé dần từ trái sang theo trục ngày, nên chấm mức hiện đúng lúc nét đi qua */}
        <g className="ld-reveal" style={{ animationDuration: `${DRAW}s` }}>
          <path className="ld-gap" d={GAP} clipPath="url(#ld-below)" />
          <path className="ld-price" d={LINE} />
        </g>
        {USDC.map(([, p, lv], i) => lv > 0 && (
          <circle key={i} className="ld-dot" data-level={lv} cx={x(i)} cy={y(p)} r={i === low ? 6 : 4.5}
            style={{ animationDelay: `${.3 + (i / (USDC.length - 1)) * DRAW}s` }} />
        ))}
        <g className="ld-note" style={{ animationDelay: `${.5 + DRAW}s` }}>
          <line x1={x(warn)} x2={x(warn)} y1={y(USDC[warn][1]) - 10} y2={40} />
          <text x={x(warn) - 8} y={34} textAnchor="end">11/03: Theo dõi</text>
          <text className="ld-note-low" x={x(low) + 12} y={y(.9611) + 5}>12/03: $0,9611</text>
        </g>
        <text className="ld-axis" x={X0} y={H - 8}>{USDC[0][0]}</text>
        <text className="ld-axis" x={X1} y={H - 8} textAnchor="end">{USDC[USDC.length - 1][0]}</text>
      </svg>
      <p className="ld-peg-foot">Mô hình bật Theo dõi một ngày trước khi giá chạm đáy. Giá chốt ngày từ DefiLlama. <a href="#/replay/usdc-2023">Xem chi tiết vụ này</a></p>
    </figure>
  )
}
