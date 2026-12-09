/**
 * UNUmbral — lib/mallaParser.js
 * Lee el «Avance curricular» y la «Boleta de matrícula» de la UNU (texto, PDF o JSON propio)
 * y devuelve solo códigos de curso con estado, nota y periodo. No conserva nombres, códigos de
 * alumno ni documentos: lo único que sale de aquí es el avance por curso.
 * Módulo puro (UMD): sirve en node:test y en el navegador sin bundler.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory();
  } else {
    root.UNUMallaParser = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ESTADOS = ["APROB", "EQUIV", "DESAP", "CURSANDO", "PEND"];
  const CODIGO = "[A-Z]{4,6}\\d{2,3}|AEX\\d";
  const RE_PERIODO = /^\d{4}-(?:I{1,2}|0)$/;

  // Fila del avance curricular, tanto compacta («APROB2022-IMATEMATICA I 4 2 11,00EEMA001»)
  // como separada por espacios (salida típica de pdf.js).
  const RE_FILA_AVANCE = new RegExp(
    "^(?:(?:O|E|AE)\\s+)?(?:[A-Z]\\s+)?(APROB|DESAP|EQUIV|PEND|C\\.EXT|EXON)\\s*(.*?)\\s+" +
    "(\\d+|null)\\s+(\\d)\\s+(\\d{1,2}[.,]\\d{1,2})\\s*(?:EQUIVALENTE\\s*CON\\s*)?(" + CODIGO + ")"
  );
  // Misma fila en el orden visual de las columnas: CÓDIGO NOMBRE CRED [PRERREQ] TC [SECC] NV NOTA [PERIODO] ESTADO
  const RE_FILA_VISUAL = new RegExp(
    "^(" + CODIGO + ")\\s+(.*?)\\s+(\\d+|null)\\s+(?:.*?\\s+)?(?:O|E|AE)\\s+(?:[A-Z]\\s+)?\\d\\s+" +
    "(\\d{1,2}[.,]\\d{1,2})\\s+(?:(\\d{4}-(?:I{1,2}|0))\\s+)?(APROB|DESAP|EQUIV|PEND|C\\.EXT|EXON)\\b"
  );
  const RE_FILA_MATRICULA = new RegExp("^(" + CODIGO + ")\\s+.+?\\s+\\d{2}\\s+\\d{1,2}\\s+[A-Z]\\s+[A-Z]$");

  function normalizarLinea(linea) {
    return String(linea).replace(/ /g, " ").replace(/\s+/g, " ").trim();
  }

  function aEstado(texto) {
    if (texto === "C.EXT" || texto === "EXON") return "EQUIV"; // convalidado y exonerado cuentan como aprobados
    return texto;
  }

  /**
   * En texto compacto el periodo y el nombre vienen pegados («2026-IINVESTIGACION»).
   * Los nombres que empiezan con «IN» (Investigación, Inglés, Introducción, Ingeniería,
   * Inteligencia) se detectan por la letra que sigue a «IN»; el resto conserva todas las «I».
   * shortcut: heurística solo para nombres con «IN»; si el plan agrega otro, ampliarla aquí.
   */
  function separarPeriodoYNombre(texto) {
    const m = texto.match(/^(\d{4})-([I0]+)(.*)$/);
    if (!m) return { periodo: null, nombre: texto };
    let marcas = m[2];
    let resto = m[3];
    const pegado = resto !== "" && !/^\s/.test(resto);
    if (pegado && /^I{2,}$/.test(marcas) && /^N[VGT]/.test(resto)) {
      resto = "I" + resto;
      marcas = marcas.slice(0, -1);
    }
    const periodo = m[1] + "-" + marcas;
    return { periodo: RE_PERIODO.test(periodo) ? periodo : null, nombre: resto.trim() };
  }

  function mejorRegistro(actual, nuevo) {
    if (!actual) return nuevo;
    const aprobado = actual.estado === "APROB" || actual.estado === "EQUIV";
    return aprobado && nuevo.estado !== "APROB" && nuevo.estado !== "EQUIV" ? actual : nuevo;
  }

  /**
   * @param {string} rawText Texto del informe (pegado o extraído del PDF)
   * @returns {{ cursos: Record<string, { estado: 'APROB'|'EQUIV'|'DESAP'|'CURSANDO'|'PEND', nota?: number, periodo?: string }>,
   *   metadata: { tipo: string, plan?: string, periodo?: string, creditosAprobados?: number, promedio?: number, filas: number } }}
   */
  function parsearAvanceCurricularTexto(rawText) {
    const lineas = String(rawText || "").replace(/\r/g, "").split("\n").map(normalizarLinea).filter(Boolean);
    const cursos = {};
    const creditos = {};
    let filasAvance = 0;
    let filasMatricula = 0;

    const esMatricula = lineas.some((l) => /BOLETA DE MATRICULA/i.test(l));
    let periodoMatricula = null;
    if (esMatricula) {
      const idx = lineas.findIndex((l) => /BOLETA DE MATRICULA/i.test(l));
      const enLinea = lineas[idx].match(/(\d{4}-(?:I{1,2}|0))\b/);
      periodoMatricula = enLinea ? enLinea[1] : (lineas.slice(idx + 1, idx + 14).find((l) => RE_PERIODO.test(l)) || null);
    }

    for (const linea of lineas) {
      const v = linea.match(RE_FILA_VISUAL);
      if (v) {
        const [, codigo, , cred, notaRaw, periodoFila, estadoRaw] = v;
        const estado = aEstado(estadoRaw);
        const nota = parseFloat(notaRaw.replace(",", "."));
        const registro = { estado };
        if (estado !== "PEND") {
          if (Number.isFinite(nota)) registro.nota = nota;
          if (periodoFila) registro.periodo = periodoFila;
        }
        cursos[codigo] = mejorRegistro(cursos[codigo], registro);
        creditos[codigo] = cred === "null" ? 0 : Number(cred);
        filasAvance += 1;
        continue;
      }
      const f = linea.match(RE_FILA_AVANCE);
      if (f) {
        const [, estadoRaw, cuerpo, cred, , notaRaw, codigo] = f;
        if (/^EEELE$/.test(codigo)) continue;
        const estado = aEstado(estadoRaw);
        const { periodo } = separarPeriodoYNombre(cuerpo);
        const nota = parseFloat(notaRaw.replace(",", "."));
        const registro = { estado };
        if (estado !== "PEND") {
          if (Number.isFinite(nota)) registro.nota = nota;
          if (periodo) registro.periodo = periodo;
        }
        cursos[codigo] = mejorRegistro(cursos[codigo], registro);
        creditos[codigo] = cred === "null" ? 0 : Number(cred);
        filasAvance += 1;
        continue;
      }
      if (esMatricula) {
        const m = linea.match(RE_FILA_MATRICULA);
        if (m) {
          const codigo = m[1];
          const previo = cursos[codigo];
          const aprobado = previo && (previo.estado === "APROB" || previo.estado === "EQUIV");
          if (!aprobado) {
            cursos[codigo] = periodoMatricula ? { estado: "CURSANDO", periodo: periodoMatricula } : { estado: "CURSANDO" };
          }
          filasMatricula += 1;
        }
      }
    }

    const metadata = {
      tipo: filasAvance && filasMatricula ? "mixto" : filasAvance ? "avance" : filasMatricula ? "matricula" : "desconocido",
      filas: filasAvance + filasMatricula
    };
    const plan = String(rawText || "").match(/PLAN(?:\s+DE)?(?:\s+ESTUDIO)?\s*:?\s*(\d{4}-I{1,2})/i);
    if (plan) metadata.plan = plan[1];
    const periodoAvance = String(rawText || "").match(/\bEN EL (\d{4}-(?:I{1,2}|0))/);
    const periodo = periodoMatricula || (periodoAvance && periodoAvance[1]);
    if (periodo) metadata.periodo = periodo;
    if (filasAvance) {
      metadata.creditosAprobados = Object.keys(cursos).reduce((acc, cod) => {
        const e = cursos[cod].estado;
        return acc + (e === "APROB" || e === "EQUIV" ? creditos[cod] || 0 : 0);
      }, 0);
    }
    const prom = lineas.find((l) => /^\d{1,2}[.,]\d{3}$/.test(l));
    if (prom) metadata.promedio = parseFloat(prom.replace(",", "."));
    return { cursos, metadata };
  }

  /**
   * Importa el JSON exportado por la propia pestaña Malla.
   * Acepta { cursos: { CODIGO: {estado, nota?, periodo?} } } o { cursos: [{ codigo, estado, ... }] }.
   */
  function parsearMallaJson(rawText) {
    let data;
    try {
      data = JSON.parse(String(rawText || ""));
    } catch (_) {
      return { cursos: {}, metadata: { tipo: "json", filas: 0, error: "El archivo no es un JSON válido." } };
    }
    const entradas = Array.isArray(data && data.cursos)
      ? data.cursos.map((c) => [c && c.codigo, c])
      : Object.entries((data && data.cursos) || {});
    const cursos = {};
    for (const [codigo, c] of entradas) {
      if (!c || typeof codigo !== "string" || !new RegExp("^(?:" + CODIGO + ")$").test(codigo)) continue;
      if (ESTADOS.indexOf(c.estado) === -1) continue;
      const registro = { estado: c.estado };
      const nota = Number(c.nota);
      if (c.nota !== null && c.nota !== undefined && c.nota !== "" && Number.isFinite(nota) && nota >= 0 && nota <= 20) registro.nota = nota;
      if (typeof c.periodo === "string" && RE_PERIODO.test(c.periodo)) registro.periodo = c.periodo;
      cursos[codigo] = registro;
    }
    const metadata = { tipo: "json", filas: Object.keys(cursos).length };
    if (data && typeof data.plan === "string") metadata.plan = data.plan;
    return { cursos, metadata };
  }

  /** Elige JSON o texto de informe según lo que empieza el contenido. */
  function parsearImportacionMalla(rawText) {
    const t = String(rawText || "").trim();
    return t.startsWith("{") || t.startsWith("[") ? parsearMallaJson(t) : parsearAvanceCurricularTexto(t);
  }

  /** Estructura del archivo «Exportar malla» (sin datos personales). */
  function construirExportacionMalla(progreso, plan) {
    const cursos = {};
    (Array.isArray(progreso) ? progreso : []).forEach((r) => {
      if (!r || !r.codigo || ESTADOS.indexOf(r.estado) === -1) return;
      const registro = { estado: r.estado };
      if (typeof r.nota === "number") registro.nota = r.nota;
      if (r.periodo) registro.periodo = r.periodo;
      cursos[r.codigo] = registro;
    });
    return { app: "UNUmbral", tipo: "malla_progreso", version: 1, plan: plan || "2024-I", cursos };
  }

  /* ----- PDF: extracción mínima de texto (sin librerías externas, solo pako para Flate) ----- */

  function bytesACadena(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 8192) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return s;
  }

  function desescaparCadenaPdf(s) {
    return s.replace(/\\([nrtbf()\\]|[0-7]{1,3}|\r\n|\n|\r)/g, (_, c) => {
      if (c.length > 1 && /^[0-7]+$/.test(c)) return String.fromCharCode(parseInt(c, 8) & 255);
      const mapa = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" };
      return mapa[c] !== undefined ? mapa[c] : "";
    });
  }

  const RE_TEXTO_PDF = new RegExp(
    "\\(((?:\\\\[\\s\\S]|[^\\\\()])*)\\)\\s*(?:Tj|'|\")" +
    "|\\[((?:\\((?:\\\\[\\s\\S]|[^\\\\()])*\\)|[^\\]()])*)\\]\\s*TJ" +
    "|(-?\\d*\\.?\\d+)\\s+(-?\\d*\\.?\\d+)\\s+(-?\\d*\\.?\\d+)\\s+(-?\\d*\\.?\\d+)\\s+(-?\\d*\\.?\\d+)\\s+(-?\\d*\\.?\\d+)\\s+Tm" +
    "|(-?\\d*\\.?\\d+)\\s+(-?\\d*\\.?\\d+)\\s+T[dD]" +
    "|\\bBT\\b",
    "g"
  );

  function textosDeContenido(contenido) {
    const items = [];
    let x = 0;
    let y = 0;
    let m;
    RE_TEXTO_PDF.lastIndex = 0;
    while ((m = RE_TEXTO_PDF.exec(contenido)) !== null) {
      if (m[1] !== undefined) {
        items.push({ x, y, texto: desescaparCadenaPdf(m[1]) });
      } else if (m[2] !== undefined) {
        const partes = [];
        const re = /\(((?:\\[\s\S]|[^\\()])*)\)|(-?\d*\.?\d+)/g;
        let p;
        while ((p = re.exec(m[2])) !== null) {
          if (p[1] !== undefined) partes.push(desescaparCadenaPdf(p[1]));
          else if (Number(p[2]) < -250) partes.push(" ");
        }
        items.push({ x, y, texto: partes.join("") });
      } else if (m[8] !== undefined) {
        x = Number(m[7]);
        y = Number(m[8]);
      } else if (m[10] !== undefined) {
        x += Number(m[9]);
        y += Number(m[10]);
      } else {
        x = 0;
        y = 0;
      }
    }
    return items;
  }

  function lineasDeItems(items) {
    const ordenados = items.filter((i) => i.texto.trim() !== "").sort((a, b) => (b.y - a.y) || (a.x - b.x));
    const lineas = [];
    ordenados.forEach((it) => {
      const ultima = lineas[lineas.length - 1];
      if (ultima && Math.abs(ultima.y - it.y) <= 2) ultima.items.push(it);
      else lineas.push({ y: it.y, items: [it] });
    });
    return lineas.map((l) => l.items.sort((a, b) => a.x - b.x).map((i) => i.texto.trim()).join(" "));
  }

  /**
   * Extrae el texto de un PDF generado por la UNU (fuentes simples WinAnsi, flujos Flate).
   * Recorre todos los flujos del archivo, así que no depende de la tabla xref.
   * @param {Uint8Array} bytes
   * @param {(datos: Uint8Array) => Uint8Array} inflar p. ej. pako.inflate
   * @returns {string} texto, una línea por fila visual; "" si no se encontró texto
   */
  function extraerTextoPdf(bytes, inflar) {
    const crudo = bytesACadena(bytes);
    const paginas = [];
    const re = /stream\r?\n/g;
    let m;
    while ((m = re.exec(crudo)) !== null) {
      const inicio = m.index + m[0].length;
      const fin = crudo.indexOf("endstream", inicio);
      if (fin === -1) break;
      re.lastIndex = fin + 9; // salta «endstream»
      let contenido = null;
      try {
        contenido = bytesACadena(inflar(bytes.subarray(inicio, fin)));
      } catch (_) {
        const sinComprimir = crudo.slice(inicio, fin);
        if (/\bBT\b/.test(sinComprimir)) contenido = sinComprimir;
      }
      if (contenido && /\bBT\b/.test(contenido) && /\bET\b/.test(contenido)) {
        paginas.push(lineasDeItems(textosDeContenido(contenido)).join("\n"));
      }
    }
    return paginas.join("\n");
  }

  return {
    ESTADOS,
    parsearAvanceCurricularTexto,
    parsearMallaJson,
    parsearImportacionMalla,
    construirExportacionMalla,
    extraerTextoPdf
  };
});
