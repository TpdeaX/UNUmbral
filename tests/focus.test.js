const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { formatearMinSeg } = require("../lib/focusTimer.js");
const { resolveEcoUrl, recordSharedRecent } = require("../lib/ecosistema.js");

test("formatearMinSeg formats seconds cleanly as MM:SS", () => {
  assert.equal(formatearMinSeg(1500), "25:00");
  assert.equal(formatearMinSeg(65), "01:05");
  assert.equal(formatearMinSeg(0), "00:00");
  assert.equal(formatearMinSeg(-10), "00:00");
});

test("TRA-24 y UNU-04: SOS Calma sin # y recientes compartidos con rutas relativas", () => {
  const location = { hostname: "tpdeax.github.io", port: "", protocol: "https:" };
  assert.equal(resolveEcoUrl("calm", { location }), "../atelier-diario/?ver=calm&sos=1");

  const datos = {};
  const store = { getItem: (k) => datos[k] ?? null, setItem: (k, v) => { datos[k] = v; } };
  recordSharedRecent({ id: "t1", title: "Guía", subtitle: "Tarea", ver: "tareas" }, store, 1);
  recordSharedRecent({ id: "malla", title: "Malla", ver: "malla" }, store, 2);
  recordSharedRecent({ id: "t1", title: "Guía 1", ver: "tareas" }, store, 3);
  const lista = JSON.parse(datos.omni_shared_recent_v1);
  assert.deepEqual(lista.map((e) => e.title), ["Guía 1", "Malla"]);
  assert.equal(lista[0].href, "../UNUmbral/?ver=tareas");
});

test("index.html includes focus timer and ecosystem controls with MIT credit to Té Verde", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.match(html, /id="focus-clock-display"/);
  assert.match(html, /id="eco-link-atelier"/);
  assert.match(html, /id="eco-link-calm"/);
  assert.match(html, /id="eco-link-arena"/);
  assert.match(html, /Té Verde/);
});
