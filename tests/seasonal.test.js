import { describe, it, expect } from 'vitest'
import { easterSunday, isChristmasSeason, isChristmasReminderWindow, holidayGreetingKey, christmasPrefill } from '../src/lib/seasonal'
import es from '../src/i18n/es.json'
import en from '../src/i18n/en.json'
import pt from '../src/i18n/pt.json'

const d = (y, m, day) => new Date(y, m - 1, day, 12)

describe('temporada navideña', () => {
  it('va del 1 de diciembre al 6 de enero', () => {
    expect(isChristmasSeason(d(2026, 11, 30))).toBe(false)
    expect(isChristmasSeason(d(2026, 12, 1))).toBe(true)
    expect(isChristmasSeason(d(2026, 12, 31))).toBe(true)
    expect(isChristmasSeason(d(2027, 1, 6))).toBe(true)
    expect(isChristmasSeason(d(2027, 1, 7))).toBe(false)
  })
  it('la tarjeta de recordatorio solo de 1 a 24 de diciembre', () => {
    expect(isChristmasReminderWindow(d(2026, 12, 1))).toBe(true)
    expect(isChristmasReminderWindow(d(2026, 12, 24))).toBe(true)
    expect(isChristmasReminderWindow(d(2026, 12, 25))).toBe(false)
    expect(isChristmasReminderWindow(d(2027, 1, 3))).toBe(false)
  })
})

describe('saludos de festividad', () => {
  it('navidad y año nuevo en su fecha', () => {
    expect(holidayGreetingKey(d(2026, 12, 5))).toBe('fiestas')
    expect(holidayGreetingKey(d(2026, 12, 24))).toBe('nochebuena')
    expect(holidayGreetingKey(d(2026, 12, 25))).toBe('navidad')
    expect(holidayGreetingKey(d(2026, 12, 28))).toBe('fiestas')
    expect(holidayGreetingKey(d(2026, 12, 31))).toBe('finAnio')
    expect(holidayGreetingKey(d(2027, 1, 1))).toBe('anioNuevo')
    expect(holidayGreetingKey(d(2027, 1, 3))).toBe('fiestas')
    expect(holidayGreetingKey(d(2027, 1, 6))).toBe('reyes')
    expect(holidayGreetingKey(d(2027, 1, 7))).toBeNull()
  })
  it('fechas de México solo con peso mexicano', () => {
    expect(holidayGreetingKey(d(2026, 9, 15), 'MXN')).toBe('viva')
    expect(holidayGreetingKey(d(2026, 9, 15), 'USD')).toBeNull()
    expect(holidayGreetingKey(d(2026, 4, 30), 'MXN')).toBe('nino')
    expect(holidayGreetingKey(d(2026, 11, 2), 'MXN')).toBe('muertos')
    expect(holidayGreetingKey(d(2026, 11, 2), 'COP')).toBeNull()
  })
  it('globales para todos y sin día de madres/padre', () => {
    expect(holidayGreetingKey(d(2027, 2, 14), 'COP')).toBe('amor')
    expect(holidayGreetingKey(d(2026, 10, 31), 'USD')).toBe('halloween')
    expect(holidayGreetingKey(d(2026, 5, 10), 'MXN')).toBeNull()
    expect(holidayGreetingKey(d(2026, 6, 21), 'MXN')).toBeNull()
  })
  it('Semana Santa: de Domingo de Ramos a Pascua', () => {
    expect(easterSunday(2026).toDateString()).toBe(d(2026, 4, 5).toDateString())
    expect(holidayGreetingKey(d(2026, 3, 29))).toBe('semanaSanta')
    expect(holidayGreetingKey(d(2026, 4, 5))).toBe('semanaSanta')
    expect(holidayGreetingKey(d(2026, 4, 6))).toBeNull()
    expect(holidayGreetingKey(d(2026, 3, 28))).toBeNull()
  })
  it('cada clave tiene texto en es, en y pt', () => {
    const keys = ['fiestas', 'nochebuena', 'navidad', 'finAnio', 'anioNuevo', 'reyes', 'amor', 'semanaSanta', 'nino', 'viva', 'halloween', 'muertos']
    for (const dict of [es, en, pt]) for (const k of keys) expect(dict.seasonal.greeting[k]).toBeTruthy()
  })
})

describe('atajos de la tarjeta', () => {
  const labels = { gifts: 'Regalos', dinner: 'Cena de Nochebuena', trip: 'Viaje' }
  it('regalos y cena el 24 de dic con categorías que existen', () => {
    expect(christmasPrefill('gifts', labels, d(2026, 12, 5))).toEqual({ name: 'Regalos', category: 'Otros', due_date: '2026-12-24' })
    expect(christmasPrefill('dinner', labels, d(2026, 12, 5))).toEqual({ name: 'Cena de Nochebuena', category: 'Alimentación', due_date: '2026-12-24' })
    expect(christmasPrefill('trip', labels, d(2026, 12, 5))).toEqual({ name: 'Viaje', category: 'Transporte' })
    expect(christmasPrefill('other', labels)).toEqual({})
  })
})
