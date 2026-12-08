import type { CSSProperties } from 'react'

const MARK = 'Stablecoin Monitor'

export default function Footer() {
  return (
    <footer className="ld-foot">
      <p>Dữ liệu từ DefiLlama, CoinGecko và Vietcombank. Thông tin tham khảo, không phải lời khuyên đầu tư.</p>
      <p className="ld-bigmark" aria-hidden="true">
        {[...MARK].map((c, i) => <span key={i} style={{ '--i': i } as CSSProperties}>{c === ' ' ? ' ' : c}</span>)}
      </p>
    </footer>
  )
}
