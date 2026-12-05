import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { GooglePlayLogo } from '@phosphor-icons/react/dist/csr/GooglePlayLogo'
import { Export } from '@phosphor-icons/react/dist/csr/Export'
import { DownloadSimple } from '@phosphor-icons/react/dist/csr/DownloadSimple'
import { PlusSquare } from '@phosphor-icons/react/dist/csr/PlusSquare'
import { DeviceMobile } from '@phosphor-icons/react/dist/csr/DeviceMobile'
import { Check } from '@phosphor-icons/react/dist/csr/Check'
import { CaretRight } from '@phosphor-icons/react/dist/csr/CaretRight'
import { CaretUp } from '@phosphor-icons/react/dist/csr/CaretUp'
import { CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown'
import { X } from '@phosphor-icons/react/dist/csr/X'
import { Modal } from './Modal'
import { Collapse } from './Collapse'
import { PremiumPromo } from './PremiumPromo'
import mk from './Modal.module.css'
import { useAppPromo, detectKind, PLAY_URL } from '../lib/appPromo'
import { useAnnouncements, annIsLater } from '../lib/announcements'
import { usePresence } from '../lib/usePresence'
import styles from './AppPromo.module.css'

// Invitación a usar la app desde la web (v0.9.1086). Lógica y reglas en
// lib/appPromo.js. El icono de Google Play es el glifo de Phosphor.

function openPlay() { window.open(PLAY_URL, '_blank', 'noopener,noreferrer') }

// Texto, icono y acción de cada dispositivo.
function useCta(promo) {
  const { t } = useTranslation()
  const [sheet, setSheet] = useState(false)
  const k = promo.kind
  const map = {
    android: { title: t('appPromo.androidTitle'), text: t('appPromo.androidText'), label: t('appPromo.androidCta'), Icon: GooglePlayLogo, run: openPlay },
    ios: { title: t('appPromo.iosTitle'), text: t('appPromo.iosText'), label: t('appPromo.iosCta'), Icon: Export, run: () => setSheet(true) },
    desktop: { title: t('appPromo.desktopTitle'), text: t('appPromo.desktopText'), label: t('appPromo.desktopCta'), Icon: DownloadSimple, run: () => { promo.install() } },
  }
  return { ...(map[k] || map.desktop), tile: k === 'ios' ? DeviceMobile : k === 'android' ? GooglePlayLogo : DownloadSimple, sheet, setSheet }
}

// Una novedad pendiente tiene prioridad: la invitación espera.
function useAnnouncementBusy() {
  const b = useAnnouncements().banner
  return !!b && !annIsLater(b.id)
}

// ¿Se ve la tarjeta de Inicio? (DeskHome reserva su lugar en la rejilla de tablet.)
export function useAppPromoVisible() {
  const promo = useAppPromo()
  const busy = useAnnouncementBusy()
  return promo.show && !busy
}

// Pasos para instalar la PWA en iPhone / iPad.
export function IosStepsSheet({ open, onClose }) {
  const { t } = useTranslation()
  const steps = [
    { Icon: Export, text: t('appPromo.step1') },
    { Icon: PlusSquare, text: t('appPromo.step2') },
    { Icon: Check, text: t('appPromo.step3') },
  ]
  return (
    <Modal open={open} onClose={onClose} title={t('appPromo.sheetTitle')} desc={t('appPromo.sheetDesc')} width={440}
      primary={{ label: t('appPromo.done'), icon: <Check size={18} weight="bold" />, onClick: onClose }}>
      <div className={mk.pan}>
        {steps.map((s, i) => (
          <div key={i} className={styles.step}>
            <span className={styles.stepN}>{i + 1}</span>
            <span className={styles.stepT}>{s.text}</span>
            <s.Icon size={20} className={styles.stepIc} aria-hidden="true" />
          </div>
        ))}
      </div>
    </Modal>
  )
}

// Tarjeta de Inicio. variant: 'mobile' (bajo la tarjeta azul) | 'tablet' (junto al
// total, ancho 40 %) | 'row' (tablet horizontal, fila compacta).
export function AppPromoCard({ variant = 'mobile' }) {
  const { t } = useTranslation()
  const promo = useAppPromo()
  const busy = useAnnouncementBusy()
  const cta = useCta(promo)
  const open = promo.show && !busy
  return (
    <Collapse open={open}>
      <div className={`${styles.card} ${styles[variant]}`} data-testid="app-promo-card">
        <div className={styles.top}>
          <span className={styles.tile}><cta.tile weight="fill" size={24} aria-hidden="true" /></span>
          <div className={styles.tx}>
            <h4>{cta.title}</h4>
            <p>{cta.text}</p>
          </div>
        </div>
        <button type="button" className={styles.btn} onClick={cta.run}>
          <cta.Icon size={18} aria-hidden="true" />{cta.label}
        </button>
        <button type="button" className={styles.x} aria-label={t('appPromo.hide')} onClick={promo.hide}><X size={15} /></button>
      </div>
      <IosStepsSheet open={cta.sheet} onClose={() => cta.setSheet(false)} />
    </Collapse>
  )
}

// Aviso flotante de escritorio (abajo a la derecha, mismas medidas que AnnouncementToast).
export function AppPromoToast({ enabled = true }) {
  const { t } = useTranslation()
  const promo = useAppPromo({ enabled })
  const busy = useAnnouncementBusy()
  const cta = useCta(promo)
  const open = enabled && promo.show && !busy
  const { render, closing } = usePresence(open)
  return (
    <>
      {render && createPortal(
        <div data-presence-wrap="" data-closing={closing ? '' : undefined}>
          <div className={styles.toast} role="status" aria-label={cta.title} data-testid="app-promo-toast">
            <span className={styles.tileL}><cta.tile weight="fill" size={26} aria-hidden="true" /></span>
            <div className={styles.toastBody}>
              <h4>{cta.title}</h4>
              <p>{cta.text}</p>
              <div className={styles.acts}>
                <button type="button" className={styles.btn} onClick={cta.run}><cta.Icon size={18} aria-hidden="true" />{cta.label}</button>
                <button type="button" className={`${styles.btn} ${styles.soft}`} onClick={promo.hide}>{t('appPromo.later')}</button>
              </div>
            </div>
            <button type="button" className={`${styles.x} ${styles.toastX}`} aria-label={t('appPromo.hide')} onClick={promo.hide}><X size={15} /></button>
          </div>
        </div>,
        document.body
      )}
      <IosStepsSheet open={cta.sheet} onClose={() => cta.setSheet(false)} />
    </>
  )
}

// Pastilla de la pantalla de acceso (móvil, tablet y escritorio): Android y
// computadora → Google Play; iPhone/iPad → pasos para instalar la PWA.
// Va ARRIBA del formulario en móvil para que el teclado o el selector de Google no la tapen.
export function AuthAppPill({ className = '' }) {
  const { t } = useTranslation()
  const kind = detectKind()
  const [sheet, setSheet] = useState(false)
  if (!kind) return null
  if (kind === 'ios') {
    return (
      <div className={className}>
        <button type="button" className={styles.pill} onClick={() => setSheet(true)}>
          <Export size={20} className={styles.pillIc} aria-hidden="true" />
          <span>{t('appPromo.pillIos')}</span>
          <CaretRight size={16} className={styles.pillGo} aria-hidden="true" />
        </button>
        <IosStepsSheet open={sheet} onClose={() => setSheet(false)} />
      </div>
    )
  }
  return (
    <div className={className}>
      <a className={styles.pill} href={PLAY_URL} target="_blank" rel="noopener noreferrer">
        <GooglePlayLogo weight="fill" size={20} className={styles.pillIc} aria-hidden="true" />
        <span>{t('appPromo.pill')}</span>
        <CaretRight size={16} className={styles.pillGo} aria-hidden="true" />
      </a>
    </div>
  )
}

// ── Zona fija de la barra lateral ────────────────────────────────────────
function PlayCard({ onMinimize }) {
  const { t } = useTranslation()
  return (
    <div className={styles.side} data-testid="play-zone">
      <div className={styles.sideTop}>
        <span className={styles.tileS}><GooglePlayLogo weight="fill" size={20} aria-hidden="true" /></span>
        <b>{t('appPromo.sideTitle')}</b>
      </div>
      <span className={styles.sideSub}>{t('appPromo.sideText')}</span>
      <button type="button" className={styles.btn} onClick={openPlay}><GooglePlayLogo weight="fill" size={17} aria-hidden="true" />{t('appPromo.androidCta')}</button>
      <button type="button" className={styles.min} aria-label={t('appPromo.minimize')} onClick={onMinimize}><CaretDown size={14} /></button>
    </div>
  )
}

function PlayStrip({ onExpand }) {
  const { t } = useTranslation()
  return (
    <div className={styles.strip} data-testid="play-strip">
      <button type="button" className={styles.stripMain} onClick={openPlay}>
        <span className={styles.tileS}><GooglePlayLogo weight="fill" size={18} aria-hidden="true" /></span>
        <span>{t('appPromo.sideTitle')}</span>
      </button>
      <button type="button" className={styles.min2} aria-label={t('appPromo.expand')} onClick={onExpand}><CaretUp size={14} /></button>
    </div>
  )
}

const AUTO_MS = 7000

function useTallScreen() {
  const [tall, setTall] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-height: 840px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(min-height: 840px)')
    const f = () => setTall(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  return tall
}

// Dos tarjetas del mismo alto, una a la vez, con puntos y avance automático.
function Carousel({ slides }) {
  const { t } = useTranslation()
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const reduce = useRef(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (paused || reduce.current) return undefined
    const id = setInterval(() => setI(n => (n + 1) % slides.length), AUTO_MS)
    return () => clearInterval(id)
  }, [paused, slides.length])
  return (
    <div className={styles.car} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className={styles.slides}>
        {slides.map((s, n) => (
          <div key={s.key} className={`${styles.slide} ${n === i ? styles.on : n < i ? styles.before : ''}`} aria-hidden={n === i ? undefined : 'true'} inert={n === i ? undefined : ''}>
            {s.node}
          </div>
        ))}
      </div>
      <div className={styles.dots} role="tablist">
        {slides.map((s, n) => (
          <button key={s.key} type="button" role="tab" aria-selected={n === i} aria-label={t('appPromo.slide', { n: n + 1 })}
            className={n === i ? styles.dotOn : ''} onClick={() => setI(n)} />
        ))}
      </div>
    </div>
  )
}

// Premium + «Disponible en Google Play» según usuario y alto de pantalla.
export function SidebarPromos({ isPremium, onOpenPremium }) {
  const promo = useAppPromo()
  const tall = useTallScreen()
  const premiumEl = <PremiumPromo variant="side" onOpen={onOpenPremium} />
  const play = promo.playZone
  if (isPremium) {
    if (!play) return null
    return promo.minimized ? <PlayStrip onExpand={() => promo.setMinimized(false)} /> : <PlayCard onMinimize={() => promo.setMinimized(true)} />
  }
  if (!play) return premiumEl
  if (promo.minimized) return <>{premiumEl}<PlayStrip onExpand={() => promo.setMinimized(false)} /></>
  const playEl = <PlayCard onMinimize={() => promo.setMinimized(true)} />
  if (tall) return <>{premiumEl}{playEl}</>
  return <Carousel slides={[{ key: 'premium', node: premiumEl }, { key: 'play', node: playEl }]} />
}
