// Nghiêng 3D theo chuột cho phần tử có [data-tilt]. Một listener cho cả trang, ghi thẳng transform
// (không setState), gộp theo requestAnimationFrame. Bỏ qua cảm ứng và người dùng giảm chuyển động.
const MAX = 6 // độ

export function attachTilt(root: HTMLElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {}
  let el: HTMLElement | null = null
  let raf = 0
  let last: PointerEvent | null = null
  const reset = () => { if (el) { el.style.transform = ''; delete el.dataset.tilting; el = null } }
  const frame = () => {
    raf = 0
    if (!el || !last) return
    const r = el.getBoundingClientRect()
    const x = (last.clientX - r.left) / r.width - .5
    const y = (last.clientY - r.top) / r.height - .5
    el.style.transform = `perspective(700px) rotateX(${(-y * 2 * MAX).toFixed(2)}deg) rotateY(${(x * 2 * MAX).toFixed(2)}deg) translateY(-4px)`
  }
  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const t = (e.target as Element).closest<HTMLElement>('[data-tilt]')
    if (t !== el) { reset(); el = t; if (el) el.dataset.tilting = '' }
    last = e
    if (el && !raf) raf = requestAnimationFrame(frame)
  }
  root.addEventListener('pointermove', move, { passive: true })
  root.addEventListener('pointerleave', reset)
  return () => { root.removeEventListener('pointermove', move); root.removeEventListener('pointerleave', reset); cancelAnimationFrame(raf); reset() }
}
