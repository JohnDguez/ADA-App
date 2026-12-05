// ── Temporada y festividades (v0.9.1095) ──────────────────────────────────
// Decoración navideña (gorro en los avatares, luces en Inicio) y saludos de
// festividad que reemplazan al saludo por hora SOLO ese día. Todo se decide por
// fecha en el cliente: se enciende y apaga solo, sin servidor ni actualización.
//   · Temporada navideña: 1 de diciembre – 6 de enero (gorro y luces).
//   · Tarjeta «Se acerca la Navidad»: 1 – 24 de diciembre.
//   · Fechas marcadas `mx` solo salen con moneda peso mexicano (la app no sabe
//     el país de la persona; la moneda es la mejor señal que hay).
//   · No hay saludo de «día de las madres/padre»: la app no sabe si la persona lo es.

// Pascua (calendario gregoriano, algoritmo anónimo de Meeus/Jones/Butcher).
export function easterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(year, month - 1, day)
}

const dayNum = d => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000)

// ¿Estamos entre el 1 de diciembre y el 6 de enero?
export function isChristmasSeason(now = new Date()) {
  const m = now.getMonth(), d = now.getDate()
  return m === 11 || (m === 0 && d <= 6)
}

// Tarjeta de recordatorio de Navidad: del 1 al 24 de diciembre.
export function isChristmasReminderWindow(now = new Date()) {
  return now.getMonth() === 11 && now.getDate() <= 24
}

// Clave del saludo de festividad de hoy (`seasonal.greeting.<clave>`) o null.
export function holidayGreetingKey(now = new Date(), currency = null) {
  const m = now.getMonth() + 1, d = now.getDate()
  const mx = currency === 'MXN'
  if (m === 12) {
    if (d === 24) return 'nochebuena'
    if (d === 25) return 'navidad'
    if (d === 31) return 'finAnio'
    return 'fiestas' // 1–23 y 26–30
  }
  if (m === 1) {
    if (d === 1) return 'anioNuevo'
    if (d === 6) return 'reyes'
    if (d <= 5) return 'fiestas' // 2–5
    return null
  }
  if (m === 2 && d === 14) return 'amor'
  if (m === 4 && d === 30 && mx) return 'nino'
  if (m === 9 && (d === 15 || d === 16) && mx) return 'viva'
  if (m === 10 && d === 31) return 'halloween'
  if (m === 11 && (d === 1 || d === 2) && mx) return 'muertos'
  // Semana Santa: Domingo de Ramos → Domingo de Pascua.
  const easter = easterSunday(now.getFullYear())
  const diff = dayNum(easter) - dayNum(now)
  if (diff >= 0 && diff <= 7) return 'semanaSanta'
  return null
}

// Atajos de la tarjeta de Navidad → datos con los que se abre «Añadir pago».
// Categorías que ya existen en la app (no se inventan nuevas).
export function christmasPrefill(kind, labels, now = new Date()) {
  const eve = `${now.getFullYear()}-12-24`
  if (kind === 'gifts') return { name: labels.gifts, category: 'Otros', due_date: eve }
  if (kind === 'dinner') return { name: labels.dinner, category: 'Alimentación', due_date: eve }
  if (kind === 'trip') return { name: labels.trip, category: 'Transporte' }
  return {}
}
