import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { cobroPeriod, dateOf, dateToStr, today, todayStr } from '../lib/utils'
import { getCurrency } from '../lib/currency'
import { getRate } from '../lib/exchangeRate'
import {
  dueIncomeDates, effectiveNext, nextScheduled, rateFor, rollForward, convertAmount, incomeNote, RI_TYPE,
} from '../lib/recurringIncomes'

// Ingresos extra recurrentes (`recurring_incomes`, v0.9.1089). Solo cuenta
// PERSONAL. Vive a nivel de App para que los cobros se sumen al abrir la app o
// volver a primer plano aunque nadie entre a Ajustes (mismo patrón que el
// descuento automático de Metas, useGoals.runAutoSavings):
//  · «reclama» la fecha con un UPDATE condicionado a next_date/moved_to (dos
//    pestañas o dispositivos no duplican) y luego inserta el ingreso extra
//    (`period_income`) en el periodo que contiene la fecha del cobro;
//  · si el ingreso falla, devuelve el reclamo y reintenta en la próxima corrida;
//  · en otra moneda con «cambio del día» y sin conseguir el cambio, NO se
//    reclama nada: se reintenta cuando haya cambio.
// Si la tabla aún no existe (SQL sin correr) la lista queda vacía sin ruido.

const symbolOf = code => getCurrency(code).symbol

export function useRecurringIncomes({ userId, profile, onApplied, onError }) {
  const [items, setItems] = useState([])
  const [loaded, setLoaded] = useState(false)
  // La sección solo se muestra cuando la lista llegó bien (si la tabla aún no existe en Supabase, SQL sin correr, se oculta).
  const [available, setAvailable] = useState(false)
  const availableRef = useRef(false)
  availableRef.current = available
  const itemsRef = useRef(items)
  itemsRef.current = items
  const profileRef = useRef(profile)
  profileRef.current = profile
  const onAppliedRef = useRef(onApplied); onAppliedRef.current = onApplied
  const onErrorRef = useRef(onError); onErrorRef.current = onError
  const busyRef = useRef(false)
  const appCurrency = profile?.currency

  const fetchAll = useCallback(async () => {
    if (!userId) return
    const { data, error } = await supabase.from('recurring_incomes').select('*').eq('user_id', userId).order('created_at', { ascending: true })
    if (!error) { setItems(data || []); setAvailable(true) }
    else if (error.code === '42P01' || error.code === 'PGRST205') setAvailable(false)
    setLoaded(true)
  }, [userId])
  useEffect(() => { setItems([]); setLoaded(false); setAvailable(false); fetchAll() }, [fetchAll])
  // Sin conexión al abrir: reintenta al volver a primer plano.
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible' && !availableRef.current) fetchAll() }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [fetchAll])

  // Suma lo vencido. Devuelve cuántos cobros se agregaron.
  const runDue = useCallback(async () => {
    const prof = profileRef.current
    if (!userId || busyRef.current || !prof?.cobro_freq) return 0
    busyRef.current = true
    let applied = 0
    try {
      const ts = todayStr()
      for (const it of itemsRef.current) {
        if (it.active === false || String(it.id).startsWith('tmp-')) continue
        const { dates, next } = dueIncomeDates(it, ts)
        if (!dates.length) continue
        let live = null
        if (it.currency && it.currency !== prof.currency && it.rate_mode !== 'fixed') {
          live = (await getRate(it.currency, prof.currency))?.rate || null
        }
        const rate = rateFor(it, prof.currency, live)
        if (!rate) continue // sin cambio todavía: se reintenta después
        let claim = supabase.from('recurring_incomes').update({ next_date: next, moved_to: null }).eq('id', it.id).eq('user_id', userId).eq('next_date', it.next_date)
        claim = it.moved_to ? claim.eq('moved_to', it.moved_to) : claim.is('moved_to', null)
        const { data: claimed, error: claimErr } = await claim.select('id')
        if (claimErr || !claimed?.length) continue
        const rows = dates.map(ds => ({
          user_id: userId, space_id: null,
          period_start: dateToStr(cobroPeriod(prof, dateOf(ds)).start),
          amount: convertAmount(it.amount, rate), type: RI_TYPE, note: incomeNote(it, symbolOf),
        }))
        const { error } = await supabase.from('period_income').insert(rows)
        if (error) {
          await supabase.from('recurring_incomes').update({ next_date: it.next_date, moved_to: it.moved_to || null }).eq('id', it.id).eq('user_id', userId)
          continue
        }
        applied += rows.length
      }
    } finally {
      busyRef.current = false
    }
    if (applied) { await fetchAll(); onAppliedRef.current?.(applied) }
    return applied
  }, [userId, fetchAll])

  // Al cargar la lista y cada vez que la app vuelve a primer plano.
  useEffect(() => {
    if (!loaded || !userId) return undefined
    runDue()
    const onVis = () => { if (document.visibilityState === 'visible') runDue() }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [loaded, userId, appCurrency, runDue])

  function fail(action, error) { onErrorRef.current?.({ action, error }); return { error } }

  // Alta. `mode`: null | 'now' | 'later' (la pregunta «¿Desde cuándo suma?»).
  async function addItem(fields, mode = null) {
    const ts = todayStr()
    const base = { ...fields, user_id: userId, active: true, moved_to: null }
    let nextDate = base.next_date
    if (mode) nextDate = rollForward(base, base.next_date, ts) // la siguiente fecha futura
    const row = { ...base, next_date: nextDate }
    const { data, error } = await supabase.from('recurring_incomes').insert(row).select('*').single()
    if (error) return fail('create', error)
    setItems(prev => [...prev, data])
    if (mode === 'now') {
      const prof = profileRef.current
      let live = null
      if (data.currency && data.currency !== prof.currency && data.rate_mode !== 'fixed') live = (await getRate(data.currency, prof.currency))?.rate || null
      const rate = rateFor(data, prof.currency, live)
      if (!rate) return { data, noRate: true }
      const { error: e2 } = await supabase.from('period_income').insert({
        user_id: userId, space_id: null, period_start: dateToStr(cobroPeriod(prof).start),
        amount: convertAmount(data.amount, rate), type: RI_TYPE, note: incomeNote(data, symbolOf),
      })
      if (e2) return fail('apply', e2)
      onAppliedRef.current?.(1)
    }
    return { data }
  }

  async function updateItem(id, patch) {
    const prev = itemsRef.current.find(i => i.id === id)
    setItems(list => list.map(i => i.id === id ? { ...i, ...patch } : i))
    const { error } = await supabase.from('recurring_incomes').update(patch).eq('id', id).eq('user_id', userId)
    if (error) { setItems(list => list.map(i => i.id === id ? prev : i)); return fail('update', error) }
    return { error: null }
  }

  // Editar: si cambia la programación (frecuencia/día/intervalo) se recalcula el
  // próximo cobro; si solo cambia nombre, monto, moneda o recorrido, se conserva.
  function editItem(id, fields) {
    const cur = itemsRef.current.find(i => i.id === id)
    const sched = ['freq', 'weekday', 'day1', 'day2', 'interval_days'].some(k => k in fields && fields[k] !== cur[k])
    if (!sched && !fields.next_date) return updateItem(id, fields)
    const merged = { ...cur, ...fields }
    const from = dateToStr(new Date(today().getTime() - 86400000))
    return updateItem(id, { ...fields, next_date: fields.next_date || nextScheduled(merged, from), moved_to: null })
  }
  const postpone = (id, to) => updateItem(id, { moved_to: to })
  const skip = id => {
    const it = itemsRef.current.find(i => i.id === id)
    return updateItem(id, { next_date: nextScheduled(it, it.next_date), moved_to: null })
  }
  const setActive = (id, active) => {
    const it = itemsRef.current.find(i => i.id === id)
    // Al reanudar no se acumulan los cobros de la pausa: salta al próximo futuro.
    return updateItem(id, active ? { active: true, next_date: rollForward(it, it.next_date, todayStr()), moved_to: null } : { active: false })
  }
  async function removeItem(id) {
    const prev = itemsRef.current
    setItems(list => list.filter(i => i.id !== id))
    const { error } = await supabase.from('recurring_incomes').delete().eq('id', id).eq('user_id', userId)
    if (error) { setItems(prev); return fail('delete', error) }
    return { error: null }
  }

  return { items, loaded, available, addItem, editItem, updateItem, postpone, skip, setActive, removeItem, runDue, nextOf: effectiveNext }
}
