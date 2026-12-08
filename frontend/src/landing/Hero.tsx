import { Fragment, useLayoutEffect, useRef, type CSSProperties } from 'react'
import PegChart from './PegChart'
import HeroStats from './HeroStats'

const LINES = ['Peg & Supply Monitor', 'cho stablecoin']

export default function Hero() {
  const h1 = useRef<HTMLHeadingElement>(null)
  // Gradient tô trên từng chữ (chữ đang trồi lên nằm ở lớp riêng nên không thể tô cả tiêu đề một lần);
  // đo vị trí mỗi chữ trong tiêu đề để dải màu vẫn liền một mạch. offsetLeft bỏ qua transform của hiệu ứng.
  useLayoutEffect(() => {
    const el = h1.current
    if (!el) return
    const set = () => {
      el.style.setProperty('--w', `${el.offsetWidth}px`)
      el.querySelectorAll<HTMLElement>('.ld-w').forEach((w) => w.style.setProperty('--x', `${w.offsetLeft - el.offsetLeft}px`))
    }
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  let n = 0 // chỉ số chữ chạy qua cả 2 dòng, để chữ trồi lên lần lượt
  return (
    <section className="ld-hero">
      {/* nền có chiều sâu: lưới mảnh mờ dần + 2 vầng sáng teal trôi chậm. Chỉ CSS, không ảnh */}
      <div className="ld-bg" aria-hidden="true"><i className="ld-grid" /><i className="ld-blob ld-blob-a" /><i className="ld-blob ld-blob-b" /></div>
      <div className="ld-copy">
        <h1 ref={h1} aria-label={LINES.join(' ')}>
          {LINES.map((line) => (
            <span key={line} className="ld-line" aria-hidden="true">
              {line.split(' ').map((w, i) => <Fragment key={w}>{i > 0 && ' '}<span className="ld-w" style={{ '--i': n++ } as CSSProperties}>{w}</span></Fragment>)}
            </span>
          ))}
        </h1>
        <p className="ld-lede">Giá, độ lệch peg và biến động nguồn cung của 15 stablecoin lớn nhất, kèm cảnh báo khi có tín hiệu bất thường.</p>
        <div className="ld-ctas">
          <a className="ld-btn" href="#/tong-quan"><span className="ld-btn-text">Mở bảng theo dõi</span></a>
        </div>
      </div>
      <div className="ld-stage">
        <PegChart />
        {/* lý do thật mô hình đưa ra cho 2 ngày này (dữ liệu DefiLlama) */}
        <div className="ld-float ld-float-a" aria-hidden="true">
          <div><b data-level="1">Theo dõi</b><span>11/03</span></div>
          <p>Nguồn cung −2,26% trong ngày, gấp 5,3 lần mức thường</p>
        </div>
        <div className="ld-float ld-float-b" aria-hidden="true">
          <div><b data-level="2">Báo động</b><span>12/03</span></div>
          <p>Lệch peg −3,89%, có cảnh báo từ cả hai mô hình</p>
        </div>
      </div>
      <HeroStats />
    </section>
  )
}
