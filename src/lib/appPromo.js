import { useEffect, useSyncExternalStore } from 'react'
import { isIOSDevice, isStandalonePWA } from './pwa'
import { ANDROID_PACKAGE_NAME } from './constants'

// ── Invitación a usar la app (v0.9.1086) ─────────────────────────────────
// Quien entra por la web ve una invitación según su dispositivo:
//   · Android (navegador)  → «Abrir Google Play» (app nativa).
//   · iPhone / iPad        → pasos para instalar la PWA en la pantalla de inicio.
//   · Computadora          → «Instalar» (solo si el navegador ofrece
//                            `beforeinstallprompt`) + zona fija «Disponible en Google Play».
// Nunca dentro de la app nativa ni de una PWA ya instalada.
// Estado por dispositivo en localStorage: { first, count, at, min }.
//   first → primer uso (no se muestra el primer día)
//   count → veces que se ocultó con la ✕ (tope: MAX_HIDDEN)
//   at    → última vez que se ocultó (vuelve a salir tras SNOOZE_MS)
//   min   → la zona fija de Google Play (escritorio) está minimizada
const KEY = 'lunapay_app_promo'
export const DAY = 24 * 60 * 60 * 1000
export const SNOOZE_MS = 15 * DAY
export const MAX_HIDDEN = 3
export const PLAY_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE_NAME}&referrer=utm_source%3Dlunapay_web`

// Regla pura (testeable): ¿ya toca mostrar la invitación?
export function promoDue(s, now) {
  if (!s || !s.first) return false
  if (now - s.first < DAY) return false
  if ((s.count || 0) >= MAX_HIDDEN) return false
  if (s.at && now - s.at < SNOOZE_MS) return false
  return true
}

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} }
}
function write(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* sin storage */ }
}

function isNative() {
  return typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.()
}

// Navegador de Android (no la app): solo aquí tiene sentido «Abrir Google Play».
export function isAndroidWeb() {
  if (typeof navigator === 'undefined' || isNative()) return false
  return /Android/i.test(navigator.userAgent)
}

// 'android' | 'ios' | 'desktop' | null (null = app nativa o PWA ya instalada).
export function detectKind() {
  if (typeof window === 'undefined' || isNative() || isStandalonePWA()) return null
  if (isIOSDevice()) return 'ios'
  if (isAndroidWeb()) return 'android'
  return 'desktop'
}

// ── Tienda mínima: aviso de instalación del navegador + cambios de estado ──
let deferred = null
let version = 0
const subs = new Set()
function bump() { version += 1; subs.forEach(f => f()) }
function subscribe(f) { subs.add(f); return () => subs.delete(f) }

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; bump() })
  window.addEventListener('appinstalled', () => { deferred = null; bump() })
}

export function useAppPromo({ enabled = true } = {}) {
  useSyncExternalStore(subscribe, () => version, () => 0)
  const kind = detectKind()

  // Primer uso: solo se marca la fecha.
  useEffect(() => {
    if (!enabled || !kind) return
    const s = read()
    if (!s.first) { write({ ...s, first: Date.now() }); bump() }
  }, [enabled, kind])

  const s = read()
  const canInstall = !!deferred
  const due = enabled && !!kind && promoDue(s, Date.now())
  // Tarjeta de Inicio y aviso flotante: Android/iOS siempre; computadora solo si se puede instalar.
  const show = due && (kind === 'android' || kind === 'ios' || canInstall)
  // Zona fija «Disponible en Google Play» (barra lateral): computadora y Android grande.
  const playZone = enabled && (kind === 'desktop' || kind === 'android')

  return {
    kind, canInstall, show, playZone,
    minimized: !!s.min,
    playUrl: PLAY_URL,
    hide() { const c = read(); write({ ...c, count: (c.count || 0) + 1, at: Date.now() }); bump() },
    setMinimized(min) { write({ ...read(), min: !!min }); bump() },
    async install() {
      const p = deferred
      if (!p) return false
      p.prompt()
      let ok = false
      try { ok = (await p.userChoice)?.outcome === 'accepted' } catch { /* cancelado */ }
      deferred = null
      bump()
      return ok
    },
  }
}
