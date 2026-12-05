// Pide que, al abrir Ajustes › Periodo de cobro, la pantalla baje hasta una sección
// y la resalte un momento (v0.9.1052; destino «recurring» desde v0.9.1093).
// Una sola vez: quien la abre llama requestCobroFocus() y SettingsCobroPage la
// consume al montarse. Destinos: 'day' (día de cobro, por defecto) | 'recurring'
// (Ingresos extra recurrentes).
let pending = null
export function requestCobroFocus(target = 'day') { pending = target }
export function consumeCobroFocus() { const p = pending; pending = null; return p }
