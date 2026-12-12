// Predicciones y recomendaciones. Funciones puras: no llaman a Supabase.
//
// Idea del modelo (explicable en una frase):
//   ahorro futuro = (lo que sueles ganar en ese mes) x (la parte de tus ingresos que de verdad llega a los sobres)
//
// - "Lo que sueles ganar" sale de tu historial por mes, ajustado por temporada (diciembre alto, enero bajo).
// - "La parte que llega a los sobres" (tasa) sale de tus cortes: cuanto crecieron los sobres / cuanto ganaste en ese tiempo.
//   Mientras no haya 2 cortes separados por 14 dias o mas, se usa la tasa inicial de config.js.
// - El rango bajo/alto usa un mes flojo (percentil 25) y un mes bueno (percentil 75) de los ultimos 12 meses.

export const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const mesDe = (iso) => iso.slice(0, 7);
export function sumarMeses(mes, n) {
  const [y, m] = mes.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
const diasDelMes = (mes) => { const [y, m] = mes.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const promedio = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
function percentil(xs, p) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

// ingresos: [{ fecha:'YYYY-MM-DD', monto }]  (eventos con su neto + movimientos de ingreso)
export function ingresosPorMes(ingresos) {
  const m = new Map();
  for (const x of ingresos) m.set(mesDe(x.fecha), (m.get(mesDe(x.fecha)) || 0) + x.monto);
  return m;
}

// Ultimos 12 meses completos antes del mes actual (los meses sin registros cuentan como 0 solo si hay datos antes y despues)
export function ultimos12(porMes, mesActual) {
  const meses = [...porMes.keys()].sort();
  if (!meses.length) return [];
  const primero = meses[0];
  const r = [];
  for (let k = 12; k >= 1; k--) {
    const mes = sumarMeses(mesActual, -k);
    if (mes < primero) continue;
    r.push({ mes, monto: porMes.get(mes) || 0 });
  }
  return r;
}

// Factor de temporada por mes del ano (1 = mes promedio), encogido hacia 1 porque hay pocos anos de historia
export function factoresTemporada(porMes, mesActual) {
  const completos = [...porMes.entries()].filter(([mes]) => mes < mesActual);
  const general = promedio(completos.map(([, v]) => v));
  const f = Array(12).fill(1);
  if (!general) return f;
  for (let m = 0; m < 12; m++) {
    const vals = completos.filter(([mes]) => Number(mes.slice(5, 7)) === m + 1).map(([, v]) => v);
    if (vals.length) f[m] = 0.5 * (promedio(vals) / general) + 0.5;
  }
  return f;
}

// Tasa de ahorro medida con cortes: crecimiento de los sobres / ingresos capturados en ese lapso (ultimas 12 semanas)
// cortes: [{ fecha (timestamp), total_sobres }]; ingresosConHora: [{ creado_en, monto }]
export function tasaDesdeCortes(cortes, ingresosConHora) {
  const cs = [...cortes].sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  if (cs.length < 2) return null;
  const ultimo = cs[cs.length - 1];
  const limite = new Date(new Date(ultimo.fecha).getTime() - 84 * 864e5).toISOString();
  const primero = cs.find((c) => c.fecha >= limite) || cs[0];
  const dias = (new Date(ultimo.fecha) - new Date(primero.fecha)) / 864e5;
  if (primero === ultimo || dias < 14) return null;
  const ing = ingresosConHora.filter((x) => x.creado_en > primero.fecha && x.creado_en <= ultimo.fecha).reduce((s, x) => s + x.monto, 0);
  if (ing <= 0) return null;
  const crecimiento = ultimo.total_sobres - primero.total_sobres;
  return { tasa: Math.max(0, Math.min(1, crecimiento / ing)), dias: Math.round(dias), ingresos: ing, crecimiento };
}

// Proyeccion mensual de los sobres.
// opts: { hoy, ahorroActual, porMes, tasa, extras: [{ desde:'YYYY-MM', monto }], meses: 6, meta }
export function proyectar({ hoy, ahorroActual, porMes, tasa, extras = [], meses = 6, meta = null }) {
  const mesActual = mesDe(hoy);
  const base = ultimos12(porMes, mesActual).map((x) => x.monto);
  const centro = promedio(base), bajo = percentil(base, 0.25), alto = percentil(base, 0.75);
  const fac = factoresTemporada(porMes, mesActual);
  const extraEn = (mes) => extras.filter((e) => mes >= e.desde).reduce((s, e) => s + e.monto, 0);

  const puntos = [];
  let c = ahorroActual, b = ahorroActual, a = ahorroActual;
  // Lo que falta del mes actual
  const resto = (diasDelMes(mesActual) - Number(hoy.slice(8, 10))) / diasDelMes(mesActual);
  for (let k = 0; k <= meses; k++) {
    const mes = sumarMeses(mesActual, k);
    const f = fac[Number(mes.slice(5, 7)) - 1];
    const peso = k === 0 ? resto : 1;
    const ex = extraEn(mes);
    c += tasa * (centro * f + ex) * peso;
    b += tasa * (bajo * f + ex) * peso;
    a += tasa * (alto * f + ex) * peso;
    puntos.push({ mes, fin: `${mes}-${String(diasDelMes(mes)).padStart(2, '0')}`, central: c, bajo: b, alto: a, ingresoEsperado: centro * f + ex });
  }

  let llegada = null;
  if (meta && meta > ahorroActual) {
    const cuando = (campo) => {
      let v = ahorroActual;
      for (let k = 0; k <= 60; k++) {
        const mes = sumarMeses(mesActual, k);
        const f = fac[Number(mes.slice(5, 7)) - 1];
        const ing = (campo === 'central' ? centro : campo === 'bajo' ? bajo : alto) * f + extraEn(mes);
        v += tasa * ing * (k === 0 ? resto : 1);
        if (v >= meta) return mes;
      }
      return null;
    };
    llegada = { central: cuando('central'), pronto: cuando('alto'), tarde: cuando('bajo') };
  }
  return { puntos, ingresoMensual: { centro, bajo, alto }, factores: fac, llegada };
}

const fmt = (n) => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n || 0)).toLocaleString('es-MX');
const nombreMes = (mes) => MESES_LARGOS[Number(mes.slice(5, 7)) - 1];

// Recomendaciones ordenadas por urgencia. Cada una: { nivel: 'urgente'|'aviso'|'idea', texto }
export function recomendaciones({ hoy, fijos, antojos, presupuesto, ultimoCorte, periodo, tope, pendientesFijos, porReponer, porMes, tasa }) {
  const r = [];

  for (const f of fijos.filter((x) => !x.pagado && !x.esTarjeta && x.monto && x.dias <= (x.dias_aviso ?? 3))) {
    const cuando = f.dias === 0 ? 'hoy' : f.dias === 1 ? 'mañana' : `en ${f.dias} días`;
    r.push({ nivel: 'urgente', texto: `Separa ${fmt(f.monto)} para ${f.nombre.toLowerCase()}: se paga ${cuando}.` });
  }

  const diasRestantes = 7 - ((new Date(hoy + 'T12:00:00Z').getUTCDay() + 6) % 7);
  if (antojos > presupuesto) {
    r.push({ nivel: 'aviso', texto: `Llevas ${fmt(antojos - presupuesto)} de antojos por encima de tus ${fmt(presupuesto)} de la semana.` });
  } else if (antojos >= presupuesto * 0.8) {
    r.push({ nivel: 'aviso', texto: `Te quedan ${fmt(presupuesto - antojos)} de antojos para ${diasRestantes} ${diasRestantes === 1 ? 'día' : 'días'}.` });
  }

  if (ultimoCorte) {
    const excedente = ultimoCorte.debito - tope - pendientesFijos;
    if (excedente >= 200) r.push({ nivel: 'idea', texto: `Pasa ${fmt(excedente)} del débito a los sobres: ya apartaste ${fmt(tope)} para imprevistos y ${fmt(pendientesFijos)} de fijos próximos.` });
  }

  if (periodo && periodo.ingresos > 0 && periodo.sinExplicar > 0) {
    const pct = periodo.sinExplicar / periodo.ingresos;
    if (pct >= 0.15) r.push({ nivel: 'aviso', texto: `En tu último corte salieron ${fmt(periodo.sinExplicar)} sin anotar, el ${Math.round(pct * 100)}% de lo que ganaste. Anota delivery y comida el mismo día.` });
  }

  if (porReponer > 0) r.push({ nivel: 'idea', texto: `Te faltan ${fmt(porReponer)} para reponer lo que sacaste de los sobres.` });

  // Temporada: si el mes que viene suele ser flojo, guardar de mas este mes
  const mesActual = hoy.slice(0, 7);
  const sig = sumarMeses(mesActual, 1);
  const fac = factoresTemporada(porMes, mesActual);
  const base = promedio(ultimos12(porMes, mesActual).map((x) => x.monto));
  const fSig = fac[Number(sig.slice(5, 7)) - 1];
  if (base > 0 && fSig < 0.9) {
    const antes = [...porMes.entries()].filter(([m]) => m.slice(5, 7) === sig.slice(5, 7) && m < mesActual).map(([, v]) => v);
    const caida = base * (1 - fSig);
    r.push({
      nivel: 'idea',
      texto: `${nombreMes(sig)[0].toUpperCase() + nombreMes(sig).slice(1)} suele ser flojo${antes.length ? ` (ganaste ${antes.map(fmt).join(' y ')} en ${antes.length === 1 ? 'ese mes' : 'esos meses'})` : ''}. Guarda unos ${fmt(caida * tasa)} extra este mes para no frenar tu ahorro.`,
    });
  }
  return r;
}

// ---------------------------------------------------------------------
// Prediccion por tocadas: ahorro = tasa x (tocadas del mes x pago por tocada + ingresos fijos)
// - pago por tocada = horas minimas x tarifa por hora (ej. 3 h x $700 = $2,100)
// - tocadas del mes = las agendadas en FamCal o las que sueles tener ese mes (lo que sea mayor)
// - rango: mes flojo (percentil 25) y mes bueno (percentil 75) de tus ultimos 12 meses
// eventosPorMes: Map 'YYYY-MM' -> numero de eventos registrados
// agendaPorMes: Map 'YYYY-MM' -> tocadas de FamCal que faltan por pasar (o cobrar) en ese mes
// ---------------------------------------------------------------------
export function proyectarTocadas({ hoy, ahorroActual, tasa, porTocada, eventosPorMes, agendaPorMes = new Map(), extras = [], meses = 6, meta = null }) {
  const mesActual = hoy.slice(0, 7);
  const hist = ultimos12(eventosPorMes, mesActual).map((x) => x.monto);
  const centro = promedio(hist), bajo = percentil(hist, 0.25), alto = percentil(hist, 0.75);
  const fac = factoresTemporada(eventosPorMes, mesActual);
  const extraEn = (mes) => extras.filter((e) => mes >= e.desde).reduce((s, e) => s + e.monto, 0);
  const resto = (diasDelMes(mesActual) - Number(hoy.slice(8, 10))) / diasDelMes(mesActual);

  // Tocadas esperadas en un mes: lo agendado o lo usual (ajustado por temporada), lo que sea mayor
  const tocadas = (mes, k, base) => {
    const f = fac[Number(mes.slice(5, 7)) - 1];
    const usual = base * f * (k === 0 ? resto : 1);
    return Math.max(agendaPorMes.get(mes) || 0, usual);
  };

  const puntos = [];
  let c = ahorroActual, b = ahorroActual, a = ahorroActual;
  for (let k = 0; k <= meses; k++) {
    const mes = sumarMeses(mesActual, k);
    const ex = extraEn(mes) * (k === 0 ? resto : 1);
    const nC = tocadas(mes, k, centro), nB = tocadas(mes, k, bajo), nA = tocadas(mes, k, alto);
    c += tasa * (nC * porTocada + ex);
    b += tasa * (nB * porTocada + ex);
    a += tasa * (nA * porTocada + ex);
    puntos.push({ mes, fin: `${mes}-${String(diasDelMes(mes)).padStart(2, '0')}`, central: c, bajo: b, alto: a, tocadas: nC, agendadas: agendaPorMes.get(mes) || 0, ingresoEsperado: nC * porTocada + ex });
  }

  let llegada = null;
  if (meta && meta > ahorroActual) {
    const cuando = (base) => {
      let v = ahorroActual;
      for (let k = 0; k <= 60; k++) {
        const mes = sumarMeses(mesActual, k);
        v += tasa * (tocadas(mes, k, base) * porTocada + extraEn(mes) * (k === 0 ? resto : 1));
        if (v >= meta) return mes;
      }
      return null;
    };
    llegada = { central: cuando(centro), pronto: cuando(alto), tarde: cuando(bajo) };
  }
  return { puntos, tocadasMes: { centro, bajo, alto }, ingresoMensual: { centro: centro * porTocada, bajo: bajo * porTocada, alto: alto * porTocada }, factores: fac, llegada };
}