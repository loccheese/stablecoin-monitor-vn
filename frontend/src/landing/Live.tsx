import type { Coin, Live as LiveMap } from '../api'
import { fmtPct, fmtPrice, fmtSupply, signedDev, symOf } from '../api'
import Avatar from '../Avatar'

export type Quote = { id: number; symbol: string; peg: 'USD' | 'EUR'; price: number; supply: number; image?: string | null }

// Ghép giá trực tiếp (khóa id DefiLlama) với ký hiệu coin, để landing tra theo ký hiệu
export const quotesBySymbol = (coins: Coin[], live: LiveMap) => Object.fromEntries(coins.flatMap((c) => {
  const q = live[c.id]
  return q ? [[c.symbol, { id: c.id, symbol: c.symbol, peg: c.peg ?? 'USD', price: q.price, supply: c.supply, image: q.image } satisfies Quote]] : []
})) as Record<string, Quote>

const PICK = ['USDT', 'USDC', 'USDe', 'DAI'] // /api/coins chỉ có nhóm neo USD
const state = (dev: number) => Math.abs(dev) >= 1 ? ['2', 'Depeg'] : Math.abs(dev) >= 0.5 ? ['1', 'Lệch peg'] : ['0', 'Giữ peg']

const SOURCES = ['DefiLlama', 'CoinGecko', 'Vietcombank']

export default function LiveSection({ quotes }: { quotes: Record<string, Quote> }) {
  return (
    <section className="ld-sec ld-livesec">
      <LiveStrip quotes={quotes} />
      <p className="ld-sources"><span>Nguồn dữ liệu</span>{SOURCES.map((x) => <b key={x}>{x}</b>)}</p>
    </section>
  )
}

function LiveStrip({ quotes }: { quotes: Record<string, Quote> }) {
  const rows = PICK.map((s) => quotes[s]).filter(Boolean)
  if (!rows.length) return null // backend chưa chạy hoặc CoinGecko lỗi: ẩn, không để khung trống
  return (
    <div className="ld-live">
      <p className="ld-live-head"><i className="ld-pulse" aria-hidden="true" />Giá trực tiếp, cập nhật mỗi phút</p>
      <ul>
        {rows.map((q) => {
          const dev = signedDev(q.price)
          const [lv, label] = state(dev)
          return (
            <li key={q.id}>
              <a href={`#/coin/${q.id}`} data-tilt>
                <Avatar symbol={q.symbol} image={q.image} />
                <b>{q.symbol}</b>
                <span className="ld-live-price">{fmtPrice(q.price, 4, symOf(q.peg))}</span>
                <span className="ld-live-dev">{fmtPct(dev, true)}<small>Cung {fmtSupply(q.supply * q.price, symOf(q.peg))}</small></span>
                <span className="ld-live-tag" data-level={lv}>{label}</span>
              </a>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
