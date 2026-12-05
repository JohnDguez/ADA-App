import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarDays, CalendarRange, CalendarCheck, Repeat, ArrowDownToLine, MoreVertical, Plus, X, Pencil, Clock, SkipForward, Pause, Play, Trash2, Check, CalendarClock, ChevronDown } from 'lucide-react'
import { getWeekdaysShort, dateOf, dateToStr, addDays, today, todayStr, fmt, intlLocale } from '../lib/utils'
import { getCurrency } from '../lib/currency'
import { getRate, cachedRate, FX_SOURCE_URL } from '../lib/exchangeRate'
import { firstScheduled, shiftedDate, effectiveNext, convertAmount, rateFor, rollForward, validateIncome, canShift } from '../lib/recurringIncomes'
import { Collapse } from './Collapse'
import { AnchoredPop, useAnchor } from './AnchoredPop'
import { ConfirmSheet } from './ConfirmSheet'
import { CurrencySheet } from './CurrencySheet'
import { DatePicker } from './DatePicker'
import { WeekendShiftField } from './WeekendShiftField'
import { BiweeklyDaysPicker } from './BiweeklyDaysPicker'
import AmountInput from './AmountInput'
import { showToast } from './Toast'
import styles from './RecurringIncomes.module.css'

// «Ingresos extra recurrentes» (v0.9.1089, mockup aprobado): debajo de «Ingreso
// por periodo» en Ajustes › Periodo de cobro e ingresos. Lista, «Añadir ingreso»
// y el formulario SE ABREN EN LA MISMA PÁGINA (no es modal). Función gratuita,
// solo cuenta personal. Lógica de fechas: lib/recurringIncomes.js; datos y
// suma automática: hooks/useRecurringIncomes.js.

const BIWEEKLY_PRESETS = [{ d1: 1, d2: 16 }, { d1: 13, d2: 28 }, { d1: 15, d2: 30 }]
const FREQ_ICON = { weekly: CalendarDays, biweekly: CalendarRange, monthly: CalendarCheck, days: Repeat }
const FREQS = ['weekly', 'biweekly', 'monthly', 'days']
const LEAVE_MS = 320

function fmtDay(ds, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return dateOf(ds).toLocaleDateString(intlLocale(), opts).replace(/\./g, '')
}

// Cambio de referencia de `from` a `to`: lo último guardado al instante y luego el del día.
function useFx(from, to, enabled) {
  const [state, setState] = useState({ key: '', fx: null, failed: false })
  const key = `${from}>${to}`
  useEffect(() => {
    if (!enabled) return undefined
    let alive = true
    getRate(from, to).then(r => { if (alive) setState({ key, fx: r, failed: !r }) })
    return () => { alive = false }
  }, [from, to, enabled, key])
  if (!enabled) return { fx: null, failed: false }
  if (state.key === key) return state
  return { fx: cachedRate(from, to), failed: false }
}

const fmtPlain = n => fmt(n).replace(/\.00$/, '')

// Monto de un ingreso en la moneda de la app. `liveRate` = el cambio ya traído (o el último guardado).
function shownAmount(it, appCurrency, liveRate) {
  if (!it.currency || it.currency === appCurrency) return { text: fmtPlain(it.amount), approx: false }
  const rate = rateFor(it, appCurrency, liveRate)
  return rate ? { text: fmtPlain(convertAmount(it.amount, rate)), approx: true } : { text: '—', approx: true }
}

function emptyForm(profile) {
  return {
    name: '', amount: '', currency: profile.currency || 'MXN', rate_mode: 'daily', fixed_rate: '',
    freq: 'weekly', weekday: 5, day1: 1, day2: 16, interval_days: 10, weekend_shift: null, first_date: dateToStr(addDays(today(), 7)),
  }
}
function formOf(it) {
  return {
    name: it.name, amount: String(it.amount), currency: it.currency, rate_mode: it.rate_mode || 'daily', fixed_rate: it.fixed_rate ? String(it.fixed_rate) : '',
    freq: it.freq, weekday: it.weekday ?? 5, day1: it.day1 ?? 1, day2: it.day2 ?? 16, interval_days: it.interval_days ?? 10,
    weekend_shift: it.weekend_shift || null, first_date: it.next_date,
  }
}

// ── Formulario en la página ──────────────────────────────────────────────
function IncomeForm({ profile, item, onCancel, onSave }) {
  const { t } = useTranslation()
  const appCur = profile.currency
  const [f, setF] = useState(() => (item ? formOf(item) : emptyForm(profile)))
  const [curOpen, setCurOpen] = useState(false)
  const [err, setErr] = useState(null)
  const [ask, setAsk] = useState(false)
  const [saving, setSaving] = useState(false)
  const [custom, setCustom] = useState(() => !BIWEEKLY_PRESETS.some(p => p.d1 === (item?.day1 ?? 1) && p.d2 === (item?.day2 ?? 16)))
  const set = patch => { setErr(null); setF(prev => ({ ...prev, ...patch })) }
  const differs = f.currency !== appCur
  const { fx, failed } = useFx(f.currency, appCur, differs)
  const sym = getCurrency(f.currency).symbol
  const sched = { ...f, interval_days: Number(f.interval_days) || 0 }
  const firstSched = firstScheduled(sched, todayStr())
  const norm = {
    weekday: f.freq === 'weekly' ? f.weekday : null,
    day1: f.freq === 'monthly' || f.freq === 'biweekly' ? f.day1 : null,
    day2: f.freq === 'biweekly' ? f.day2 : null,
    shift: canShift(f.freq) ? f.weekend_shift : null,
  }
  // Editando sin tocar la programación, la fecha mostrada es la real del ingreso (con posponer).
  const sameSched = !!item && f.freq !== 'days' && item.freq === f.freq && (item.weekday ?? null) === norm.weekday
    && (item.day1 ?? null) === norm.day1 && (item.day2 ?? null) === norm.day2 && (item.weekend_shift || null) === norm.shift
  const firstReal = sameSched ? effectiveNext(item) : shiftedDate(sched, firstSched)
  const rate = rateFor(f, appCur, fx?.rate)
  const amountNum = parseFloat(f.amount) || 0
  const converted = differs && rate && amountNum ? fmt(convertAmount(amountNum, rate)) : null
  const mustAsk = !item && firstReal <= todayStr()
  const weekdays = getWeekdaysShort()
  const periodDay = f.freq === 'monthly' ? f.day1 : dateOf(firstSched).getDate()

  function payload() {
    return {
      name: f.name.trim(), amount: amountNum, currency: f.currency,
      rate_mode: differs ? f.rate_mode : 'daily', fixed_rate: differs && f.rate_mode === 'fixed' ? parseFloat(f.fixed_rate) : null,
      freq: f.freq, weekday: norm.weekday, day1: norm.day1, day2: norm.day2,
      interval_days: f.freq === 'days' ? Number(f.interval_days) : null,
      weekend_shift: norm.shift,
      next_date: firstSched,
    }
  }
  async function commit(mode) {
    setSaving(true)
    const res = await onSave(payload(), mode)
    setSaving(false)
    if (res?.error) { setAsk(false); setErr('save') }
  }
  function submit() {
    const key = validateIncome({ ...f, interval_days: Number(f.interval_days), amount: amountNum, currencyDiffers: differs })
    if (key) { setErr(key); return }
    if (mustAsk) { setAsk(true); return }
    commit(null)
  }
  const askAmount = converted || `${sym}${amountNum.toLocaleString(intlLocale(), { maximumFractionDigits: 2 })}`

  return (
    <div className={styles.form} data-testid="ri-form">
      <Collapse open={!ask}>
        <div className={styles.formBody}>
          <div className={styles.tt}><b>{item ? t('recurringIncomes.editTitle') : t('recurringIncomes.newTitle')}</b>
            <button type="button" className={styles.x} onClick={onCancel} aria-label={t('buttons.cancel')}><X size={15} /></button></div>

          <div className={styles.fl}><label htmlFor="ri-name">{t('recurringIncomes.name')}</label>
            <input id="ri-name" className={styles.input} value={f.name} maxLength={60} onChange={e => set({ name: e.target.value })} placeholder={t('recurringIncomes.namePh')} /></div>

          <div className={styles.fl}><label>{t('recurringIncomes.amount')}</label>
            <div className={styles.amtf}>
              <em>{sym}</em>
              <AmountInput value={f.amount} onChange={e => set({ amount: e.target.value })} aria-label={t('recurringIncomes.amount')} placeholder="0.00" className={styles.amtIn} />
              <button type="button" className={styles.cur} onClick={() => setCurOpen(true)} aria-label={t('recurringIncomes.paidIn')}>{f.currency}<ChevronDown size={14} /></button>
            </div>
            {differs && (
              <div className={styles.fx}>
                <span>{fx ? t('recurringIncomes.fx.line', { from: sym, value: fmt(fx.rate), when: fx.stale ? t('recurringIncomes.fx.saved') : t('recurringIncomes.fx.today') }) : failed ? t('recurringIncomes.fx.fail') : t('recurringIncomes.fx.loading')}</span>
                {converted && <b>{t('recurringIncomes.perCobro', { amount: converted })}</b>}
              </div>
            )}
          </div>

          {differs && (
            <div className={styles.fl}><label>{t('recurringIncomes.rateMode')}</label>
              <div className={styles.chips}>
                {['daily', 'fixed'].map(m => <button key={m} type="button" aria-pressed={f.rate_mode === m} className={`${styles.chip} ${f.rate_mode === m ? styles.chipOn : ''}`} onClick={() => set({ rate_mode: m })}>{t(`recurringIncomes.rate.${m}`)}</button>)}
              </div>
              <Collapse open={f.rate_mode === 'fixed'}>
                <div className={styles.amtf}><em>{t('recurringIncomes.rateEq', { from: sym })}</em>
                  <AmountInput value={f.fixed_rate} onChange={e => set({ fixed_rate: e.target.value })} aria-label={t('recurringIncomes.rate.fixed')} placeholder="0.00" className={styles.amtIn} /></div>
              </Collapse>
              <p className={styles.note}>{t('recurringIncomes.rateHelp')} <a href={FX_SOURCE_URL} target="_blank" rel="noopener noreferrer">{t('recurringIncomes.fx.source')}</a></p>
            </div>
          )}

          <div className={styles.fl}><label>{t('recurringIncomes.freq')}</label>
            <div className={styles.tiles} role="group" aria-label={t('recurringIncomes.freq')}>
              {FREQS.map(v => {
                const FIcon = FREQ_ICON[v]
                return (
                  <button key={v} type="button" aria-pressed={f.freq === v} onClick={() => set({ freq: v })} className={`${styles.tile} ${v === 'days' ? styles.tileWide : ''} ${f.freq === v ? styles.tileOn : ''}`}>
                    <i><FIcon size={v === 'days' ? 17 : 20} /></i>
                    <b>{v === 'days' ? t('recurringIncomes.everyX') : t(`frequency.${v}`)}</b>
                    <span>{t(`recurringIncomes.freqSub.${v}`)}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {f.freq === 'weekly' && (
            <div className={styles.fl}><label>{t('settingsCobro.payDayLabel')}</label>
              <div className={styles.wk}>{weekdays.map((d, i) => <button key={i} type="button" aria-pressed={f.weekday === i} onClick={() => set({ weekday: i })} className={`${styles.dot} ${f.weekday === i ? styles.dotOn : ''}`}>{d}</button>)}</div></div>
          )}
          {f.freq === 'biweekly' && (
            <div className={styles.fl}><label>{t('settingsCobro.payDaysLabel')}</label>
              <div className={styles.chips}>
                {BIWEEKLY_PRESETS.map(p => {
                  const on = !custom && f.day1 === p.d1 && f.day2 === p.d2
                  return <button key={p.d1} type="button" aria-pressed={on} onClick={() => { set({ day1: p.d1, day2: p.d2 }); setCustom(false) }} className={`${styles.chip} ${on ? styles.chipOn : ''}`}>{t('settingsCobro.dayPair', { d1: p.d1, d2: p.d2 })}</button>
                })}
                <button type="button" aria-pressed={custom} onClick={() => setCustom(true)} className={`${styles.chip} ${custom ? styles.chipOn : ''}`}>{t('settingsCobro.otherOption')}</button>
              </div>
              <Collapse open={custom}><BiweeklyDaysPicker variant="inline" day1={f.day1} day2={f.day2} onChange={(d1, d2) => set({ day1: d1, day2: d2 })} /></Collapse>
            </div>
          )}
          {f.freq === 'monthly' && (
            <div className={styles.fl}><label>{t('settingsCobro.payDayLabel')}</label>
              <div className={styles.dg}>{Array.from({ length: 31 }, (_, i) => i + 1).map(d => <button key={d} type="button" aria-pressed={f.day1 === d} onClick={() => set({ day1: d })} className={`${styles.dot} ${f.day1 === d ? styles.dotOn : ''}`}>{d}</button>)}</div>
              {f.day1 >= 29 && <p className={styles.note}>{t('settingsCobro.monthShortHint')}</p>}
            </div>
          )}
          {f.freq === 'days' && (
            <>
              <div className={styles.fl}><label>{t('recurringIncomes.interval')}</label>
                <div className={styles.stp}><b>{t('recurringIncomes.daysUnit', { count: Number(f.interval_days) || 0 })}</b>
                  <span className={styles.stpBtns}>
                    <button type="button" aria-label="−" onClick={() => set({ interval_days: Math.max(1, (Number(f.interval_days) || 1) - 1) })}>−</button>
                    <button type="button" aria-label="+" onClick={() => set({ interval_days: Math.min(365, (Number(f.interval_days) || 0) + 1) })}>+</button>
                  </span></div></div>
              <div className={styles.fl}><label>{t('recurringIncomes.firstDate')}</label>
                <DatePicker value={f.first_date} onChange={v => set({ first_date: v })} sheet sheetTitle={t('recurringIncomes.firstDate')} /></div>
            </>
          )}

          {canShift(f.freq) && (
            <div className={styles.weekend}><WeekendShiftField freq={f.freq === 'biweekly' ? 'biweekly' : 'monthly'} day1={f.freq === 'biweekly' ? f.day1 : periodDay} day2={f.day2} value={f.weekend_shift} onChange={v => set({ weekend_shift: v })} variant="fill" {...(f.freq === 'days' ? { exampleKey: 'recurringIncomes.weekendDays' } : {})} /></div>
          )}

          <div className={styles.nx}>{t(item ? 'recurringIncomes.nextLine' : 'recurringIncomes.firstLine', { date: fmtDay(firstReal) })}</div>
          {err && <div className={styles.err} role="alert">{t(`recurringIncomes.err.${err}`)}</div>}
          <div className={styles.foot}>
            <button type="button" className={styles.btnSoft} onClick={onCancel}>{t('buttons.cancel')}</button>
            <button type="button" className={styles.btn} onClick={submit} disabled={saving}>{item ? t('buttons.save') : t('recurringIncomes.save')}</button>
          </div>
        </div>
      </Collapse>

      <Collapse open={ask}>
        <div className={styles.formBody}>
          <div className={styles.tt}><b>{t('recurringIncomes.ask.title')}</b></div>
          <p className={styles.note}>{t('recurringIncomes.ask.text')}</p>
          <button type="button" className={styles.opt} onClick={() => commit('now')} disabled={saving}>
            <i className={styles.rd} /><div><b>{t('recurringIncomes.ask.nowT')}</b><span>{t('recurringIncomes.ask.nowS', { amount: askAmount })}</span></div></button>
          <button type="button" className={styles.opt} onClick={() => commit('later')} disabled={saving}>
            <i className={styles.rd} /><div><b>{t('recurringIncomes.ask.laterT')}</b><span>{t('recurringIncomes.ask.laterS', { date: fmtDay(shiftedDate(sched, rollForward(sched, firstSched, todayStr()))) })}</span></div></button>
          <div className={styles.foot}><button type="button" className={styles.btnSoft} onClick={() => setAsk(false)}>{t('buttons.back')}</button></div>
        </div>
      </Collapse>
      <CurrencySheet open={curOpen} onClose={() => setCurOpen(false)} value={f.currency} title={t('recurringIncomes.paidIn')} onSelect={c => { set({ currency: c }); setCurOpen(false) }} />
    </div>
  )
}

// ── Posponer este cobro (en la propia tarjeta) ───────────────────────────
function PostponeBox({ item, onCancel, onSave }) {
  const { t } = useTranslation()
  const cur = effectiveNext(item)
  const opts = [1, 2].map(n => dateToStr(addDays(dateOf(cur), n)))
  const [pick, setPick] = useState(opts[0])
  const [other, setOther] = useState(false)
  return (
    <div className={styles.post}>
      <div className={styles.tt}><b>{t('recurringIncomes.postpone.title')}</b><button type="button" className={styles.x} onClick={onCancel} aria-label={t('buttons.cancel')}><X size={15} /></button></div>
      <div className={styles.chips}>
        {opts.map(d => <button key={d} type="button" aria-pressed={pick === d && !other} className={`${styles.chip} ${pick === d && !other ? styles.chipOn : ''}`} onClick={() => { setPick(d); setOther(false) }}>{fmtDay(d)}</button>)}
        <button type="button" aria-pressed={other} className={`${styles.chip} ${other ? styles.chipOn : ''}`} onClick={() => setOther(true)}><CalendarClock size={14} />{t('recurringIncomes.postpone.other')}</button>
      </div>
      <Collapse open={other}><DatePicker inline value={pick} onChange={setPick} min={dateToStr(addDays(today(), 1))} /></Collapse>
      <div className={styles.note}>{t('recurringIncomes.postpone.only')}</div>
      <div className={styles.foot}><button type="button" className={styles.btn} disabled={!pick || pick <= todayStr()} onClick={() => onSave(pick)}>{t('recurringIncomes.postpone.action')}</button></div>
    </div>
  )
}

// ── Una tarjeta de la lista ──────────────────────────────────────────────
function IncomeCard({ item, profile, ri, onEdit, leaving }) {
  const { t } = useTranslation()
  const [menu, setMenu] = useState(false)
  const [post, setPost] = useState(false)
  const [del, setDel] = useState(false)
  const anchorRef = useAnchor(menu)
  const paused = item.active === false
  const sym = getCurrency(item.currency).symbol
  const { fx } = useFx(item.currency, profile.currency, item.currency !== profile.currency && item.rate_mode !== 'fixed')
  const amt = shownAmount(item, profile.currency, fx?.rate)
  const every = item.freq === 'days' ? t('recurringIncomes.every.days', { count: item.interval_days }) : t(`recurringIncomes.every.${item.freq}`)
  const moved = !!item.moved_to
  const next = effectiveNext(item)
  const amountLabel = `${sym}${Number(item.amount).toLocaleString(intlLocale(), { maximumFractionDigits: 2 })}`

  async function run(fn, toastKey) {
    setMenu(false)
    const res = await fn()
    if (!res?.error && toastKey) showToast(t(toastKey))
  }
  const actions = [
    { Icon: Pencil, label: t('recurringIncomes.menu.edit'), run: () => { setMenu(false); onEdit(item) } },
    ...(!paused ? [
      { Icon: Clock, label: t('recurringIncomes.menu.postpone'), sub: t('recurringIncomes.menu.postponeSub'), run: () => { setMenu(false); setPost(true) } },
      { Icon: SkipForward, label: t('recurringIncomes.menu.skip'), sub: t('recurringIncomes.menu.skipSub'), run: () => run(() => ri.skip(item.id), 'recurringIncomes.toast.skipped') },
    ] : []),
    paused
      ? { Icon: Play, label: t('recurringIncomes.menu.resume'), run: () => run(() => ri.setActive(item.id, true), 'recurringIncomes.toast.resumed') }
      : { Icon: Pause, label: t('recurringIncomes.menu.pause'), sub: t('recurringIncomes.menu.pauseSub'), run: () => run(() => ri.setActive(item.id, false), 'recurringIncomes.toast.paused') },
    { Icon: Trash2, label: t('recurringIncomes.menu.delete'), danger: true, run: () => { setMenu(false); setDel(true) } },
  ]

  return (
    <Collapse open={!leaving}>
      <div className={`${styles.card} ${paused ? styles.paused : ''}`} data-testid="ri-card">
        {post ? (
          <PostponeBox item={item} onCancel={() => setPost(false)} onSave={async to => {
            const res = await ri.postpone(item.id, to)
            if (!res?.error) { setPost(false); showToast(t('recurringIncomes.toast.postponed', { date: fmtDay(to) })) }
          }} />
        ) : (
          <>
            <div className={styles.inc}>
              <span className={styles.fi}><ArrowDownToLine size={20} /></span>
              <div className={styles.mid}><b>{item.name}</b><span>{amountLabel} · {every}</span></div>
              <div className={styles.am}><b>{amt.approx ? '≈ ' : ''}{amt.text}</b><span>{profile.currency}</span></div>
              <button type="button" className={styles.dots} onClick={() => setMenu(true)} aria-label={t('recurringIncomes.menu.open')} aria-haspopup="menu"><MoreVertical size={18} /></button>
            </div>
            {paused
              ? <div><span className={styles.tag}>{t('recurringIncomes.paused')}</span></div>
              : <div className={styles.nxt}>{moved ? <Clock size={16} /> : <CalendarDays size={16} />}<span>{moved ? t('recurringIncomes.postponedLine', { date: fmtDay(next) }) : t('recurringIncomes.nextCard', { date: fmtDay(next), every })}</span></div>}
          </>
        )}
        <AnchoredPop open={menu} onClose={() => setMenu(false)} anchorRef={anchorRef} width={290} label={t('recurringIncomes.menu.open')}>
          <div className={styles.menu} role="menu">
            {actions.map(a => (
              <button key={a.label} type="button" role="menuitem" className={`${styles.act} ${a.danger ? styles.actDg : ''}`} onClick={a.run}>
                <span className={styles.ai}><a.Icon size={17} /></span><div>{a.label}{a.sub && <small>{a.sub}</small>}</div>
              </button>
            ))}
          </div>
        </AnchoredPop>
        <ConfirmSheet open={del} onClose={() => setDel(false)} title={t('recurringIncomes.del.title')} icon={Trash2} tone="danger"
          actions={[
            { label: t('recurringIncomes.del.confirm'), variant: 'danger', onClick: async () => { setDel(false); await ri.removeLater(item.id) } },
            { label: t('buttons.cancel'), variant: 'soft', onClick: () => setDel(false) },
          ]}>{t('recurringIncomes.del.text', { name: item.name })}</ConfirmSheet>
      </div>
    </Collapse>
  )
}

// ── Sección completa ─────────────────────────────────────────────────────
// `flush`: sin margen superior (cuando la sección abre su propia caja).
// `onFill`: va dentro de un contenedor blanco (escritorio / tablet): las tarjetas de la lista
// pasan a relleno gris con piezas blancas, como el resto de esas pantallas (capas de DISENO.md).
export function RecurringIncomes({ profile, ri, capClass = '', onFill = false, flush = false, flash = false, box = null }) {
  const { t } = useTranslation()
  const [mode, setMode] = useState(null)        // null | 'new' | id del ingreso en edición
  const [leaving, setLeaving] = useState(null)
  const editing = mode && mode !== 'new' ? ri.items.find(i => i.id === mode) : null

  async function save(fields, askMode) {
    if (editing) {
      // Solo «cada X días» cambia la fecha de inicio a mano; en lo demás la recalcula el hook si cambió la programación.
      const { next_date: nextDate, ...rest } = fields
      const res = await ri.editItem(editing.id, fields.freq === 'days' ? { ...rest, next_date: nextDate } : rest)
      if (!res?.error) { setMode(null); showToast(t('recurringIncomes.toast.updated')) }
      return res
    }
    const res = await ri.addItem(fields, askMode)
    if (!res?.error) {
      setMode(null)
      showToast(res.noRate ? t('recurringIncomes.toast.noRate') : t('recurringIncomes.toast.added'))
    }
    return res
  }
  const api = {
    ...ri,
    removeLater: id => new Promise(resolve => {
      setLeaving(id)
      setTimeout(async () => {
        const r = await ri.removeItem(id)
        setLeaving(null)
        if (!r?.error) showToast(t('recurringIncomes.toast.deleted'))
        resolve(r)
      }, LEAVE_MS)
    }),
  }

  return (
    <section className={`${styles.sec} ${onFill ? styles.onFill : ''} ${flush ? styles.flush : ''} ${flash ? styles.flash : ''} ${box === 'white' ? styles.boxWhite : box === 'gray' ? styles.boxGray : ''}`} data-testid="recurring-incomes" aria-label={t('recurringIncomes.title')}>
      <div className={capClass || styles.cap}>{t('recurringIncomes.title')}</div>
      <p className={styles.sub}>{t('recurringIncomes.subtitle')}</p>
      <div className={styles.list}>
        {ri.items.map(it => it.id === mode
          ? <IncomeForm key={it.id} profile={profile} item={it} onCancel={() => setMode(null)} onSave={save} />
          : <IncomeCard key={it.id} item={it} profile={profile} ri={api} onEdit={i => setMode(i.id)} leaving={leaving === it.id} />)}
        <Collapse open={mode === 'new'}>{mode === 'new' ? <IncomeForm key="new" profile={profile} item={null} onCancel={() => setMode(null)} onSave={save} /> : null}</Collapse>
        <Collapse open={!mode}>
          <button type="button" className={styles.add} onClick={() => setMode('new')}><Plus size={18} />{t('recurringIncomes.add')}</button>
        </Collapse>
      </div>
      {ri.items.length === 0 && !mode && ri.loaded && <p className={styles.empty}><Check size={14} />{t('recurringIncomes.empty')}</p>}
    </section>
  )
}
