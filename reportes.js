// Reportes: temporadas (ingresos y gastos), trabajo con la agenda de FamCal y plan del mes.
// Todo son funciones puras: reciben datos y regresan numeros o SVG. La pantalla los arma en app.js.
import { MESES_LARGOS, MESES_CORTOS, sumarMeses } from './prediccion.js';
import { fmt, fmtK, figura, marcas, tablaHTML, W } from './graficas.js';

const prom = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const diasDelMes = (mes) => { const [y, m] = mes.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const dowDe = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const nomMes = (mes) => MESES_LARGOS[Number(mes.slice(5, 7)) - 1];
const sumar = (xs, f = (x) => x) => xs.reduce((s, x) => s + f(x), 0);
const pctTxt = (x) => `${Math.round(Math.abs(x) * 100)}%`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Reglas de gasto que diste: desayunos 120 por dia de clases, gasolina 300 cada ~9 dias
export const REGLAS = { desayuno: 120, gasolina: 300, diasGasolina: 9 };

// ---------------------------------------------------------------------
// Temporadas: promedio de cada mes del calendario con todo tu historial
// Ingresos = neto de tocadas + otros ingresos. Gastos = lo anotado (sin los gastos de tocada, que ya estan restados del neto)
// ---------------------------------------------------------------------
export function temporadas({ hoy, eventos, movimientos }) {
  const mesAct = hoy.slice(0, 7);
  const ing = new Map(), gas = new Map(), toc = new Map();
  const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  for (const e of eventos) { add(ing, e.fecha.slice(0, 7), e.neto); add(toc, e.fecha.slice(0, 7), 1); }
  for (const m of movimientos) add(m.tipo === 'ingreso' ? ing : gas, m.fecha.slice(0, 7), m.monto);
  const conDatos = [...new Set([...ing.keys(), ...toc.keys()])].filter((m) => m < mesAct).sort();
  if (conDatos.length < 6) return null;
  const meses = [];
  for (let m = conDatos[0]; m < mesAct; m = sumarMeses(m, 1)) meses.push(m);
  const primerGasto = [...gas.keys()].filter((m) => m < mesAct).sort()[0];
  const cal = Array.from({ length: 12 }, () => ({ ing: [], gas: [], toc: [] }));
  for (const m of meses) {
    const c = cal[Number(m.slice(5, 7)) - 1];
    c.ing.push(ing.get(m) || 0);
    c.toc.push(toc.get(m) || 0);
    if (primerGasto && m >= primerGasto) c.gas.push(gas.get(m) || 0);
  }
  const filas = cal.map((c, i) => ({ i, ing: c.ing.length ? prom(c.ing) : null, gas: c.gas.length ? prom(c.gas) : null, toc: c.toc.length ? prom(c.toc) : null, anios: c.ing.length }));
  const pIng = prom(filas.filter((f) => f.ing != null).map((f) => f.ing));
  const pGas = prom(filas.filter((f) => f.gas != null).map((f) => f.gas));
  const pToc = prom(filas.filter((f) => f.toc != null).map((f) => f.toc));
  const clase = (v, p) => (v == null || !p ? 'sin' : v >= p * 1.15 ? 'alta' : v <= p * 0.85 ? 'baja' : 'media');
  for (const f of filas) { f.cIng = clase(f.ing, pIng); f.cGas = clase(f.gas, pGas); f.dIng = pIng ? f.ing / pIng - 1 : 0; f.dGas = pGas && f.gas != null ? f.gas / pGas - 1 : 0; }
  return { filas, pIng, pGas, pToc, desde: meses[0], hasta: meses[meses.length - 1], primerGasto };
}

// Lo que te cuesta un mes normal con tus reglas (para saber si un mes flojo alcanza)
export function costoMensual({ fijos, tarjetaEstimada, presupuestoAntojos, conClases = true }) {
  const fijosMes = sumar(fijos, (f) => f.monto ?? (f.esTarjeta ? tarjetaEstimada || 0 : 0));
  const desayunos = conClases ? 21 * REGLAS.desayuno : 0;
  const gasolina = Math.round((30 / REGLAS.diasGasolina) * REGLAS.gasolina);
  const antojos = Math.round(presupuestoAntojos * 4.3);
  return { total: fijosMes + desayunos + gasolina + antojos, fijosMes, desayunos, gasolina, antojos };
}

export function recsTemporada({ temp, hoy, costo, porTocada }) {
  if (!temp) return [];
  const r = [];
  const mesAct = hoy.slice(0, 7);
  const fuertes = temp.filas.filter((f) => f.cIng === 'alta').sort((a, b) => b.dIng - a.dIng);
  const flojos = temp.filas.filter((f) => f.cIng === 'baja').sort((a, b) => a.dIng - b.dIng);
  // Los proximos 3 meses
  for (let k = 0; k <= 3; k++) {
    const m = sumarMeses(mesAct, k), f = temp.filas[Number(m.slice(5, 7)) - 1];
    if (f.ing == null) continue;
    if (f.cIng === 'baja' && k >= 1) {
      const falta = Math.max(0, Math.round((costo.total - f.ing) / 100) * 100);
      const guardar = falta || Math.round((temp.pIng - f.ing) * 0.5 / 100) * 100;
      r.push({ nivel: 'aviso', texto: `<b>${cap(nomMes(m))} suele ser flojo</b>: dejas unos ${fmt(f.ing)}, ${pctTxt(f.dIng)} menos que tu promedio. ${falta ? `Tus gastos básicos son unos ${fmt(costo.total)}, así que te faltarían ${fmt(falta)}.` : ''} Desde ahora aparta ${fmt(guardar)} en total${porTocada ? (() => { const n = Math.max(1, Math.round(guardar / porTocada)); return ` (${n === 1 ? 'una tocada' : `unas ${n} tocadas`})`; })() : ''} para no tocar los sobres ese mes.` });
    }
    if (f.cIng === 'alta' && k <= 1) {
      r.push({ nivel: 'idea', texto: `<b>${cap(nomMes(m))} es de tus meses fuertes</b> (${pctTxt(f.dIng)} arriba de tu promedio). Lo que ganes arriba de ${fmt(temp.pIng)} mándalo completo al sobre: es lo que te cubre los meses flojos.` });
    }
    if (f.cGas === 'alta' && k <= 2 && temp.pGas > 0) {
      r.push({ nivel: 'aviso', texto: `En <b>${nomMes(m)}</b> sueles anotar más gastos (${pctTxt(f.dGas)} arriba de lo normal, unos ${fmt(f.gas)}). Ponte un tope antes de que empiece.` });
    }
  }
  if (fuertes.length && flojos.length) {
    r.push({ nivel: 'idea', texto: `Tus meses fuertes son ${lista(fuertes.slice(0, 3).map((f) => MESES_LARGOS[f.i]))} y los flojos ${lista(flojos.slice(0, 3).map((f) => MESES_LARGOS[f.i]))}. En los fuertes guarda de más; en los flojos vive de lo guardado fuera de los sobres.` });
  }
  return r.slice(0, 5);
}

// ---------------------------------------------------------------------
// Trabajo: tocadas por mes (6 atras, este, 3 adelante) contra lo tipico de ese mes
// ---------------------------------------------------------------------
export function trabajo({ hoy, eventos, proximas, temp }) {
  const mesAct = hoy.slice(0, 7);
  const cols = [];
  for (let k = -6; k <= 3; k++) {
    const m = sumarMeses(mesAct, k);
    cols.push({
      mes: m,
      reales: eventos.filter((e) => e.fecha.startsWith(m)).length,
      agendadas: proximas.filter((a) => a.dia.startsWith(m)).length,
      tipico: temp?.filas[Number(m.slice(5, 7)) - 1].toc ?? null,
      futuro: m > mesAct, actual: m === mesAct,
    });
  }
  return cols;
}

// ---------------------------------------------------------------------
// Plan del mes: lo que entra, lo que sale y como repartirlo
// ---------------------------------------------------------------------
export function planMes({ hoy, eventos, movimientos, proximas, porTocada, fijos, tarjetaEstimada, presupuestoAntojos, antojosSemana, tope, ultimoCorte, porReponer, extras = [], temp }) {
  const mes = hoy.slice(0, 7), dm = diasDelMes(mes), dHoy = Number(hoy.slice(8, 10));
  const evMes = eventos.filter((e) => e.fecha.startsWith(mes));
  const ingMes = movimientos.filter((m) => m.tipo === 'ingreso' && m.fecha.startsWith(mes));
  const gasMes = movimientos.filter((m) => m.tipo === 'gasto' && m.fecha.startsWith(mes));
  const cobrado = sumar(evMes, (e) => e.neto) + sumar(ingMes, (m) => m.monto);
  const gastado = sumar(gasMes, (m) => m.monto);

  const agendadas = proximas.filter((a) => a.dia.startsWith(mes)).map((a) => ({ dia: Number(a.dia.slice(8, 10)), fecha: a.dia, titulo: a.titulo, monto: porTocada || 2100 }));   // regla: cada tocada agendada = 3 h x tarifa normal
  const extrasMes = extras
    .filter((x) => mes >= x.desde && !ingMes.some((m) => (m.fuente || m.categoria || '').toLowerCase().includes(x.nombre.toLowerCase().slice(0, 5))))
    .map((x) => ({ dia: dm, fecha: `${mes}-${String(dm).padStart(2, '0')}`, titulo: x.nombre, monto: x.monto, extra: true }));
  const porLlegar = sumar(agendadas, (a) => a.monto) + sumar(extrasMes, (x) => x.monto);

  const f = temp?.filas[Number(mes.slice(5, 7)) - 1];
  const tipicoIng = f?.ing ?? null, tipicoToc = f?.toc ?? null;
  const llevas = evMes.length + agendadas.length;
  const faltanTipicas = tipicoToc != null ? Math.max(0, Math.round(tipicoToc) - llevas) : 0;

  // Salidas que faltan (de manana a fin de mes)
  const fijosPend = fijos.filter((x) => x.prox.startsWith(mes) && !x.pagado)
    .map((x) => ({ dia: Number(x.prox.slice(8, 10)), fecha: x.prox, nombre: x.nombre, monto: x.monto ?? (x.esTarjeta ? tarjetaEstimada : null), estimado: x.monto == null }))
    .sort((a, b) => a.dia - b.dia);
  const hace14 = new Date(Date.parse(hoy + 'T12:00:00Z') - 14 * 864e5).toISOString().slice(0, 10);
  const conClases = movimientos.some((m) => m.categoria === 'escuela' && m.fecha >= hace14);
  const diasRest = [];
  for (let d = dHoy + 1; d <= dm; d++) diasRest.push(`${mes}-${String(d).padStart(2, '0')}`);
  const habiles = diasRest.filter((x) => { const w = dowDe(x); return w >= 1 && w <= 5; });
  const desayunos = conClases ? habiles.length * REGLAS.desayuno : 0;
  const cargas = Math.ceil(diasRest.length / REGLAS.diasGasolina);
  const gasolina = cargas * REGLAS.gasolina;
  const hastaDom = (7 - dowDe(hoy)) % 7;
  const antojos = Math.round(Math.max(0, presupuestoAntojos - antojosSemana) * (hastaDom ? 1 : 0) + Math.max(0, diasRest.length - hastaDom) / 7 * presupuestoAntojos);
  const colchon = ultimoCorte ? Math.max(0, tope - ultimoCorte.debito) : 0;
  const reponer = porReponer || 0;
  const fijosTotal = sumar(fijosPend, (x) => x.monto || 0);
  const diario = desayunos + gasolina + antojos;
  const compromisos = fijosTotal + diario + colchon + reponer;
  const sobre = porLlegar - compromisos;

  // Series diarias acumuladas para la grafica
  const entraDia = Array(dm + 1).fill(0), saleDia = Array(dm + 1).fill(0);
  for (const e of evMes) entraDia[Number(e.fecha.slice(8, 10))] += e.neto;
  for (const m of ingMes) entraDia[Number(m.fecha.slice(8, 10))] += m.monto;
  for (const m of gasMes) saleDia[Number(m.fecha.slice(8, 10))] += m.monto;
  const entraProy = Array(dm + 1).fill(0), saleProy = Array(dm + 1).fill(0);
  for (const a of [...agendadas, ...extrasMes]) entraProy[Math.max(a.dia, dHoy)] += a.monto;
  for (const x of fijosPend) saleProy[x.dia] += x.monto || 0;
  diasRest.forEach((x, i) => {
    const d = Number(x.slice(8, 10)), w = dowDe(x);
    if (conClases && w >= 1 && w <= 5) saleProy[d] += REGLAS.desayuno;
    if (i % REGLAS.diasGasolina === 0) saleProy[d] += REGLAS.gasolina;
    saleProy[d] += antojos / diasRest.length;
  });
  const serie = { dm, dHoy, entra: [], sale: [] };
  let e = 0, s = 0;
  for (let d = 1; d <= dm; d++) {
    if (d <= dHoy) { e += entraDia[d]; s += saleDia[d]; }
    if (d >= dHoy) { e += entraProy[d]; s += saleProy[d]; }
    serie.entra.push({ d, v: e, real: d <= dHoy && entraProy[d] === 0 });
    serie.sale.push({ d, v: s, real: d <= dHoy });
  }

  // Que tocada cubre cada pago fijo
  const flujo = [...agendadas, ...extrasMes].sort((a, b) => a.dia - b.dia);
  const cobertura = [];
  let bolsa = 0, i = 0;
  for (const fx of fijosPend) {
    if (!fx.monto) { cobertura.push({ ...fx, sinMonto: true }); continue; }
    let cubre = null;
    while (i < flujo.length && flujo[i].dia <= fx.dia) { bolsa += flujo[i].monto; if (!cubre && bolsa >= fx.monto) cubre = flujo[i]; i++; }
    if (!cubre && bolsa >= fx.monto) cubre = flujo[i - 1];
    cobertura.push({ ...fx, cubre, falta: bolsa >= fx.monto ? 0 : fx.monto - Math.max(0, bolsa) });
    bolsa -= fx.monto;
  }

  return {
    mes, dm, dHoy, cobrado, gastado, cobradas: evMes.length, agendadas, extrasMes, porLlegar, esperado: cobrado + porLlegar,
    tipicoIng, tipicoToc, llevas, faltanTipicas, fijosPend, conClases, desayunos, habiles: habiles.length, gasolina, cargas, antojos,
    colchon, tope, reponer, fijosTotal, diario, compromisos, sobre, serie, cobertura, clase: f?.cIng ?? 'sin', dIng: f?.dIng ?? 0, porTocada,
  };
}

export function recsMes({ plan, temp, costo, hoy }) {
  const r = [];
  const p = plan;
  for (const c of p.cobertura.slice(0, 4)) {
    if (c.sinMonto) { r.push({ nivel: 'aviso', texto: `El <b>${c.dia}</b> pagas ${esc(c.nombre.toLowerCase())}. Revisa cuánto debes y apártalo antes; no lo puedo calcular.` }); continue; }
    if (c.cubre) {
      r.push({ nivel: 'idea', texto: `${c.cubre.extra ? `Lo de ${esc(c.cubre.titulo)}` : `La tocada del <b>${c.cubre.dia}</b>`} cubre ${esc(c.nombre.toLowerCase())} del ${c.dia}${c.estimado ? ' (monto estimado)' : ''}: en cuanto cobres aparta <b>${fmt(c.monto)}</b>.` });
    } else {
      r.push({ nivel: 'urgente', texto: `Antes del <b>${c.dia}</b> no tienes tocadas que alcancen para ${esc(c.nombre.toLowerCase())}: faltan <b>${fmt(c.falta)}</b>. Si no lo tienes ya apartado, tómalo de cartera o débito, no de los sobres.` });
    }
  }
  if (p.sobre < 0) {
    const semanas = Math.max(1, (p.dm - p.dHoy) / 7);
    const n = Math.ceil(-p.sobre / (p.porTocada || 2100));
    const antojoSem = Math.round((p.antojos + p.sobre) / semanas / 50) * 50;
    const busca = `busca ${n} tocada${n === 1 ? '' : 's'} más`;
    r.push({ nivel: 'urgente', texto: `Lo que tienes agendado no alcanza para lo que falta pagar este mes: faltan <b>${fmt(-p.sobre)}</b>. ${antojoSem >= 100 ? `Baja los antojos a ${fmt(antojoSem)} por semana o ${busca}.` : `${busca.charAt(0).toUpperCase() + busca.slice(1)} o usa lo que tengas fuera de los sobres; recortar antojos no alcanza.`}` });
  } else if (p.porLlegar > 0) {
    r.push({ nivel: 'idea', texto: `Si todo sale como está agendado, te sobran <b>${fmt(p.sobre)}</b> para el sobre. Mándalos el día que cobres la última tocada, no al final del mes.` });
  }
  if (p.faltanTipicas > 0 && p.tipicoToc != null) {
    r.push({ nivel: 'aviso', texto: `Llevas ${p.llevas} tocadas entre cobradas y agendadas; un ${nomMes(p.mes)} normal tiene unas ${Math.round(p.tipicoToc)}. Si salen las ${p.faltanTipicas} que faltan serían ~${fmt(p.faltanTipicas * (p.porTocada || 2100))} más.` });
  }
  if (temp) {
    const sig = sumarMeses(p.mes, 1), fs = temp.filas[Number(sig.slice(5, 7)) - 1];
    if (fs.cIng === 'baja' && fs.ing != null) {
      const guardar = Math.max(0, Math.round((costo.total - fs.ing) / 100) * 100);
      r.push({ nivel: 'aviso', texto: `${cap(nomMes(sig))} suele ser flojo (unos ${fmt(fs.ing)}). ${guardar ? `De lo que sobre este mes, deja <b>${fmt(guardar)}</b> fuera de los sobres para cubrir tus gastos básicos de ${nomMes(sig)}.` : 'Aun así alcanza para tus gastos básicos.'}` });
    }
  }
  if (p.colchon > 0) r.push({ nivel: 'aviso', texto: `En tu último corte el débito estaba abajo de tu colchón de ${fmt(p.tope)}: con la primera tocada pon <b>${fmt(p.colchon)}</b> en la tarjeta.` });
  if (!p.conClases && p.habiles) r.push({ nivel: 'idea', texto: 'No conté desayunos de la escuela porque no has anotado ninguno en dos semanas (¿vacaciones?).' });
  return r;
}

// ---------------------------------------------------------------------
// Graficas
// ---------------------------------------------------------------------
const INI = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

// Temporada: 12 columnas (ene..dic) con el promedio de cada mes; fuertes en verde, flojos en ambar
export function graficaTemporada({ filas, campo, clase, promedio, mesActual, aria, id }) {
  const H = 170, L = 40, R = 6, T = 10, B = 30;
  const vals = filas.map((f) => f[campo]).filter((v) => v != null);
  if (!vals.length) return '';
  const y1 = Math.max(...vals) * 1.08;
  const Y = (v) => T + (1 - v / y1) * (H - T - B);
  const paso = (W - L - R) / 12, bw = paso * 0.62;
  let body = marcas(0, y1, 3).map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="g-grid"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" class="g-eje">${fmtK(v)}</text>`).join('');
  const act = Number(mesActual.slice(5, 7)) - 1;
  filas.forEach((f, i) => {
    const x = L + i * paso + (paso - bw) / 2, v = f[campo];
    if (v != null) {
      const cls = f[clase] === 'alta' ? 'g-t-alta' : f[clase] === 'baja' ? 'g-t-baja' : 'g-t-media';
      body += `<rect x="${x}" y="${Y(v)}" width="${bw}" height="${Math.max(1, Y(0) - Y(v))}" rx="4" class="${cls}"/>`;
    }
    body += `<text x="${x + bw / 2}" y="${H - 14}" text-anchor="middle" class="g-eje${i === act ? ' g-fuerte' : ''}">${INI[i]}</text>`;
    if (i === act) body += `<circle cx="${x + bw / 2}" cy="${H - 4}" r="2.5" class="g-punto"/>`;
  });
  body += `<line x1="${L}" x2="${W - R}" y1="${Y(promedio)}" y2="${Y(promedio)}" class="g-prom"/>`;
  body += `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" class="g-cero"/>`;
  const tabla = tablaHTML(['Mes', 'Promedio', 'vs. normal', 'Años'], filas.filter((f) => f[campo] != null).map((f) => [MESES_LARGOS[f.i], fmt(f[campo]), `${f[campo] >= promedio ? '+' : '−'}${pctTxt(f[campo] / promedio - 1)}`, String(f.anios)]));
  return figura(id, aria, { h: H, body }, tabla);
}

// Trabajo: tocadas por mes; pasadas solidas, agendadas con contorno, marca de lo tipico
export function graficaTrabajo(cols, aria) {
  const H = 180, L = 26, R = 6, T = 18, B = 26;
  const y1 = Math.max(4, ...cols.map((c) => Math.max(c.reales + c.agendadas, c.tipico || 0))) * 1.12;
  const Y = (v) => T + (1 - v / y1) * (H - T - B);
  const paso = (W - L - R) / cols.length, bw = paso * 0.6;
  let body = marcas(0, y1, 3).map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="g-grid"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" class="g-eje">${Math.round(v)}</text>`).join('');
  cols.forEach((c, i) => {
    const x = L + i * paso + (paso - bw) / 2, cx = x + bw / 2;
    const r = c.futuro ? 0 : c.reales;
    if (r) body += `<rect x="${x}" y="${Y(r)}" width="${bw}" height="${Y(0) - Y(r)}" rx="3" class="${c.actual ? 'g-b-ing' : 'g-t-media'}"/>`;
    if (c.agendadas) body += `<rect x="${x + 1}" y="${Y(r + c.agendadas) + 1}" width="${bw - 2}" height="${Math.max(0, Y(r) - Y(r + c.agendadas) - 2)}" rx="3" class="g-agendada"/>`;
    if (c.tipico != null && (c.futuro || c.actual)) body += `<line x1="${x - 3}" x2="${x + bw + 3}" y1="${Y(c.tipico)}" y2="${Y(c.tipico)}" class="g-tipico"/>`;
    if (c.futuro || c.actual) body += `<text x="${cx}" y="${Y(r + c.agendadas) - 5}" text-anchor="middle" class="g-etq">${r + c.agendadas}</text>`;
    body += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="g-eje${c.actual ? ' g-fuerte' : ''}">${MESES_CORTOS[Number(c.mes.slice(5, 7)) - 1]}</text>`;
  });
  body += `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" class="g-cero"/>`;
  const tabla = tablaHTML(['Mes', 'Tocadas', 'Agendadas', 'Normal'], cols.map((c) => [`${MESES_LARGOS[Number(c.mes.slice(5, 7)) - 1]} ${c.mes.slice(0, 4)}`, c.futuro ? '—' : String(c.reales), String(c.agendadas), c.tipico != null ? c.tipico.toFixed(1) : '—']));
  return figura('g-trabajo', aria, { h: H, body }, tabla);
}

// Agenda: 3 meses en renglones, un punto por tocada (lleno = ya fue, aro = agendada)
export function graficaAgenda({ hoy, eventos, proximas, meses = 3 }) {
  const L = 34, R = 4, fila = 30, T = 16;
  const mes0 = hoy.slice(0, 7), lista = Array.from({ length: meses }, (_, k) => sumarMeses(mes0, k));
  const H = T + lista.length * fila + 4, celda = (W - L - R) / 31;
  let body = [1, 8, 15, 22, 29].map((d) => `<text x="${L + (d - 0.5) * celda}" y="10" text-anchor="middle" class="g-eje">${d}</text>`).join('');
  const filasTabla = [];
  lista.forEach((m, k) => {
    const y = T + k * fila + fila / 2, dm = diasDelMes(m);
    body += `<text x="0" y="${y + 4}" class="g-cat">${MESES_CORTOS[Number(m.slice(5, 7)) - 1]}</text>`;
    for (let d = 1; d <= dm; d++) {
      const iso = `${m}-${String(d).padStart(2, '0')}`, w = dowDe(iso), cx = L + (d - 0.5) * celda;
      if (w === 5 || w === 6 || w === 0) body += `<rect x="${cx - celda / 2}" y="${y - 11}" width="${celda}" height="22" class="g-finde"/>`;
      if (iso === hoy) body += `<rect x="${cx - celda / 2 + 0.5}" y="${y - 11}" width="${celda - 1}" height="22" rx="3" class="g-hoy-dia"/>`;
      const fue = eventos.filter((e) => e.fecha === iso).length, ag = proximas.filter((a) => a.dia === iso);
      if (fue) body += `<circle cx="${cx}" cy="${y}" r="3.6" class="g-punto"/>`;
      if (ag.length) body += `<circle cx="${cx}" cy="${y}" r="3.4" class="g-aro"/>`;
      if (fue || ag.length) filasTabla.push([iso, ag.length ? ag.map((a) => a.titulo).join(', ') : `${fue} registrada${fue > 1 ? 's' : ''}`, ag.length ? 'Agendada' : 'Ya fue']);
    }
  });
  const aria = `Tocadas de ${lista.map(nomMes).join(', ')}: ${filasTabla.length} fechas`;
  return figura('g-agenda', aria, { h: H, body }, filasTabla.length ? tablaHTML(['Fecha', 'Qué', 'Estado'], filasTabla) : '');
}

// Mes: dinero que entra contra el que sale, dia por dia (real solido, esperado punteado)
export function graficaMes(serie, aria) {
  const H = 200, L = 42, R = 56, T = 14, B = 24;
  const { dm, dHoy } = serie;
  const y1 = Math.max(1000, ...serie.entra.map((p) => p.v), ...serie.sale.map((p) => p.v)) * 1.08;
  const X = (d) => L + ((d - 1) / (dm - 1)) * (W - L - R);
  const Y = (v) => T + (1 - v / y1) * (H - T - B);
  let body = marcas(0, y1, 3).map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="g-grid"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" class="g-eje">${fmtK(v)}</text>`).join('');
  [1, 8, 15, 22, dm].forEach((d) => { body += `<text x="${X(d)}" y="${H - 6}" text-anchor="middle" class="g-eje">${d}</text>`; });
  const escalon = (pts) => pts.map((p, i) => (i ? `H${X(p.d)}V${Y(p.v)}` : `M${X(p.d)},${Y(p.v)}`)).join('');
  const partir = (pts) => [pts.filter((p) => p.d <= dHoy), pts.filter((p) => p.d >= dHoy)];
  const [eR, eP] = partir(serie.entra), [sR, sP] = partir(serie.sale);
  body += `<line x1="${X(dHoy)}" x2="${X(dHoy)}" y1="${T}" y2="${Y(0)}" class="g-conector"/><text x="${X(dHoy)}" y="${T - 3}" text-anchor="middle" class="g-nota">Hoy</text>`;
  if (sR.length > 1) body += `<path d="${escalon(sR)}" class="g-sale"/>`;
  if (sP.length > 1) body += `<path d="${escalon(sP)}" class="g-sale g-esperado"/>`;
  if (eR.length > 1) body += `<path d="${escalon(eR)}" class="g-entra"/>`;
  if (eP.length > 1) body += `<path d="${escalon(eP)}" class="g-entra g-esperado"/>`;
  const fe = serie.entra[serie.entra.length - 1].v, fs = serie.sale[serie.sale.length - 1].v;
  let ye = Y(fe) + 4, ys = Y(fs) + 4;
  if (Math.abs(ye - ys) < 26) { if (ye <= ys) { ye -= 7; ys += 7; } else { ye += 7; ys -= 7; } }
  body += `<text x="${W - R + 6}" y="${ye - 6}" class="g-nota">Entra</text><text x="${W - R + 6}" y="${ye + 7}" class="g-etq g-t-entra">${fmtK(fe)}</text>`;
  body += `<text x="${W - R + 6}" y="${ys - 6}" class="g-nota">Sale</text><text x="${W - R + 6}" y="${ys + 7}" class="g-etq g-t-sale">${fmtK(fs)}</text>`;
  body += `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" class="g-cero"/>`;
  const tabla = tablaHTML(['Día', 'Entra (acumulado)', 'Sale (acumulado)'], serie.entra.filter((p, i) => i % 3 === 0 || p.d === dm || p.d === dHoy).map((p) => [String(p.d), fmt(p.v), fmt(serie.sale[p.d - 1].v)]));
  return figura('g-mes', aria, { h: H, body }, tabla);
}

// Reparto: una barra con a donde va cada peso que falta cobrar
export function barraReparto(p) {
  const partes = [
    { k: 'fijos', etq: 'Pagos fijos', v: p.fijosTotal, det: p.fijosPend.filter((x) => x.monto).map((x) => `${x.nombre} (${x.dia})`).join(', ') },
    { k: 'diario', etq: 'Gastos del día', v: p.diario, det: [p.desayunos ? `desayunos ${fmt(p.desayunos)}` : '', `gasolina ${fmt(p.gasolina)} (${p.cargas} carga${p.cargas === 1 ? '' : 's'})`, `antojos ${fmt(p.antojos)}`].filter(Boolean).join(', ') },
    { k: 'colchon', etq: 'Colchón y sobres por reponer', v: p.colchon + p.reponer, det: [p.colchon ? `débito ${fmt(p.colchon)}` : '', p.reponer ? `reponer ${fmt(p.reponer)}` : ''].filter(Boolean).join(', ') },
    { k: 'sobre', etq: p.sobre >= 0 ? 'Para el sobre' : 'Te falta', v: Math.abs(p.sobre), det: '' },
  ].filter((x) => x.v > 0);
  const total = Math.max(p.porLlegar, p.compromisos);
  return `<div class="reparto" role="img" aria-label="${esc(partes.map((x) => `${x.etq} ${fmt(x.v)}`).join(', '))}">${partes.map((x) => `<i class="r-${x.k}${x.k === 'sobre' && p.sobre < 0 ? ' r-falta' : ''}" style="flex:${x.v / total}"></i>`).join('')}</div>
  <div class="lista reparto-lista">${partes.map((x) => `<div class="row"><span><span class="punto r-${x.k}${x.k === 'sobre' && p.sobre < 0 ? ' r-falta' : ''}"></span>${x.etq}${x.det ? `<small class="sub">${esc(x.det)}</small>` : ''}</span><b class="${x.k === 'sobre' ? (p.sobre < 0 ? 'neg' : 'pos') : ''}">${fmt(x.v)}</b></div>`).join('')}</div>`;
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function lista(xs) { return xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`; }