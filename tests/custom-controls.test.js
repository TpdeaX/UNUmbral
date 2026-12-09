const test = require("node:test");
const assert = require("node:assert/strict");

const C = require("../lib/customControls.js");
const Tour = require("../lib/spotlightTour.js");
const Sync = require("../lib/supabaseSync.js");

test("parseOpcionesHtml lee value, texto, selected, disabled y data-*", () => {
  const html =
    '<option value="" disabled selected>Elige una asignatura…</option>' +
    '<option value="a&amp;b" data-categoria="practicas" data-color="#38BDF8">Prácticas &amp; Taller (Otro)</option>' +
    "<option>Sin valor</option>";
  const o = C.parseOpcionesHtml(html);
  assert.equal(o.length, 3);
  assert.deepEqual([o[0].value, o[0].disabled, o[0].selected], ["", true, true]);
  assert.equal(o[1].value, "a&b");
  assert.equal(o[1].label, "Prácticas & Taller (Otro)");
  assert.equal(o[1].dataset.categoria, "practicas");
  assert.equal(o[1].dataset.color, "#38BDF8");
  assert.equal(o[2].value, "Sin valor");
  // Igual que un <select>: la marcada `selected` aunque esté deshabilitada
  assert.equal(C.indiceInicial(o), 0);
  assert.equal(C.indiceInicial([{ disabled: true }, { disabled: false }]), 1);
});

test("fechas dd/mm/aaaa: formato, lectura y validación real", () => {
  assert.equal(C.formatearFechaDMY("2026-12-08"), "08/12/2026");
  assert.equal(C.formatearFechaDMY("2026-02-30"), "");
  assert.equal(C.parsearFechaDMY("08/12/2026"), "2026-12-08");
  assert.equal(C.parsearFechaDMY("8-12-2026"), "2026-12-08");
  assert.equal(C.parsearFechaDMY("08122026"), "2026-12-08");
  assert.equal(C.parsearFechaDMY("31/02/2026"), null);
  assert.equal(C.parsearFechaDMY("basura"), null);
  assert.deepEqual(C.separarFechaHora("2026-12-08T23:59"), { fecha: "2026-12-08", hora: "23:59" });
  assert.deepEqual(C.separarFechaHora("2026-12-08"), { fecha: "2026-12-08", hora: "" });
  assert.equal(C.formatearHora12("23:59"), "11:59 PM");
  assert.equal(C.formatearHora12("00:05"), "12:05 AM");
});

test("matrizMes arranca en lunes y siempre tiene 6 semanas", () => {
  const m = C.matrizMes(2026, 11); // diciembre 2026: el 1 cae martes
  assert.equal(m.length, 6);
  assert.ok(m.every((f) => f.length === 7));
  assert.equal(m[0][0].iso, "2026-11-30");
  assert.equal(m[0][0].delMes, false);
  assert.equal(m[0][1].iso, "2026-12-01");
  assert.equal(m[0][1].delMes, true);
});

test("calcularPaginas: 5 primeras, puntos y la última; ventana al estar en medio", () => {
  assert.deepEqual(C.calcularPaginas(1, 10), [1, 2, 3, 4, 5, "…", 10]);
  assert.deepEqual(C.calcularPaginas(4, 10), [1, 2, 3, 4, 5, "…", 10]);
  assert.deepEqual(C.calcularPaginas(5, 10), [1, "…", 4, 5, 6, "…", 10]);
  assert.deepEqual(C.calcularPaginas(9, 10), [1, "…", 6, 7, 8, 9, 10]);
  assert.deepEqual(C.calcularPaginas(2, 3), [1, 2, 3]);
  assert.deepEqual(C.calcularPaginas(99, 0), [1]);
});

test("paginar y renderPaginacion: resumen, botones y «Ir a página» prellenado", () => {
  const items = Array.from({ length: 79 }, (_, i) => i);
  const p = C.paginar(items, 3, 12);
  assert.equal(p.pagina, 3);
  assert.equal(p.totalPaginas, 7);
  assert.equal(p.items[0], 24);
  assert.equal(C.paginar(items, 99, 12).pagina, 7);

  const html = C.renderPaginacion(p);
  assert.match(html, /79 registros · Página 3 de 7/);
  for (const simbolo of ["«", "‹", "›", "»"]) assert.ok(html.includes(simbolo), simbolo);
  assert.ok(C.renderPaginacion(C.paginar(items, 1, 5)).includes("…"), "con muchas páginas aparecen los puntos");
  assert.match(html, /Ir a página/);
  assert.match(html, /<input[^>]*value="3"/);
  assert.match(html, /aria-current="page"/);
  // En la primera página, « y ‹ quedan deshabilitados
  const primera = C.renderPaginacion(C.paginar(items, 1, 12));
  assert.match(primera, /data-pg="first"[^>]*disabled/);
  assert.match(C.renderPaginacion(C.paginar([1], 1, 12)), /1 registro · Página 1 de 1/);
});

test("calcularColumnasVisibles oculta primero lo menos importante y nunca id ni acciones", () => {
  const cols = [
    { clave: "codigo", ancho: 90, fija: true },
    { clave: "nombre", ancho: 200, prioridad: 1 },
    { clave: "estado", ancho: 120, prioridad: 2 },
    { clave: "nota", ancho: 60, prioridad: 4 },
    { clave: "periodo", ancho: 80, prioridad: 6 },
    { clave: "acciones", ancho: 48, fija: true }
  ];
  const ancho = (r) => r.visibles.length;
  const todas = C.calcularColumnasVisibles(cols, 700);
  assert.equal(ancho(todas), 6);
  assert.deepEqual(todas.ocultas, []);

  const media = C.calcularColumnasVisibles(cols, 480);
  assert.ok(media.ocultas.includes("periodo"));
  assert.ok(!media.ocultas.includes("nombre"));

  const angosta = C.calcularColumnasVisibles(cols, 200);
  assert.ok(angosta.visibles.includes("codigo") && angosta.visibles.includes("acciones"));
  assert.ok(angosta.visibles.length >= 2, "nunca colapsa a una sola columna");
  // el orden original de las visibles se conserva
  assert.deepEqual(angosta.visibles, cols.map((c) => c.clave).filter((k) => angosta.visibles.includes(k)));
});

test("SpotlightTour: pasos de la guía y posición de la tarjeta dentro de la pantalla", () => {
  const vistas = Tour.PASOS.map((p) => p.vista).filter(Boolean);
  for (const v of ["view-hoy", "view-horario", "view-cursos", "view-tareas", "view-malla"]) assert.ok(vistas.includes(v), v);
  assert.equal(Tour.etiquetaPaso(0, 7), "Paso 1 de 7");

  const vista = { width: 360, height: 640 };
  const tarjeta = { width: 330, height: 160 };
  // Objetivo en la barra inferior: no cabe debajo, va arriba
  const abajoDePantalla = Tour.calcularPosicionTarjeta({ top: 580, left: 10, width: 50, height: 50 }, tarjeta, vista);
  assert.equal(abajoDePantalla.lado, "arriba");
  assert.ok(abajoDePantalla.top + tarjeta.height <= vista.height);
  assert.ok(abajoDePantalla.left >= 8 && abajoDePantalla.left + tarjeta.width <= vista.width - 8 + 1);
  // Objetivo arriba: va debajo
  assert.equal(Tour.calcularPosicionTarjeta({ top: 20, left: 150, width: 60, height: 40 }, tarjeta, vista).lado, "abajo");
});

test("supabaseSync: errores amistosos, sin texto crudo de red", () => {
  assert.match(Sync.friendlyCloudError(), /Modo local activo · No se pudo conectar con Supabase/);
  assert.match(Sync.friendlyCloudError(404), /proyecto puede estar pausado/);
  assert.match(Sync.friendlyCloudError(401), /Anon Key/);
});

test("supabaseSync: Failed to fetch y timeout se traducen al mensaje amistoso", async () => {
  const store = new Map();
  global.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };
  Sync.saveCloudConfig({ supabaseUrl: "https://abcdefghijklmnopqrst.supabase.co", supabaseAnonKey: "x".repeat(40), spaceCode: "mi-espacio" });
  const original = global.fetch;
  try {
    global.fetch = async () => { throw new TypeError("Failed to fetch"); };
    const a = await Sync.pushEcosystemScope("unumbral_backup", {});
    assert.equal(a.ok, false);
    assert.doesNotMatch(a.message, /Failed to fetch|TypeError/);
    assert.match(a.message, /Modo local activo/);

    global.fetch = async () => ({ ok: false, status: 404, text: async () => '{"message":"Project not found"}' });
    const b = await Sync.pullEcosystemScope("unumbral_backup");
    assert.equal(b.ok, false);
    assert.doesNotMatch(b.message, /Project not found|404/);
    assert.match(b.message, /Tus datos siguen guardados en este dispositivo/);

    global.fetch = async () => { const e = new Error("The operation was aborted due to timeout"); e.name = "TimeoutError"; throw e; };
    const c = await Sync.pullEcosystemScope("unumbral_backup");
    assert.match(c.message, /Modo local activo/);
    assert.doesNotMatch(c.message, /timeout/i);
  } finally {
    global.fetch = original;
    delete global.localStorage;
  }
});
