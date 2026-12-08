import { useEffect, useRef } from 'react'

// biểu tượng nét mảnh, cùng kiểu với icon trong app
const ICONS = {
  coins: 'M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
  pulse: 'M3 12h4l2-6 4 12 2-6h6',
}
const STATS = [
  { value: 15, unit: '', label: 'Stablecoin lớn nhất', icon: ICONS.coins },
  { value: 9, unit: '', label: 'Vụ depeg đã kiểm thử', icon: ICONS.history },
  { value: 60, unit: 's', label: 'Chu kỳ cập nhật giá', icon: ICONS.pulse },
]

// Đếm lên một lần khi cuộn tới; ghi thẳng vào DOM thay vì setState để không render lại mỗi khung hình
function Count({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
    el.textContent = '0'
    let raf = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 1100)
        el.textContent = String(Math.round(to * (1 - (1 - k) ** 3)))
        if (k < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }, { rootMargin: '0px 0px -15% 0px' })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf); el.textContent = String(to) }
  }, [to])
  return <span ref={ref}>{to}</span>
}

// Số liệu nhỏ xếp dọc trong hero (học bố cục Dribbble): định danh phạm vi, không thành dải số to riêng
export default function HeroStats() {
  return (
    <dl className="ld-hstats">
      {STATS.map((s) => (
        <div key={s.label}>
          <dt><Count to={s.value} />{s.unit}</dt>
          <dd><svg viewBox="0 0 24 24" aria-hidden="true"><path d={s.icon} /></svg>{s.label}</dd>
        </div>
      ))}
    </dl>
  )
}
