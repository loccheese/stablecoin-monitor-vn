import type { CSSProperties } from 'react'
import { EVENTS, SEEN } from '../content'
import Avatar from '../Avatar'
import type { Quote } from './Live'

const KINDS = ['early', 'same', 'none'] as const
const TALLY = { early: 'báo trước', same: 'báo cùng lúc', none: 'không phát hiện' }

export default function Record({ quotes, logos }: { quotes: Record<string, Quote>; logos: Record<string, string> }) {
  const count = (k: (typeof KINDS)[number]) => EVENTS.filter((e) => e.seen === k).length
  return (
    <section className="ld-sec">
      <h2>Kiểm thử trên 9 sự kiện depeg lịch sử</h2>
      <p className="ld-sub">So thời điểm cảnh báo với ngày giá rơi dưới $0,99.</p>
      <ol className="ld-record">
        {EVENTS.map((e, i) => (
          <li key={e.key} style={{ '--i': i % 5 } as CSSProperties}>
            <a href={`#/replay/${e.key}`} data-seen={e.seen} data-tilt>
              <b><Avatar symbol={e.symbol} image={quotes[e.symbol]?.image ?? logos[e.coin]} />{e.symbol}</b>
              <span className="ld-rec-year">{e.title.match(/\d{4}$/)?.[0]}</span>
              <span className="ld-rec-low">Đáy ${e.low}</span>
              <span className="ld-rec-seen"><i aria-hidden="true" />{e.seen ? SEEN[e.seen].label : ''}</span>
            </a>
          </li>
        ))}
      </ol>
      {/* thanh tỷ lệ: mỗi đoạn rộng theo số vụ, tự lấp đầy khi cuộn tới */}
      <div className="ld-bar" aria-hidden="true">
        <div className="ld-bar-fill">
          {KINDS.map((k) => <i key={k} data-seen={k} style={{ flexGrow: count(k) }} />)}
        </div>
      </div>
      <p className="ld-tally">
        {KINDS.map((k) => <span key={k} data-seen={k}><i aria-hidden="true" />{count(k)} {TALLY[k]}</span>)}
      </p>
    </section>
  )
}
