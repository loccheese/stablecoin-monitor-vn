import { useEffect, useMemo, useRef, type ReactNode } from 'react'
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
  useEffect(() => attachTilt(root.current!), [])
  return (
    <div className="ld" ref={root}>
      <Nav themeButton={themeButton} />
      <main id="main" tabIndex={-1}>
        <Hero />
        <LiveSection quotes={quotes} />
        <Record quotes={quotes} />
        <Process />
        <Tools quotes={quotes} />
        <Faq />
      </main>
      <Footer />
    </div>
  )
}
