/**
 * UNUmbral - Módulo Vista de Malla (lib/views/mallaView.js)
 * Pestaña «Malla»: plan 2024-I, avance importado del Informe Académico (privado), cadena de
 * desbloqueo, tabla por prioridad de columnas y paginación universal.
 * La parte pura se prueba con node:test; `montar` solo corre en el navegador.
 */
(function (root, factory) {
  if (typeof define === "function" && define.amd) {
    define([], factory);
  } else if (typeof module === "object" && module.exports) {
    module.exports = factory(root);
  } else {
    root.Views = root.Views || {};
    root.Views.Malla = factory(root);
  }
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";

  const ETIQUETA_ESTADO = {
    APROB: "Aprobado",
    EQUIV: "Convalidado",
    DESAP: "Desaprobado",
    CURSANDO: "En curso",
    PEND: "Pendiente"
  };
  const CLASE_ESTADO = { APROB: "ok", EQUIV: "ok", DESAP: "bad", CURSANDO: "info", PEND: "idle" };
  const POR_PAGINA = 12;

  /** prioridad 1 = la más importante; `fija` nunca se oculta. */
  const COLUMNAS = [
    { clave: "codigo", etiqueta: "Código", ancho: 84, prioridad: 0, fija: true },
    { clave: "nombre", etiqueta: "Curso", ancho: 132, prioridad: 1 },
    { clave: "estado", etiqueta: "Estado", ancho: 118, prioridad: 2 },
    { clave: "creditos", etiqueta: "Créditos", ancho: 66, prioridad: 3 },
    { clave: "nota", etiqueta: "Nota", ancho: 56, prioridad: 4 },
    { clave: "prerequisitos", etiqueta: "Prerrequisitos", ancho: 170, prioridad: 5 },
    { clave: "periodo", etiqueta: "Período", ancho: 84, prioridad: 6 },
    { clave: "acciones", etiqueta: "", ancho: 48, prioridad: 0, fija: true }
  ];

  function escapar(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function etiquetaCiclo(ciclo, tipo) {
    if (tipo === "E") return "Electivos";
    if (tipo === "AE") return "Actividades extracurriculares";
    return `Ciclo ${ciclo}`;
  }

  /** Une el catálogo del plan con el avance guardado. */
  function construirFilas(cursos, progreso, desbloqueados) {
    const libres = new Set(desbloqueados || []);
    const mapa = progreso || {};
    return (cursos || []).map((c) => {
      const reg = mapa[c.codigo] || {};
      return {
        codigo: c.codigo,
        nombre: c.nombre,
        ciclo: c.ciclo,
        tipo: c.tipo,
        creditos: c.creditos,
        prerequisitos: c.prerequisitos || [],
        nuevoEn2024: Boolean(c.nuevoEn2024),
        estado: reg.estado || "PEND",
        nota: typeof reg.nota === "number" ? reg.nota : null,
        periodo: reg.periodo || "",
        desbloqueado: libres.has(c.codigo),
        grupo: etiquetaCiclo(c.ciclo, c.tipo)
      };
    });
  }

  const FILTROS = ["todos", "pendientes", "desbloqueados", "cursando", "aprobados"];

  function filtrarFilas(filas, { filtro = "todos", query = "" } = {}) {
    let r = filas || [];
    if (filtro === "pendientes") r = r.filter((f) => f.estado === "PEND" || f.estado === "DESAP");
    else if (filtro === "desbloqueados") r = r.filter((f) => f.desbloqueado);
    else if (filtro === "cursando") r = r.filter((f) => f.estado === "CURSANDO");
    else if (filtro === "aprobados") r = r.filter((f) => f.estado === "APROB" || f.estado === "EQUIV");
    const q = String(query || "").trim().toLowerCase();
    if (q) r = r.filter((f) => f.codigo.toLowerCase().includes(q) || f.nombre.toLowerCase().includes(q));
    return r;
  }

  /**
   * Aplica lo leído de un informe sobre el avance guardado: un «En curso» (boleta de matrícula)
   * nunca pisa un curso ya aprobado o convalidado; lo demás reemplaza.
   * @returns {{ registros: Array, aplicados: number, omitidos: number }}
   */
  function fusionarImportacion(existente, importado, ahora) {
    const previo = existente || {};
    const registros = [];
    let omitidos = 0;
    Object.keys(importado || {}).forEach((codigo) => {
      const nuevo = importado[codigo];
      const actual = previo[codigo];
      if (nuevo.estado === "CURSANDO" && actual && (actual.estado === "APROB" || actual.estado === "EQUIV")) {
        omitidos += 1;
        return;
      }
      const reg = { codigo, estado: nuevo.estado, actualizado: ahora || Date.now() };
      if (typeof nuevo.nota === "number") reg.nota = nuevo.nota;
      if (nuevo.periodo) reg.periodo = nuevo.periodo;
      registros.push(reg);
    });
    return { registros, aplicados: registros.length, omitidos };
  }

  function chipEstado(f) {
    return `<span class="malla-estado st-${CLASE_ESTADO[f.estado] || "idle"}">${escapar(ETIQUETA_ESTADO[f.estado] || f.estado)}</span>`;
  }

  function valorCelda(f, clave, estadoEnLinea) {
    if (clave === "codigo") {
      return `<span class="malla-code">${escapar(f.codigo)}</span>` +
        (f.nuevoEn2024 ? '<span class="malla-tag is-new">Nuevo en 2024</span>' : "");
    }
    if (clave === "nombre") {
      return `<span class="malla-nombre">${escapar(f.nombre)}</span>` +
        (f.desbloqueado && f.estado !== "CURSANDO" ? '<span class="malla-tag is-open">Disponible</span>' : "") +
        (estadoEnLinea ? `<br>${chipEstado(f)}` : "");
    }
    if (clave === "estado") return chipEstado(f);
    if (clave === "creditos") return String(f.creditos);
    if (clave === "nota") return f.nota === null ? "—" : String(f.nota);
    if (clave === "prerequisitos") return f.prerequisitos.length ? escapar(f.prerequisitos.join(", ")) : "—";
    if (clave === "periodo") return f.periodo ? escapar(f.periodo) : "—";
    return "";
  }

  const ICONO_FLECHA = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';
  const ICONO_EDITAR = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"></path></svg>';

  /**
   * HTML de la tabla. `visibles` son las claves que caben; el resto va en el detalle desplegable.
   * @param {{ seleccion?: string|null, previos?: Set<string>, siguientes?: Set<string>, expandidas?: Set<string> }} [ctx]
   */
  function renderTabla(filas, visibles, ctx = {}) {
    const mostrar = COLUMNAS.filter((c) => visibles.includes(c.clave));
    // Si «Estado» no cabe, se muestra bajo el nombre y no se repite en el detalle.
    const estadoEnLinea = !visibles.includes("estado");
    const ocultas = COLUMNAS.filter((c) => !visibles.includes(c.clave) && c.clave !== "acciones" && !(estadoEnLinea && c.clave === "estado"));
    const conFlecha = ocultas.length > 0;
    const columnas = mostrar.length + (conFlecha ? 1 : 0);
    const previos = ctx.previos || new Set();
    const siguientes = ctx.siguientes || new Set();
    const expandidas = ctx.expandidas || new Set();

    const cabecera = (conFlecha ? '<th class="malla-th-flecha"><span class="sr-only">Más datos</span></th>' : "") +
      mostrar.map((c) => `<th scope="col" class="malla-th-${c.clave}">${c.clave === "acciones" ? '<span class="sr-only">Acciones</span>' : escapar(c.etiqueta)}</th>`).join("");

    let cuerpo = "";
    let grupoActual = null;
    filas.forEach((f) => {
      if (f.grupo !== grupoActual) {
        grupoActual = f.grupo;
        cuerpo += `<tr class="malla-group"><th colspan="${columnas}" scope="colgroup">${escapar(grupoActual)}</th></tr>`;
      }
      const abierta = expandidas.has(f.codigo);
      const clases = ["malla-row"];
      if (ctx.seleccion === f.codigo) clases.push("is-selected");
      if (previos.has(f.codigo)) clases.push("is-prereq");
      if (siguientes.has(f.codigo)) clases.push("is-unlocks");
      cuerpo += `<tr class="${clases.join(" ")}" data-codigo="${escapar(f.codigo)}" tabindex="0"${ctx.seleccion === f.codigo ? ' aria-current="true"' : ""}>` +
        (conFlecha
          ? `<td class="malla-td-flecha"><button type="button" class="malla-expand${abierta ? " is-open" : ""}" data-expand="${escapar(f.codigo)}" aria-expanded="${abierta}" aria-label="${abierta ? "Ocultar" : "Ver"} datos de ${escapar(f.codigo)}">${ICONO_FLECHA}</button></td>`
          : "") +
        mostrar.map((c) =>
          c.clave === "acciones"
            ? `<td class="malla-td-acciones"><button type="button" class="malla-edit" data-edit="${escapar(f.codigo)}" aria-label="Editar estado de ${escapar(f.codigo)}">${ICONO_EDITAR}</button></td>`
            : `<td class="malla-td-${c.clave}">${valorCelda(f, c.clave, estadoEnLinea)}</td>`
        ).join("") + "</tr>";
      if (conFlecha && abierta) {
        cuerpo += `<tr class="malla-detail"><td colspan="${columnas}"><dl class="malla-detail-list">` +
          ocultas.map((c) => `<div><dt>${escapar(c.etiqueta)}</dt><dd>${valorCelda(f, c.clave)}</dd></div>`).join("") +
          "</dl></td></tr>";
      }
    });

    if (!filas.length) {
      return '<div class="empty-card"><p>No hay cursos que coincidan con el filtro.</p></div>';
    }
    return `<table class="malla-table"><thead><tr>${cabecera}</tr></thead><tbody>${cuerpo}</tbody></table>`;
  }

  /** Texto de la cadena de desbloqueo del curso elegido. */
  function describirCadena(fila, cadena) {
    if (!fila) return "";
    const previos = cadena.prerequisitos.todos;
    const siguientes = cadena.todos;
    const partes = [`${fila.codigo} · ${fila.nombre}.`];
    partes.push(previos.length ? `Necesitas antes: ${previos.join(", ")}.` : "No tiene prerrequisitos.");
    partes.push(siguientes.length
      ? `Aprobarlo desbloquea: ${siguientes.join(", ")}.`
      : "No es prerrequisito de ningún curso.");
    return partes.join(" ");
  }

  /* ===================== Controlador (navegador) ===================== */

  /**
   * @param {object} d dependencias: db, $, $$, showToast, confirmDialog, openModalSpring, closeModalSpring,
   *   exportarJson, pako
   */
  function montar(d) {
    const Plan = root.UNUMallaCurricular2024;
    const Parser = root.UNUMallaParser;
    const Ctl = root.UNUCustomControls;
    const { db, $, showToast } = d;

    const estado = { filtro: "todos", query: "", pagina: 1, seleccion: null, expandidas: new Set(), progreso: {}, meta: null, visibles: COLUMNAS.map((c) => c.clave) };
    let enlazado = false;
    let observador = null;
    let filasFiltradas = [];

    async function cargar() {
      const regs = await db.malla_progreso.toArray();
      estado.progreso = {};
      regs.forEach((r) => { estado.progreso[r.codigo] = r; });
      const m = await db.ajustes.get("malla_meta").catch(() => null);
      estado.meta = m ? m.valor : null;
    }

    function todasLasFilas() {
      const libres = Plan.listarDesbloqueados(Plan.CURSOS_PLAN_2024, estado.progreso);
      return construirFilas(Plan.CURSOS_PLAN_2024, estado.progreso, libres);
    }

    function pintarKpis() {
      const r = Plan.calcularResumenMalla(Plan.CURSOS_PLAN_2024, estado.progreso);
      const meta = Plan.PLAN_2024_META;
      const tile = (valor, etiqueta, clase) =>
        `<div class="overview-tile${clase ? " " + clase : ""}"><span class="overview-value">${valor}</span><span class="overview-label">${etiqueta}</span></div>`;
      $("#malla-kpis").innerHTML =
        tile(`${r.creditosAprobados} / ${meta.creditosTotales}`, "Créditos aprobados", "st-ok") +
        tile(`${r.creditosEnCurso}`, "Créditos en curso", "") +
        tile(`${Math.max(0, meta.creditosTotales - r.creditosAprobados - r.creditosEnCurso)}`, "Créditos pendientes", "") +
        tile(`${r.cursosDesaprobados}`, "Desaprobados", r.cursosDesaprobados ? "st-warn" : "");
      $("#malla-progreso-fill").style.width = `${r.porcentaje}%`;
      $("#malla-progreso-texto").textContent = `${r.porcentaje}% del plan completado` +
        (r.promedioPonderado === null ? "" : ` · Promedio ponderado ${r.promedioPonderado.toFixed(2)}`);
      const hay = Object.keys(estado.progreso).length > 0;
      $("#malla-vacio").classList.toggle("hidden", hay);
      const m = estado.meta;
      $("#malla-origen").textContent = m && m.importado
        ? `Última importación: ${new Date(m.importado).toLocaleDateString("es-PE")}${m.periodo ? " · período " + m.periodo : ""}.`
        : "";
    }

    function pintarCadena() {
      const cont = $("#malla-cadena");
      const f = estado.seleccion ? todasLasFilas().find((x) => x.codigo === estado.seleccion) : null;
      if (!f) {
        cont.classList.add("hidden");
        return;
      }
      cont.classList.remove("hidden");
      $("#malla-cadena-texto").textContent = describirCadena(f, Plan.obtenerCadenaDesbloqueo(f.codigo));
    }

    function pintarTabla() {
      const todas = todasLasFilas();
      filasFiltradas = filtrarFilas(todas, { filtro: estado.filtro, query: estado.query });
      const pag = Ctl.paginar(filasFiltradas, estado.pagina, POR_PAGINA);
      estado.pagina = pag.pagina;
      let previos = new Set();
      let siguientes = new Set();
      if (estado.seleccion) {
        const c = Plan.obtenerCadenaDesbloqueo(estado.seleccion);
        previos = new Set(c.prerequisitos.todos);
        siguientes = new Set(c.todos);
      }
      const wrap = $("#malla-tabla");
      wrap.innerHTML = renderTabla(pag.items, estado.visibles, { seleccion: estado.seleccion, previos, siguientes, expandidas: estado.expandidas });
      const pg = $("#malla-paginacion");
      pg.innerHTML = filasFiltradas.length ? Ctl.renderPaginacion(pag) : "";
      Ctl.bindPaginacion(pg, pag, (n) => { estado.pagina = n; pintarTabla(); });
      $("#malla-chips").querySelectorAll("[data-filtro]").forEach((b) => {
        const activo = b.dataset.filtro === estado.filtro;
        b.classList.toggle("active", activo);
        b.setAttribute("aria-pressed", String(activo));
      });
    }

    /** Mide el ancho real del contenedor y recalcula qué columnas caben. */
    function medir() {
      const wrap = $("#malla-tabla");
      if (!wrap || !wrap.clientWidth) return;
      const { visibles } = Ctl.calcularColumnasVisibles(COLUMNAS, wrap.clientWidth);
      if (visibles.join() !== estado.visibles.join()) {
        estado.visibles = visibles;
        pintarTabla();
      }
    }

    async function render() {
      await cargar();
      const meta = Plan.PLAN_2024_META;
      $("#malla-plan-label").textContent = `Plan ${meta.plan} · ${meta.escuela} · ${meta.universidad}`;
      const ancho = $("#malla-tabla").clientWidth;
      if (ancho) estado.visibles = Ctl.calcularColumnasVisibles(COLUMNAS, ancho).visibles;
      pintarKpis();
      pintarCadena();
      pintarTabla();
      if (!enlazado) enlazar();
      medir();
    }

    function abrirEditor(codigo) {
      const f = todasLasFilas().find((x) => x.codigo === codigo);
      if (!f) return;
      $("#malla-curso-titulo").textContent = `${f.codigo} · ${f.nombre}`;
      $("#malla-curso-codigo").value = f.codigo;
      $("#malla-curso-estado").value = f.estado;
      $("#malla-curso-nota").value = f.nota === null ? "" : String(f.nota);
      $("#malla-curso-periodo").value = f.periodo;
      $("#malla-curso-error").classList.add("hidden");
      d.openModalSpring("#modal-malla-curso-backdrop");
    }

    async function guardarEditor() {
      const codigo = $("#malla-curso-codigo").value;
      const est = $("#malla-curso-estado").value;
      const notaTxt = $("#malla-curso-nota").value.trim().replace(",", ".");
      const periodo = $("#malla-curso-periodo").value.trim().toUpperCase();
      const err = $("#malla-curso-error");
      const nota = notaTxt === "" ? null : Number(notaTxt);
      if (nota !== null && (!Number.isFinite(nota) || nota < 0 || nota > 20)) {
        err.textContent = "La nota debe estar entre 0 y 20.";
        err.classList.remove("hidden");
        return;
      }
      if (periodo && !/^\d{4}-(?:I{1,2}|0)$/.test(periodo)) {
        err.textContent = "El período se escribe como 2026-I o 2026-II.";
        err.classList.remove("hidden");
        return;
      }
      if (est === "PEND" && nota === null && !periodo) {
        await db.malla_progreso.delete(codigo);
      } else {
        const reg = { codigo, estado: est, actualizado: Date.now() };
        if (nota !== null) reg.nota = nota;
        if (periodo) reg.periodo = periodo;
        await db.malla_progreso.put(reg);
      }
      d.closeModalSpring("#modal-malla-curso-backdrop");
      showToast(`${codigo} actualizado.`);
      await render();
    }

    async function aplicarImportacion(res, origen) {
      const filas = Object.keys(res.cursos || {}).length;
      if (!filas) {
        showToast((res.metadata && res.metadata.error) || "No se encontraron cursos en el informe. Prueba pegando el texto o importando el JSON.", true);
        return false;
      }
      const f = fusionarImportacion(estado.progreso, res.cursos, Date.now());
      await db.transaction("rw", db.malla_progreso, db.ajustes, async () => {
        await db.malla_progreso.bulkPut(f.registros);
        await db.ajustes.put({
          clave: "malla_meta",
          valor: { plan: (res.metadata && res.metadata.plan) || Plan.PLAN_2024_META.plan, periodo: (res.metadata && res.metadata.periodo) || "", origen, importado: Date.now() }
        });
      });
      const aprob = f.registros.filter((r) => r.estado === "APROB" || r.estado === "EQUIV").length;
      const curso = f.registros.filter((r) => r.estado === "CURSANDO").length;
      showToast(`Malla importada: ${f.aplicados} ${f.aplicados === 1 ? "curso" : "cursos"} (${aprob} ${aprob === 1 ? "aprobado" : "aprobados"}, ${curso} en curso).`);
      await render();
      return true;
    }

    async function importarArchivo(file) {
      if (!file) return;
      try {
        const nombre = (file.name || "").toLowerCase();
        let texto;
        if (nombre.endsWith(".pdf") || file.type === "application/pdf") {
          const bytes = new Uint8Array(await file.arrayBuffer());
          texto = Parser.extraerTextoPdf(bytes, (b) => d.pako.inflate(b));
        } else {
          texto = await file.text();
        }
        await aplicarImportacion(Parser.parsearImportacionMalla(texto), nombre.endsWith(".pdf") ? "pdf" : "archivo");
      } catch (e) {
        console.warn("Importación de malla fallida:", e);
        showToast("No se pudo leer el archivo. Prueba pegando el texto del informe.", true);
      }
    }

    async function exportar() {
      const regs = await db.malla_progreso.toArray();
      if (!regs.length) {
        showToast("Aún no hay avance para exportar. Importa tu informe primero.", true);
        return;
      }
      await d.exportarJson(Parser.construirExportacionMalla(regs, Plan.PLAN_2024_META.plan), `UNUmbral_Malla_${Plan.PLAN_2024_META.plan}.json`, "Avance de malla exportado.");
    }

    async function limpiar() {
      const ok = await d.confirmDialog("Limpiar avance de malla", "Se borrará el avance importado de este dispositivo y de tu espacio de sincronización. El plan de estudios no cambia. ¿Continuar?");
      if (!ok) return;
      await db.transaction("rw", db.malla_progreso, db.ajustes, async () => {
        await db.malla_progreso.clear();
        await db.ajustes.delete("malla_meta");
      });
      estado.seleccion = null;
      showToast("Avance de malla borrado.");
      await render();
    }

    function enlazar() {
      enlazado = true;
      const archivo = $("#malla-file-input");
      $("#btn-malla-importar").addEventListener("click", () => archivo.click());
      archivo.addEventListener("change", async () => {
        const f = archivo.files && archivo.files[0];
        archivo.value = "";
        await importarArchivo(f);
      });
      $("#btn-malla-pegar").addEventListener("click", () => {
        $("#malla-texto-area").value = "";
        d.openModalSpring("#modal-malla-texto-backdrop");
        $("#malla-texto-area").focus();
      });
      $("#btn-malla-texto-importar").addEventListener("click", async () => {
        const t = $("#malla-texto-area").value;
        if (!t.trim()) {
          showToast("Pega primero el texto del informe.", true);
          return;
        }
        if (await aplicarImportacion(Parser.parsearImportacionMalla(t), "texto")) d.closeModalSpring("#modal-malla-texto-backdrop");
      });
      ["#btn-malla-texto-cancelar", "#btn-malla-texto-cerrar"].forEach((s) => $(s).addEventListener("click", () => d.closeModalSpring("#modal-malla-texto-backdrop")));
      $("#btn-malla-exportar").addEventListener("click", exportar);
      $("#btn-malla-limpiar").addEventListener("click", limpiar);
      $("#malla-chips").addEventListener("click", (e) => {
        const b = e.target.closest("[data-filtro]");
        if (!b) return;
        estado.filtro = b.dataset.filtro;
        estado.pagina = 1;
        pintarTabla();
      });
      $("#malla-busqueda").addEventListener("input", (e) => {
        estado.query = e.target.value;
        estado.pagina = 1;
        pintarTabla();
      });
      const tabla = $("#malla-tabla");
      const seleccionar = (codigo) => {
        estado.seleccion = estado.seleccion === codigo ? null : codigo;
        pintarCadena();
        pintarTabla();
      };
      tabla.addEventListener("click", (e) => {
        const ed = e.target.closest("[data-edit]");
        if (ed) { abrirEditor(ed.dataset.edit); return; }
        const ex = e.target.closest("[data-expand]");
        if (ex) {
          const c = ex.dataset.expand;
          if (estado.expandidas.has(c)) estado.expandidas.delete(c); else estado.expandidas.add(c);
          pintarTabla();
          return;
        }
        const fila = e.target.closest("tr[data-codigo]");
        if (fila) seleccionar(fila.dataset.codigo);
      });
      tabla.addEventListener("keydown", (e) => {
        const fila = e.target.closest && e.target.closest("tr[data-codigo]");
        if (fila && e.target === fila && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          seleccionar(fila.dataset.codigo);
        }
      });
      $("#btn-malla-cadena-cerrar").addEventListener("click", () => { estado.seleccion = null; pintarCadena(); pintarTabla(); });

      $("#btn-guardar-malla-curso").addEventListener("click", guardarEditor);
      ["#btn-cancel-malla-curso", "#btn-close-malla-curso"].forEach((s) => $(s).addEventListener("click", () => d.closeModalSpring("#modal-malla-curso-backdrop")));
      ["#modal-malla-curso-backdrop", "#modal-malla-texto-backdrop"].forEach((s) => {
        $(s).addEventListener("click", (e) => { if (e.target.id === s.slice(1)) d.closeModalSpring(s); });
      });

      if (typeof ResizeObserver === "function") {
        observador = new ResizeObserver(() => medir());
        observador.observe(tabla);
      }
    }

    return { render, medir, importarArchivo, exportar, limpiar };
  }

  return {
    ETIQUETA_ESTADO,
    COLUMNAS,
    FILTROS,
    POR_PAGINA,
    construirFilas,
    filtrarFilas,
    fusionarImportacion,
    renderTabla,
    describirCadena,
    montar
  };
});
