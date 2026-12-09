const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const V = require("../lib/views/mallaView.js");
const Plan = require("../lib/mallaCurricular2024.js");

const filasVacias = () => V.construirFilas(Plan.CURSOS_PLAN_2024, {}, Plan.listarDesbloqueados(Plan.CURSOS_PLAN_2024, {}));

test("MallaView arma las filas del plan y agrupa por ciclo", () => {
  const filas = filasVacias();
  assert.equal(filas.length, Plan.CURSOS_PLAN_2024.length);
  const estdi = filas.find((f) => f.codigo === "ESTDI37");
  assert.equal(estdi.grupo, "Ciclo 10");
  assert.equal(estdi.nuevoEn2024, true);
  assert.equal(estdi.estado, "PEND");
  assert.ok(filas.some((f) => f.grupo === "Electivos"));
});

test("MallaView filtra por estado, disponibilidad y texto", () => {
  const progreso = { [Plan.CURSOS_PLAN_2024[0].codigo]: { estado: "APROB", nota: 15 }, [Plan.CURSOS_PLAN_2024[1].codigo]: { estado: "CURSANDO" } };
  const libres = Plan.listarDesbloqueados(Plan.CURSOS_PLAN_2024, progreso);
  const filas = V.construirFilas(Plan.CURSOS_PLAN_2024, progreso, libres);
  assert.equal(V.filtrarFilas(filas, { filtro: "aprobados" }).length, 1);
  assert.equal(V.filtrarFilas(filas, { filtro: "cursando" }).length, 1);
  assert.equal(V.filtrarFilas(filas, { filtro: "pendientes" }).length, filas.length - 2);
  assert.ok(V.filtrarFilas(filas, { filtro: "desbloqueados" }).every((f) => f.desbloqueado));
  assert.equal(V.filtrarFilas(filas, { query: "estdi37" }).length, 1);
  assert.equal(V.filtrarFilas(filas, { query: "zzzz-no-existe" }).length, 0);
});

test("MallaView.fusionarImportacion: «En curso» nunca pisa un curso aprobado", () => {
  const existente = { AAA01: { estado: "APROB", nota: 14 }, BBB02: { estado: "PEND" }, CCC03: { estado: "DESAP" } };
  const importado = {
    AAA01: { estado: "CURSANDO", periodo: "2026-II" },
    BBB02: { estado: "CURSANDO", periodo: "2026-II" },
    CCC03: { estado: "APROB", nota: 12 }
  };
  const r = V.fusionarImportacion(existente, importado, 1000);
  assert.equal(r.omitidos, 1);
  assert.equal(r.aplicados, 2);
  assert.deepEqual(r.registros.map((x) => x.codigo).sort(), ["BBB02", "CCC03"]);
  assert.equal(r.registros.find((x) => x.codigo === "CCC03").nota, 12);
  assert.equal(r.registros[0].actualizado, 1000);
});

test("MallaView.renderTabla: sin columnas ocultas no hay flecha; con ocultas cada fila lleva la suya", () => {
  const filas = filasVacias().slice(0, 4);
  const todas = V.COLUMNAS.map((c) => c.clave);
  const completa = V.renderTabla(filas, todas);
  assert.match(completa, /<table class="malla-table">/);
  assert.doesNotMatch(completa, /malla-expand/);
  assert.match(completa, /malla-group/);

  const reducida = V.renderTabla(filas, ["codigo", "nombre", "acciones"], { expandidas: new Set([filas[0].codigo]) });
  assert.equal((reducida.match(/class="malla-expand/g) || []).length, filas.length);
  assert.match(reducida, /aria-expanded="true"/);
  // El detalle muestra etiqueta: valor de lo oculto
  assert.match(reducida, /<dt>Créditos<\/dt><dd>/);
  assert.match(reducida, /<dt>Prerrequisitos<\/dt>/);
  // «Estado» oculto va bajo el nombre y no se repite en el detalle
  assert.match(reducida, /<br><span class="malla-estado/);
  assert.doesNotMatch(reducida, /<dt>Estado<\/dt>/);
  // Código y acciones siempre presentes; nunca una sola columna
  assert.match(reducida, /malla-th-codigo/);
  assert.match(reducida, /malla-th-acciones/);
  assert.match(reducida, /malla-th-nombre/);
  assert.match(V.renderTabla([], todas), /No hay cursos/);
});

test("MallaView marca la cadena de prerrequisitos y lo que desbloquea", () => {
  const filas = filasVacias();
  const conPrereq = filas.find((f) => f.prerequisitos.length > 0);
  const cadena = Plan.obtenerCadenaDesbloqueo(conPrereq.codigo);
  const html = V.renderTabla(filas, V.COLUMNAS.map((c) => c.clave), {
    seleccion: conPrereq.codigo,
    previos: new Set(cadena.prerequisitos.todos),
    siguientes: new Set(cadena.todos)
  });
  assert.match(html, /is-selected/);
  assert.match(html, /is-prereq/);
  const txt = V.describirCadena(conPrereq, cadena);
  assert.match(txt, /Necesitas antes:/);
});

test("index.html: pestaña Malla, guía, SOS Calma y controles sin widgets nativos", () => {
  const root = path.resolve(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const build = fs.readFileSync(path.join(root, "scripts", "build-web.js"), "utf8");

  assert.match(html, /id="view-malla"/);
  assert.match(html, /<button class="nav-tab" data-view="view-malla">/);
  assert.match(html, /Guía paso a paso/);
  assert.match(html, /data-eco-app="calm"[\s\S]{0,200}SOS Calma/);
  assert.doesNotMatch(html, /<select[\s>]/i, "ningún <select> nativo");
  assert.doesNotMatch(html, /type="date"|type="datetime-local"/i, "ningún selector de fecha nativo");
  assert.ok((html.match(/<unu-select/g) || []).length >= 20);
  assert.match(html, /<unu-date id="task-fecha" time/);
  assert.doesNotMatch(html, /href="#[^"]/, "sin # en los enlaces de navegación");

  for (const f of ["mallaCurricular2024", "mallaParser", "customControls", "spotlightTour", "views/mallaView"]) {
    assert.ok(html.includes(`lib/${f}.js`), `index.html carga ${f}`);
    assert.ok(sw.includes(`./lib/${f}.js`), `sw.js cachea ${f}`);
  }
  // customControls debe definir los elementos antes de que corra app.js
  assert.ok(html.indexOf("lib/customControls.js") < html.indexOf('src="app.js"'));
  assert.match(sw, /CACHE_NAME = "unumbral-tpdeax-v(?:[8-9]|\d{2,})"/);
  assert.match(build, /dirsToCopy = \["lib"/, "build-web empaqueta lib/ completo en www/");

  assert.match(app, /textContent = "Día"/);
  assert.match(app, /textContent = "Noche"/);
  assert.match(app, /version\(6\)\.stores\(\{[\s\S]*malla_progreso: "codigo"/);
});

test("el plan público no contiene datos personales ni notas", () => {
  const root = path.resolve(__dirname, "..");
  const plan = fs.readFileSync(path.join(root, "lib", "mallaCurricular2024.js"), "utf8");
  assert.doesNotMatch(plan, /\bnota\s*:\s*\d/);
  assert.equal(Plan.PLAN_2024_META.creditosTotales, 209);
});

test("snapshot del ecosistema: el resumen de malla solo aparece si se entrega y no lleva notas", () => {
  const { writeUmbralSnapshot } = require("../lib/ecosistema.js");
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) };
  const sin = writeUmbralSnapshot({ coursesCount: 1, updatedAt: 5 }, storage);
  assert.equal("malla" in sin, false);
  const con = writeUmbralSnapshot({
    coursesCount: 1,
    updatedAt: 6,
    malla: { creditosAprobados: 7, creditosTotales: 209, cursosEnCurso: ["EEMA002"], disponibles: ["EEMA002", "EGFYL04"], nota: 20 }
  }, storage);
  assert.deepEqual(con.malla, { creditosAprobados: 7, creditosTotales: 209, cursosEnCurso: ["EEMA002"], disponibles: ["EEMA002", "EGFYL04"] });
});
