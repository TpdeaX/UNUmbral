const test = require('node:test');
const assert = require('node:assert/strict');

const {
  calcularPascua,
  obtenerFeriadosPeru,
  obtenerFeriadoPeruFecha
} = require('../lib/feriadosPeru');
const {
  esDiaFeriado,
  esClaseCancelada,
  obtenerInfoFeriado,
  fechasDeSesion,
  totalSesiones
} = require('../lib/asistencia');
const { planificarNotificaciones } = require('../lib/planificador');

test('calcularPascua devuelve el Domingo de Resurrección gregoriano', () => {
  const esperado = { 2024: '2024-03-31', 2025: '2025-04-20', 2026: '2026-04-05', 2027: '2027-03-28' };
  for (const [anio, iso] of Object.entries(esperado)) {
    const d = calcularPascua(Number(anio));
    const fecha = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    assert.equal(fecha, iso, `Pascua ${anio}`);
    assert.equal(d.getDay(), 0, 'siempre domingo');
  }
});

test('obtenerFeriadosPeru incluye los 14 fijos y Jueves/Viernes Santo calculados', () => {
  const lista = obtenerFeriadosPeru(2026);
  assert.equal(lista.length, 16);
  assert.equal(lista.filter((f) => f.tipo === 'fijo').length, 14);
  assert.deepEqual(
    lista.filter((f) => f.tipo === 'movil').map((f) => [f.fecha, f.nombre]),
    [['2026-04-02', 'Jueves Santo'], ['2026-04-03', 'Viernes Santo']]
  );
  // Ordenados cronológicamente
  assert.deepEqual(lista.map((f) => f.fecha), [...lista.map((f) => f.fecha)].sort());
  // Semana Santa cambia cada año
  assert.deepEqual(
    obtenerFeriadosPeru(2025).filter((f) => f.tipo === 'movil').map((f) => f.fecha),
    ['2025-04-17', '2025-04-18']
  );
  assert.deepEqual(obtenerFeriadosPeru('no-es-anio'), []);
});

test('obtenerFeriadoPeruFecha reconoce 8 y 9 de diciembre, Fiestas Patrias y Semana Santa 2026', () => {
  assert.equal(obtenerFeriadoPeruFecha('2026-12-08').nombre, 'Inmaculada Concepción');
  assert.equal(obtenerFeriadoPeruFecha('2026-12-09').nombre, 'Batalla de Ayacucho');
  assert.equal(obtenerFeriadoPeruFecha('2026-07-28').nombre, 'Fiestas Patrias');
  assert.equal(obtenerFeriadoPeruFecha('2026-04-02').nombre, 'Jueves Santo');
  assert.equal(obtenerFeriadoPeruFecha('2026-04-03').nombre, 'Viernes Santo');
  assert.equal(obtenerFeriadoPeruFecha('2026-12-10'), null);
  assert.equal(obtenerFeriadoPeruFecha('basura'), null);
  assert.equal(obtenerFeriadoPeruFecha(null), null);
});

test('esDiaFeriado detecta feriados nacionales sin excepciones manuales', () => {
  assert.equal(esDiaFeriado('2026-12-08', []), true);
  assert.equal(esDiaFeriado('2026-12-08'), true);
  assert.equal(esDiaFeriado('2026-04-03', []), true);
  assert.equal(esDiaFeriado('2026-12-10', []), false);
  // Las excepciones manuales siguen funcionando
  assert.equal(esDiaFeriado('2026-12-10', [{ fecha: '2026-12-10', tipo: 'feriado', motivo: 'Aniversario' }]), true);
  // Se puede pedir solo excepciones registradas
  assert.equal(esDiaFeriado('2026-12-08', [], { oficiales: false }), false);
});

test("una excepción 'clase_excepcional' anula el feriado de esa fecha", () => {
  const recuperacion = [{ fecha: '2026-12-08', tipo: 'clase_excepcional', motivo: 'Recuperación' }];
  assert.equal(esDiaFeriado('2026-12-08', recuperacion), false);
  assert.equal(esClaseCancelada('c1', 'cur1', '2026-12-08', recuperacion), false);
  // Solo afecta a esa fecha
  assert.equal(esDiaFeriado('2026-12-09', recuperacion), true);
  const info = obtenerInfoFeriado('2026-12-08', recuperacion);
  assert.equal(info.claseExcepcional, true);
  assert.equal(info.esFeriado, false);
});

test('obtenerInfoFeriado distingue feriado oficial de manual y da el nombre oficial', () => {
  const oficial = obtenerInfoFeriado('2026-12-08', []);
  assert.deepEqual(oficial, { esFeriado: true, motivo: 'Inmaculada Concepción', oficial: true, claseExcepcional: false });
  const manual = obtenerInfoFeriado('2026-10-30', [{ fecha: '2026-10-30', tipo: 'feriado', motivo: 'Aniversario UNU' }]);
  assert.deepEqual(manual, { esFeriado: true, motivo: 'Aniversario UNU', oficial: false, claseExcepcional: false });
  assert.equal(obtenerInfoFeriado('2026-10-30', []).esFeriado, false);
});

test('esClaseCancelada cancela cualquier clase en feriado nacional', () => {
  assert.equal(esClaseCancelada('c1', 'cur1', '2026-12-08', []), true);
  assert.equal(esClaseCancelada('c1', 'cur1', '2026-12-10', []), false);
});

test('fechasDeSesion solo descuenta feriados nacionales si se pide con oficiales:true', () => {
  const clases = [{ id: 'c1', curso_id: 'cur1', dia_semana: 'MARTES', hora_inicio: '08:00', hora_fin: '10:00' }];
  const base = fechasDeSesion(clases, '2026-12-01', '2026-12-15', []);
  assert.equal(base.every((s) => !s.feriado), true);

  const conOficiales = fechasDeSesion(clases, '2026-12-01', '2026-12-15', [], { oficiales: true });
  const ocho = conOficiales.find((s) => s.fecha === '2026-12-08');
  assert.equal(ocho.feriado, true);
  assert.equal(ocho.cancelada, true);
  assert.equal(ocho.motivo, 'Inmaculada Concepción');
  assert.equal(totalSesiones(clases, '2026-12-01', '2026-12-15', [], { oficiales: true }), 2); // 1 y 15 dic

  // clase_excepcional repone la sesión
  const repuesta = fechasDeSesion(clases, '2026-12-01', '2026-12-15', [{ fecha: '2026-12-08', tipo: 'clase_excepcional' }], { oficiales: true });
  assert.equal(repuesta.find((s) => s.fecha === '2026-12-08').cancelada, false);
});

test('planificarNotificaciones no avisa clases en feriado nacional salvo clase excepcional', () => {
  const ahora = new Date(2026, 11, 7, 6, 0, 0); // lunes 7 dic 2026, 06:00
  const cursos = [{ id: 'c1', nombre: 'Sistemas Distribuidos' }];
  const clases = [{ id: 'cl1', curso_id: 'c1', dia_semana: 'MARTES', hora_inicio: '10:00', hora_fin: '12:00' }];
  const base = { ahora, cursos, clases, tareas: [], eventos: [], ajustes: { resumen_activo: false }, dias: 3 };

  const sin = planificarNotificaciones({ ...base, excepciones: [] });
  assert.equal(sin.filter((n) => n.extra && n.extra.tipo === 'clase').length, 0);

  const con = planificarNotificaciones({ ...base, excepciones: [{ fecha: '2026-12-08', tipo: 'clase_excepcional' }] });
  assert.ok(con.filter((n) => n.extra && n.extra.tipo === 'clase').length >= 1);
});
