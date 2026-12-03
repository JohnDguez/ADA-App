import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = join(import.meta.dirname, '..')

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

function flatKeys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v) ? flatKeys(v, prefix + k + '.') : [prefix + k])
}

describe('reglas del proyecto', () => {
  it('es.json y en.json tienen exactamente las mismas claves', () => {
    const es = flatKeys(JSON.parse(readFileSync(join(root, 'src/i18n/es.json'), 'utf8')))
    const en = flatKeys(JSON.parse(readFileSync(join(root, 'src/i18n/en.json'), 'utf8')))
    const onlyEs = es.filter(k => !en.includes(k))
    const onlyEn = en.filter(k => !es.includes(k))
    expect({ onlyEs, onlyEn }).toEqual({ onlyEs: [], onlyEn: [] })
  })

  it('pt.json tiene exactamente las mismas claves que es.json', () => {
    const es = flatKeys(JSON.parse(readFileSync(join(root, 'src/i18n/es.json'), 'utf8')))
    const pt = flatKeys(JSON.parse(readFileSync(join(root, 'src/i18n/pt.json'), 'utf8')))
    const onlyEs = es.filter(k => !pt.includes(k))
    const onlyPt = pt.filter(k => !es.includes(k))
    expect({ onlyEs, onlyPt }).toEqual({ onlyEs: [], onlyPt: [] })
  })

  it('los textos del widget de Android existen en español, inglés y portugués', () => {
    const names = lang => {
      const xml = readFileSync(join(root, `android/app/src/main/res/${lang}/luna_widget_strings.xml`), 'utf8')
      return [...xml.matchAll(/<(?:string|plurals) name="([^"]+)"/g)].map(m => m[1]).sort()
    }
    const es = names('values')
    expect(names('values-en')).toEqual(es)
    expect(names('values-pt')).toEqual(es)
  })

  it('los textos de la interfaz en español no usan lenguaje informal ni mexicanismos (Regla 51)', () => {
    const es = JSON.parse(readFileSync(join(root, 'src/i18n/es.json'), 'utf8'))
    const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === 'object' ? flat(v, p + k + '.') : [[p + k, String(v)]])
    const banned = /\b(roomies?|depa|chiquit[oa]s?|nomás|ahorita|chamba|lana|plata|corta el|cortan el)\b/i
    const bad = flat(es).filter(([, v]) => banned.test(v)).map(([k]) => k)
    expect(bad).toEqual([])
  })

  it('ningún .module.css lleva colores fijos (hex/rgb/rgba); se usan variables de index.css', () => {
    const files = walk(join(root, 'src')).filter(f => f.endsWith('.module.css'))
    const bad = []
    for (const f of files) {
      const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      css.split('\n').forEach((line, i) => {
        if (/#[0-9a-fA-F]{3,8}\b/.test(line) || /\brgba?\(/.test(line)) bad.push(`${relative(root, f)}:${i + 1}`)
      })
    }
    expect(bad).toEqual([])
  })

  it('api/ mantiene como máximo 12 funciones (límite del plan Hobby de Vercel)', () => {
    const fns = readdirSync(join(root, 'api')).filter(f => f.endsWith('.js') && !f.startsWith('_'))
    expect(fns.length).toBeLessThanOrEqual(12)
  })

  // Rediseño móvil (Regla 56): lo que se acordó con Johnatan se vigila aquí para
  // no depender de que alguien lo recuerde en cada pantalla nueva.
  const mobileCss = () => walk(join(root, 'src')).filter(f => /(Mobile|Mobile\.\w+)\.module\.css$/.test(f) || /Mobile\.module\.css$/.test(f))
  const blocks = css => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => [m[1].trim(), m[2]])

  it('chips, segmentados y pestañas activos de las pantallas móviles usan --desk-pill (no azul de acento) — Regla 56', () => {
    const bad = []
    for (const f of mobileCss()) {
      for (const [sel, body] of blocks(readFileSync(f, 'utf8'))) {
        if (/(chipOn|segOn|tabOn|pillOn)\b/.test(sel) && /background:\s*var\(--accent\)/.test(body)) bad.push(`${relative(root, f)} ${sel}`)
      }
    }
    expect(bad).toEqual([])
  })

  it('las raíces de las pantallas móviles no pintan fondo propio (dejan ver el degradado de página) — Regla 56', () => {
    const bad = []
    for (const f of mobileCss()) {
      for (const [sel, body] of blocks(readFileSync(f, 'utf8'))) {
        if (/^\.root$/.test(sel) && /background\s*:/.test(body)) bad.push(relative(root, f))
      }
    }
    expect(bad).toEqual([])
  })

  it('las pantallas móviles escriben texto en rem, no en px — Regla 54/56', () => {
    const bad = []
    for (const f of mobileCss()) {
      blocks(readFileSync(f, 'utf8')).forEach(([sel, body]) => {
        if (/font-size:\s*\d+(\.\d+)?px/.test(body)) bad.push(`${relative(root, f)} ${sel}`)
      })
    }
    expect(bad).toEqual([])
  })

  // Escritorio (Regla 64): el hover global oscurece 6 % y un botón `--desk-card`
  // sobre una superficie parecida "desaparece"; cada uno define su hover sólido.
  it('los botones/píldoras con fondo --desk-card definen su :hover sólido (filter: none) — Regla 64', () => {
    const bad = []
    for (const f of walk(join(root, 'src')).filter(f => /\.module\.css$/.test(f) && !/Mobile/.test(f))) {
      const bl = blocks(readFileSync(f, 'utf8'))
      for (const [sel, body] of bl) {
        if (!/background(-color)?:\s*var\(--desk-card\)/.test(body) || sel.includes(':hover')) continue
        const last = sel.split(',').pop().trim().split(/\s+/).pop()
        const m = last.match(/^\.([A-Za-z0-9_]+)$/)
        if (!m || !/(Button|Btn|btn|pill|chip|^ib$|preset|fill|^sw$)/.test(m[1])) continue
        const ok = bl.some(([s, b]) => s.includes(':hover') && s.includes('.' + m[1]) && /filter:\s*none/.test(b))
        if (!ok) bad.push(`${relative(root, f)} ${sel}`)
      }
    }
    expect(bad).toEqual([])
  })

  // Regla 66: la tinta de un ícono sobre un color elegido por el usuario se calcula.
  it('CategoryFormModal calcula la tinta sobre el color elegido (catInk) en todos los tamaños — Regla 66', () => {
    const src = readFileSync(join(root, 'src/components/CategoryFormModal.jsx'), 'utf8')
    expect(src).not.toMatch(/color="var\(--on-color\)"/)
  })

  it('ninguna cifra muestra un "…" fijo mientras carga: se usa <LoadingDots /> — DISENO.md §7b', () => {
    const bad = walk(join(root, 'src')).filter(f => /\.jsx$/.test(f))
      .filter(f => /\?\s*'…'\s*:/.test(readFileSync(f, 'utf8')))
      .map(f => relative(root, f))
    expect(bad).toEqual([])
  })

  it('todo panel de detalle sube al inicio al abrirse (useScrollTopOnOpen) — Regla 77', () => {
    const bad = walk(join(root, 'src/components')).filter(f => /DetailPanel\.jsx$|HistoryPanel\.jsx$/.test(f))
      .filter(f => !/useScrollTopOnOpen\(/.test(readFileSync(f, 'utf8')))
      .map(f => relative(root, f))
    expect(bad).toEqual([])
  })
  it('la tipografía de títulos (Bricolage Grotesque) está cargada y es un token — Regla 78', () => {
    expect(readFileSync(join(root, 'index.html'), 'utf8')).toMatch(/family=Bricolage\+Grotesque/)
    expect(readFileSync(join(root, 'src/index.css'), 'utf8')).toMatch(/--font-display:\s*'Bricolage Grotesque'/)
    // Ningún módulo escribe el nombre de la fuente de títulos a mano: se usa var(--font-display).
    const bad = walk(join(root, 'src')).filter(f => /\.css$/.test(f) && !/index\.css$/.test(f))
      .filter(f => /Bricolage/.test(readFileSync(f, 'utf8'))).map(f => relative(root, f))
    expect(bad).toEqual([])
  })
  it('los símbolos de moneda junto al monto usan la tipografía de cifras — Regla 78', () => {
    const chk = [['src/components/PaymentModal.module.css', /\.amountHeroSymbol\s*\{[^}]*--font-display/], ['src/components/PaymentDesk.module.css', /\.amountSym\s*\{[^}]*--font-display/], ['src/components/Modal.module.css', /\.amount small\s*\{[^}]*--font-display/], ['src/pages/settings/SettingsCobroTab.module.css', /\.cur\s*\{[^}]*--font-display/], ['src/pages/settings/SettingsCobroPage.module.css', /\.amountPrefix\s*\{[^}]*--font-display/], ['src/pages/OnboardingPage.module.css', /\.currencyPrefix\s*\{[^}]*--font-display/]]
    for (const [f, re] of chk) expect(readFileSync(join(root, f), 'utf8'), f).toMatch(re)
  })
  it('los campos de monto (AmountInput) usan la tipografía de cifras — Regla 78', () => {
    expect(readFileSync(join(root, 'src/components/AmountInput.jsx'), 'utf8').match(/data-amount/g)).toHaveLength(2)
    expect(readFileSync(join(root, 'src/index.css'), 'utf8')).toMatch(/input\[inputmode\]\[data-amount\][^{]*\{\s*font-family:\s*var\(--font-display\)/)
  })
})
