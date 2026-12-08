import { useState } from 'react'

// Logo coin; không có ảnh hoặc ảnh lỗi thì dùng chữ cái
export default function Avatar({ symbol, image }: { symbol: string; image?: string | null }) {
  const [broken, setBroken] = useState(false)
  if (image && !broken) return <img className="sm-avatar sm-logo" src={image} alt="" loading="lazy" onError={() => setBroken(true)} />
  return <span className="sm-avatar" aria-hidden="true">{symbol.replace(/^USD(?=.)/i, '').slice(0, 2).toUpperCase()}</span>
}
