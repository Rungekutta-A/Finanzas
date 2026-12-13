// Mis Finanzas: eventos de musica, gastos, cortes, sobres, calendario, analisis y predicciones.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, TASA_AHORRO_INICIAL, INGRESOS_FUTUROS } from './config.js';
import { ingresosPorMes, ultimos12, tasaDesdeCortes, proyectar, proyectarTocadas, recomendaciones, MESES_LARGOS, sumarMeses } from './prediccion.js';
import { graficaAhorro, graficaPuente, graficaBarras, graficaMeses, fmt, fmtK } from './graficas.js';
import { temporadas, costoMensual, recsTemporada, trabajo, planMes, recsMes, graficaTemporada, graficaTrabajo, graficaAgenda, graficaMes, barraReparto } from './reportes.js';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------
const TZ = 'America/Mexico_City';
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const main = $('#main');
const num = (v) => { const n = Number(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };
const entero = (v) => Math.round(num(v));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const aFecha = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const aISO = (dt) => dt.toISOString().slice(0, 10);
const sumarDias = (iso, n) => { const d = aFecha(iso); d.setUTCDate(d.getUTCDate() + n); return aISO(d); };
const diaSemana = (iso) => aFecha(iso).getUTCDay();
const lunesDe = (iso) => sumarDias(iso, -((diaSemana(iso) + 6) % 7));
const diasEntre = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 864e5);
const fechaDeTs = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(ts));
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fechaCorta = (iso) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1]}`;
const mesLargo = (mes) => `${MESES_LARGOS[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;
const pct = (x) => `${Math.round(x * 100)}%`;

function proximaFecha(dia, desde) {
  const d = aFecha(desde);
  let y = d.getUTCFullYear(), m = d.getUTCMonth();
  for (let i = 0; i < 3; i++) {
    const ult = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const c = aISO(new Date(Date.UTC(y, m, Math.min(dia, ult))));
    if (c >= desde) return c;
    m++; if (m > 11) { m = 0; y++; }
  }
}

// Iconos SVG propios (trazo 2, 24x24); decorativos junto a texto visible
const P = {
  inicio: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  mas: '<circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/>',
  analisis: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  corte: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
  ajustes: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  musica: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  gasto: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/>',
  ingreso: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 21h16"/>',
  sobre: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m2 7 10 7 10-7"/>',
  urgente: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>',
  aviso: '<circle cx="12" cy="12" r="10"/><path d="M12 8v5M12 16h.01"/>',
  idea: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3z"/>',
  izq: '<path d="m15 18-6-6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  der: '<path d="m9 18 6-6-6-6"/>',
  borrar: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  quitar: '<path d="M6 6l12 12M18 6 6 18"/>',
};
const ico = (n, extra = '') => `<svg class="i ${extra}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[n]}</svg>`;

let toastTimer;
function aviso(texto, error = false) {
  const t = $('#toast');
  t.textContent = texto;
  t.className = 'toast glass' + (error ? ' error' : '');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, error ? 6000 : 2500);
}
function errorAmable(err) {
  const m = err?.message || String(err);
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sin conexión. Revisa tu señal e inténtalo de nuevo.';
  if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/Email not confirmed/i.test(m)) return 'Confirma tu correo con el enlace que te llegó y vuelve a entrar.';
  return m;
}
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }

// Error junto al campo (no solo arriba)
function marcarError(input, texto) {
  const campo = input.closest('.campo') || input.parentElement;
  let e = campo.querySelector('.error');
  if (!e) { e = document.createElement('p'); e.className = 'error'; e.id = input.id + '-error'; campo.appendChild(e); }
  e.textContent = texto;
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', e.id);
  input.focus();
  input.addEventListener('input', () => { e.remove(); input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }, { once: true });
}

const campo = (id, etiqueta, attrs = '', ayuda = '') =>
  `<div class="campo"><label for="${id}">${etiqueta}</label><input id="${id}" name="${id}" ${attrs}>${ayuda ? `<span class="ayuda">${ayuda}</span>` : ''}</div>`;
const campoDinero = (id, etiqueta, ayuda = '', valor = '') =>
  campo(id, etiqueta, `class="dinero" inputmode="numeric" autocomplete="off" placeholder="$0" value="${valor}"`, ayuda);
const chips = (nombre, etiqueta, opciones, valor) =>
  `<fieldset class="chips"><legend>${etiqueta}</legend>${opciones.map(([v, t]) => `<label><input type="radio" name="${nombre}" value="${v}" ${v === valor ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</fieldset>`;

const TIPOS_EVENTO = [['normal', 'Evento normal'], ['playa', 'Playa'], ['wipa', 'Wipa'], ['grabacion', 'Grabación']];
const CONCEPTOS_EVENTO = [['gasolina', 'Gasolina'], ['comida', 'Comida'], ['musicos', 'Pago a músicos'], ['otro', 'Otro']];
const CATEGORIAS_GASTO = [['comida', 'Comida'], ['delivery', 'Delivery'], ['antojos', 'Antojos'], ['escuela', 'Desayuno escuela'], ['gasolina', 'Gasolina'], ['auto', 'Auto'], ['casa', 'Casa'], ['personal', 'Personal'], ['fijos', 'Pago fijo'], ['otro', 'Otro']];
const ANTOJO = ['delivery', 'antojos'];
const MEDIOS = [['debito', 'Débito'], ['cartera', 'Cartera'], ['credito', 'Crédito']];
const FUENTES = [['beca', 'Beca'], ['dantukisoft', 'Dantukisoft'], ['otro', 'Otro']];
const nombreDe = (lista, v) => (lista.find(([k]) => k === v) || [v, v])[1];

// ---------------------------------------------------------------------
// Guardado sin internet
// Todo registro nuevo entra primero a una cola en el telefono, con su propio id.
// La cola se sube en orden cuando hay senal; si un envio se repite, el id evita duplicados.
// Los datos de la ultima carga se guardan para poder ver la app sin senal.
// ---------------------------------------------------------------------
const COLA = 'cola-v1', FALLIDOS = 'cola-fallidos-v1', CACHE = 'cache-datos-v1';
const leerLocal = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const guardarLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
const esErrorDeRed = (e) => !navigator.onLine || /fetch|network|load failed|timeout|offline/i.test(e?.message || String(e));

function encolar(pasos, desc) {
  const cola = leerLocal(COLA, []);
  cola.push({ id: nuevoId(), desc, pasos, creado: new Date().toISOString() });
  if (!guardarLocal(COLA, cola)) throw new Error('No hay espacio en el teléfono para guardar sin conexión.');
  pintarPendientes();
}

let sincronizando = false;
async function sincronizar() {
  if (sincronizando || !sesion) return 0;
  sincronizando = true;
  let subidos = 0;
  try {
    const cola = leerLocal(COLA, []);
    while (cola.length) {
      const op = cola[0];
      let red = false, fallo = null;
      for (const paso of op.pasos) {
        if (paso.hecho) continue;
        let error;
        try {
          ({ error } = paso.accion === 'update'
            ? await sb.from(paso.tabla).update(paso.valores).eq('id', paso.id)
            : await sb.from(paso.tabla).insert(paso.filas));
        } catch (e) { error = e; }
        if (error && error.code !== '23505') {          // 23505 = ya estaba guardado
          if (esErrorDeRed(error)) red = true; else fallo = error.message;
          break;
        }
        paso.hecho = true;
        guardarLocal(COLA, cola);
      }
      if (red) break;
      cola.shift();
      if (fallo) guardarLocal(FALLIDOS, [...leerLocal(FALLIDOS, []), { ...op, error: fallo }]);
      else subidos++;
      guardarLocal(COLA, cola);
    }
  } finally {
    sincronizando = false;
  }
  pintarPendientes();
  if (subidos) {
    invalidar();
    aviso(subidos === 1 ? 'Se subió 1 registro guardado sin señal.' : `Se subieron ${subidos} registros guardados sin señal.`);
    if (!/#(evento|gasto|ingreso|retiro|corte)/.test(location.hash)) ruta();
  }
  return subidos;
}

function pintarPendientes() {
  const n = leerLocal(COLA, []).length, f = leerLocal(FALLIDOS, []).length;
  const el = $('#pendientes');
  if (!el) return;
  el.hidden = !n && !f;
  el.innerHTML = n
    ? `<span>${n === 1 ? '1 registro espera' : `${n} registros esperan`} señal para subirse.</span><button class="chico" id="subir-ya">Subir ahora</button>`
    : f ? `<span>${f === 1 ? '1 registro no se pudo subir' : `${f} registros no se pudieron subir`}.</span><a class="btn chico" href="#ajustes">Ver</a>` : '';
  $('#subir-ya')?.addEventListener('click', async () => {
    const n2 = await sincronizar();
    if (!n2 && leerLocal(COLA, []).length) aviso('Todavía no hay conexión. Se subirán solos cuando vuelva la señal.');
  });
}

window.addEventListener('online', () => sincronizar());
setTimeout(pintarPendientes, 0);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });

// Guarda un registro (con o sin senal) y vuelve a la pantalla indicada
async function registrar(pasos, desc, mensaje, destino = '#inicio') {
  encolar(pasos, desc);
  await sincronizar();
  const pendiente = leerLocal(COLA, []).length > 0;
  invalidar();
  aviso(pendiente ? `${mensaje}. Sin señal: quedó en el teléfono y se sube sola.` : mensaje);
  if (location.hash === destino) ruta(); else location.hash = destino;
}

// Pone en los datos lo que sigue en la cola, para que se vea aunque no haya subido
function aplicarPendientes(D) {
  const ids = (xs) => new Set(xs.map((x) => x.id));
  const ev = ids(D.eventos), mv = ids(D.movimientos), rt = ids(D.retiros);
  for (const op of leerLocal(COLA, [])) {
    const gastosOp = op.pasos.filter((p) => p.tabla === 'evento_gastos').flatMap((p) => p.filas);
    for (const p of op.pasos) {
      if (p.accion === 'update') {
        const fila = (D[p.tabla] || []).find((x) => x.id === p.id);
        if (fila) Object.assign(fila, p.valores);
        continue;
      }
      for (const fila of p.filas) {
        if (p.tabla === 'eventos' && !ev.has(fila.id)) {
          const g = gastosOp.filter((x) => x.evento_id === fila.id).reduce((s, x) => s + x.monto, 0);
          D.eventos.push({ ...fila, neto: fila.monto_total - g, pendiente: true });
        } else if (p.tabla === 'movimientos' && !mv.has(fila.id)) {
          D.movimientos.push({ impulsivo: false, fijo_id: null, fuente: null, ...fila, pendiente: true });
        } else if (p.tabla === 'retiros_sobre' && !rt.has(fila.id)) {
          D.retiros.push({ ...fila, pendiente: true });
          const s = D.sobres.find((x) => x.sobre_id === fila.sobre_id);
          if (s) s.saldo_esperado -= fila.monto;
        }
      }
    }
  }
  return D;
}

// ---------------------------------------------------------------------
// Datos: se cargan una vez y se recargan despues de cada cambio
// ---------------------------------------------------------------------
let sesion = null;
let D = null;

async function todo(tabla, columnas, orden) {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const parte = await q(sb.from(tabla).select(columnas).order(orden, { ascending: true }).range(desde, desde + 999));
    filas.push(...parte);
    if (parte.length < 1000) return filas;
  }
}

async function datos(forzar = false) {
  if (D && !forzar) return D;
  try {
    const frescos = await datosDelServidor();
    guardarLocal(CACHE, { cuando: new Date().toISOString(), datos: frescos });
    D = aplicarPendientes(structuredClone(frescos));
  } catch (err) {
    const c = leerLocal(CACHE, null);
    if (!c || !esErrorDeRed(err)) throw err;
    D = aplicarPendientes({ ...c.datos, sinConexion: c.cuando });
  }
  return D;
}

async function datosDelServidor() {
  const [eventos, movimientos, cortes, sobres, fijos, retiros, ajustes, gastosEv, agenda] = await Promise.all([
    todo('eventos', 'id, fecha, tipo, monto_total, neto, horas, nota, creado_en', 'creado_en'),
    todo('movimientos', 'id, fecha, tipo, categoria, monto, medio, impulsivo, fuente, fijo_id, nota, creado_en', 'creado_en'),
    todo('cortes', 'id, fecha, cartera, debito, deuda_credito, total_sobres, patrimonio, sin_explicar', 'fecha'),
    q(sb.from('saldo_sobres').select('*').order('numero')),
    q(sb.from('fijos').select('*').eq('activo', true)),
    todo('retiros_sobre', 'id, sobre_id, fecha, monto, destino, motivo, reponer, repuesto_en', 'fecha'),
    q(sb.from('ajustes').select('*').maybeSingle()),
    todo('evento_gastos', 'evento_id, concepto, monto', 'evento_id'),
    todo('agenda', 'id, uid, titulo, lugar, inicio, fin, horas, todo_el_dia, tipo, estado, evento_id', 'inicio').catch(() => []),
  ]);
  if (!cortes.length) sobres.forEach((s) => { if (s.lleno_en && s.saldo_esperado === 0) s.saldo_esperado = s.capacidad; });
  return {
    eventos, movimientos, cortes, sobres, fijos, retiros, gastosEv, agenda,
    ajustes: ajustes || { presupuesto_antojos: 700, tope_fuera_de_sobres: 2000, dias_aviso_fijos: 3, meta_carro: null },
  };
}
const invalidar = () => { D = null; };

// Calculos que usan varias pantallas
// Tarifas por tipo de evento: { normal: { modo: 'hora', monto: 700 }, playa: { modo: 'evento', monto: 900 } }
// horas_sugeridas: lo que se supone que dura una tocada cuando no se sabe (sugerencias y predicciones; no es un minimo)
const TARIFAS_BASE = { normal: { modo: 'hora', monto: 700 }, playa: { modo: 'evento', monto: null }, wipa: { modo: 'evento', monto: null }, grabacion: { modo: 'evento', monto: null }, horas_sugeridas: 3 };
const tarifasDe = (D) => ({ ...TARIFAS_BASE, ...(D.ajustes.tarifas || {}) });
function montoEsperado(tipo, horas, tarifas) {
  const t = tarifas[tipo];
  if (!t || !t.monto) return null;
  if (t.modo === 'hora') return Math.round(t.monto * (horas || tarifas.horas_sugeridas || 3));
  return t.monto;
}

// Agenda de FamCal: lo que ya paso y falta cobrar, y lo que viene
// Lo que sueles hacer por tipo de evento (ultimos 6 meses): horas mas frecuentes y neto promedio por evento
function costumbres(D) {
  const desde = sumarDias(hoy(), -180);
  const r = {};
  for (const [k] of TIPOS_EVENTO) {
    const evs = D.eventos.filter((e) => e.tipo === k && e.fecha >= desde);
    const cuenta = new Map();
    for (const e of evs) if (e.horas > 0) cuenta.set(Number(e.horas), (cuenta.get(Number(e.horas)) || 0) + 1);
    const horas = [...cuenta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h]) => h).sort((a, b) => a - b);
    r[k] = { horas: horas.length ? horas : (k === 'normal' ? [2, 3, 4] : []), promedio: evs.length >= 3 ? Math.round(evs.reduce((s, e) => s + e.neto, 0) / evs.length) : null };
  }
  return r;
}

// Liga tocadas de FamCal ya pasadas con eventos que registraste por tu cuenta (ese dia o el siguiente)
function conciliar(D) {
  const ligados = new Set((D.agenda || []).map((a) => a.evento_id).filter(Boolean));
  const pend = (D.agenda || []).filter((a) => a.estado === 'agendado' && (a.fin || a.inicio) < new Date().toISOString())
    .sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
  const pares = [];
  for (const a of pend) {
    const dia = fechaDeTs(a.inicio), sig = sumarDias(dia, 1);
    const e = D.eventos.find((x) => !ligados.has(x.id) && (x.fecha === dia || x.fecha === sig));
    if (e) { ligados.add(e.id); pares.push({ agenda: a.id, evento: e.id, tipo: e.tipo }); }
  }
  return pares;
}

let conciliando = false;
async function conciliarAgenda(D) {
  if (conciliando) return 0;
  const pares = conciliar(D);
  if (!pares.length) return 0;
  conciliando = true;
  try {
    encolar(pares.map((x) => ({ tabla: 'agenda', accion: 'update', id: x.agenda, valores: { estado: 'cobrado', evento_id: x.evento, tipo: x.tipo } })), `Ligar ${pares.length} tocadas con eventos registrados`);
    await sincronizar();
    invalidar();
  } finally { conciliando = false; }
  return pares.length;
}

function agendaDe(D) {
  const ahora = new Date().toISOString();
  const tarifas = tarifasDe(D);
  const cost = costumbres(D);
  const con = (a) => {
    const t = tarifas[a.tipo];
    const sug = tarifas.horas_sugeridas || 3;
    const calculado = montoEsperado(a.tipo, a.horas, tarifas);     // con las horas de FamCal o las sugeridas
    const esperado = calculado ?? cost[a.tipo]?.promedio ?? null;
    // Botones de horas cuando FamCal no las trae: la sugerida primero y resaltada, luego las que sueles tocar
    let opciones = [];
    if (!a.horas && t?.modo === 'hora' && t.monto) {
      const hs = [...new Set([sug, ...(cost[a.tipo]?.horas || [])])].slice(0, 3).sort((x, y) => x - y);
      opciones = hs.map((h) => ({ h, monto: Math.round(h * t.monto), sugerida: h === sug }));
    }
    return { ...a, esperado, estimado: !a.horas && (t?.modo === 'hora' || calculado == null), opciones, dia: fechaDeTs(a.inicio) };
  };
  const vivas = (D.agenda || []).filter((a) => a.estado === 'agendado').map(con);
  const porCobrar = vivas.filter((a) => (a.fin || a.inicio) < ahora).sort((a, b) => (a.inicio < b.inicio ? 1 : -1));
  const proximas = vivas.filter((a) => (a.fin || a.inicio) >= ahora).sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
  const mes = hoy().slice(0, 7);
  const restoMes = proximas.filter((a) => a.dia.startsWith(mes));
  // Para predecir, cada tocada vale lo mismo: horas sugeridas x tarifa normal ($2,100 = 3 h x $700)
  const porTocada = tarifas.normal?.modo === 'hora' && tarifas.normal.monto ? tarifas.normal.monto * (tarifas.horas_sugeridas || 3) : 2100;
  return { porCobrar, proximas, restoMes, porTocada, esperadoMes: restoMes.length * porTocada, sinTarifa: 0 };
}

let ultimaSyncAgenda = 0;
async function sincronizarAgenda(forzar = false) {
  if (!D?.ajustes?.famcal_url || !navigator.onLine) return null;
  const reciente = D.ajustes.famcal_sync && Date.now() - new Date(D.ajustes.famcal_sync).getTime() < 1 * 60e3; // TEMPORAL: 1 min para medir FamCal (antes 30 min)
  if (!forzar && (reciente || Date.now() - ultimaSyncAgenda < 1 * 60e3)) return null;
  ultimaSyncAgenda = Date.now();
  const { data, error } = await sb.functions.invoke('famcal-sync', { body: {} });
  if (error) {
    let msg = error.message;
    try { msg = (await error.context.json()).error || msg; } catch { /* sin detalle */ }
    throw new Error(msg);
  }
  invalidar();
  return data;
}

function calculos(D) {
  const h = hoy();
  const totalSobres = D.sobres.reduce((s, x) => s + x.saldo_esperado, 0);
  const ultimo = D.cortes[D.cortes.length - 1];
  const previo = D.cortes[D.cortes.length - 2];

  const ingresosFecha = [...D.eventos.map((e) => ({ fecha: e.fecha, monto: e.neto })), ...D.movimientos.filter((m) => m.tipo === 'ingreso').map((m) => ({ fecha: m.fecha, monto: m.monto }))];
  const ingresosHora = [...D.eventos.map((e) => ({ creado_en: e.creado_en, monto: e.neto })), ...D.movimientos.filter((m) => m.tipo === 'ingreso').map((m) => ({ creado_en: m.creado_en, monto: m.monto }))];
  const porMes = ingresosPorMes(ingresosFecha);

  const medida = tasaDesdeCortes(D.cortes, ingresosHora);
  const tasa = medida ? medida.tasa : TASA_AHORRO_INICIAL;

  const entre = (a, b) => (x) => x.creado_en > a && x.creado_en <= b;
  let periodo = null;
  if (ultimo && previo) {
    const f = entre(previo.fecha, ultimo.fecha);
    const ingresos = D.eventos.filter(f).reduce((s, e) => s + e.neto, 0) + D.movimientos.filter((m) => m.tipo === 'ingreso' && f(m)).reduce((s, m) => s + m.monto, 0);
    const gastos = D.movimientos.filter((m) => m.tipo === 'gasto' && f(m)).reduce((s, m) => s + m.monto, 0);
    periodo = { desde: previo.fecha, hasta: ultimo.fecha, ingresos, gastos, sinExplicar: ultimo.sin_explicar ?? 0, cambio: ultimo.patrimonio - previo.patrimonio, cambioSobres: ultimo.total_sobres - previo.total_sobres };
  }
  let desdeUltimo = null;
  if (ultimo) {
    const f = (x) => x.creado_en > ultimo.fecha;
    desdeUltimo = {
      ing: D.eventos.filter(f).reduce((s, e) => s + e.neto, 0) + D.movimientos.filter((m) => m.tipo === 'ingreso' && f(m)).reduce((s, m) => s + m.monto, 0),
      gas: D.movimientos.filter((m) => m.tipo === 'gasto' && f(m)).reduce((s, m) => s + m.monto, 0),
    };
  }

  const lunes = lunesDe(h);
  const antojos = D.movimientos.filter((m) => m.tipo === 'gasto' && m.fecha >= lunes && (m.impulsivo || ANTOJO.includes(m.categoria))).reduce((s, m) => s + m.monto, 0);

  const fijos = D.fijos.map((f) => {
    const prox = proximaFecha(f.dia, h);
    const esTarjeta = /tarjeta/i.test(f.nombre);
    let pagado;
    try { pagado = esTarjeta ? localStorage.getItem(`tarjeta-pagada-${prox}`) === '1' : false; } catch { pagado = false; }
    if (!esTarjeta) pagado = D.movimientos.some((m) => m.fijo_id === f.id && m.fecha > sumarDias(prox, -25) && m.fecha <= prox);
    return { ...f, prox, dias: diasEntre(h, prox), pagado, esTarjeta };
  }).sort((a, b) => a.dias - b.dias);
  const pendientesFijos = fijos.filter((f) => !f.pagado && f.dias <= 15 && f.monto).reduce((s, f) => s + f.monto, 0);
  const porReponer = D.retiros.filter((r) => r.reponer && !r.repuesto_en).reduce((s, r) => s + r.monto, 0);

  // Prediccion por tocadas: cada tocada vale horas sugeridas x tarifa normal ($2,100 = 3 h x $700)
  const tar = tarifasDe(D);
  const porTocada = tar.normal?.modo === 'hora' && tar.normal.monto ? tar.normal.monto * (tar.horas_sugeridas || 3) : null;
  const eventosPorMes = new Map();
  for (const e of D.eventos) eventosPorMes.set(e.fecha.slice(0, 7), (eventosPorMes.get(e.fecha.slice(0, 7)) || 0) + 1);
  const agendaPorMes = new Map();
  const ahoraIso = new Date().toISOString();
  for (const a of D.agenda || []) {
    if (a.estado !== 'agendado' || (a.fin || a.inicio) < ahoraIso) continue;
    const m = fechaDeTs(a.inicio).slice(0, 7);
    agendaPorMes.set(m, (agendaPorMes.get(m) || 0) + 1);
  }
  const proy = porTocada
    ? { ...proyectarTocadas({ hoy: h, ahorroActual: totalSobres, tasa, porTocada, eventosPorMes, agendaPorMes, extras: INGRESOS_FUTUROS, meses: 6, meta: D.ajustes.meta_carro }), porTocada }
    : proyectar({ hoy: h, ahorroActual: totalSobres, porMes, tasa, extras: INGRESOS_FUTUROS, meses: 6, meta: D.ajustes.meta_carro });

  const recs = recomendaciones({
    hoy: h, fijos, antojos, presupuesto: D.ajustes.presupuesto_antojos, ultimoCorte: ultimo, periodo,
    tope: D.ajustes.tope_fuera_de_sobres, pendientesFijos, porReponer, porMes, tasa,
  });
  return { h, totalSobres, ultimo, previo, porMes, medida, tasa, periodo, desdeUltimo, antojos, fijos, pendientesFijos, porReponer, proy, recs };
}

// ---------------------------------------------------------------------
// Rutas
// ---------------------------------------------------------------------
const TABS = [['inicio', 'Inicio', 'inicio'], ['calendario', 'Calendario', 'calendario'], ['analisis', 'Reportes', 'analisis'], ['corte', 'Corte', 'corte']];
const RUTAS = {
  inicio: ['Mis Finanzas', 'inicio', verInicio],
  calendario: ['Calendario', 'calendario', verCalendario],
  registrar: ['Registrar', 'registrar', verRegistrar],
  analisis: ['Reportes', 'analisis', verAnalisis],
  corte: ['Corte de ahorro', 'corte', verCorte],
  evento: ['Nuevo evento', 'registrar', verEvento],
  gasto: ['Nuevo gasto', 'registrar', verGasto],
  ingreso: ['Nuevo ingreso', 'registrar', verIngreso],
  retiro: ['Sacar de un sobre', 'registrar', verRetiro],
  ajustes: ['Ajustes', null, verAjustes],
  historial: ['Historial', null, verHistorial],
  instalar: ['Instalar y widgets', null, verInstalar],
};
$('#tabs').innerHTML = `<div class="tab-pill glass"><span class="tab-lens" aria-hidden="true"></span>${TABS.map(([r, t, i]) => `<a href="#${r}" data-tab="${r}">${ico(i)}<span>${t}</span></a>`).join('')}</div>`
  + `<a href="#registrar" data-tab="registrar" class="tab-mas glass" aria-label="Registrar">${ico('plus')}</a>`;

// --- Microinteracciones del cristal y botones ---
// Brillo especular que sigue el dedo y rebote al presionar
const tocable = (el) => el?.closest?.('.glass, button, .btn');
document.addEventListener('pointerdown', (e) => {
  const el = tocable(e.target); if (!el) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`);
  el.classList.add('tocando');
}, { passive: true });
document.addEventListener('pointermove', (e) => {
  const el = tocable(e.target); if (!el || !el.classList.contains('tocando')) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`);
}, { passive: true });
const soltar = () => $$('.tocando').forEach((el) => setTimeout(() => el.classList.remove('tocando'), 120));
['pointerup', 'pointercancel', 'pointerleave', 'scroll'].forEach((t) => window.addEventListener(t, soltar, { passive: true }));

// La barra se contrae al bajar y se expande al subir; el encabezado se difumina al hacer scroll
let yPrevia = 0;
window.addEventListener('scroll', () => {
  const y = window.scrollY, d = y - yPrevia;
  document.body.classList.toggle('scrolled', y > 6);
  if (Math.abs(d) > 8) {
    const hayActiva = !!$('.tab-pill a[aria-current]');
    document.body.classList.toggle('tabs-min', d > 0 && y > 120 && hayActiva);
    yPrevia = y;
  }
}, { passive: true });
// Tocar la pestana contraida la vuelve a abrir
$('#tabs').addEventListener('click', (e) => {
  if (document.body.classList.contains('tabs-min') && e.target.closest('.tab-pill')) { e.preventDefault(); document.body.classList.remove('tabs-min'); }
});
// Lente de la pestana activa (se desliza con resorte)
function moverLente() {
  const links = $$('.tab-pill a');
  const i = links.findIndex((a) => a.hasAttribute('aria-current'));
  if (i >= 0) $('.tab-pill').style.setProperty('--i', i);
}
// Control segmentado: animar desde la vista anterior
let segPrevio = null;
function animarSegmento() {
  const el = $('.seg-in'); if (!el) return;
  const nuevo = Number(getComputedStyle(el).getPropertyValue('--i'));
  if (segPrevio != null && segPrevio !== nuevo) {
    el.style.setProperty('--i', segPrevio);
    requestAnimationFrame(() => requestAnimationFrame(() => el.style.setProperty('--i', nuevo)));
  }
  segPrevio = nuevo;
}
$('#btn-ajustes').innerHTML = ico('ajustes');

async function ruta() {
  if (SUPABASE_KEY.startsWith('PEGA_AQUI')) {
    $('#tabs').hidden = true;
    main.innerHTML = `<div class="card aviso"><h2>Falta un paso</h2><p>Abre <b>config.js</b> y pega la llave pública de tu proyecto de Supabase (Project Settings → API Keys).</p></div>`;
    return;
  }
  if (!sesion) return verLogin();
  const nombre = (location.hash.slice(1) || 'inicio').split('?')[0];
  const [titulo, tab, ver] = RUTAS[nombre] || RUTAS.inicio;
  $('#titulo').textContent = titulo;
  $('#tabs').hidden = false;
  $('#btn-ajustes').hidden = nombre === 'ajustes';
  $$('#tabs a').forEach((a) => (a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  moverLente();
  document.body.classList.remove('tabs-min');
  if (!D) main.innerHTML = '<div class="esqueleto" aria-hidden="true"></div><p class="sub">Cargando…</p>';
  try {
    await ver();
    animarSegmento();
  } catch (err) {
    console.error(err);
    main.innerHTML = `<div class="card aviso"><h2>No se pudo cargar</h2><p>${esc(errorAmable(err))}</p><button id="reintentar">Reintentar</button></div>`;
    $('#reintentar').onclick = () => { invalidar(); ruta(); };
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', ruta);

sb.auth.onAuthStateChange((evento, s) => {
  const antes = sesion;
  sesion = s;
  if (!['INITIAL_SESSION', 'SIGNED_IN', 'SIGNED_OUT'].includes(evento)) return;
  setTimeout(async () => {
    if (s && !antes) {
      try { await q(sb.rpc('crear_datos_iniciales')); } catch (e) { console.warn(e); }
      sincronizar();
    }
    if (!s) invalidar();
    ruta();
  }, 0);
});

async function guardarY(fn, mensaje, destino = '#inicio') {
  await fn();
  invalidar();
  aviso(mensaje);
  if (location.hash === destino) ruta(); else location.hash = destino;
}

// ---------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------
function verLogin() {
  $('#tabs').hidden = true; $('#btn-ajustes').hidden = true;
  $('#titulo').textContent = 'Mis Finanzas';
  main.innerHTML = `
    <form id="f-login" class="card" novalidate>
      <h2>Entrar</h2>
      ${campo('email', 'Correo', 'type="email" autocomplete="username" required')}
      ${campo('password', 'Contraseña', 'type="password" autocomplete="current-password" minlength="6" required', 'Mínimo 6 caracteres.')}
      <button class="primary" type="submit">Entrar</button>
      <button type="button" id="crear-cuenta">Crear cuenta</button>
    </form>`;
  const f = $('#f-login');
  const valido = () => {
    if (!f.email.value.includes('@')) { marcarError(f.email, 'Escribe tu correo completo, por ejemplo nombre@gmail.com.'); return false; }
    if (f.password.value.length < 6) { marcarError(f.password, 'La contraseña necesita al menos 6 caracteres.'); return false; }
    return true;
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (!valido()) return;
    try { await q(sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value })); }
    catch (err) { aviso(errorAmable(err), true); }
  };
  $('#crear-cuenta').onclick = async () => {
    if (!valido()) return;
    try {
      const data = await q(sb.auth.signUp({ email: f.email.value.trim(), password: f.password.value }));
      if (!data.session) aviso('Cuenta creada. Revisa tu correo para confirmarla y luego entra.');
    } catch (err) { aviso(errorAmable(err), true); }
  };
}

// ---------------------------------------------------------------------
// Inicio
// ---------------------------------------------------------------------
async function verInicio() {
  const D = await datos();
  const c = calculos(D);
  const abierto = D.sobres.find((s) => !s.lleno_en);
  const meta = D.ajustes.meta_carro;
  const pres = D.ajustes.presupuesto_antojos;
  const tocaCorte = [1, 5].includes(diaSemana(c.h)) && !(c.ultimo && fechaDeTs(c.ultimo.fecha) === c.h);
  const fin = c.proy.puntos[c.proy.puntos.length - 1];
  const usoAntojo = c.antojos / pres;
  const ag = agendaDe(D);
  // Tocadas que ya tenian su evento registrado: se ligan solas
  if (conciliar(D).length) {
    conciliarAgenda(D).then((n) => { if (n) { aviso(n === 1 ? 'Ligué 1 tocada de FamCal con un evento que ya tenías registrado.' : `Ligué ${n} tocadas de FamCal con eventos que ya tenías registrados.`); ruta(); } }).catch((e) => console.warn(e));
  }
  // La agenda se actualiza en segundo plano y la pantalla se repinta si hubo cambios
  sincronizarAgenda().then((r) => { if (r && (r.nuevas || r.canceladas || r.actualizadas) && location.hash.replace('#', '') in { '': 1, inicio: 1 }) ruta(); }).catch((e) => console.warn('FamCal:', e.message));

  main.innerHTML = `
    ${D.sinConexion ? `<p class="card aviso" role="status">Sin conexión. Ves tus datos del ${fechaCorta(fechaDeTs(D.sinConexion))} a las ${new Date(D.sinConexion).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })} más lo que registres ahora.</p>` : ''}
    ${tocaCorte ? `<a class="btn primary" href="#corte">${ico('corte')}Hoy toca corte: cuenta sobres y tarjetas</a>` : ''}

    <section class="card ahorro" aria-labelledby="t-ahorro">
      <h2 id="t-ahorro">Ahorro en sobres</h2>
      <div class="big">${fmt(c.totalSobres)}</div>
      ${meta ? `
        <div class="bullet" role="img" aria-label="${pct(Math.min(1, c.totalSobres / meta))} de la meta"><i style="width:${Math.min(100, (c.totalSobres / meta) * 100).toFixed(1)}%"></i></div>
        <p class="hallazgo">${pct(Math.min(1, c.totalSobres / meta))} de tu meta de ${fmt(meta)}.${c.proy.llegada?.central ? ` A tu ritmo llegas en <b>${mesLargo(c.proy.llegada.central)}</b>.` : ''}</p>`
      : `<p class="hallazgo">A tu ritmo tendrías <b>${fmtK(fin.central)}</b> a fin de ${mesLargo(fin.mes)}.</p>`}
      ${abierto ? `<p class="sub">Sobre ${abierto.numero} abierto: ${fmt(abierto.saldo_esperado)} de ${fmt(abierto.capacidad)}${c.porReponer ? ` · por reponer ${fmt(c.porReponer)}` : ''}</p>` : ''}
      <a class="btn chico" href="#analisis?v=ahorro">Ver predicción</a>
    </section>

    ${ag.porCobrar.length ? `
    <section class="card aviso" aria-labelledby="t-cobrar">
      <h2 id="t-cobrar">¿Te pagaron?</h2>
      <div class="lista">${ag.porCobrar.slice(0, 4).map((a) => `
        <div class="cobro">
          <div><b>${esc(a.titulo)}</b><br><span class="sub">${fechaCorta(a.dia)}${a.horas ? ` · ${a.horas} h` : ''} · ${nombreDe(TIPOS_EVENTO, a.tipo)}</span></div>
          <div class="cobro-acciones">
            ${a.opciones.length
              ? a.opciones.map((o) => `<button class="chico ${o.sugerida ? 'primary' : ''}" data-cobrar="${a.id}" data-horas="${o.h}" data-monto="${o.monto}">${o.h} h · ${fmt(o.monto)}</button>`).join('')
              : a.esperado && !a.estimado ? `<button class="chico primary" data-cobrar="${a.id}" data-horas="${a.horas ?? ''}" data-monto="${a.esperado}">Sí, ${fmt(a.esperado)}</button>` : ''}
            <a class="btn chico" href="#evento?agenda=${a.id}">${a.opciones.length ? 'Otro' : a.esperado && !a.estimado ? 'Otro monto' : 'Registrar pago'}</a>
            <button class="chico" data-ignorar="${a.id}" aria-label="${esc(a.titulo)} no era tocada pagada">No era tocada</button>
          </div>
        </div>`).join('')}</div>
      ${ag.porCobrar.length > 4 ? `<p class="sub">Y ${ag.porCobrar.length - 4} más en el calendario.</p>` : ''}
      ${ag.porCobrar.length >= 2 ? `<button class="chico" id="ya-registradas">Ya las registré todas</button>` : ''}
    </section>` : ''}

    ${ag.proximas.length ? `
    <section class="card" aria-labelledby="t-agenda">
      <h2 id="t-agenda">Próximas tocadas</h2>
      ${ag.restoMes.length ? `<p class="hallazgo">Te quedan <b>${ag.restoMes.length}</b> en ${MESES_LARGOS[Number(c.h.slice(5, 7)) - 1]}${ag.esperadoMes ? ` por unos <b>${fmt(ag.esperadoMes)}</b>` : ''}${ag.sinTarifa ? ` (${ag.sinTarifa} sin tarifa)` : ''}.</p>` : ''}
      <div class="lista">${ag.proximas.slice(0, 3).map((a) => `<div class="row"><span>${esc(a.titulo)}<br><span class="sub">${fechaCorta(a.dia)}${a.todo_el_dia ? '' : ' · ' + new Date(a.inicio).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: TZ })}${a.horas ? ` · ${a.horas} h` : ''}</span></span><span class="sub">~${fmt(ag.porTocada)}</span></div>`).join('')}</div>
      ${ag.proximas.some((a) => a.estimado) ? `<p class="sub">Montos con ~ calculados con ${tarifasDe(D).horas_sugeridas || 3} h por tocada.</p>` : ''}
    </section>` : ''}

    ${c.recs.length ? `
    <section class="card" aria-labelledby="t-recs">
      <h2 id="t-recs">Qué hacer ahora</h2>
      <ul class="recs">${c.recs.slice(0, 3).map((r) => `<li class="${r.nivel}">${ico(r.nivel)}<span><span class="nivel">${{ urgente: 'Urgente', aviso: 'Atención', idea: 'Sugerencia' }[r.nivel]}</span>${esc(r.texto)}</span></li>`).join('')}</ul>
    </section>` : ''}

    <section class="card" aria-labelledby="t-antojos">
      <h2 id="t-antojos">Antojos de la semana</h2>
      <div class="row"><span class="mid ${usoAntojo > 1 ? 'neg' : ''}">${usoAntojo <= 1 ? `${fmt(pres - c.antojos)} libres` : `${fmt(c.antojos - pres)} de más`}</span><span class="sub">${fmt(c.antojos)} de ${fmt(pres)}</span></div>
      <div class="bullet ${usoAntojo > 1 ? 'bad' : usoAntojo >= 0.8 ? 'warn' : ''}" role="img" aria-label="Usaste ${pct(usoAntojo)} del presupuesto"><i style="width:${Math.min(100, usoAntojo * 100).toFixed(1)}%"></i></div>
    </section>

    ${c.ultimo ? `
    <section class="card" aria-labelledby="t-corte">
      <h2 id="t-corte">Desde tu corte del ${fechaCorta(fechaDeTs(c.ultimo.fecha))}</h2>
      <div class="lista">
        <div class="row"><span>Entró</span><span class="pos">+${fmt(c.desdeUltimo.ing)}</span></div>
        <div class="row"><span>Gastos anotados</span><span>−${fmt(c.desdeUltimo.gas)}</span></div>
        <div class="row"><span>Deberías tener</span><b>${fmt(c.ultimo.patrimonio + c.desdeUltimo.ing - c.desdeUltimo.gas)}</b></div>
      </div>
      <p class="sub">En tu próximo corte verás cuánto de esto se fue sin anotar.</p>
    </section>` : `
    <section class="card aviso"><h2>Primer paso</h2><p>Haz tu primer corte para empezar a medir cuánto de lo que ganas llega a los sobres.</p><a class="btn primary" href="#corte">Hacer corte</a></section>`}

    <section class="card" aria-labelledby="t-fijos">
      <h2 id="t-fijos">Próximos pagos</h2>
      <div class="lista">${c.fijos.map((f) => `
        <div class="row">
          <span><b>${esc(f.nombre)}</b><br><span class="sub ${!f.pagado && f.dias <= (f.dias_aviso ?? 3) ? 'warn' : ''}">${f.pagado ? 'Pagado' : f.dias === 0 ? 'Hoy' : f.dias === 1 ? 'Mañana' : `En ${f.dias} días`} · ${fechaCorta(f.prox)}${f.monto ? ' · ' + fmt(f.monto) : ''}</span></span>
          ${f.pagado ? '<span class="pill lleno">Pagado</span>' : `<button class="chico" data-pagar="${f.id}" aria-label="Marcar ${esc(f.nombre)} como pagado">Pagado</button>`}
        </div>`).join('') || '<p class="vacio">Sin gastos fijos.</p>'}</div>
    </section>`;

  $$('[data-pagar]').forEach((b) => { b.onclick = () => pagarFijo(c.fijos.find((f) => f.id === b.dataset.pagar), b); });
  $$('[data-cobrar]').forEach((b) => {
    b.onclick = () => {
      const a = ag.porCobrar.find((x) => x.id === b.dataset.cobrar);
      b.disabled = true;
      registrarCobro(a, Number(b.dataset.monto), Number(b.dataset.horas) || null, a.tipo, a.dia, []).catch((e) => { aviso(errorAmable(e), true); b.disabled = false; });
    };
  });
  $('#ya-registradas')?.addEventListener('click', (e) => {
    const b = e.currentTarget;
    if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = `Sí, marcar ${ag.porCobrar.length} como registradas`; b.classList.add('primary'); return; }
    registrar(ag.porCobrar.map((a) => ({ tabla: 'agenda', accion: 'update', id: a.id, valores: { estado: 'cobrado' } })), 'Agenda: ya registradas', 'Listo, ya no te las pregunto.').catch((err) => aviso(errorAmable(err), true));
  });
  $$('[data-ignorar]').forEach((b) => {
    b.onclick = () => registrar([{ tabla: 'agenda', accion: 'update', id: b.dataset.ignorar, valores: { estado: 'ignorado' } }], 'Agenda: no era tocada', 'Listo, ya no te la pregunto.').catch((e) => aviso(errorAmable(e), true));
  });
}

// Registra el pago de una tocada de la agenda y la marca como cobrada (funciona sin senal)
function registrarCobro(a, monto, horas, tipo, fecha, gastos, nota = null) {
  const id = nuevoId();
  const pasos = [{ tabla: 'eventos', filas: [{ id, tipo, monto_total: monto, horas: horas || null, fecha, nota: nota ?? a.titulo, creado_en: new Date().toISOString() }] }];
  if (gastos.length) pasos.push({ tabla: 'evento_gastos', filas: gastos.map((x) => ({ id: nuevoId(), ...x, evento_id: id })) });
  pasos.push({ tabla: 'agenda', accion: 'update', id: a.id, valores: { estado: 'cobrado', evento_id: id, tipo } });
  const neto = monto - gastos.reduce((s, x) => s + x.monto, 0);
  return registrar(pasos, `Cobro de ${a.titulo}`, `${a.titulo}: ${fmt(neto)} neto`);
}

async function pagarFijo(f, boton) {
  if (f.esTarjeta) {
    try { localStorage.setItem(`tarjeta-pagada-${f.prox}`, '1'); } catch { /* sin almacenamiento */ }
    aviso('Tarjeta marcada como pagada. Pagarla no cuenta como gasto.');
    return ruta();
  }
  const guardar = (monto) => registrar(
    [{ tabla: 'movimientos', filas: [{ id: nuevoId(), tipo: 'gasto', categoria: 'fijos', monto, medio: 'debito', fijo_id: f.id, nota: f.nombre, fecha: hoy(), creado_en: new Date().toISOString() }] }],
    `Pago de ${f.nombre}`, `${f.nombre} pagado: ${fmt(monto)}`);
  if (f.monto) return guardar(f.monto).catch((e) => aviso(errorAmable(e), true));
  const fila = boton.closest('.row');
  fila.insertAdjacentHTML('afterend', `<div class="row">${campoDinero('monto-fijo', `Monto de ${esc(f.nombre)}`)}<button class="chico primary" id="ok-fijo">Guardar</button></div>`);
  boton.remove();
  $('#monto-fijo').focus();
  $('#ok-fijo').onclick = () => {
    const m = entero($('#monto-fijo').value);
    if (m <= 0) return marcarError($('#monto-fijo'), 'Escribe el monto que pagaste.');
    guardar(m).catch((e) => aviso(errorAmable(e), true));
  };
}

// ---------------------------------------------------------------------
// Analisis: cada grafica responde una pregunta
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// Reportes: Este mes / Temporadas / Ahorro
// ---------------------------------------------------------------------
const VISTAS = [['mes', 'Este mes'], ['temporadas', 'Temporadas'], ['ahorro', 'Ahorro']];
const segmento = (v) => `<nav class="seg" aria-label="Tipo de reporte"><div class="seg-in" style="--n:${VISTAS.length};--i:${VISTAS.findIndex((x) => x[0] === v)}"><span class="seg-thumb" aria-hidden="true"></span>${VISTAS.map(([k, t]) => `<a href="#analisis?v=${k}"${k === v ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</div></nav>`;
const NIVEL = { urgente: 'Urgente', aviso: 'Atención', idea: 'Sugerencia' };
// Los textos de reportes.js ya vienen escapados (solo traen <b>)
const recsHTML = (recs) => (recs.length
  ? `<ul class="recs">${recs.map((r) => `<li class="${r.nivel}">${ico(r.nivel)}<span><span class="nivel">${NIVEL[r.nivel]}</span>${r.texto}</span></li>`).join('')}</ul>`
  : '<p class="vacio">Nada urgente: vas bien.</p>');

function baseReportes(D, c) {
  const ag = agendaDe(D);
  const temp = temporadas({ hoy: c.h, eventos: D.eventos, movimientos: D.movimientos });
  const tarjeta = c.fijos.find((f) => f.esTarjeta);
  const pagos = tarjeta ? D.movimientos.filter((m) => m.tipo === 'gasto' && (m.fijo_id === tarjeta.id || (m.categoria === 'fijos' && /tarjeta/i.test(m.nota || '')))).sort((a, b) => (a.fecha < b.fecha ? 1 : -1)).slice(0, 3) : [];
  const tarjetaEstimada = pagos.length ? Math.round(pagos.reduce((s, m) => s + m.monto, 0) / pagos.length) : null;
  const porTocada = c.proy.porTocada || 2100;
  const costo = costoMensual({ fijos: c.fijos, tarjetaEstimada, presupuestoAntojos: D.ajustes.presupuesto_antojos });
  return { ag, temp, tarjetaEstimada, porTocada, costo };
}

function verMes(D, c) {
  const { ag, temp, tarjetaEstimada, porTocada, costo } = baseReportes(D, c);
  const p = planMes({
    hoy: c.h, eventos: D.eventos, movimientos: D.movimientos, proximas: ag.proximas, porTocada, fijos: c.fijos, tarjetaEstimada,
    presupuestoAntojos: D.ajustes.presupuesto_antojos, antojosSemana: c.antojos, tope: D.ajustes.tope_fuera_de_sobres,
    ultimoCorte: c.ultimo, porReponer: c.porReponer, extras: INGRESOS_FUTUROS, temp,
  });
  const recs = recsMes({ plan: p, temp, costo, hoy: c.h });
  const nm = MESES_LARGOS[Number(p.mes.slice(5, 7)) - 1];
  const vsTipico = p.tipicoIng
    ? (p.esperado >= p.tipicoIng ? `, ${fmt(p.esperado - p.tipicoIng)} más que un ${nm} normal` : `, ${fmt(p.tipicoIng - p.esperado)} menos que un ${nm} normal (${fmt(p.tipicoIng)})`)
    : '';
  const temporada = p.clase === 'alta' ? '<span class="pill lleno">Temporada alta</span>' : p.clase === 'baja' ? '<span class="pill reponer">Temporada baja</span>' : '';
  const aparta = p.porLlegar ? Math.min(porTocada, Math.round((porTocada * p.compromisos) / p.porLlegar / 50) * 50) : 0;
  const tocadas = [
    ...D.eventos.filter((e) => e.fecha.startsWith(p.mes)).map((e) => ({ fecha: e.fecha, txt: nombreDe(TIPOS_EVENTO, e.tipo) + (e.horas ? ` · ${Number(e.horas)} h` : ''), monto: e.neto, fue: true })),
    ...p.agendadas.map((a) => ({ fecha: a.fecha, txt: a.titulo || 'Tocada', monto: a.monto, fue: false })),
  ].sort((a, b) => (a.fecha < b.fecha ? -1 : 1));

  main.innerHTML = segmento('mes') + `
    <section class="card seccion" aria-labelledby="m1">
      <div class="row"><h2>Proyección de ${nm}</h2>${temporada}</div>
      <h3 id="m1">¿Cuánto voy a generar este mes?</h3>
      <div class="cifras">
        <div><span>Cobrado</span><b>${fmt(p.cobrado)}</b><small>${p.cobradas} tocada${p.cobradas === 1 ? '' : 's'}</small></div>
        <div><span>Por cobrar</span><b>${fmt(p.porLlegar)}</b><small>${p.agendadas.length} agendada${p.agendadas.length === 1 ? '' : 's'}</small></div>
        <div><span>Cierre</span><b class="pos">${fmt(p.esperado)}</b><small>esperado</small></div>
      </div>
      <p class="hallazgo">${p.agendadas.length
        ? `Si salen tus ${p.agendadas.length} tocadas agendadas, cierras ${nm} con unos <b>${fmt(p.esperado)}</b>${vsTipico}.`
        : `No tienes más tocadas agendadas en ${nm}: cierras con lo cobrado, <b>${fmt(p.esperado)}</b>${vsTipico}.`}
        Te faltan por pagar unos <b>${fmt(p.fijosTotal + p.diario)}</b> hasta fin de mes.</p>
      <ul class="leyenda"><li><span class="l-entra"></span>Entra</li><li><span class="l-sale"></span>Sale</li><li><span class="l-esperado"></span>Lo esperado</li></ul>
      ${graficaMes(p.serie, `En ${nm}: entran ${fmt(p.serie.entra.at(-1).v)} y salen ${fmt(p.serie.sale.at(-1).v)} esperados`)}
      <p class="fuente">Cada tocada agendada cuenta como ${fmt(porTocada)} (${tarifasDe(D).horas_sugeridas || 3} h × ${fmt(tarifasDe(D).normal.monto || 700)}), sea del tipo que sea. Lo que sale usa tus pagos fijos, desayunos de $120, gasolina de $300 cada ~9 días y $${D.ajustes.presupuesto_antojos} de antojos por semana.</p>
    </section>

    <section class="card seccion" aria-labelledby="m2">
      <h2>Cómo repartirlo</h2>
      <h3 id="m2">¿A dónde va lo que falta cobrar?</h3>
      ${p.porLlegar || p.compromisos ? `
        <p class="hallazgo">${p.agendadas.length && p.sobre >= 0
          ? `De cada tocada de ${fmt(porTocada)}, aparta unos <b>${fmt(aparta)}</b> para pagos y gastos y manda <b>${fmt(porTocada - aparta)}</b> al sobre.`
          : p.sobre < 0 ? `Lo que falta cobrar no alcanza para lo que falta pagar: cubre primero los pagos fijos.` : `Esto es lo que te queda por pagar este mes.`}</p>
        ${barraReparto(p)}` : '<p class="vacio">No hay nada por cobrar ni por pagar en lo que queda del mes.</p>'}
    </section>

    <section class="card seccion" aria-labelledby="m3">
      <h2>Fechas</h2>
      <h3 id="m3">Tus tocadas de ${nm}</h3>
      ${tocadas.length ? `<div class="lista">${tocadas.map((t) => `<div class="row"><span><b class="fecha-chip${t.fue ? '' : ' futura'}">${fechaCorta(t.fecha)}</b> ${esc(t.txt)}</span><span class="${t.fue ? 'pos' : 'sub'}">${t.fue ? '' : '~'}${fmt(t.monto)}</span></div>`).join('')}</div>` : '<p class="vacio">Sin tocadas este mes.</p>'}
    </section>

    <section class="card seccion" aria-labelledby="m4">
      <h2>Recomendaciones</h2>
      <h3 id="m4">¿Qué hago con el dinero de ${nm}?</h3>
      ${recsHTML(recs)}
    </section>`;
}

function verTemporadas(D, c) {
  const { ag, temp, porTocada, costo } = baseReportes(D, c);
  const cols = trabajo({ hoy: c.h, eventos: D.eventos, proximas: ag.proximas, temp });
  const recs = recsTemporada({ temp, hoy: c.h, costo, porTocada });
  if (!temp) {
    main.innerHTML = segmento('temporadas') + '<section class="card"><p class="vacio">Con 6 meses de historial aparecen tus temporadas. Puedes importar tu Excel.</p></section>';
    return;
  }
  const f = temp.filas;
  const orden = (k, cl) => f.filter((x) => x[cl] === k).sort((a, b) => (k === 'alta' ? b[cl === 'cIng' ? 'dIng' : 'dGas'] - a[cl === 'cIng' ? 'dIng' : 'dGas'] : a[cl === 'cIng' ? 'dIng' : 'dGas'] - b[cl === 'cIng' ? 'dIng' : 'dGas']));
  const fI = orden('alta', 'cIng'), bI = orden('baja', 'cIng'), fG = orden('alta', 'cGas'), bG = orden('baja', 'cGas');
  const nombres = (xs) => xs.slice(0, 3).map((x) => MESES_LARGOS[x.i]).join(', ') || '—';
  const sig = cols.filter((x) => x.futuro);
  const proxMes = sig[0];
  const faltan = proxMes && proxMes.tipico != null ? Math.max(0, Math.round(proxMes.tipico) - proxMes.agendadas) : 0;
  const mesesGasto = temp.primerGasto ? Math.round((Date.parse(c.h) - Date.parse(temp.primerGasto + '-01')) / (30.4 * 864e5)) : 0;

  main.innerHTML = segmento('temporadas') + `
    <section class="card seccion" aria-labelledby="t1">
      <h2>Ingresos por temporada</h2>
      <h3 id="t1">¿Cuáles son mis meses fuertes y flojos?</h3>
      <p class="hallazgo">Tus meses fuertes: <b>${nombres(fI)}</b>. Los flojos: <b>${nombres(bI)}</b>. Un mes normal te deja ${fmt(temp.pIng)}${fI[0] && bI[0] ? `; entre tu mejor y tu peor mes hay ${fmt(fI[0].ing - bI[0].ing)} de diferencia` : ''}.</p>
      <ul class="leyenda"><li><span class="l-mes l-alto"></span>Mes fuerte</li><li><span class="l-mes l-bajo"></span>Mes flojo</li><li><span class="l-prom"></span>Mes normal</li></ul>
      ${graficaTemporada({ filas: f, campo: 'ing', clase: 'cIng', promedio: temp.pIng, mesActual: c.h, id: 'g-t-ing', aria: `Ingreso promedio por mes; fuertes ${nombres(fI)}, flojos ${nombres(bI)}` })}
      <p class="fuente">Promedio de cada mes con tu historial desde ${mesLargo(temp.desde)}. Ingresos ya sin los gastos de cada tocada.</p>
    </section>

    <section class="card seccion" aria-labelledby="t2">
      <h2>Gastos por temporada</h2>
      <h3 id="t2">¿En qué meses se me va más?</h3>
      ${temp.pGas > 0 ? `
        <p class="hallazgo">Gastas más en <b>${nombres(fG)}</b> y menos en <b>${nombres(bG)}</b>. En un mes normal anotas ${fmt(temp.pGas)} de gastos.</p>
        <ul class="leyenda"><li><span class="l-mes l-bajo"></span>Gastas más</li><li><span class="l-mes l-alto"></span>Gastas menos</li><li><span class="l-prom"></span>Mes normal</li></ul>
        ${graficaTemporada({ filas: f.map((x) => ({ ...x, cGasInv: x.cGas === 'alta' ? 'baja' : x.cGas === 'baja' ? 'alta' : x.cGas })), campo: 'gas', clase: 'cGasInv', promedio: temp.pGas, mesActual: c.h, id: 'g-t-gas', aria: `Gasto anotado promedio por mes; más en ${nombres(fG)}` })}
        <p class="fuente">Solo lo que anotaste${mesesGasto ? `, desde ${mesLargo(temp.primerGasto)} (${mesesGasto} meses)` : ''}. Mientras más anotes, más fiel queda; los meses con pocos años de datos pesan menos.</p>`
      : '<p class="vacio">Todavía no hay gastos anotados suficientes.</p>'}
    </section>

    <section class="card seccion" aria-labelledby="t3">
      <h2>Trabajo</h2>
      <h3 id="t3">¿Cuántas tocadas vienen?</h3>
      <p class="hallazgo">${proxMes ? `En <b>${MESES_LARGOS[Number(proxMes.mes.slice(5, 7)) - 1]}</b> llevas ${proxMes.agendadas} tocada${proxMes.agendadas === 1 ? '' : 's'} en FamCal${proxMes.tipico != null ? `; un ${MESES_LARGOS[Number(proxMes.mes.slice(5, 7)) - 1]} normal tiene unas ${Math.round(proxMes.tipico)}` : ''}.${faltan ? ` Te faltan ~${faltan} (unos ${fmt(faltan * porTocada)}).` : ''}` : ''}</p>
      <ul class="leyenda"><li><span class="l-mes l-hechas"></span>Tocadas</li><li><span class="l-mes l-agendada"></span>Agendadas</li><li><span class="l-tipico"></span>Lo normal ese mes</li></ul>
      ${graficaTrabajo(cols, `Tocadas por mes de ${mesLargo(cols[0].mes)} a ${mesLargo(cols.at(-1).mes)}`)}
      <h3 class="sub-h">Fechas de los próximos 3 meses</h3>
      ${graficaAgenda({ hoy: c.h, eventos: D.eventos, proximas: ag.proximas })}
      <ul class="leyenda"><li><span class="l-dot"></span>Ya fue</li><li><span class="l-aro"></span>Agendada</li><li><span class="l-finde"></span>Vie a dom</li></ul>
    </section>

    <section class="card seccion" aria-labelledby="t4">
      <h2>Recomendaciones</h2>
      <h3 id="t4">¿Cómo me preparo para lo que viene?</h3>
      ${recsHTML(recs)}
      <p class="fuente">Tus gastos básicos de un mes: unos ${fmt(costo.total)} (pagos fijos ${fmt(costo.fijosMes)}, desayunos ${fmt(costo.desayunos)}, gasolina ${fmt(costo.gasolina)}, antojos ${fmt(costo.antojos)}).</p>
    </section>`;
}

async function verAnalisis() {
  const D = await datos();
  const c = calculos(D);
  const vista = new URLSearchParams(location.hash.split('?')[1] || '').get('v') || 'mes';
  if (vista === 'mes') return verMes(D, c);
  if (vista === 'temporadas') return verTemporadas(D, c);
  const meta = D.ajustes.meta_carro;
  const fin = c.proy.puntos[c.proy.puntos.length - 1];

  // 1. Prediccion
  const historia = D.cortes.length
    ? D.cortes.map((x) => ({ fecha: x.fecha, valor: x.total_sobres }))
    : [];
  if (!historia.length || fechaDeTs(historia[historia.length - 1].fecha) !== c.h) historia.push({ fecha: c.h, valor: c.totalSobres });
  const fuenteTasa = c.medida
    ? `Guardas el <b>${pct(c.tasa)}</b> de lo que ganas, medido con tus cortes de las últimas ${Math.round(c.medida.dias / 7)} semanas.`
    : `Uso un supuesto: guardas el <b>${pct(c.tasa)}</b> de lo que ganas. Con 2 cortes separados por 2 semanas lo mido con tus datos reales.`;
  const llegada = c.proy.llegada;
  const textoMeta = meta
    ? (llegada?.central
      ? `Llegas a tu meta de ${fmt(meta)} en <b>${mesLargo(llegada.central)}</b>${llegada.pronto && llegada.tarde && llegada.pronto !== llegada.tarde ? ` (entre ${mesLargo(llegada.pronto)} y ${mesLargo(llegada.tarde)})` : ''}.`
      : `A este ritmo tu meta de ${fmt(meta)} queda a más de 5 años.`)
    : 'Pon el precio del carro en Ajustes y te digo en qué mes llegas.';

  // 2. Puente del ultimo periodo
  const p = c.periodo;

  // 3. Pago por hora por tipo (ultimos 12 meses)
  const desde12 = sumarDias(c.h, -365);
  const ev12 = D.eventos.filter((e) => e.fecha >= desde12);
  const porTipo = TIPOS_EVENTO.map(([k, nombre]) => {
    const evs = ev12.filter((e) => e.tipo === k);
    const conHoras = evs.filter((e) => e.horas > 0);
    const horas = conHoras.reduce((s, e) => s + Number(e.horas), 0);
    return { k, nombre, n: evs.length, nh: conHoras.length, porHora: horas ? conHoras.reduce((s, e) => s + e.neto, 0) / horas : 0, porEvento: evs.length ? evs.reduce((s, e) => s + e.neto, 0) / evs.length : 0, total: evs.reduce((s, e) => s + e.neto, 0) };
  });
  const conHora = porTipo.filter((t) => t.nh >= 3).sort((a, b) => b.porHora - a.porHora);
  const sinHora = porTipo.filter((t) => t.n >= 3 && t.nh < 3);
  const porEvento = porTipo.filter((t) => t.n >= 3).sort((a, b) => b.porEvento - a.porEvento);

  // 4. Meses
  const mesActual = c.h.slice(0, 7);
  const meses = ultimos12(c.porMes, mesActual);
  const completos = meses.filter((m) => !m.parcial);
  const peor = completos.reduce((a, b) => (b.monto < a.monto ? b : a), completos[0] || { monto: 0, mes: mesActual });
  const mejor = completos.reduce((a, b) => (b.monto > a.monto ? b : a), completos[0] || { monto: 0, mes: mesActual });
  const promMes = completos.reduce((s, m) => s + m.monto, 0) / (completos.length || 1);

  main.innerHTML = `
    <section class="card seccion" aria-labelledby="a1">
      <h2>Predicción</h2>
      <h3 id="a1">¿Cuánto voy a tener ahorrado?</h3>
      <p class="hallazgo">A fin de ${mesLargo(fin.mes)} tendrías <b>${fmt(fin.central)}</b> en sobres, entre ${fmtK(fin.bajo)} si los meses son flojos y ${fmtK(fin.alto)} si son buenos. ${textoMeta}</p>
      <ul class="leyenda"><li><span class="l-real"></span>Tus cortes</li><li><span class="l-proy"></span>Lo esperado</li><li><span class="l-rango"></span>Mes flojo a mes bueno</li></ul>
      ${graficaAhorro({ historia, proy: c.proy.puntos, meta, aria: `Ahorro en sobres: hoy ${fmt(c.totalSobres)}, a fin de ${mesLargo(fin.mes)} ${fmt(fin.central)} esperado` })}
      <p class="fuente">${fuenteTasa} ${c.proy.porTocada
        ? `Cada tocada cuenta como ${fmt(c.proy.porTocada)} (${tarifasDe(D).horas_sugeridas || 3} h × ${fmt(tarifasDe(D).normal.monto)}). Por mes uso tus tocadas de FamCal o las que sueles tener (unas ${Math.round(c.proy.tocadasMes.centro)} al mes), lo que sea mayor.`
        : 'Lo que sueles ganar sale de tu historial por mes.'} Dantukisoft suma $2,000 desde febrero.</p>
      ${c.proy.porTocada ? `<details class="datos"><summary>Tocadas por mes en la predicción</summary><table><thead><tr><th>Mes</th><th>Agendadas</th><th>Usadas</th><th>Ingreso</th></tr></thead><tbody>${c.proy.puntos.map((x) => `<tr><td>${MESES_LARGOS[Number(x.mes.slice(5, 7)) - 1]}</td><td>${x.agendadas}</td><td>${x.tocadas.toFixed(1)}</td><td>${fmt(x.ingresoEsperado)}</td></tr>`).join('')}</tbody></table></details>` : ''}
    </section>

    <section class="card seccion" aria-labelledby="a2">
      <h2>Último corte</h2>
      <h3 id="a2">¿A dónde se fue lo que gané?</h3>
      ${p ? `
        <p class="hallazgo">Del ${fechaCorta(fechaDeTs(p.desde))} al ${fechaCorta(fechaDeTs(p.hasta))} ganaste <b>${fmt(p.ingresos)}</b>. ${p.sinExplicar > 0 ? `<b>${fmt(p.sinExplicar)}</b> salieron sin anotar (${p.ingresos ? pct(p.sinExplicar / p.ingresos) : '—'}).` : 'Todo lo que salió quedó anotado.'} A los sobres llegaron ${fmt(p.cambioSobres)}.</p>
        ${graficaPuente(p, `De ${fmt(p.ingresos)} ganados, ${fmt(p.gastos)} en gastos anotados, ${fmt(p.sinExplicar)} sin explicar y te quedaron ${fmt(p.cambio)}`)}`
      : `<p class="vacio">Necesitas al menos 2 cortes para ver esto. Haz tu corte el lunes o el viernes.</p>`}
    </section>

    <section class="card seccion" aria-labelledby="a3">
      <h2>Tus eventos, últimos 12 meses</h2>
      <h3 id="a3">${conHora.length >= 2 ? '¿Qué me paga mejor por hora?' : '¿Qué tipo de evento me deja más?'}</h3>
      ${conHora.length >= 2 ? `
        <p class="hallazgo"><b>${conHora[0].nombre}</b> te deja ${fmt(conHora[0].porHora)} por hora, ${fmt(conHora[0].porHora - conHora[1].porHora)} más que ${conHora[1].nombre.toLowerCase()}.${sinHora.length ? ` ${sinHora.map((t) => `${t.nombre} no tiene horas anotadas: promedia ${fmt(t.porEvento)} por día`).join('. ')}.` : ''}</p>
        ${graficaBarras(conHora.map((t) => ({ etq: t.nombre, valor: t.porHora, nota: `${t.nh} eventos` })), 'Pago neto por hora por tipo de evento', (v) => `${fmt(v)}/h`)}`
      : porEvento.length >= 2 ? `
        <p class="hallazgo">Por cada día, <b>${porEvento[0].nombre.toLowerCase()}</b> te deja ${fmt(porEvento[0].porEvento)} y ${porEvento[1].nombre.toLowerCase()} ${fmt(porEvento[1].porEvento)}.${conHora[0] ? ` En evento normal ganas ${fmt(conHora[0].porHora)} por hora.` : ''} Anota las horas en todos los tipos para comparar por hora.</p>
        ${graficaBarras(porEvento.map((t) => ({ etq: t.nombre, valor: t.porEvento, nota: `${t.n} días` })), 'Pago neto promedio por día de evento')}`
      : `<p class="vacio">Con eventos de al menos dos tipos aparece esta comparación.</p>`}
      <p class="fuente">Neto: lo cobrado menos los gastos del evento.</p>
    </section>

    <section class="card seccion" aria-labelledby="a4">
      <h2>Ingresos por mes</h2>
      <h3 id="a4">¿Qué meses son flojos?</h3>
      ${completos.length >= 3 ? `
        <p class="hallazgo">Tu mes más flojo fue <b>${mesLargo(peor.mes)}</b> con ${fmt(peor.monto)} y el mejor <b>${mesLargo(mejor.mes)}</b> con ${fmt(mejor.monto)}. En promedio ganas ${fmt(promMes)} al mes; en lo que va de ${MESES_LARGOS[Number(mesActual.slice(5, 7)) - 1]} llevas ${fmt(c.porMes.get(mesActual) || 0)}.</p>
        <ul class="leyenda"><li><span class="l-mes l-alto"></span>Mejor mes</li><li><span class="l-mes l-bajo"></span>Más flojo</li><li><span class="l-prom"></span>Promedio ${fmtK(promMes)}</li></ul>
        ${graficaMeses(meses, `Ingresos de los últimos 12 meses; el más bajo ${mesLargo(peor.mes)} y el más alto ${mesLargo(mejor.mes)}`)}`
      : `<p class="vacio">Con 3 meses de datos aparece esta gráfica. Puedes importar tu historial del Excel.</p>`}
    </section>`;
  main.insertAdjacentHTML('afterbegin', segmento('ahorro'));
}

// ---------------------------------------------------------------------
// Calendario
// ---------------------------------------------------------------------
let calMes = null, calDia = null;
async function verCalendario() {
  const D = await datos();
  const h = hoy();
  calMes = calMes || h.slice(0, 7);
  calDia = calDia && calDia.startsWith(calMes) ? calDia : (h.startsWith(calMes) ? h : `${calMes}-01`);
  const [y, m] = calMes.split('-').map(Number);
  const diasMes = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;

  const delDia = (dia) => ({
    eventos: D.eventos.filter((e) => e.fecha === dia),
    ingresos: D.movimientos.filter((x) => x.tipo === 'ingreso' && x.fecha === dia),
    gastos: D.movimientos.filter((x) => x.tipo === 'gasto' && x.fecha === dia),
    retiros: D.retiros.filter((r) => fechaDeTs(r.fecha) === dia),
    cortes: D.cortes.filter((x) => fechaDeTs(x.fecha) === dia),
    fijos: D.fijos.filter((f) => proximaFecha(f.dia, `${dia.slice(0, 7)}-01`) === dia),
    agenda: (D.agenda || []).filter((a) => ['agendado'].includes(a.estado) && fechaDeTs(a.inicio) === dia),
  });
  const tarifas = tarifasDe(D);
  const delMes = (x) => x.fecha.startsWith(calMes);
  const ingMes = D.eventos.filter(delMes).reduce((s, e) => s + e.neto, 0) + D.movimientos.filter((x) => x.tipo === 'ingreso' && delMes(x)).reduce((s, x) => s + x.monto, 0);
  const gasMes = D.movimientos.filter((x) => x.tipo === 'gasto' && delMes(x)).reduce((s, x) => s + x.monto, 0);
  const trabajados = new Set(D.eventos.filter(delMes).map((e) => e.fecha)).size;

  let celdas = '';
  for (let i = 0; i < offset; i++) celdas += '<button class="dia fuera" tabindex="-1" aria-hidden="true"></button>';
  for (let d = 1; d <= diasMes; d++) {
    const dia = `${calMes}-${String(d).padStart(2, '0')}`;
    const x = delDia(dia);
    const ing = x.eventos.reduce((s, e) => s + e.neto, 0) + x.ingresos.reduce((s, e) => s + e.monto, 0);
    const desc = [x.agenda.length ? `${x.agenda.length} tocada agendada` : '', ing ? `ingresos ${fmt(ing)}` : '', x.gastos.length ? `${x.gastos.length} gastos` : '', x.fijos.length ? `pago de ${x.fijos.map((f) => f.nombre).join(', ')}` : '', x.cortes.length ? 'corte' : ''].filter(Boolean).join(', ');
    celdas += `<button class="dia ${dia === h ? 'hoy' : ''}" data-dia="${dia}" aria-pressed="${dia === calDia}" aria-label="${d} de ${MESES_LARGOS[m - 1]}${desc ? ': ' + desc : ''}">
      <span>${d}</span>${ing ? `<span class="monto">${fmtK(ing).replace('$', '')}</span>` : ''}
      <span class="marcas" aria-hidden="true">${x.agenda.length ? '<i class="m-agenda"></i>' : ''}${x.gastos.length ? '<i class="m-gasto"></i>' : ''}${x.fijos.length ? '<i class="m-fijo"></i>' : ''}${x.cortes.length ? '<i class="m-corte"></i>' : ''}</span></button>`;
  }

  const sel = delDia(calDia);
  const items = [
    ...sel.eventos.map((e) => ({ t: 'eventos', id: e.id, txt: `${nombreDe(TIPOS_EVENTO, e.tipo)}${e.horas ? ` · ${e.horas} h` : ''}${e.nota ? ' · ' + e.nota : ''}`, monto: e.neto, cls: 'pos' })),
    ...sel.ingresos.map((x) => ({ t: 'movimientos', id: x.id, txt: nombreDe(FUENTES, x.categoria) + (x.nota ? ' · ' + x.nota : ''), monto: x.monto, cls: 'pos' })),
    ...sel.gastos.map((x) => ({ t: 'movimientos', id: x.id, txt: nombreDe(CATEGORIAS_GASTO, x.categoria) + (x.nota ? ' · ' + x.nota : '') + (x.impulsivo ? ' · impulsivo' : ''), monto: -x.monto, cls: '' })),
    ...sel.retiros.map((r) => ({ t: 'retiros_sobre', id: r.id, txt: 'Retiro de sobre' + (r.motivo ? ' · ' + r.motivo : ''), monto: r.monto, cls: 'warn' })),
  ];

  main.innerHTML = `
    <div class="cal-cab">
      <button class="icon-btn" id="cal-ant" aria-label="Mes anterior">${ico('izq')}</button>
      <h2>${MESES_LARGOS[m - 1]} ${y}</h2>
      <button class="icon-btn" id="cal-sig" aria-label="Mes siguiente">${ico('der')}</button>
    </div>
    <div class="cal-res">
      <div><b class="pos">${fmtK(ingMes)}</b><span>Ingresos</span></div>
      <div><b>${fmtK(gasMes)}</b><span>Gastos anotados</span></div>
      <div><b>${trabajados}</b><span>Días con evento</span></div>
    </div>
    <div class="cal" role="group" aria-label="Días de ${MESES_LARGOS[m - 1]}">
      ${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d) => `<div class="dow" aria-hidden="true">${d}</div>`).join('')}
      ${celdas}
    </div>
    <ul class="leyenda"><li><span class="monto pos" style="font-size:12px;font-weight:600">2.8k</span>Ingreso</li><li><i class="m-gasto"></i>Gasto</li><li><i class="m-fijo"></i>Pago fijo</li><li><i class="m-corte"></i>Corte</li><li><i class="m-agenda"></i>Tocada agendada</li></ul>
    <section class="card" aria-labelledby="t-dia">
      <h2 id="t-dia">${Number(calDia.slice(8))} de ${MESES_LARGOS[m - 1]}</h2>
      ${sel.fijos.map((f) => `<p class="hallazgo">${ico('aviso', 'sm')} Se paga ${esc(f.nombre.toLowerCase())}${f.monto ? ` (${fmt(f.monto)})` : ''}.</p>`).join('')}
      ${sel.agenda.map((a) => { const e = montoEsperado(a.tipo, a.horas, tarifas); const paso = (a.fin || a.inicio) < new Date().toISOString(); return `<div class="row"><span>${ico('musica', 'sm')} <b>${esc(a.titulo)}</b><br><span class="sub">${a.todo_el_dia ? 'Todo el día' : new Date(a.inicio).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: TZ })}${a.horas ? ` · ${a.horas} h` : ''}${e ? ` · ~${fmt(e)}` : ''}</span></span>${paso ? `<a class="btn chico primary" href="#evento?agenda=${a.id}">Registrar pago</a>` : '<span class="pill abierto">Agendada</span>'}</div>`; }).join('')}
      ${sel.cortes.map((x) => `<p class="hallazgo">Corte: patrimonio ${fmt(x.patrimonio)}${x.sin_explicar != null ? `, sin explicar ${fmt(x.sin_explicar)}` : ''}.</p>`).join('')}
      <div>${items.map((it) => `
        <div class="it"><span>${esc(it.txt)}</span><span class="${it.cls}">${it.monto > 0 && it.cls === 'pos' ? '+' : ''}${fmt(it.monto)}</span>
        <button class="icon-btn peligro" data-borrar="${it.t}:${it.id}" aria-label="Borrar ${esc(it.txt)}">${ico('borrar', 'sm')}</button></div>`).join('')
        || (sel.fijos.length || sel.cortes.length || sel.agenda.length ? '' : '<p class="vacio">Sin movimientos este día.</p>')}</div>
      <a class="btn chico" href="#registrar">Registrar algo</a>
    </section>`;

  $('#cal-ant').onclick = () => { calMes = sumarMeses(calMes, -1); calDia = null; verCalendario(); };
  $('#cal-sig').onclick = () => { calMes = sumarMeses(calMes, 1); calDia = null; verCalendario(); };
  $$('[data-dia]').forEach((b) => { b.onclick = () => { calDia = b.dataset.dia; verCalendario().then(() => $(`[data-dia="${calDia}"]`)?.focus()); }; });
  activarBorrar(verCalendario);
}

function activarBorrar(despues) {
  $$('[data-borrar]').forEach((b) => {
    b.onclick = async () => {
      if (b.dataset.confirmar !== '1') {
        b.dataset.confirmar = '1';
        b.classList.add('primary');
        b.setAttribute('aria-label', 'Toca otra vez para borrar');
        aviso('Toca otra vez para borrar.');
        return;
      }
      const [tabla, id] = b.dataset.borrar.split(':');
      if (!navigator.onLine) return aviso('Para borrar necesitas conexión.', true);
      try { await q(sb.from(tabla).delete().eq('id', id)); invalidar(); aviso('Borrado.'); despues(); }
      catch (err) { aviso(errorAmable(err), true); }
    };
  });
}

// ---------------------------------------------------------------------
// Registrar
// ---------------------------------------------------------------------
async function verRegistrar() {
  main.innerHTML = `
    <nav class="menu" aria-label="Qué quieres registrar">
      <a href="#evento"><span class="ico">${ico('musica')}</span><span><b>Evento</b><small>Lo que cobraste por tocar</small></span>${ico('der', 'sm')}</a>
      <a href="#gasto"><span class="ico w">${ico('gasto')}</span><span><b>Gasto</b><small>Comida, delivery, gasolina…</small></span>${ico('der', 'sm')}</a>
      <a href="#ingreso"><span class="ico">${ico('ingreso')}</span><span><b>Otro ingreso</b><small>Beca, Dantukisoft</small></span>${ico('der', 'sm')}</a>
      <a href="#retiro"><span class="ico w">${ico('sobre')}</span><span><b>Sacar de un sobre</b><small>No cuenta como gasto</small></span>${ico('der', 'sm')}</a>
    </nav>`;
}

async function verEvento() {
  const D = await datos();
  const tarifas = tarifasDe(D);
  const idAgenda = new URLSearchParams(location.hash.split('?')[1] || '').get('agenda');
  const a = idAgenda ? (D.agenda || []).find((x) => x.id === idAgenda) : null;
  let ultimoTipo = 'normal';
  try { ultimoTipo = localStorage.getItem('ultimo-tipo') || 'normal'; } catch { /* nada */ }
  const tipo0 = a?.tipo || ultimoTipo;
  const esperado0 = a ? montoEsperado(a.tipo, a.horas, tarifas) : null;
  main.innerHTML = `
    <form id="f" novalidate>
      ${a ? `<p class="card ahorro">Tocada de FamCal: <b>${esc(a.titulo)}</b>, ${fechaCorta(fechaDeTs(a.inicio))}${a.horas ? `, ${a.horas} h` : ''}.</p>` : ''}
      ${chips('tipo', 'Tipo de evento', TIPOS_EVENTO, tipo0)}
      ${campoDinero('monto', 'Monto total cobrado', '', esperado0 ?? '')}
      ${campo('horas', 'Horas', `inputmode="decimal" autocomplete="off" placeholder="Ej. 3" value="${a?.horas ?? ''}"`, 'Con tarifa por hora, el monto se calcula solo.')}
      <div class="card"><h2>Gastos del evento</h2><div id="gastos" class="seccion"></div><button type="button" class="chico" id="add">Agregar gasto del evento</button></div>
      <div class="card ahorro" id="resumen" aria-live="polite"></div>
      ${campo('fecha', 'Fecha', `type="date" value="${a ? fechaDeTs(a.inicio) : hoy()}" required`)}
      ${campo('nota', 'Nota (opcional)', `autocomplete="off" placeholder="Lugar o cliente" value="${esc(a?.titulo ?? '')}"`)}
      <button class="primary" type="submit">Guardar evento</button>
    </form>`;
  const f = $('#f'), cont = $('#gastos');
  let n = 0;
  const gastos = () => $$('.gasto-ev', cont).map((r) => ({ concepto: r.querySelector('select').value, monto: entero(r.querySelector('input').value) })).filter((g) => g.monto > 0);
  const resumen = () => {
    const total = entero(f.monto.value), g = gastos().reduce((s, x) => s + x.monto, 0), hrs = num(f.horas.value), neto = total - g;
    $('#resumen').innerHTML = `<div class="row"><span>Ganancia neta</span><span class="mid">${fmt(neto)}</span></div>${hrs > 0 ? `<div class="row"><span>Por hora</span><span>${fmt(neto / hrs)} neto</span></div>` : ''}`;
  };
  $('#add').onclick = () => {
    n++;
    cont.insertAdjacentHTML('beforeend', `<div class="gasto-ev"><select id="gc-${n}" aria-label="Concepto del gasto ${n}">${CONCEPTOS_EVENTO.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select><input id="gm-${n}" aria-label="Monto del gasto ${n}" inputmode="numeric" placeholder="$0"><button type="button" class="peligro" aria-label="Quitar gasto ${n}">${ico('quitar', 'sm')}</button></div>`);
    const fila = cont.lastElementChild;
    fila.querySelector('button').onclick = () => { fila.remove(); resumen(); };
    fila.querySelector('input').oninput = resumen;
    fila.querySelector('input').focus();
  };
  // Monto automatico con la tarifa, mientras no lo escribas a mano
  let montoAMano = !!f.monto.value && !a;
  const autoMonto = () => {
    if (montoAMano) return;
    const hs = num(f.horas.value);
    const t = tarifas[f.tipo.value];
    // En el registro manual solo se calcula con las horas que escribas (sin horas no se adivina)
    const m = t?.modo === 'hora' && !hs ? null : montoEsperado(f.tipo.value, hs, tarifas);
    f.monto.value = m ?? '';
    resumen();
  };
  f.monto.oninput = () => { montoAMano = true; resumen(); };
  f.horas.oninput = () => { autoMonto(); resumen(); };
  $$('input[name=tipo]', f).forEach((r) => r.addEventListener('change', autoMonto));
  if (!f.monto.value) autoMonto();
  resumen();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const monto = entero(f.monto.value);
    if (monto <= 0) return marcarError(f.monto, 'Escribe cuánto cobraste, por ejemplo 2800.');
    const b = f.querySelector('[type=submit]'); b.disabled = true;
    if (a) {
      try { localStorage.setItem('ultimo-tipo', f.tipo.value); } catch { /* nada */ }
      return registrarCobro(a, monto, num(f.horas.value), f.tipo.value, f.fecha.value, gastos(), f.nota.value.trim() || null).catch((err) => { aviso(errorAmable(err), true); b.disabled = false; });
    }
    try {
      const g = gastos();
      const id = nuevoId(), creado = new Date().toISOString();
      const pasos = [{ tabla: 'eventos', filas: [{ id, tipo: f.tipo.value, monto_total: monto, horas: num(f.horas.value) || null, fecha: f.fecha.value, nota: f.nota.value.trim() || null, creado_en: creado }] }];
      if (g.length) pasos.push({ tabla: 'evento_gastos', filas: g.map((x) => ({ id: nuevoId(), ...x, evento_id: id })) });
      try { localStorage.setItem('ultimo-tipo', f.tipo.value); } catch { /* nada */ }
      await registrar(pasos, `Evento de ${fmt(monto)}`, `Evento guardado: ${fmt(monto - g.reduce((s, x) => s + x.monto, 0))} neto`);
    } catch (err) { aviso(errorAmable(err), true); b.disabled = false; }
  };
}

async function verGasto() {
  const D = await datos();
  const c = calculos(D);
  const pres = D.ajustes.presupuesto_antojos;
  main.innerHTML = `
    <form id="f" novalidate>
      ${campoDinero('monto', 'Monto')}
      ${chips('categoria', 'Categoría', CATEGORIAS_GASTO.filter(([k]) => k !== 'fijos'), 'comida')}
      ${chips('medio', 'Pagado con', MEDIOS, 'debito')}
      <label class="switch" for="impulsivo"><span>Fue impulsivo<br><span class="ayuda">Delivery y antojos se marcan solos.</span></span><input type="checkbox" id="impulsivo" name="impulsivo"></label>
      <div class="card" id="antojo" aria-live="polite"></div>
      ${campo('fecha', 'Fecha', `type="date" value="${hoy()}" required`)}
      ${campo('nota', 'Nota (opcional)', 'autocomplete="off"')}
      <button class="primary" type="submit">Guardar gasto</button>
    </form>`;
  const f = $('#f');
  const pinta = () => {
    const es = f.impulsivo.checked || ANTOJO.includes(f.categoria.value);
    const despues = c.antojos + (es ? entero(f.monto.value) : 0);
    const quedan = pres - despues;
    $('#antojo').className = 'card' + (es && quedan < 0 ? ' aviso' : '');
    $('#antojo').innerHTML = es
      ? `<div class="row"><span>Antojos de la semana</span><b class="${quedan < 0 ? 'neg' : ''}">${quedan >= 0 ? `${fmt(quedan)} libres` : `${fmt(-quedan)} de más`}</b></div><div class="bullet ${quedan < 0 ? 'bad' : despues >= pres * 0.8 ? 'warn' : ''}"><i style="width:${Math.min(100, (despues / pres) * 100)}%"></i></div>`
      : `<p class="sub">No cuenta como antojo. Llevas ${fmt(c.antojos)} de ${fmt(pres)} esta semana.</p>`;
  };
  $$('input[name=categoria]', f).forEach((r) => r.addEventListener('change', () => { if (ANTOJO.includes(r.value)) f.impulsivo.checked = true; pinta(); }));
  f.impulsivo.onchange = pinta; f.monto.oninput = pinta;
  pinta();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const monto = entero(f.monto.value);
    if (monto <= 0) return marcarError(f.monto, 'Escribe cuánto gastaste, por ejemplo 150.');
    const b = f.querySelector('[type=submit]'); b.disabled = true;
    try {
      await registrar([{ tabla: 'movimientos', filas: [{ id: nuevoId(), tipo: 'gasto', categoria: f.categoria.value, monto, medio: f.medio.value, impulsivo: f.impulsivo.checked, fecha: f.fecha.value, nota: f.nota.value.trim() || null, creado_en: new Date().toISOString() }] }], `Gasto de ${fmt(monto)}`, `Gasto guardado: ${fmt(monto)}`);
    } catch (err) { aviso(errorAmable(err), true); b.disabled = false; }
  };
}

async function verIngreso() {
  main.innerHTML = `
    <form id="f" novalidate>
      ${chips('fuente', 'Fuente', FUENTES, 'beca')}
      ${campoDinero('monto', 'Monto', 'Los pagos por tocar van en Evento.')}
      ${chips('medio', 'Llegó a', [['debito', 'Débito'], ['cartera', 'Cartera']], 'debito')}
      ${campo('fecha', 'Fecha', `type="date" value="${hoy()}" required`)}
      ${campo('nota', 'Nota (opcional)', 'autocomplete="off"')}
      <button class="primary" type="submit">Guardar ingreso</button>
    </form>`;
  const f = $('#f');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const monto = entero(f.monto.value);
    if (monto <= 0) return marcarError(f.monto, 'Escribe el monto que recibiste.');
    try {
      await registrar([{ tabla: 'movimientos', filas: [{ id: nuevoId(), tipo: 'ingreso', categoria: f.fuente.value, fuente: f.fuente.value, monto, medio: f.medio.value, fecha: f.fecha.value, nota: f.nota.value.trim() || null, creado_en: new Date().toISOString() }] }], `Ingreso de ${fmt(monto)}`, `Ingreso guardado: ${fmt(monto)}`);
    } catch (err) { aviso(errorAmable(err), true); }
  };
}

async function verRetiro() {
  const D = await datos();
  const sobres = D.sobres.filter((s) => s.saldo_esperado > 0);
  if (!sobres.length) { main.innerHTML = '<div class="card"><p class="vacio">No hay sobres con dinero todavía. Haz un corte primero.</p><a class="btn primary" href="#corte">Hacer corte</a></div>'; return; }
  main.innerHTML = `
    <form id="f" novalidate>
      <div class="campo"><label for="sobre">Sobre</label><select id="sobre" name="sobre">${sobres.map((s) => `<option value="${s.sobre_id}">Sobre ${s.numero} · ${fmt(s.saldo_esperado)}</option>`).join('')}</select></div>
      ${campoDinero('monto', 'Monto que sacas')}
      ${chips('destino', 'Lo pasas a', [['cartera', 'Cartera'], ['debito', 'Débito']], 'cartera')}
      ${campo('motivo', 'Motivo', 'autocomplete="off" placeholder="Ej. reparación del auto"')}
      <label class="switch" for="reponer"><span>Lo voy a reponer</span><input type="checkbox" id="reponer" name="reponer" checked></label>
      <p class="sub">Sacar de un sobre no es gasto. Si lo gastas, anótalo como gasto o aparecerá como dinero sin explicar en tu siguiente corte.</p>
      <button class="primary" type="submit">Guardar retiro</button>
    </form>`;
  const f = $('#f');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const s = sobres.find((x) => x.sobre_id === f.sobre.value);
    const monto = entero(f.monto.value);
    if (monto <= 0) return marcarError(f.monto, 'Escribe cuánto sacaste.');
    if (monto > s.saldo_esperado) return marcarError(f.monto, `El sobre ${s.numero} solo tiene ${fmt(s.saldo_esperado)}.`);
    try {
      await registrar([{ tabla: 'retiros_sobre', filas: [{ id: nuevoId(), sobre_id: s.sobre_id, monto, destino: f.destino.value, motivo: f.motivo.value.trim() || null, reponer: f.reponer.checked, fecha: new Date().toISOString() }] }], `Retiro de ${fmt(monto)}`, `Retiro guardado: ${fmt(monto)} del sobre ${s.numero}`);
    } catch (err) { aviso(errorAmable(err), true); }
  };
}

// ---------------------------------------------------------------------
// Corte
// ---------------------------------------------------------------------
async function verCorte() {
  const D = await datos();
  const sobres = D.sobres.map((s) => ({ ...s }));
  const ultimo = D.cortes[D.cortes.length - 1];
  const abierto = sobres.find((s) => !s.lleno_en);
  const llenos = sobres.filter((s) => s.lleno_en);
  const orden = [...llenos.filter((s) => s.saldo_esperado < s.capacidad), ...llenos.filter((s) => s.saldo_esperado >= s.capacidad), ...(abierto ? [abierto] : [])];

  const fila = (s) => {
    const falta = s.lleno_en && s.saldo_esperado < s.capacidad;
    const pill = !s.lleno_en ? '<span class="pill abierto">Abierto</span>' : falta ? '<span class="pill reponer">Por reponer</span>' : '<span class="pill lleno">Lleno</span>';
    return `<div class="sobre"><div><label class="nom" for="s-${s.sobre_id}">Sobre ${s.numero} ${pill}</label><span class="ayuda">Esperado ${fmt(s.saldo_esperado)}${!s.lleno_en ? ` · si pasa de ${fmtK(s.capacidad)} se abre otro` : ''}</span></div>
      <input id="s-${s.sobre_id}" data-sobre="${s.sobre_id}" data-cap="${s.capacidad}" data-abierto="${s.lleno_en ? '' : '1'}" inputmode="numeric" autocomplete="off" value="${s.saldo_esperado}"></div>`;
  };
  const antes = (v) => (ultimo ? `en el corte anterior ${fmt(v)}` : '');

  main.innerHTML = `
    <form id="f" novalidate>
      <p class="sub">${ultimo ? 'Cuenta lo que tienes ahora. Los sobres ya traen lo esperado; corrige solo lo que no cuadre.' : 'Primer corte: cuenta lo que tienes hoy en cada sobre, en tu cartera y en tus tarjetas.'}</p>
      <section class="card ahorro"><h2>Sobres</h2>${orden.map(fila).join('')}</section>
      <section class="card"><h2>Fuera de los sobres</h2>
        ${[['cartera', 'Cartera', ultimo?.cartera], ['debito', 'Tarjeta de débito (saldo)', ultimo?.debito], ['credito', 'Tarjeta de crédito (lo que debes)', ultimo?.deuda_credito]]
          .map(([k, t, v]) => campoDinero(k, t, antes(v)) + (ultimo ? `<button type="button" class="chico" data-igual="${k}" data-v="${v}">Sigue igual: ${fmt(v)}</button>` : '')).join('')}
      </section>
      <section class="card" id="res" aria-live="polite"></section>
      <button class="primary" type="submit">Guardar corte</button>
    </form>`;
  const f = $('#f');
  const val = () => {
    const sob = $$('[data-sobre]', f).map((i) => ({ id: i.dataset.sobre, cap: Number(i.dataset.cap), abierto: !!i.dataset.abierto, monto: entero(i.value), input: i }));
    return { sob, total: sob.reduce((s, x) => s + x.monto, 0), cartera: entero(f.cartera.value), debito: entero(f.debito.value), credito: entero(f.credito.value) };
  };
  // Mientras no escribas un campo, la vista previa usa lo del corte anterior (no lo cuenta como $0)
  const NOMBRES = { cartera: 'cartera', debito: 'débito', credito: 'crédito' };
  const ANTES = { cartera: ultimo?.cartera ?? 0, debito: ultimo?.debito ?? 0, credito: ultimo?.deuda_credito ?? 0 };
  const pinta = () => {
    const v = val();
    const vacios = Object.keys(NOMBRES).filter((k) => f[k].value.trim() === '');
    const usa = (k) => (vacios.includes(k) ? ANTES[k] : v[k]);
    const pat = v.total + usa('cartera') + usa('debito') - usa('credito');
    const fuera = usa('cartera') + usa('debito') - usa('credito');
    $('#res').innerHTML = `<div class="lista"><div class="row"><span>Total en sobres</span><span>${fmt(v.total)}</span></div><div class="row"><span>Fuera de los sobres</span><span>${fmt(fuera)}</span></div><div class="row"><span>Patrimonio</span><span class="mid">${fmt(pat)}</span></div>${ultimo && vacios.length ? `<p class="ayuda">Falta contar ${vacios.map((k) => NOMBRES[k]).join(', ')}: por ahora uso lo del corte anterior.</p>` : ''}${ultimo ? `<div class="row"><span>Cambio desde el corte anterior</span><b class="${pat >= ultimo.patrimonio ? 'pos' : 'neg'}">${pat >= ultimo.patrimonio ? '+' : ''}${fmt(pat - ultimo.patrimonio)}</b></div>` : ''}</div>`;
  };
  f.addEventListener('input', pinta);
  f.addEventListener('click', (e) => {
    const b = e.target.closest('[data-igual]'); if (!b) return;
    const i = f[b.dataset.igual]; i.value = b.dataset.v; i.removeAttribute('aria-invalid');
    pinta();
  });
  pinta();

  f.onsubmit = async (e) => {
    e.preventDefault();
    const v = val();
    for (const [id, txt] of [['cartera', 'Escribe cuánto traes en la cartera (0 si nada).'], ['debito', 'Escribe el saldo de tu débito (0 si nada).'], ['credito', 'Escribe cuánto debes en la tarjeta (0 si nada).']]) {
      if (f[id].value.trim() === '') return marcarError(f[id], txt);
    }
    const pasado = v.sob.find((s) => !s.abierto && s.monto > s.cap);
    if (pasado) return marcarError(pasado.input, `Un sobre lleno no puede pasar de ${fmt(pasado.cap)}.`);
    if (!navigator.onLine) return aviso('El corte necesita internet porque compara con todo lo que ya subiste. Tus registros sí se guardan sin señal.', true);
    if (leerLocal(COLA, []).length) {
      await sincronizar();
      if (leerLocal(COLA, []).length) return aviso('Primero deben subirse tus registros guardados sin señal. Inténtalo cuando tengas conexión.', true);
    }
    const b = f.querySelector('[type=submit]'); b.disabled = true;
    try {
      const filas = v.sob.filter((s) => !s.abierto).map((s) => ({ sobre_id: s.id, monto: s.monto }));
      const ab = v.sob.find((s) => s.abierto);
      if (ab) {
        let resto = ab.monto, actual = ab.id, numero = Math.max(...sobres.map((s) => s.numero));
        while (resto >= ab.cap) {
          filas.push({ sobre_id: actual, monto: ab.cap });
          resto -= ab.cap;
          await q(sb.from('sobres').update({ lleno_en: hoy() }).eq('id', actual));
          numero += 1;
          actual = (await q(sb.from('sobres').insert({ numero, capacidad: ab.cap }).select('id').single())).id;
        }
        filas.push({ sobre_id: actual, monto: resto });
      }
      const corte = await q(sb.from('cortes').insert({ cartera: v.cartera, debito: v.debito, deuda_credito: v.credito }).select('id').single());
      await q(sb.from('corte_sobres').insert(filas.map((x) => ({ ...x, corte_id: corte.id }))));
      const sinExplicar = await q(sb.rpc('cerrar_corte', { p_corte_id: corte.id }));
      const repuestos = v.sob.filter((s) => !s.abierto && s.monto >= s.cap).map((s) => s.id);
      if (repuestos.length) await q(sb.from('retiros_sobre').update({ repuesto_en: hoy() }).in('sobre_id', repuestos).is('repuesto_en', null));
      invalidar();
      resultadoCorte(corte.id, sinExplicar);
    } catch (err) { aviso(errorAmable(err), true); b.disabled = false; }
  };
}

function resultadoCorte(corteId, s) {
  $('#titulo').textContent = 'Corte guardado';
  if (s == null) {
    main.innerHTML = `<section class="card ahorro"><h2>Primer corte listo</h2><p class="hallazgo">Desde ahora cada corte se compara con el anterior y te dice cuánto salió sin anotar. Con dos cortes separados por dos semanas, la predicción usa tu ritmo real.</p><a class="btn primary" href="#inicio">Ir a inicio</a></section>`;
    return;
  }
  const bien = s <= 0;
  main.innerHTML = `
    <section class="card ${bien ? 'ahorro' : 'aviso'}">
      <h2>${s < 0 ? 'Dinero de más' : 'Dinero sin explicar'}</h2>
      <div class="big">${fmt(Math.abs(s))}</div>
      <p class="hallazgo">${bien ? (s < 0 ? `Tienes ${fmt(-s)} más de lo que dicen tus registros. Quizá falta anotar un ingreso.` : 'Todo cuadra con lo que anotaste.') : 'Salió este dinero sin quedar anotado. Si recuerdas en qué se fue, repártelo abajo.'}</p>
    </section>
    ${bien ? '' : `
    <form id="rep" class="card" novalidate>
      <h2>¿En qué se fue?</h2>
      <div id="filas" class="seccion"></div>
      <button type="button" class="chico" id="add">Agregar otra categoría</button>
      <button class="primary" type="submit">Guardar reparto</button>
    </form>`}
    <a class="btn" href="#analisis">Ver análisis</a>`;
  if (bien) return;
  const cont = $('#filas');
  let n = 0;
  const add = () => {
    n++;
    cont.insertAdjacentHTML('beforeend', `<div class="gasto-ev"><select id="rc-${n}" aria-label="Categoría ${n}">${CATEGORIAS_GASTO.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select><input id="rm-${n}" aria-label="Monto ${n}" inputmode="numeric" placeholder="$0"><button type="button" class="peligro" aria-label="Quitar ${n}">${ico('quitar', 'sm')}</button></div>`);
    const fila = cont.lastElementChild;
    fila.querySelector('button').onclick = () => fila.remove();
  };
  add();
  $('#add').onclick = add;
  $('#rep').onsubmit = async (e) => {
    e.preventDefault();
    const filas = $$('.gasto-ev', cont).map((r) => ({ corte_id: corteId, categoria: r.querySelector('select').value, monto: entero(r.querySelector('input').value) })).filter((x) => x.monto > 0);
    if (!filas.length) return marcarError(cont.querySelector('input'), 'Escribe al menos un monto.');
    try { await guardarY(() => q(sb.from('corte_reparto').insert(filas)), 'Reparto guardado.', '#analisis'); }
    catch (err) { aviso(errorAmable(err), true); }
  };
}

// ---------------------------------------------------------------------
// Ajustes, historial, instalacion
// ---------------------------------------------------------------------
async function verAjustes() {
  const D = await datos();
  const a = D.ajustes;
  const fallidos = leerLocal(FALLIDOS, []);
  main.innerHTML = `
    <form id="f" class="card" novalidate>
      <h2>Metas y límites</h2>
      ${campoDinero('meta', 'Precio del carro (meta)', 'Con esto la predicción te dice en qué mes llegas.', a.meta_carro ?? '')}
      ${campoDinero('antojos', 'Antojos por semana', 'Incluye delivery.', a.presupuesto_antojos)}
      ${campoDinero('tope', 'Colchón en débito para imprevistos', 'Lo que pase de aquí te sugiero pasarlo a los sobres.', a.tope_fuera_de_sobres)}
      ${campo('aviso', 'Avisar de pagos fijos con días de anticipación', `inputmode="numeric" value="${a.dias_aviso_fijos}"`)}
      <button class="primary" type="submit">Guardar ajustes</button>
    </form>
    <form id="f-famcal" class="card" novalidate>
      <h2>Agenda de FamCal</h2>
      ${campo('famcal', 'Enlace de suscripción', `type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://ics.famcal.polycents.com/…" value="${esc(a.famcal_url ?? '')}"`, 'Puedes pegarlo con o sin https://. Es privado: no lo compartas.')}
      <fieldset class="seccion" style="border:0;padding:0;margin:0"><legend class="etq" style="font-weight:500;margin-bottom:8px">Tarifas</legend>
        ${TIPOS_EVENTO.map(([k, nombre]) => { const t = tarifasDe(D)[k]; return `<div class="tarifa"><label for="t-${k}">${nombre}</label><input id="t-${k}" name="t-${k}" inputmode="numeric" placeholder="$0" value="${t.monto ?? ''}"><select id="m-${k}" name="m-${k}" aria-label="Forma de cobro de ${nombre}"><option value="hora" ${t.modo === 'hora' ? 'selected' : ''}>por hora</option><option value="evento" ${t.modo === 'evento' ? 'selected' : ''}>por evento</option></select></div>`; }).join('')}
        <div class="tarifa"><label for="h-sug">Horas por tocada (sugerencia)</label><input id="h-sug" name="h-sug" inputmode="decimal" value="${tarifasDe(D).horas_sugeridas || 3}"><span class="sub">horas</span></div>
        <span class="ayuda">Las horas sugeridas se usan cuando FamCal no trae horas: para el botón resaltado al cobrar y para las predicciones. Siempre puedes registrar menos o más.</span>
      </fieldset>
      <button class="primary" type="submit">Guardar agenda y tarifas</button>
      ${a.famcal_url ? `<button type="button" id="sync-famcal">Actualizar agenda ahora</button><p class="sub">${a.famcal_sync ? `Última actualización: ${fechaCorta(fechaDeTs(a.famcal_sync))} ${new Date(a.famcal_sync).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: TZ })}` : 'Todavía no se ha leído.'}</p>` : ''}
    </form>
    ${fallidos.length ? `
    <section class="card aviso"><h2>Registros que no se pudieron subir</h2>
      ${fallidos.map((op, i) => `<div class="it"><span>${esc(op.desc)}<br><span class="sub">${esc(op.error)}</span></span><span></span><button class="chico" data-reintentar="${i}">Reintentar</button></div>`).join('')}
      <button class="chico peligro" id="descartar">Descartar estos registros</button>
    </section>` : ''}
    <section class="card"><h2>Respaldo</h2>
      <p class="sub">Descarga todos tus eventos, gastos, ingresos, retiros y cortes en archivos CSV que abren en Excel o Google Sheets.</p>
      <button id="exportar">Exportar a CSV</button>
    </section>
    <nav class="menu" aria-label="Más opciones">
      <a href="#historial"><span class="ico">${ico('calendario')}</span><span><b>Historial</b><small>Últimos registros, con opción de borrar</small></span>${ico('der', 'sm')}</a>
      <a href="#instalar"><span class="ico">${ico('inicio')}</span><span><b>Instalar y widgets</b><small>iPhone, Atajos y Scriptable</small></span>${ico('der', 'sm')}</a>
    </nav>
    <section class="card"><h2>Cuenta</h2><p class="sub">${esc(sesion?.user?.email || '')}</p><button id="salir" class="peligro">Cerrar sesión</button></section>`;
  const f = $('#f');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const antojos = entero(f.antojos.value);
    if (antojos <= 0) return marcarError(f.antojos, 'Pon un monto mayor a 0.');
    const dias = Math.min(15, Math.max(0, entero(f.aviso.value)));
    if (!navigator.onLine) return aviso('Para cambiar ajustes necesitas conexión.', true);
    try {
      await guardarY(async () => {
        await q(sb.from('ajustes').update({ meta_carro: entero(f.meta.value) || null, presupuesto_antojos: antojos, tope_fuera_de_sobres: entero(f.tope.value), dias_aviso_fijos: dias }).eq('user_id', sesion.user.id));
        await q(sb.from('fijos').update({ dias_aviso: dias }).eq('activo', true));
      }, 'Ajustes guardados.', '#inicio');
    } catch (err) { aviso(errorAmable(err), true); }
  };
  $('#salir').onclick = () => sb.auth.signOut();
  const ff = $('#f-famcal');
  ff.onsubmit = async (e) => {
    e.preventDefault();
    // El iPhone muestra el servidor sin https://: se agrega solo
    let url = ff.famcal.value.trim().replace(/\s+/g, '');
    if (url && !/^[a-z]+:\/\//i.test(url)) url = 'https://' + url;
    if (url && !/^(https|webcal):\/\/[^/]+\.[^/]+\/./i.test(url)) return marcarError(ff.famcal, 'Ese enlace no parece completo. Cópialo de nuevo desde FamCal o desde Ajustes del iPhone → Calendario → Cuentas.');
    if (!navigator.onLine) return aviso('Para cambiar ajustes necesitas conexión.', true);
    const tarifas = Object.fromEntries(TIPOS_EVENTO.map(([k]) => [k, { modo: ff[`m-${k}`].value, monto: entero(ff[`t-${k}`].value) || null }]));
    tarifas.horas_sugeridas = Math.min(12, Math.max(1, num(ff['h-sug'].value) || 3));
    try {
      await q(sb.from('ajustes').update({ famcal_url: url || null, tarifas }).eq('user_id', sesion.user.id));
      invalidar();
      await datos();
      if (url) {
        aviso('Guardado. Leyendo tu agenda de FamCal…');
        const r = await sincronizarAgenda(true);
        aviso(`Agenda lista: ${r.nuevas} tocadas nuevas, ${r.actualizadas} actualizadas.`);
      } else aviso('Tarifas guardadas.');
      verAjustes();
    } catch (err) { aviso(`No se pudo leer FamCal: ${errorAmable(err)}`, true); }
  };
  $('#sync-famcal')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    try { const r = await sincronizarAgenda(true); aviso(`Agenda actualizada: ${r.nuevas} nuevas, ${r.actualizadas} actualizadas, ${r.canceladas} canceladas.`); verAjustes(); }
    catch (err) { aviso(`No se pudo leer FamCal: ${errorAmable(err)}`, true); e.target.disabled = false; }
  });
  $('#exportar').onclick = () => exportarCSV(D).catch((e) => aviso(errorAmable(e), true));
  $$('[data-reintentar]').forEach((b) => {
    b.onclick = async () => {
      const lista = leerLocal(FALLIDOS, []);
      const [op] = lista.splice(Number(b.dataset.reintentar), 1);
      guardarLocal(FALLIDOS, lista);
      guardarLocal(COLA, [...leerLocal(COLA, []), { ...op, error: undefined }]);
      await sincronizar();
      verAjustes();
    };
  });
  $('#descartar')?.addEventListener('click', () => { guardarLocal(FALLIDOS, []); pintarPendientes(); verAjustes(); });
}

// ---------------------------------------------------------------------
// Exportar a CSV (se abre en Excel: separador coma y UTF-8 con BOM)
// ---------------------------------------------------------------------
function csv(filas) {
  const celda = (v) => {
    if (v == null) return '';
    const s = String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + filas.map((f) => f.map(celda).join(',')).join('\r\n');
}

async function exportarCSV(D) {
  const gastosDe = new Map();
  for (const g of D.gastosEv) gastosDe.set(g.evento_id, (gastosDe.get(g.evento_id) || 0) + g.monto);
  const sobre = new Map(D.sobres.map((s) => [s.sobre_id, s.numero]));
  const movs = [
    ['fecha', 'registrado', 'tipo', 'categoria', 'monto', 'gastos_del_evento', 'neto', 'horas', 'medio', 'impulsivo', 'nota'],
    ...[
      ...D.eventos.map((e) => [e.fecha, e.creado_en, 'evento', nombreDe(TIPOS_EVENTO, e.tipo), e.monto_total, gastosDe.get(e.id) || 0, e.neto, e.horas ?? '', '', '', e.nota]),
      ...D.movimientos.map((m) => [m.fecha, m.creado_en, m.tipo, m.tipo === 'ingreso' ? nombreDe(FUENTES, m.categoria) : nombreDe(CATEGORIAS_GASTO, m.categoria), m.monto, '', m.tipo === 'ingreso' ? m.monto : -m.monto, '', m.medio ?? '', m.impulsivo ? 'si' : 'no', m.nota]),
      ...D.retiros.map((r) => [fechaDeTs(r.fecha), r.fecha, 'retiro de sobre', `Sobre ${sobre.get(r.sobre_id) ?? ''}`, r.monto, '', 0, '', r.destino, '', r.motivo]),
    ].sort((a, b) => (a[1] < b[1] ? -1 : 1)),
  ];
  const cortes = [
    ['fecha', 'total_sobres', 'cartera', 'debito', 'deuda_credito', 'patrimonio', 'sin_explicar'],
    ...D.cortes.map((c) => [fechaDeTs(c.fecha), c.total_sobres, c.cartera, c.debito, c.deuda_credito, c.patrimonio, c.sin_explicar ?? '']),
  ];
  const dia = hoy();
  const archivos = [
    new File([csv(movs)], `finanzas-movimientos-${dia}.csv`, { type: 'text/csv' }),
    new File([csv(cortes)], `finanzas-cortes-${dia}.csv`, { type: 'text/csv' }),
  ];
  // En el iPhone: hoja de compartir (Guardar en Archivos, AirDrop, correo). En computadora: descarga.
  if (navigator.canShare?.({ files: archivos })) {
    try { await navigator.share({ files: archivos, title: 'Respaldo de Mis Finanzas' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  for (const f of archivos) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  aviso(`Exportados ${movs.length - 1} registros y ${cortes.length - 1} cortes.`);
}

async function verHistorial() {
  const D = await datos();
  const items = [
    ...D.eventos.map((e) => ({ t: 'eventos', id: e.id, cuando: e.creado_en, fecha: e.fecha, txt: `${nombreDe(TIPOS_EVENTO, e.tipo)}${e.horas ? ` · ${e.horas} h` : ''}`, monto: e.neto, cls: 'pos' })),
    ...D.movimientos.map((m) => ({ t: 'movimientos', id: m.id, cuando: m.creado_en, fecha: m.fecha, txt: (m.tipo === 'ingreso' ? nombreDe(FUENTES, m.categoria) : nombreDe(CATEGORIAS_GASTO, m.categoria)) + (m.nota ? ' · ' + m.nota : ''), monto: m.tipo === 'ingreso' ? m.monto : -m.monto, cls: m.tipo === 'ingreso' ? 'pos' : '' })),
    ...D.retiros.map((r) => ({ t: 'retiros_sobre', id: r.id, cuando: r.fecha, fecha: fechaDeTs(r.fecha), txt: 'Retiro de sobre' + (r.motivo ? ' · ' + r.motivo : ''), monto: r.monto, cls: 'warn' })),
  ].sort((a, b) => (a.cuando < b.cuando ? 1 : -1)).slice(0, 60);
  main.innerHTML = `<section class="card"><h2>Últimos 60 registros</h2><div>${items.map((it) => `
    <div class="it"><span>${esc(it.txt)}<br><span class="sub">${fechaCorta(it.fecha)}</span></span><span class="${it.cls}">${fmt(it.monto)}</span>
    <button class="icon-btn peligro" data-borrar="${it.t}:${it.id}" aria-label="Borrar ${esc(it.txt)}">${ico('borrar', 'sm')}</button></div>`).join('') || '<p class="vacio">Todavía no hay registros.</p>'}</div></section>`;
  activarBorrar(verHistorial);
}

async function verInstalar() {
  const base = location.href.split('#')[0];
  main.innerHTML = `
    <section class="card"><h2>Instalar en el iPhone</h2><p>Abre esta página en Safari, toca compartir y elige <b>Agregar a pantalla de inicio</b>.</p></section>
    <section class="card"><h2>Accesos directos con Atajos</h2>
      <p>En Atajos crea un atajo con la acción <b>Abrir URL</b> y una de estas direcciones; luego agrégalo a la pantalla de inicio.</p>
      <div class="lista">${['evento', 'gasto', 'corte', 'calendario'].map((r) => `<div class="row"><span>${r[0].toUpperCase() + r.slice(1)}</span><span class="sub" style="word-break:break-all">${esc(base)}#${r}</span></div>`).join('')}</div>
    </section>
    <section class="card"><h2>Widget con tus números</h2><p>Instala la app gratuita Scriptable y pega el script <b>widget-finanzas.js</b>. Muestra tus sobres, los antojos libres y el próximo pago.</p></section>`;
}
