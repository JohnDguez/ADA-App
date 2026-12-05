import { describe, it, expect } from 'vitest'
import { promoDue, DAY, SNOOZE_MS, MAX_HIDDEN } from '../src/lib/appPromo'

// Reglas de la invitación a usar la app (v0.9.1086)
describe('promoDue', () => {
  const t0 = 1_700_000_000_000
  it('no se muestra sin fecha de primer uso ni durante el primer día', () => {
    expect(promoDue({}, t0)).toBe(false)
    expect(promoDue({ first: t0 - DAY + 1000 }, t0)).toBe(false)
  })
  it('se muestra pasado el primer día', () => {
    expect(promoDue({ first: t0 - DAY - 1000 }, t0)).toBe(true)
  })
  it('al ocultarla espera 15 días', () => {
    expect(SNOOZE_MS).toBe(15 * DAY)
    const s = { first: t0 - 40 * DAY, count: 1, at: t0 - 14 * DAY }
    expect(promoDue(s, t0)).toBe(false)
    expect(promoDue({ ...s, at: t0 - 15 * DAY - 1 }, t0)).toBe(true)
  })
  it('tras 3 veces ocultada ya no vuelve', () => {
    expect(MAX_HIDDEN).toBe(3)
    expect(promoDue({ first: t0 - 90 * DAY, count: 3, at: t0 - 60 * DAY }, t0)).toBe(false)
  })
})
