import { useLayoutEffect, useRef, useState } from 'react'
import { isChristmasSeason } from '../lib/seasonal'
import s from './ChristmasLights.module.css'

// Hilo de luces de Inicio (v0.9.1095), del 1 dic al 6 ene. Se dibuja
// PROCEDURALMENTE al ancho real del contenedor: los focos siempre miden lo
// mismo y lo que cambia es CUÁNTOS caben (nada se estira). Se enciende y apaga
// despacio por turnos (ciclo de 6 s, sin destellos); con «reducir movimiento»
// queda fijo. Es del header: se coloca con `className` (posición absoluta).
const COLORS = ['r', 'g', 'a', 'y']
const SPACING = 44 // separación objetivo entre focos, px
const H = 34

export function ChristmasLights({ className = '' }) {
  const ref = useRef(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    setW(Math.round(el.clientWidth))
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  if (!isChristmasSeason()) return null
  const n = Math.max(2, Math.round(w / SPACING))
  const step = w / n
  const wire = w ? `M0 4 ${Array.from({ length: n }, (_, k) => `Q${((k + 0.5) * step).toFixed(1)} ${k % 2 === 0 ? 16 : 10} ${((k + 1) * step).toFixed(1)} 6`).join(' ')}` : ''
  return (
    <svg ref={ref} className={`${s.lights} ${className}`} width={w || undefined} height={H} viewBox={`0 0 ${w || 1} ${H}`} aria-hidden="true" focusable="false">
      {w > 0 && <path className={s.wire} d={wire} />}
      {w > 0 && Array.from({ length: n - 1 }, (_, i) => {
        const k = i + 1
        const x = k * step
        const y = 7 + (k % 2 === 0 ? 5 : 0)
        return (
          <g key={k}>
            <rect className={s.cap} x={x - 2.5} y={y} width="5" height="5" rx="1.2" />
            <ellipse className={`${s.bulb} ${s[COLORS[k % 4]]} ${k % 2 === 0 ? s.alt : ''}`} cx={x} cy={y + 12} rx="5" ry="7" />
          </g>
        )
      })}
    </svg>
  )
}
