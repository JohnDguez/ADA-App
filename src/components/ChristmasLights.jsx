import { isChristmasSeason } from '../lib/seasonal'
import s from './ChristmasLights.module.css'

// Hilo de luces arriba de Inicio (v0.9.1095), del 1 dic al 6 ene. Los focos se
// encienden y apagan despacio por turnos (ciclo de 6 s, sin destellos); con
// «reducir movimiento» quedan fijos. Decorativo: aria-hidden.
const COLORS = ['r', 'g', 'a', 'y']
const N = 14

export function ChristmasLights({ className = '' }) {
  if (!isChristmasSeason()) return null
  const W = 700
  const step = W / N
  const wire = `M0 4 ${Array.from({ length: N }, (_, k) => `Q${(k + 0.5) * step} ${k % 2 === 0 ? 16 : 10} ${(k + 1) * step} 6`).join(' ')}`
  return (
    <svg className={`${s.lights} ${className}`} viewBox={`0 0 ${W} 34`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path className={s.wire} d={wire} />
      {Array.from({ length: N - 1 }, (_, i) => {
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
