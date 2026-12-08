import { EVENTS, SEEN } from '../content'
import Avatar from '../Avatar'
import PegChart from './PegChart'
import type { Quote } from './Live'

// Một con số lớn + biểu đồ một vụ tiêu biểu, rồi bảng 9 vụ dày như trang Markets
export default function Record({ quotes, logos }: { quotes: Record<string, Quote>; logos: Record<string, string> }) {
  const caught = EVENTS.filter((e) => e.seen === 'early' || e.seen === 'same').length
  return (
    <section className="ld-sec ld-rec">
      <div className="ld-rec-head">
        <div>
          <h2>Kiểm thử trên {EVENTS.length} sự kiện depeg lịch sử</h2>
          <p className="ld-sub">So thời điểm cảnh báo với ngày giá rơi dưới $0,99.</p>
          <p className="ld-rec-big"><b>{caught}/{EVENTS.length}</b><span>vụ có cảnh báo trước hoặc cùng ngày giá rơi</span></p>
        </div>
        <PegChart />
      </div>
      <div className="ld-rec-wrap">
        <table className="ld-rec-table">
          <thead><tr><th>Đồng</th><th className="ld-rec-what">Sự kiện</th><th>Đáy</th><th>Cảnh báo</th></tr></thead>
          <tbody>
            {EVENTS.map((e) => (
              <tr key={e.key} data-seen={e.seen}>
                <td><a href={`#/replay/${e.key}`}><Avatar symbol={e.symbol} image={quotes[e.symbol]?.image ?? logos[e.coin]} /><b>{e.symbol}</b></a></td>
                <td className="ld-rec-what">{e.title}</td>
                <td>${e.low}</td>
                <td><span className="ld-rec-seen"><i aria-hidden="true" />{e.seen ? SEEN[e.seen].label : ''}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
