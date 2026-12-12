// Graficas en SVG hechas a mano. Cada una responde una pregunta; solo se rotula lo que sirve para responderla.
import { MESES_CORTOS } from './prediccion.js';

export const W = 340;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = (n) => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n || 0)).toLocaleString('es-MX');
export function fmtK(n) {
  const a = Math.abs(n), s = n < 0 ? '−$' : '$';
  if (a >= 1e6) return s + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.0', '') + 'M';
  if (a >= 1e3) return s + (a / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace('.0', '') + 'k';
  return s + Math.round(a);
}
function pasoBonito(rango, n) {
  const crudo = rango / n, mag = 10 ** Math.floor(Math.log10(crudo)), f = crudo / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
}
export function marcas(min, max, n = 3) {
  const p = pasoBonito(max - min || 1, n);
  const r = [];
  for (let v = Math.ceil(min / p) * p; v <= max + 1e-9; v += p) r.push(v);
  return r;
}
const t = (iso) => Date.parse(iso.length === 10 ? iso + 'T12:00:00Z' : iso);

export function figura(id, aria, svg, tabla) {
  return `<figure class="grafica" id="${id}">
    <svg viewBox="0 0 ${W} ${svg.h}" role="img" aria-label="${esc(aria)}">${svg.body}</svg>
    ${tabla ? `<details class="datos"><summary>Ver datos</summary>${tabla}</details>` : ''}
  </figure>`;
}
export const tablaHTML = (cab, filas) => `<table><thead><tr>${cab.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${filas.map((f) => `<tr>${f.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

// ---------------------------------------------------------------------
// 1. Cuando llego a mi meta: sobres reales (linea solida) + proyeccion (punteada) con rango
// historia: [{ fecha, valor }], proy: [{ fin, central, bajo, alto }] ; meta opcional
// ---------------------------------------------------------------------
export function graficaAhorro({ historia, proy, meta, aria }) {
  const H = 210, L = 44, R = 14, T = 18, B = 26;
  const hoyPt = historia[historia.length - 1];
  const pts = [...historia.map((h) => ({ x: t(h.fecha), v: h.valor })), ...proy.map((p) => ({ x: t(p.fin), v: p.central, b: p.bajo, a: p.alto }))];
  const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x));
  const maxDatos = Math.max(...pts.map((p) => p.a ?? p.v));
  const metaVisible = meta && meta <= maxDatos * 1.5 ? meta : null;
  let y0 = Math.min(...pts.map((p) => p.b ?? p.v)), y1 = Math.max(maxDatos, metaVisible || 0);
  const pad = (y1 - y0) * 0.08 || y1 * 0.1;
  y0 = Math.max(0, y0 - pad); y1 += pad;
  const X = (x) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R);
  const Y = (v) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);

  const ys = marcas(y0, y1, 3).filter((v) => !metaVisible || Math.abs(Y(v) - Y(metaVisible)) > 14);
  let body = ys.map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="g-grid"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" class="g-eje">${fmtK(v)}</text>`).join('');

  // Meses en el eje x (cada uno o cada dos segun el espacio)
  const meses = [];
  const d = new Date(x0); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1);
  while (d.getTime() <= x1) { meses.push(new Date(d)); d.setUTCMonth(d.getUTCMonth() + 1); }
  const cada = meses.length > 7 ? 2 : 1;
  body += meses.map((m, i) => (i % cada ? '' : `<text x="${X(m.getTime())}" y="${H - 8}" text-anchor="middle" class="g-eje">${MESES_CORTOS[m.getUTCMonth()]}${m.getUTCMonth() === 0 ? ' ' + String(m.getUTCFullYear()).slice(2) : ''}</text>`)).join('');

  // Rango de la proyeccion
  const pr = [{ x: t(hoyPt.fecha), b: hoyPt.valor, a: hoyPt.valor }, ...proy.map((p) => ({ x: t(p.fin), b: p.bajo, a: p.alto }))];
  body += `<path class="g-rango" d="M${pr.map((p) => `${X(p.x)},${Y(p.a)}`).join('L')}L${[...pr].reverse().map((p) => `${X(p.x)},${Y(p.b)}`).join('L')}Z"/>`;
  body += `<path class="g-proy" d="M${X(t(hoyPt.fecha))},${Y(hoyPt.valor)}L${proy.map((p) => `${X(t(p.fin))},${Y(p.central)}`).join('L')}"/>`;

  // Meta
  if (metaVisible) body += `<line x1="${L}" x2="${W - R}" y1="${Y(metaVisible)}" y2="${Y(metaVisible)}" class="g-meta"/><text x="${L + 4}" y="${Y(metaVisible) - 5}" class="g-etq g-meta-t">Meta ${fmtK(metaVisible)}</text>`;

  // Historia real
  if (historia.length > 1) body += `<path class="g-real" d="M${historia.map((h) => `${X(t(h.fecha))},${Y(h.valor)}`).join('L')}"/>`;
  body += historia.map((h) => `<circle cx="${X(t(h.fecha))}" cy="${Y(h.valor)}" r="3" class="g-punto"/>`).join('');

  // Rotulos directos: hoy y el final de la proyeccion
  const ult = proy[proy.length - 1];
  const xh = X(t(hoyPt.fecha));
  body += `<circle cx="${xh}" cy="${Y(hoyPt.valor)}" r="5" class="g-hoy"/>`;
  body += `<text x="${xh + 8}" y="${Y(hoyPt.valor) + 20}" class="g-etq">Hoy ${fmtK(hoyPt.valor)}</text>`;
  body += `<text x="${W - R}" y="${Y(ult.central) - 10}" text-anchor="end" class="g-etq g-fuerte">${fmtK(ult.central)}</text>`;

  const tabla = tablaHTML(['Fin de mes', 'Bajo', 'Esperado', 'Alto'], proy.map((p) => [p.fin, fmt(p.bajo), fmt(p.central), fmt(p.alto)]));
  return figura('g-ahorro', aria, { h: H, body }, tabla);
}

// ---------------------------------------------------------------------
// 2. A donde se fue lo que gane: puente de un periodo entre cortes
// p: { ingresos, gastos, sinExplicar, cambio, cambioSobres }
// ---------------------------------------------------------------------
export function graficaPuente(p, aria) {
  const filas = [
    { etq: 'Ganaste', de: 0, a: p.ingresos, clase: 'g-b-ing' },
    { etq: 'Gastos anotados', de: p.ingresos, a: p.ingresos - p.gastos, clase: 'g-b-gas' },
    { etq: p.sinExplicar >= 0 ? 'Sin explicar' : 'De más', de: p.ingresos - p.gastos, a: p.ingresos - p.gastos - p.sinExplicar, clase: p.sinExplicar >= 0 ? 'g-b-fuga' : 'g-b-ing' },
    { etq: 'Te quedó', de: 0, a: p.cambio, clase: 'g-b-quedo' },
  ];
  const vals = filas.flatMap((f) => [f.de, f.a]);
  const v0 = Math.min(0, ...vals), v1 = Math.max(...vals, 1);
  const L = 112, R = 62, fila = 38, T = 6;
  const H = T + filas.length * fila + 4;
  const X = (v) => L + ((v - v0) / (v1 - v0)) * (W - L - R);
  let body = `<line x1="${X(0)}" x2="${X(0)}" y1="${T}" y2="${H - 4}" class="g-cero"/>`;
  filas.forEach((f, i) => {
    const y = T + i * fila;
    const xa = X(Math.min(f.de, f.a)), xb = X(Math.max(f.de, f.a));
    const monto = f.a - f.de;
    body += `<text x="0" y="${y + 21}" class="g-cat">${f.etq}</text>`;
    body += `<rect x="${xa}" y="${y + 8}" width="${Math.max(2, xb - xa)}" height="20" rx="3" class="${f.clase}"/>`;
    if (i > 0 && i < filas.length - 1) body += `<line x1="${X(f.de)}" x2="${X(f.de)}" y1="${y - fila + 28}" y2="${y + 8}" class="g-conector"/>`;
    body += `<text x="${xb + 6}" y="${y + 23}" class="g-val">${i === 0 || i === filas.length - 1 ? fmt(f.a) : (monto < 0 ? '−' : '+') + fmt(Math.abs(monto))}</text>`;
  });
  const tabla = tablaHTML(['Concepto', 'Monto'], [['Ganaste', fmt(p.ingresos)], ['Gastos anotados', fmt(-p.gastos)], ['Sin explicar', fmt(-p.sinExplicar)], ['Te quedó (patrimonio)', fmt(p.cambio)], ['De eso, a sobres', fmt(p.cambioSobres)]]);
  return figura('g-puente', aria, { h: H, body }, tabla);
}

// ---------------------------------------------------------------------
// 3. Que evento me paga mejor por hora: barras horizontales ordenadas
// items: [{ etq, valor, nota }]
// ---------------------------------------------------------------------
export function graficaBarras(items, aria, formato = fmt) {
  const fila = 44, H = items.length * fila + 2;
  const max = Math.max(...items.map((i) => i.valor), 1);
  const R = 70;
  let body = '';
  items.forEach((it, i) => {
    const y = i * fila;
    const w = Math.max(3, (it.valor / max) * (W - R));
    body += `<text x="0" y="${y + 14}" class="g-cat">${esc(it.etq)}<tspan class="g-nota"> · ${esc(it.nota)}</tspan></text>`;
    body += `<rect x="0" y="${y + 21}" width="${W - R}" height="12" rx="6" class="g-pista"/>`;
    body += `<rect x="0" y="${y + 21}" width="${w}" height="12" rx="6" class="${i === 0 ? 'g-b-ing' : 'g-b-gas'}"/>`;
    body += `<text x="${W}" y="${y + 32}" text-anchor="end" class="g-val ${i === 0 ? 'g-fuerte' : ''}">${formato(it.valor)}</text>`;
  });
  const tabla = tablaHTML(['Tipo', 'Valor', 'Detalle'], items.map((i) => [i.etq, formato(i.valor), i.nota]));
  return figura('g-barras-' + Math.round(max), aria, { h: H, body }, tabla);
}

// ---------------------------------------------------------------------
// 4. Que meses son flojos: columnas por mes con la linea del promedio
// meses: [{ mes:'YYYY-MM', monto, parcial }]
// ---------------------------------------------------------------------
export function graficaMeses(meses, aria) {
  const H = 190, L = 4, R = 4, T = 22, B = 24;
  const completos = meses.filter((m) => !m.parcial);
  const prom = completos.reduce((s, m) => s + m.monto, 0) / (completos.length || 1);
  const max = Math.max(...meses.map((m) => m.monto), prom) * 1.12;
  const n = meses.length, paso = (W - L - R) / n, ancho = paso * 0.66;
  const Y = (v) => T + (1 - v / max) * (H - T - B);
  const minM = completos.reduce((a, b) => (b.monto < a.monto ? b : a), completos[0]);
  const maxM = completos.reduce((a, b) => (b.monto > a.monto ? b : a), completos[0]);
  let body = '';
  meses.forEach((m, i) => {
    const x = L + i * paso + (paso - ancho) / 2;
    const clase = m.parcial ? 'g-col-parcial' : m === minM ? 'g-b-fuga' : m === maxM ? 'g-b-ing' : 'g-b-gas';
    body += `<rect x="${x}" y="${Y(m.monto)}" width="${ancho}" height="${Math.max(1, H - B - Y(m.monto))}" rx="3" class="${clase}"/>`;
    const mi = Number(m.mes.slice(5, 7)) - 1;
    body += `<text x="${x + ancho / 2}" y="${H - 8}" text-anchor="middle" class="g-eje ${m === minM || m === maxM ? 'g-fuerte' : ''}">${MESES_CORTOS[mi]}</text>`;
    if (m.parcial) body += `<text x="${x + ancho / 2}" y="${Y(m.monto) - 6}" text-anchor="middle" class="g-nota">en curso</text>`;
  });
  body += `<line x1="${L}" x2="${W - R}" y1="${Y(prom)}" y2="${Y(prom)}" class="g-prom"/>`;
  const tabla = tablaHTML(['Mes', 'Ingreso'], meses.map((m) => [m.mes + (m.parcial ? ' (en curso)' : ''), fmt(m.monto)]));
  return figura('g-meses', aria, { h: H, body }, tabla);
}