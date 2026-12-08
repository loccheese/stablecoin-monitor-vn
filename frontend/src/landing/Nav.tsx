import { useEffect, useState, type ReactNode } from 'react'
import Mark from './Mark'
import Help from '../Help'

const LINKS = [['#/tong-quan', 'Bảng theo dõi'], ['#/replay', 'Dòng thời gian'], ['#/eur', 'Neo EUR']]

export default function Nav({ themeButton }: { themeButton: ReactNode }) {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open])
  return (
    <header className="ld-nav" data-scrolled={scrolled || open || undefined}>
      <a href="#/" className="sm-brand"><Mark /> Stablecoin Monitor</a>
      <nav className="ld-links" aria-label="Điều hướng">
        {LINKS.map(([h, t]) => <a key={h} href={h}>{t}</a>)}
      </nav>
      <div className="ld-nav-end">
        <Help />
        {themeButton}
        <a className="ld-btn ld-btn-sm" href="#/tong-quan">Mở bảng theo dõi</a>
        <button type="button" className="sm-round ld-menu" aria-expanded={open} aria-controls="ld-sheet" aria-label={open ? 'Đóng menu' : 'Mở menu'} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 8h16M4 16h16'} /></svg>
        </button>
      </div>
      <nav id="ld-sheet" className="ld-sheet" data-open={open || undefined} aria-label="Menu">
        {LINKS.map(([h, t]) => <a key={h} href={h} onClick={() => setOpen(false)} tabIndex={open ? 0 : -1}>{t}</a>)}
      </nav>
      <i className="ld-progress" aria-hidden="true" />
    </header>
  )
}
