// Regresiones de la auditoría integral (hallazgos UNU-*).
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { planificarNotificaciones, moverFueraDeSilencio } = require("../lib/planificador.js");

const { comprimirHorarioParaQr, descomprimirHorarioDeQr, ensamblarQrMultiparte } = require("../lib/qr.js");
const pako = require("../lib/pako.min.js");

const horarioQr = (notas) => ({
  version: 2,
  cursos: [{ id: "c1", nombre: "Ingeniería de Sistemas", aula: "Aula 3", profesor: "Ing. Pérez", notas }],
  clases: []
});

test("UNU-20: el QR conserva saltos de línea y tabulaciones", () => {
  const notas = "Línea 1\nLínea 2\tTab\rfin";
  const [codigo] = comprimirHorarioParaQr(horarioQr(notas));
  assert.equal(descomprimirHorarioDeQr(codigo).horario.cursos[0].notas, notas);
});

test("UNU-20: un código antiguo con diccionario se sigue leyendo", () => {
  const antiguo = { v: 2, c: [["c1", "\u000a", "", "\u0009302", ""]], k: [] };
  const codigo = "UNU1:Z:" + Buffer.from(pako.deflateRaw(Buffer.from(JSON.stringify(antiguo)))).toString("base64url");
  const curso = descomprimirHorarioDeQr(codigo).horario.cursos[0];
  assert.equal(curso.nombre, "Ingeniería ");
  assert.equal(curso.aula, "Aula 302");
});

test("UNU-20: no mezcla partes de dos paquetes y topa el inflado", () => {
  const viejo = comprimirHorarioParaQr(horarioQr("primero"), 40);
  const nuevo = comprimirHorarioParaQr(horarioQr("segundo"), 40);
  assert.equal(ensamblarQrMultiparte([viejo[0], ...nuevo.slice(1)]).completo, false);
  assert.equal(ensamblarQrMultiparte([viejo[0], ...nuevo]).horario.cursos[0].notas, "segundo");

  const bomba = Buffer.from(pako.deflateRaw(new Uint8Array(1024 * 1024))).toString("base64url");
  assert.throws(() => descomprimirHorarioDeQr("UNU1:Z:" + bomba), /decodificando/);
  assert.throws(() => descomprimirHorarioDeQr("UNU1:1/999999999:abc"), /partes/);
});

const { generarICS } = require("../lib/icsExport.js");

test("UNU-42: el .ics lleva DTSTAMP, zona horaria, feriados excluidos y entiende horas 12 h", () => {
  const ics = generarICS({
    cursos: [{ id: "c1", nombre: "Cálculo" }],
    clases: [{ id: "cl1", curso_id: "c1", dia_semana: "LUNES", hora_inicio: "2:30 PM", hora_fin: "4:00 PM" }],
    ciclo: { fecha_inicio: "2026-10-26", fecha_fin: "2026-11-09" },
    excepciones: [{ fecha: "2026-11-02", tipo: "cancelada", curso_id: "c1" }],
    ahora: new Date(Date.UTC(2026, 9, 1, 12, 0, 0))
  });
  assert.match(ics, /DTSTAMP:20261001T120000Z/);
  assert.match(ics, /DTSTART;TZID=America\/Lima:20261026T143000/);
  assert.match(ics, /UNTIL=20261110T045959Z/);
  assert.match(ics, /EXDATE;TZID=America\/Lima:20261102T143000/);
});

const LUNES_6AM = new Date(2026, 9, 26, 6, 0, 0); // lunes 26/10/2026
const clase = { id: "cl1", curso_id: "c1", dia_semana: "LUNES", hora_inicio: "08:00", hora_fin: "10:00" };
const base = { ahora: LUNES_6AM, cursos: [{ id: "c1", nombre: "Cálculo" }], clases: [clase], dias: 1 };

test("UNU-19: el resumen matutino cuenta las entregas guardadas como fecha y hora", () => {
  const notifs = planificarNotificaciones({
    ...base,
    tareas: [{ id: "t1", titulo: "Guía", fecha_limite: "2026-10-26T23:59", importancia: 3 }],
    ajustes: { notif_clases: false, notif_tareas: false }
  });
  const resumen = notifs.find((n) => n.extra.tipo === "resumen");
  assert.match(resumen.cuerpo, /1 tarea que vence/);
});

test("UNU-21: silencio diurno, avisos tardíos, ciclo, cancelación por curso y feriado con entregas", () => {
  // Ventana diurna 13→15: una alerta de las 14:00 pasa a las 15:00 del mismo día, no a mañana.
  const movida = moverFueraDeSilencio(new Date(2026, 9, 26, 14, 0), "15:00");
  assert.equal(movida.getDate(), 26);
  assert.equal(movida.getHours(), 15);

  const deClase = (extra) => planificarNotificaciones({ ...base, ajustes: { resumen_activo: false }, ...extra })
    .filter((n) => n.canal === "clases");
  assert.equal(deClase({ ajustes: { resumen_activo: false, silencio_desde: "05:00", silencio_hasta: "08:30" } }).length, 0);
  assert.equal(deClase({ ajustes: { resumen_activo: false, ciclo_fin: "2026-10-01" } }).length, 0);
  assert.equal(deClase({ excepciones: [{ fecha: "2026-10-26", tipo: "cancelada", curso_id: "c1" }] }).length, 0);
  assert.equal(deClase({}).length, 2);

  const feriado = planificarNotificaciones({
    ...base,
    ajustes: { notif_clases: false },
    excepciones: [{ fecha: "2026-10-26", tipo: "feriado" }],
    eventos: [{ id: "e1", titulo: "Parcial", fecha: "2026-10-26", hora: "10:00" }]
  });
  assert.match(feriado.find((n) => n.extra.tipo === "resumen").cuerpo, /0 clases.*Parcial/);
});

test("TRA-07 y TRA-13: placeholders «Ej.:», CSP sin scripts en línea y versión al día", () => {
  const leer = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const html = leer("index.html");
  for (const [, texto] of html.matchAll(/<(?:input|textarea)[^>]*\bplaceholder="([^"]*)"/g)) assert.match(texto, /^Ej\.: /);
  assert.match(html, /script-src 'self';/);
  assert.ok(leer("app.js").includes(`const APP_VERSION = "${JSON.parse(leer("package.json")).version}";`));
});

const vm = require("node:vm");
const { calcularRendimientoDetallado, simuladorMeta, generarSvgBarrasComparativas } = require("../lib/rendimiento.js");
const { resumenAsistencia } = require("../lib/asistencia.js");
const { fusionarRespaldo } = require("../lib/supabaseSync.js");

/** app.js en un sandbox con un DOM mínimo; `elementos` sirve los selectores que la prueba necesite. */
function cargarApp(elementos = {}) {
  const sandbox = {
    window: {},
    document: {
      addEventListener: () => {},
      querySelector: (sel) => elementos[sel] || null,
      querySelectorAll: () => [],
      documentElement: { setAttribute: () => {} }
    },
    localStorage: { getItem: () => null, setItem: () => {} },
    navigator: {},
    Dexie: function () { this.version = () => ({ stores: () => ({ upgrade: () => {} }) }); },
    setInterval: () => {}, setTimeout: () => {}, clearTimeout: () => {}, requestAnimationFrame: () => {},
    console
  };
  vm.createContext(sandbox);
  for (const f of ["lib/prioridad.js", "lib/rendimiento.js", "app.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), sandbox);
  }
  return sandbox;
}

test("UNU-10: el QR compartido no lleva calificaciones", async () => {
  const app = cargarApp();
  let payload = null;
  app.obtenerDatosCiclo = async () => ({
    cursos: [{ id: "c1", nombre: "Cálculo", evaluacion: { parcial: 7, final: null, practicas: [] } }],
    clases: [],
    ciclo: null
  });
  app.comprimirHorarioParaQr = (p) => { payload = p; return ["UNU1:x"]; };
  app.console = { error() {}, warn() {}, log() {} };
  await app.openModalQrSchedule();
  assert.equal(payload.cursos[0].nombre, "Cálculo");
  assert.ok(!JSON.stringify(payload).includes("evaluacion"));
});

test("UNU-11: el resumen muestra el promedio ponderado por créditos", () => {
  const hero = { innerHTML: "" };
  const app = cargarApp({ "#cursos-resumen": hero });
  const cursos = [
    { id: "a", creditos: 4, evaluacion: { parcial: 16, final: 16, practicas: [{ nota: 16 }] } },
    { id: "b", creditos: 1, evaluacion: { parcial: 11, final: 11, practicas: [{ nota: 11 }] } }
  ];
  app.renderResumenCiclo(cursos.map((c) => app.calcularRendimientoDetallado(c.evaluacion)), cursos);
  assert.match(hero.innerHTML, /Promedio Ponderado/);
  assert.match(hero.innerHTML, /15[.,]0/);
});

test("UNU-13: el SVG escapa el nombre y descarta colores que no son hex", () => {
  const svg = generarSvgBarrasComparativas([
    { nombre: "<img src=x>", color: '"><script>', evaluacion: { parcial: 14, final: 14, practicas: [] } }
  ]);
  assert.ok(!svg.includes("<img") && !svg.includes("<script"));
});

test("UNU-16 y UNU-31: dos sesiones el mismo día cuentan aparte y sin faltas no hay riesgo", () => {
  const clases = [
    { id: "t", curso_id: "c", dia_semana: "LUNES", hora_inicio: "08:00", hora_fin: "10:00" },
    { id: "p", curso_id: "c", dia_semana: "LUNES", hora_inicio: "10:00", hora_fin: "12:00" }
  ];
  const base = { cursoId: "c", clasesDelCurso: clases, cicloInicio: "2026-03-02", cicloFin: "2026-03-08", fechaHoy: "2026-03-02" };
  const una = resumenAsistencia({ ...base, asistencias: [{ curso_id: "c", clase_id: "t", fecha: "2026-03-02", estado: "falta" }] });
  assert.equal(una.faltas, 1);
  const ninguna = resumenAsistencia({ ...base, asistencias: [] });
  assert.equal(ninguna.enRiesgo, false);
});

test("UNU-17: una nota vacía no es 0 y una meta imposible no es factible", () => {
  const r = calcularRendimientoDetallado({ parcial: "", final: "", practicas: [{ nota: "" }] });
  assert.equal(r.sinNotas, true);
  const sim = simuladorMeta([{ creditos: 3, evaluacion: { parcial: 5, final: 5, practicas: [{ nota: 5 }] } }], 20);
  assert.equal(sim.esFactible, false);
});

test("UNU-01: lo borrado en un equipo no revive desde la nube y lo más nuevo gana", () => {
  const local = { tareas: [{ id: "a", updatedAt: 10 }] };
  const remoto = { tareas: [{ id: "a", updatedAt: 20 }, { id: "b", updatedAt: 5 }], borrados: {} };
  const res = fusionarRespaldo(local, remoto, { "tareas/b": 8 });
  assert.deepEqual(res.escribir.tareas.map((t) => t.id), ["a"]);
  assert.equal(res.borrados["tareas/b"], 8);
});
