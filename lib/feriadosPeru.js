/**
 * UNUmbral — lib/feriadosPeru.js
 * Feriados nacionales de Perú calculados por año (fijos + Jueves y Viernes Santo por Pascua).
 * Módulo puro (UMD): sirve en node:test y en el navegador sin bundler.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory();
  } else {
    root.UNUFeriadosPeru = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Feriados nacionales fijos (mes-día → nombre oficial).
  const FERIADOS_FIJOS = [
    ["01-01", "Año Nuevo"],
    ["05-01", "Día del Trabajo"],
    ["06-07", "Batalla de Arica y Día de la Bandera"],
    ["06-29", "San Pedro y San Pablo"],
    ["07-23", "Día de la Fuerza Aérea del Perú"],
    ["07-28", "Fiestas Patrias"],
    ["07-29", "Fiestas Patrias"],
    ["08-06", "Batalla de Junín"],
    ["08-30", "Santa Rosa de Lima"],
    ["10-08", "Combate de Angamos"],
    ["11-01", "Todos los Santos"],
    ["12-08", "Inmaculada Concepción"],
    ["12-09", "Batalla de Ayacucho"],
    ["12-25", "Navidad"]
  ];

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function aFechaStr(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  /**
   * Domingo de Pascua (calendario gregoriano) con el algoritmo anónimo de Meeus/Jones/Butcher.
   * @param {number} anio
   * @returns {Date} 00:00 local
   */
  function calcularPascua(anio) {
    const a = anio % 19;
    const b = Math.floor(anio / 100);
    const c = anio % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31);
    const dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(anio, mes - 1, dia, 0, 0, 0, 0);
  }

  const cache = new Map();

  /**
   * @param {number} anio
   * @returns {Array<{ fecha: string, nombre: string, tipo: 'fijo' | 'movil' }>} ordenados por fecha
   */
  function obtenerFeriadosPeru(anio) {
    const y = Number(anio);
    if (!Number.isInteger(y) || y < 1583 || y > 9999) return [];
    if (cache.has(y)) return cache.get(y).map((f) => ({ ...f }));

    const lista = FERIADOS_FIJOS.map(([mmdd, nombre]) => ({
      fecha: `${y}-${mmdd}`,
      nombre,
      tipo: "fijo"
    }));

    const pascua = calcularPascua(y);
    const jueves = new Date(pascua.getFullYear(), pascua.getMonth(), pascua.getDate() - 3);
    const viernes = new Date(pascua.getFullYear(), pascua.getMonth(), pascua.getDate() - 2);
    lista.push({ fecha: aFechaStr(jueves), nombre: "Jueves Santo", tipo: "movil" });
    lista.push({ fecha: aFechaStr(viernes), nombre: "Viernes Santo", tipo: "movil" });

    lista.sort((x, y2) => (x.fecha < y2.fecha ? -1 : x.fecha > y2.fecha ? 1 : 0));
    cache.set(y, lista);
    return lista.map((f) => ({ ...f }));
  }

  /**
   * @param {string} fechaStr YYYY-MM-DD
   * @returns {{ fecha: string, nombre: string, tipo: 'fijo' | 'movil' } | null}
   */
  function obtenerFeriadoPeruFecha(fechaStr) {
    if (typeof fechaStr !== "string") return null;
    const m = fechaStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const clave = `${m[1]}-${m[2]}-${m[3]}`;
    const hit = obtenerFeriadosPeru(Number(m[1])).find((f) => f.fecha === clave);
    return hit || null;
  }

  return { FERIADOS_FIJOS, calcularPascua, obtenerFeriadosPeru, obtenerFeriadoPeruFecha };
});
