import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { fetchLogos } from '../api'
import { EVENTS } from '../content'
import { attachTilt } from './tilt'
import type { Coin, Live } from '../api'
import LiveSection, { quotesBySymbol } from './Live'
import './landing.css'
import Nav from './Nav'
import Hero from './Hero'
import Record from './Record'
import Process from './Process'
import Tools from './Tools'
import Faq from './Faq'
import Footer from './Footer'

export { default as Mark } from './Mark'

export default function Landing({ themeButton, coins, live }: { themeButton: ReactNode; coins: Coin[]; live: Live }) {
  const quotes = useMemo(() => quotesBySymbol(coins, live), [coins, live])
  const root = useRef<HTMLDivElement>(null)
  const [logos, setLogos] = useState<Record<string, string>>({})
  useEffect(() => { fetchLogos(EVENTS.map((e) => e.coin)).then(setLogos, () => {}) }, []) // logo đồng đã sụp (UST, USDR…) không có trong giá trực tiếp
  useEffect(() => attachTilt(root.current!), [])
  return (
    <div className="ld" ref={root}>
      <Nav themeButton={themeButton} />
      <main id="main" tabIndex={-1}>
        <Hero />
        <LiveSection quotes={quotes} />
        <Record quotes={quotes} logos={logos} />
        <Process />
        <Tools quotes={quotes} />
        <Faq />
      </main>
      <Footer />
    </div>
  )
}
