// Tipo de cambio de referencia (v0.9.1089) para los ingresos extra en otra moneda.
//
// Fuente: ExchangeRate-API, endpoint abierto (sin llave, se actualiza una vez al
// día; pide atribución, que se muestra en el formulario). Se consulta desde el
// teléfono o el navegador —no hay función de servidor: el plan Hobby de Vercel
// ya está en el tope de 12— y se guarda en localStorage 12 h. Sin conexión se usa
// el último guardado. Es un cambio de REFERENCIA, no el que cobra el banco.
export const FX_SOURCE_URL = 'https://www.exchangerate-api.com'
const URL_BASE = 'https://open.er-api.com/v6/latest/'
const KEY = 'lunapay_fx_'
export const FX_TTL_MS = 12 * 60 * 60 * 1000
const TIMEOUT_MS = 8000

function readCache(base) {
  try { return JSON.parse(localStorage.getItem(KEY + base)) || null } catch { return null }
}
function writeCache(base, value) {
  try { localStorage.setItem(KEY + base, JSON.stringify(value)) } catch { /* sin storage */ }
}

const inflight = new Map()

// Tasas de `base` a todas las monedas: { rates, at } o null si no hay ni caché.
async function loadRates(base, { force = false } = {}) {
  const cached = readCache(base)
  const fresh = cached && Date.now() - cached.at < FX_TTL_MS
  if (fresh && !force) return { ...cached, stale: false }
  if (inflight.has(base)) return inflight.get(base)
  const p = (async () => {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null
    try {
      const res = await fetch(URL_BASE + encodeURIComponent(base), ctrl ? { signal: ctrl.signal } : undefined)
      if (!res.ok) throw new Error('fx http ' + res.status)
      const json = await res.json()
      if (json?.result !== 'success' || !json.rates) throw new Error('fx payload')
      const value = { rates: json.rates, at: Date.now() }
      writeCache(base, value)
      return { ...value, stale: false }
    } catch {
      // Sin red, bloqueado o fuera de servicio: se usa lo último guardado, si hay.
      return cached ? { ...cached, stale: true } : null
    } finally {
      if (timer) clearTimeout(timer)
      inflight.delete(base)
    }
  })()
  inflight.set(base, p)
  return p
}

// Cuánto vale 1 `from` en `to`: { rate, at, stale } o null.
export async function getRate(from, to, opts) {
  if (!from || !to) return null
  if (from === to) return { rate: 1, at: Date.now(), stale: false }
  const r = await loadRates(from, opts)
  const rate = Number(r?.rates?.[to])
  return rate > 0 ? { rate, at: r.at, stale: r.stale } : null
}

// Lo último guardado, sin red (para pintar al instante).
export function cachedRate(from, to) {
  if (from === to) return { rate: 1, at: Date.now(), stale: false }
  const c = readCache(from)
  const rate = Number(c?.rates?.[to])
  return rate > 0 ? { rate, at: c.at, stale: Date.now() - c.at >= FX_TTL_MS } : null
}
