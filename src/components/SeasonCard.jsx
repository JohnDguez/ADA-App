import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Gift, X } from 'lucide-react'
import { Collapse } from './Collapse'
import { isChristmasReminderWindow, christmasPrefill } from '../lib/seasonal'
import s from './SeasonCard.module.css'

// Tarjeta «Se acerca la Navidad» de Inicio (v0.9.1095): del 1 al 24 de diciembre,
// solo cuenta personal. Cuatro atajos abren «Añadir pago» ya rellenado (nombre,
// fecha 24 dic y una categoría que ya existe). La ✕ la descarta por este año.
const KEY = 'lunapay_season_card_'
const read = year => { try { return localStorage.getItem(KEY + year) === '1' } catch { return false } }
const write = year => { try { localStorage.setItem(KEY + year, '1') } catch { /* sin storage */ } }

export function SeasonCard({ onAddPrefilled, className = '' }) {
  const { t } = useTranslation()
  const year = new Date().getFullYear()
  const [hidden, setHidden] = useState(() => read(year))
  if (!isChristmasReminderWindow() || !onAddPrefilled) return null
  const labels = { gifts: t('seasonal.card.nameGifts'), dinner: t('seasonal.card.nameDinner'), trip: t('seasonal.card.nameTrip') }
  const dismiss = () => { write(year); setHidden(true) }
  const chips = [['gifts', 'chipGifts'], ['dinner', 'chipDinner'], ['trip', 'chipTrip'], ['other', 'chipOther']]
  return (
    <Collapse open={!hidden}>
      <section className={`${s.card} ${className}`} aria-label={t('seasonal.card.title')}>
        <div className={s.top}>
          <span className={s.fi}><Gift size={22} aria-hidden="true" /></span>
          <div className={s.tx}><b>{t('seasonal.card.title')}</b><span>{t('seasonal.card.text')}</span></div>
          <button type="button" className={s.x} onClick={dismiss} aria-label={t('seasonal.card.dismiss')}><X size={15} /></button>
        </div>
        <div className={s.chips}>
          {chips.map(([kind, key]) => (
            <button key={kind} type="button" className={s.chip} onClick={() => onAddPrefilled(christmasPrefill(kind, labels))}>{t(`seasonal.card.${key}`)}</button>
          ))}
        </div>
      </section>
    </Collapse>
  )
}
