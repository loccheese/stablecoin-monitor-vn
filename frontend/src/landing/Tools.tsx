import { useEffect, useState } from 'react'
import { fetchVcb, fmtNum, fmtPrice, fmtVnd, type Vcb } from '../api'
import type { Quote } from './Live'

// USDT do Tether phát hành, theo CoinGecko
const ADDRS = [['Tron (TRC20)', 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'], ['Ethereum (ERC20)', '0xdac17f958d2ee523a2206206994597c13d831ec7']] as const

const AMOUNT = 1000
const LOW = 0.9611 // đáy giá chốt ngày của USDC, 12/03/2023

export default function Tools({ quotes }: { quotes: Record<string, Quote> }) {
  const [copied, setCopied] = useState<string | null>(null)
  const [vcb, setVcb] = useState<Vcb | 'error' | null>(null)
  useEffect(() => { fetchVcb().then(setVcb, () => setVcb('error')) }, []) // backend giữ tỷ giá 30 phút, VCB chặn gọi dồn
  const rate = typeof vcb === 'object' && vcb ? vcb.transfer : null
  const price = quotes.USDC?.price ?? 1 // chưa có giá trực tiếp thì coi như đúng $1
  return (
    <section className="ld-sec ld-use">
      <article className="ld-tile">
        <h2>Quy đổi và ước tính rủi ro</h2>
        <p>Tính toán giá trị stablecoin bạn giữ theo tỷ giá của Vietcombank.</p>
        {rate ? (
          <dl className="ld-calc">
            <div><dt>{fmtNum(AMOUNT)} USDC × {fmtPrice(price)} × {fmtNum(rate)} đ</dt><dd>{fmtVnd(AMOUNT * price * rate)}</dd></div>
            <div><dt>Nếu giá chạm đáy như ngày 12/03/2023 ({fmtPrice(LOW)})</dt><dd className="ld-loss">−{fmtVnd(AMOUNT * (price - LOW) * rate)}</dd></div>
          </dl>
        ) : (
          <p className="ld-calc-wait">{vcb === 'error' ? 'Không lấy được tỷ giá Vietcombank lúc này. Trong app bạn có thể nhập tay.' : 'Đang lấy tỷ giá Vietcombank…'}</p>
        )}
        {rate && <p className="ld-calc-src">Tỷ giá VCB mua chuyển khoản lúc {(vcb as Vcb).updated}{quotes.USDC ? ', giá USDC trực tiếp từ CoinGecko' : ''}.</p>}
        {/* phần còn lại / phần mất, tỷ lệ thật 96,11% / 3,89% */}
        <div className="ld-risk" aria-hidden="true"><i style={{ flexGrow: 9611 }} /><i style={{ flexGrow: 389 }} /></div>
      </article>
      <article className="ld-tile">
        <h2>Kiểm tra địa chỉ hợp đồng</h2>
        <p>Đối chiếu đúng mạng trước khi nhận hoặc chuyển.</p>
        <ul className="ld-addrs">
          {ADDRS.map(([net, addr]) => (
            <li key={net}>
              <span>{net}</span><code title={addr}>{addr.slice(0, 6)}…{addr.slice(-4)}</code>
              <button type="button" className="sm-link-btn" onClick={() => navigator.clipboard?.writeText(addr).then(() => setCopied(addr), () => {})}
                aria-label={`Chép địa chỉ USDT trên ${net}`}>{copied === addr ? 'Đã chép' : 'Chép'}</button>
            </li>
          ))}
        </ul>
      </article>
    </section>
  )
}
