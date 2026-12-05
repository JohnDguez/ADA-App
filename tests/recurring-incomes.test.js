import { describe, it, expect } from 'vitest'
import { nextScheduled, firstScheduled, dueIncomeDates, effectiveNext, shiftedDate, convertAmount, rateFor, rollForward, validateIncome } from '../src/lib/recurringIncomes'

// 2027-01-08 es viernes; 2027-01-09 sábado; 2027-01-10 domingo.
const weekly = { freq: 'weekly', weekday: 5, next_date: '2027-01-08', active: true }

describe('ingresos extra recurrentes — fechas', () => {
  it('semanal: el siguiente es 7 días después, mismo día de la semana', () => {
    expect(nextScheduled(weekly, '2027-01-08')).toBe('2027-01-15')
    expect(firstScheduled(weekly, '2027-01-08')).toBe('2027-01-08')
    expect(firstScheduled(weekly, '2027-01-09')).toBe('2027-01-15')
  })
  it('cada X días: suma el intervalo; el primero lo elige la persona', () => {
    const d = { freq: 'days', interval_days: 10, first_date: '2027-01-14' }
    expect(nextScheduled(d, '2027-01-14')).toBe('2027-01-24')
    expect(firstScheduled(d, '2027-01-01')).toBe('2027-01-14')
  })
  it('mensual ajusta a meses cortos y quincenal alterna sus dos días', () => {
    expect(nextScheduled({ freq: 'monthly', day1: 31 }, '2027-01-31')).toBe('2027-02-28')
    const q = { freq: 'biweekly', day1: 15, day2: 30 }
    expect(nextScheduled(q, '2027-01-15')).toBe('2027-01-30')
    expect(nextScheduled(q, '2027-01-30')).toBe('2027-02-15')
  })
  it('recorrer en fin de semana es PROPIO de cada ingreso y no aplica a semanal', () => {
    const m = { freq: 'monthly', day1: 9, weekend_shift: 'prev' } // 9 ene 2027 = sábado
    expect(shiftedDate(m, '2027-01-09')).toBe('2027-01-08')
    expect(shiftedDate({ ...m, weekend_shift: 'next' }, '2027-01-09')).toBe('2027-01-11')
    expect(shiftedDate({ ...m, weekend_shift: null }, '2027-01-09')).toBe('2027-01-09')
    expect(shiftedDate({ freq: 'weekly', weekday: 6, weekend_shift: 'prev' }, '2027-01-09')).toBe('2027-01-09')
  })
  it('posponer mueve solo ese cobro', () => {
    const it = { ...weekly, moved_to: '2027-01-11' }
    expect(effectiveNext(it)).toBe('2027-01-11')
    const r = dueIncomeDates(it, '2027-01-11')
    expect(r.dates).toEqual(['2027-01-11'])
    expect(r.next).toBe('2027-01-15') // el calendario normal sigue igual
  })
  it('suma los cobros vencidos (incluidos atrasados) y deja el siguiente futuro', () => {
    const r = dueIncomeDates(weekly, '2027-01-23')
    expect(r.dates).toEqual(['2027-01-08', '2027-01-15', '2027-01-22'])
    expect(r.next).toBe('2027-01-29')
  })
  it('no suma nada si aún no llega, ni en pausa', () => {
    expect(dueIncomeDates(weekly, '2027-01-07').dates).toEqual([])
    expect(dueIncomeDates({ ...weekly, active: false }, '2027-02-01').dates).toEqual([])
  })
  it('rollForward salta hasta después de hoy', () => {
    expect(rollForward(weekly, '2027-01-08', '2027-01-08')).toBe('2027-01-15')
  })
})

describe('ingresos extra recurrentes — moneda y validación', () => {
  it('convierte con el cambio del día o el fijo', () => {
    expect(convertAmount(300, 17.5)).toBe(5250)
    expect(rateFor({ currency: 'MXN' }, 'MXN', null)).toBe(1)
    expect(rateFor({ currency: 'USD', rate_mode: 'daily' }, 'MXN', 17.5)).toBe(17.5)
    expect(rateFor({ currency: 'USD', rate_mode: 'daily' }, 'MXN', null)).toBeNull()
    expect(rateFor({ currency: 'USD', rate_mode: 'fixed', fixed_rate: 18 }, 'MXN', 17.5)).toBe(18)
  })
  it('valida el formulario', () => {
    const ok = { name: 'Web', amount: 300, freq: 'weekly' }
    expect(validateIncome(ok)).toBeNull()
    expect(validateIncome({ ...ok, name: ' ' })).toBe('name')
    expect(validateIncome({ ...ok, amount: 0 })).toBe('amount')
    expect(validateIncome({ ...ok, freq: 'days', interval_days: 10 })).toBe('firstDate')
    expect(validateIncome({ ...ok, rate_mode: 'fixed', currencyDiffers: true })).toBe('rate')
  })
})
