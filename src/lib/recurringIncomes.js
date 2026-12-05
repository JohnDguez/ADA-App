import { addDays, clampedDate, dateOf, dateToStr, shiftPayday, WEEKEND_SHIFTS } from './utils'

// ── Ingresos extra recurrentes (v0.9.1089) ───────────────────────────────
// Un ingreso que se repite además del «Ingreso por periodo» (p. ej. un
// segundo trabajo o US$300 semanales de mantenimiento). Tabla
// `recurring_incomes`:
//   freq           → 'weekly' | 'biweekly' | 'monthly' | 'days' (cada X días)
//   weekday        → 0 = domingo … 6 = sábado (solo semanal)
//   day1 / day2    → día(s) del mes (quincenal usa los dos, mensual el primero)
//   interval_days  → cada cuántos días (solo 'days')
//   weekend_shift  → 'near' | 'prev' | 'next' | null: PROPIO de cada ingreso,
//                    no usa el del periodo (decisión de Johnatan). No aplica a semanal.
//   next_date      → próximo cobro PROGRAMADO (sin recorrer), 'AAAA-MM-DD'
//   moved_to       → «Posponer este cobro»: la fecha real SOLO de ese cobro
//   active         → false = en pausa
// Al llegar la fecha real, el cliente suma el cobro como un ingreso extra del
// periodo (`period_income`) y avanza `next_date` (ver useRecurringIncomes).

export const RI_FREQS = ['weekly', 'biweekly', 'monthly', 'days']
export const RI_MAX_CATCHUP = 24 // tope de cobros atrasados por corrida
export const RI_TYPE = 'Pago'    // type del ingreso extra generado

const MAX_DAYS = 365

// ¿Esta frecuencia admite «Recorrer en fin de semana»? (semanal ya elige el día)
export const canShift = freq => freq !== 'weekly'

// Fecha real de un cobro programado: lo recorre si cae en fin de semana.
export function shiftedDate(item, schedStr) {
  const d = dateOf(schedStr)
  if (!canShift(item.freq) || !WEEKEND_SHIFTS.includes(item.weekend_shift)) return dateToStr(d)
  return dateToStr(shiftPayday(d, item.weekend_shift))
}

// Fecha real del próximo cobro de un ingreso ('AAAA-MM-DD').
export function effectiveNext(item) {
  return item.moved_to || shiftedDate(item, item.next_date)
}

// Primer cobro programado ESTRICTAMENTE posterior a `afterStr`.
export function nextScheduled(item, afterStr) {
  const after = dateOf(afterStr)
  if (item.freq === 'days') {
    const n = Math.max(1, Math.min(MAX_DAYS, Number(item.interval_days) || 7))
    return dateToStr(addDays(after, n))
  }
  if (item.freq === 'weekly') {
    const wd = item.weekday ?? 5
    for (let i = 1; i <= 7; i++) { const d = addDays(after, i); if (d.getDay() === wd) return dateToStr(d) }
  }
  const days = item.freq === 'biweekly' ? [item.day1 ?? 1, item.day2 ?? 16] : [item.day1 ?? 1]
  const out = []
  for (let k = 0; k <= 2; k++) days.forEach(d => out.push(clampedDate(after.getFullYear(), after.getMonth() + k, d)))
  out.sort((a, b) => a - b)
  return dateToStr(out.find(d => d > after) || out[out.length - 1])
}

// Primer cobro programado desde `fromStr` (incluido). En «cada X días» el
// primero lo elige la persona (`first_date`), no se calcula.
export function firstScheduled(item, fromStr) {
  if (item.freq === 'days') return item.first_date || fromStr
  return nextScheduled(item, dateToStr(addDays(dateOf(fromStr), -1)))
}

// Avanza desde `fromStr` hasta el primer cobro programado posterior a `limitStr`.
export function rollForward(item, fromStr, limitStr) {
  let cur = fromStr
  for (let i = 0; i < 400 && cur <= limitStr; i++) {
    const nxt = nextScheduled(item, cur)
    if (nxt <= cur) break
    cur = nxt
  }
  return cur
}

// Cobros vencidos (fecha real ≤ hoy) por sumar, del más antiguo al más reciente,
// y el `next_date` que debe quedar. `moved_to` solo afecta al primero.
export function dueIncomeDates(item, todayStr) {
  if (!item || item.active === false || !item.next_date) return { dates: [], next: item?.next_date || null }
  const dates = []
  let cur = item.next_date
  let moved = item.moved_to || null
  while (dates.length < RI_MAX_CATCHUP) {
    const eff = moved || shiftedDate(item, cur)
    if (eff > todayStr) break
    dates.push(eff)
    const nxt = nextScheduled(item, cur)
    if (nxt <= cur) break
    cur = nxt
    moved = null
  }
  // Muy atrasado: salta al próximo cobro futuro sin acumular más.
  for (let i = 0; i < 400 && shiftedDate(item, cur) <= todayStr; i++) {
    const nxt = nextScheduled(item, cur)
    if (nxt <= cur) break
    cur = nxt
  }
  return { dates, next: cur }
}

// Monto en la moneda de la app: `rate` = cuánto vale 1 unidad de la moneda del ingreso.
export function convertAmount(amount, rate) {
  return Math.round(Number(amount) * Number(rate) * 100) / 100
}

// Tasa a usar para un ingreso: 1 si ya está en la moneda de la app; la fija si
// eligió «Fijo»; si no, la que traiga `liveRate` (cambio del día). null = no hay.
export function rateFor(item, appCurrency, liveRate) {
  if (!item.currency || item.currency === appCurrency) return 1
  if (item.rate_mode === 'fixed') return Number(item.fixed_rate) > 0 ? Number(item.fixed_rate) : null
  return Number(liveRate) > 0 ? Number(liveRate) : null
}

// Nota del ingreso extra generado: «Mantenimiento web» o «… · US$300».
export function incomeNote(item, symbolOf) {
  const fx = item.currency ? symbolOf(item.currency) : ''
  return fx ? `${item.name} · ${fx}${Number(item.amount).toLocaleString('en-US', { maximumFractionDigits: 2 })}` : item.name
}

// Validación del formulario. Devuelve la clave de error (i18n) o null.
export function validateIncome(f) {
  if (!String(f.name || '').trim()) return 'name'
  if (!(Number(f.amount) > 0)) return 'amount'
  if (f.freq === 'days' && !(Number(f.interval_days) >= 1)) return 'interval'
  if (f.freq === 'days' && !f.first_date) return 'firstDate'
  if (f.rate_mode === 'fixed' && f.currencyDiffers && !(Number(f.fixed_rate) > 0)) return 'rate'
  return null
}
