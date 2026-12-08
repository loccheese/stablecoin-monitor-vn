import type { Coin, Live as LiveMap } from '../api'
import { fmtPct, fmtPrice, signedDev } from '../api'
import Avatar from '../Avatar'

export type Quote = { id: number; symbol: string; peg: 'USD' | 'EUR'; price: number; supply: number; image?: string | null }

// Ghép giá trực tiếp (khóa id DefiLlama) với ký hiệu coin, để landing tra theo ký hiệu
export const quotesBySymbol = (coins: Coin[], live: LiveMap) => Object.fromEntries(coins.flatMap((c) => {
  const q = live[c.id]
  return q ? [[c.symbol, { id: c.id, symbol: c.symbol, peg: c.peg ?? 'USD', price: q.price, supply: c.supply, image: q.image } satisfies Quote]] : []
})) as Record<string, Quote>

const ROWS = 6
const state = (dev: number) => Math.abs(dev) >= 1 ? ['2', 'Depeg'] : Math.abs(dev) >= 0.5 ? ['1', 'Lệch peg'] : ['0', 'Giữ peg']

// Bảng giá ở hero, kiểu bảng "Popular" của sàn: 6 đồng neo USD lớn nhất. Thiếu giá trực tiếp thì dùng giá chốt ngày
export default function Market({ coins, quotes }: { coins: Coin[]; quotes: Record<string, Quote> }) {
  const rows = coins.filter((c) => (c.peg ?? 'USD') === 'USD' && (quotes[c.symbol] || c.price != null))
    .sort((a, b) => b.supply - a.supply).slice(0, ROWS)
  const live = rows.some((c) => quotes[c.symbol])
  return (
    <section className="ld-market" aria-labelledby="ld-market-h" data-tilt>
      <h2 id="ld-market-h">{live && <i className="ld-pulse" aria-hidden="true" />}{live ? 'Giá trực tiếp' : 'Giá chốt ngày'}</h2>
      {rows.length ? (
        <table>
          <thead><tr><th>Đồng</th><th>Giá</th><th>Lệch peg</th><th aria-label="Trạng thái" /></tr></thead>
          <tbody>
            {rows.map((c) => {
              const q = quotes[c.symbol]
              const dev = signedDev(q?.price ?? c.price!)
              const [lv, label] = state(dev)
              return (
                <tr key={c.id}>
                  <td><a href={`#/coin/${c.id}`}><Avatar symbol={c.symbol} image={q?.image} /><b>{c.symbol}</b></a></td>
                  <td>{fmtPrice(q?.price ?? c.price!, 4)}</td>
                  <td>{fmtPct(dev, true)}</td>
                  <td><span className="ld-live-tag" data-level={lv}>{label}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : <p className="ld-market-wait">Đang tải giá…</p>}
      <p className="ld-market-foot"><a href="#/tong-quan">Xem cả 15 stablecoin</a><span>Giá: CoinGecko · Lịch sử: DefiLlama</span></p>
    </section>
  )
}
