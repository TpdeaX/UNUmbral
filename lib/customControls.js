/**
 * UNUmbral — lib/customControls.js
 * Controles universales del ecosistema OMNI: combobox (<unu-select>) y selector de fecha (<unu-date>)
 * sin widgets nativos del navegador, paginación universal y tabla por prioridad de columnas.
 *  - Escritorio (>= 640px): popover anclado al campo, en la capa superior (<dialog> modal sin recortes).
 *  - Móvil (< 640px): bottom-sheet con fondo, cabecera, cierre accesible y objetivos táctiles de 44px.
 * La parte pura (UMD) se prueba con node:test; los elementos personalizados solo existen en el navegador.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory(root);
  } else {
    root.UNUCustomControls = factory(root);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  const DIAS_CORTOS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function escapeHtml(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function decodificarEntidades(s) {
    return String(s)
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  }

  /* ===================== Helpers puros ===================== */

  /**
   * Convierte el HTML de <option> (lo que el código ya asigna con innerHTML) en opciones.
   * @returns {Array<{ value: string, label: string, disabled: boolean, selected: boolean, dataset: Record<string,string> }>}
   */
  function parseOpcionesHtml(html) {
    const opciones = [];
    const re = /<option\b([^>]*)>([\s\S]*?)<\/option>/gi;
    let m;
    while ((m = re.exec(String(html || ""))) !== null) {
      const attrs = m[1];
      const valorAttr = attrs.match(/\bvalue\s*=\s*"([^"]*)"/i);
      const label = decodificarEntidades(m[2].replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim());
      const dataset = {};
      const reData = /\bdata-([\w-]+)\s*=\s*"([^"]*)"/gi;
      let d;
      while ((d = reData.exec(attrs)) !== null) {
        const clave = d[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        dataset[clave] = decodificarEntidades(d[2]);
      }
      opciones.push({
        value: valorAttr ? decodificarEntidades(valorAttr[1]) : label,
        label,
        disabled: /\bdisabled\b/i.test(attrs.replace(/"[^"]*"/g, '""')),
        selected: /\bselected\b/i.test(attrs.replace(/"[^"]*"/g, '""')),
        dataset
      });
    }
    return opciones;
  }

  /** Índice de la opción activa como en un <select>: la marcada `selected`, si no la primera habilitada. */
  function indiceInicial(opciones) {
    const marcada = opciones.findIndex((o) => o.selected);
    if (marcada !== -1) return marcada;
    return opciones.findIndex((o) => !o.disabled);
  }

  function esFechaIsoValida(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return false;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
  }

  /** YYYY-MM-DD → dd/mm/aaaa ("" si no es válida). */
  function formatearFechaDMY(iso) {
    if (!esFechaIsoValida(iso)) return "";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }

  /** dd/mm/aaaa (también dd-mm-aaaa, dd.mm.aaaa o ddmmaaaa) → YYYY-MM-DD, o null si no es una fecha real. */
  function parsearFechaDMY(texto) {
    const t = String(texto || "").trim();
    let m = t.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
    if (!m) m = t.match(/^(\d{2})(\d{2})(\d{4})$/);
    if (!m) return null;
    const iso = `${m[3]}-${pad2(m[2])}-${pad2(m[1])}`;
    return esFechaIsoValida(iso) ? iso : null;
  }

  /** Semanas (lunes primero) del mes `mes0` (0..11): 6 filas de 7 días para que la altura no cambie. */
  function matrizMes(anio, mes0) {
    const primero = new Date(anio, mes0, 1);
    const offset = (primero.getDay() + 6) % 7;
    const filas = [];
    for (let semana = 0; semana < 6; semana++) {
      const fila = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(anio, mes0, 1 - offset + semana * 7 + i);
        fila.push({
          iso: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
          dia: d.getDate(),
          delMes: d.getMonth() === mes0
        });
      }
      filas.push(fila);
    }
    return filas;
  }

  /** Valor de <unu-date time>: "YYYY-MM-DDTHH:mm" → { fecha, hora } (hora "" si falta). */
  function separarFechaHora(valor) {
    const m = String(valor || "").match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/);
    return m ? { fecha: m[1], hora: m[2] || "" } : { fecha: "", hora: "" };
  }

  /** "23:59" → "11:59 PM" */
  function formatearHora12(hhmm) {
    const m = String(hhmm || "").match(/^(\d{2}):(\d{2})$/);
    if (!m) return "";
    const h = Number(m[1]);
    return `${pad2(h % 12 === 0 ? 12 : h % 12)}:${m[2]} ${h >= 12 ? "PM" : "AM"}`;
  }

  /**
   * Páginas visibles: « ‹ 1 2 3 4 5 … N › ». Con la actual en medio se centra una ventana.
   * @returns {Array<number|'…'>}
   */
  function calcularPaginas(actual, total) {
    const n = Math.max(1, Math.floor(total) || 1);
    const c = Math.min(Math.max(1, Math.floor(actual) || 1), n);
    if (n <= 7) return Array.from({ length: n }, (_, i) => i + 1);
    if (c <= 4) return [1, 2, 3, 4, 5, "…", n];
    if (c >= n - 3) return [1, "…", n - 4, n - 3, n - 2, n - 1, n];
    return [1, "…", c - 1, c, c + 1, "…", n];
  }

  /** Recorta una lista a una página. */
  function paginar(items, pagina, porPagina) {
    const lista = Array.isArray(items) ? items : [];
    const tam = Math.max(1, Math.floor(porPagina) || 10);
    const totalPaginas = Math.max(1, Math.ceil(lista.length / tam));
    const actual = Math.min(Math.max(1, Math.floor(pagina) || 1), totalPaginas);
    return {
      items: lista.slice((actual - 1) * tam, actual * tam),
      pagina: actual,
      totalPaginas,
      total: lista.length,
      porPagina: tam
    };
  }

  let paginacionesPintadas = 0; // id único del campo «Ir a página» cuando hay varias tablas

  /** HTML de la paginación universal (usar con bindPaginacion). */
  function renderPaginacion({ pagina, totalPaginas, total }) {
    const idIr = `unu-pg-ir-input-${++paginacionesPintadas}`;
    const n = Math.max(1, totalPaginas || 1);
    const c = Math.min(Math.max(1, pagina || 1), n);
    const btn = (accion, etiqueta, aria, deshabilitado, actual) =>
      `<button type="button" class="unu-pg-btn${actual ? " is-current" : ""}" data-pg="${accion}" aria-label="${aria}"` +
      `${actual ? ' aria-current="page"' : ""}${deshabilitado ? " disabled" : ""}>${etiqueta}</button>`;
    const numeros = calcularPaginas(c, n).map((p) =>
      p === "…"
        ? '<span class="unu-pg-gap" aria-hidden="true">…</span>'
        : btn(p, p, `Página ${p}`, false, p === c)
    ).join("");
    return `
      <nav class="unu-pg" aria-label="Paginación">
        <p class="unu-pg-resumen">${total} ${total === 1 ? "registro" : "registros"} · Página ${c} de ${n}</p>
        <div class="unu-pg-botones">
          ${btn("first", "«", "Primera página", c === 1)}
          ${btn("prev", "‹", "Página anterior", c === 1)}
          ${numeros}
          ${btn("next", "›", "Página siguiente", c === n)}
          ${btn("last", "»", "Última página", c === n)}
        </div>
        <form class="unu-pg-ir">
          <label for="${idIr}">Ir a página</label>
          <input id="${idIr}" class="unu-pg-ir-input" type="text" inputmode="numeric" autocomplete="off" value="${c}" aria-label="Ir a página (1 a ${n})">
          <button type="submit" class="unu-pg-btn">Ir</button>
        </form>
      </nav>`;
  }

  /** Conecta la paginación renderizada. `alCambiar(nuevaPagina)`; los límites se ajustan en `paginar`. */
  function bindPaginacion(contenedor, estado, alCambiar) {
    if (!contenedor) return;
    const total = Math.max(1, estado.totalPaginas || 1);
    contenedor.querySelectorAll("[data-pg]").forEach((b) => {
      b.addEventListener("click", () => {
        const a = b.dataset.pg;
        const destino = a === "first" ? 1 : a === "last" ? total : a === "prev" ? estado.pagina - 1 : a === "next" ? estado.pagina + 1 : Number(a);
        alCambiar(Math.min(Math.max(1, destino), total));
      });
    });
    const form = contenedor.querySelector(".unu-pg-ir");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const n = parseInt(form.querySelector("input").value, 10);
        if (Number.isFinite(n)) alCambiar(Math.min(Math.max(1, n), total));
      });
    }
  }

  /**
   * Tabla por prioridad: elige qué columnas caben en `anchoDisponible`. Las columnas `fija`
   * (identificador y acciones) nunca se ocultan; el resto se oculta de menor a mayor importancia.
   * @param {Array<{ clave: string, ancho: number, prioridad?: number, fija?: boolean }>} columnas
   *   prioridad 1 = la más importante.
   * @returns {{ visibles: string[], ocultas: string[] }}
   */
  function calcularColumnasVisibles(columnas, anchoDisponible, anchoFlecha) {
    const flecha = anchoFlecha === undefined ? 40 : anchoFlecha;
    const ordenOriginal = columnas.map((c) => c.clave);
    const cabe = (lista, conFlecha) =>
      lista.reduce((s, c) => s + c.ancho, 0) + (conFlecha ? flecha : 0) <= anchoDisponible;

    let activas = columnas.slice();
    if (cabe(activas, false)) return { visibles: ordenOriginal, ocultas: [] };

    const candidatas = columnas.filter((c) => !c.fija).sort((a, b) => (b.prioridad || 99) - (a.prioridad || 99));
    while (!cabe(activas, true) && candidatas.length) {
      const quitar = candidatas.shift();
      activas = activas.filter((c) => c.clave !== quitar.clave);
    }
    const visibles = activas.map((c) => c.clave);
    return { visibles, ocultas: ordenOriginal.filter((k) => !visibles.includes(k)) };
  }

  /* ===================== Elementos personalizados (solo navegador) ===================== */

  const enNavegador = typeof document !== "undefined" && typeof HTMLElement !== "undefined" && typeof customElements !== "undefined";

  const ICONO_CHEVRON = '<svg class="unu-chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>';
  const ICONO_CALENDARIO = '<svg class="unu-chevron" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>';
  const ICONO_CERRAR = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';

  let dialogo = null;
  let alCerrarDialogo = null;
  let disparador = null;
  let cierrePendiente = null;

  function esMovil() {
    return typeof matchMedia === "function" && matchMedia("(max-width: 639px)").matches;
  }

  function reducirMovimiento() {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function obtenerDialogo() {
    if (dialogo) return dialogo;
    dialogo = document.createElement("dialog");
    dialogo.className = "unu-dialog";
    dialogo.addEventListener("click", (e) => {
      if (e.target === dialogo) cerrarDialogo();
    });
    dialogo.addEventListener("cancel", (e) => {
      e.preventDefault();
      cerrarDialogo();
    });
    dialogo.addEventListener("keydown", (e) => {
      if (e.key === "Escape") e.stopPropagation();
    });
    document.body.appendChild(dialogo);
    return dialogo;
  }

  function cerrarDialogo() {
    if (!dialogo || !dialogo.open || cierrePendiente) return;
    const termina = () => {
      cierrePendiente = null;
      dialogo.classList.remove("is-closing");
      if (dialogo.open) dialogo.close();
      dialogo.replaceChildren();
      const cb = alCerrarDialogo;
      alCerrarDialogo = null;
      if (typeof cb === "function") cb();
      if (disparador && typeof disparador.focus === "function") disparador.focus({ preventScroll: true });
      disparador = null;
    };
    dialogo.classList.add("is-closing");
    cierrePendiente = setTimeout(termina, reducirMovimiento() ? 120 : 140);
  }

  /**
   * Abre el selector. Escritorio: popover anclado a `ancla`; móvil: bottom-sheet.
   * @param {{ ancla: HTMLElement, titulo: string, instruccion: string, cuerpo: HTMLElement, pie?: HTMLElement, clase?: string, alCerrar?: Function }} cfg
   */
  function abrirDialogo(cfg) {
    const dlg = obtenerDialogo();
    // Reapertura rápida: el cierre pendiente no debe cerrar el selector nuevo.
    clearTimeout(cierrePendiente);
    cierrePendiente = null;
    if (dlg.open) dlg.close();
    if (typeof alCerrarDialogo === "function") alCerrarDialogo();
    dlg.className = "unu-dialog " + (cfg.clase || "");
    dlg.style.cssText = "";
    const movil = esMovil();
    dlg.classList.toggle("is-sheet", movil);
    dlg.classList.toggle("is-popover", !movil);
    disparador = cfg.ancla;
    alCerrarDialogo = cfg.alCerrar || null;

    const panel = document.createElement("div");
    panel.className = "unu-dialog-panel";
    const cab = document.createElement("div");
    cab.className = "unu-dialog-head";
    const idTitulo = "unu-dialog-titulo";
    cab.innerHTML =
      `<div class="unu-dialog-head-text"><h3 id="${idTitulo}">${escapeHtml(cfg.titulo)}</h3>` +
      `<p>${escapeHtml(cfg.instruccion)}</p></div>` +
      `<button type="button" class="unu-dialog-close" aria-label="Cerrar">${ICONO_CERRAR}</button>`;
    cab.querySelector(".unu-dialog-close").addEventListener("click", cerrarDialogo);
    panel.appendChild(cab);
    panel.appendChild(cfg.cuerpo);
    if (cfg.pie) panel.appendChild(cfg.pie);
    dlg.setAttribute("aria-labelledby", idTitulo);
    dlg.replaceChildren(panel);
    dlg.showModal();

    if (!movil && cfg.ancla) {
      const r = cfg.ancla.getBoundingClientRect();
      panel.style.minWidth = Math.max(Math.round(r.width), 260) + "px";
      const ancho = dlg.offsetWidth;
      const alto = dlg.offsetHeight;
      let top = r.bottom + 6;
      if (top + alto > innerHeight - 8) {
        const arriba = r.top - alto - 6;
        top = arriba >= 8 ? arriba : Math.max(8, innerHeight - alto - 8);
      }
      const left = Math.min(Math.max(8, r.left), Math.max(8, innerWidth - ancho - 8));
      dlg.style.top = Math.round(top) + "px";
      dlg.style.left = Math.round(left) + "px";
    }
  }

  function crearBoton(texto, clase, alClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = clase;
    b.textContent = texto;
    b.addEventListener("click", alClick);
    return b;
  }

  function textoDeEtiqueta(host) {
    const aria = host.getAttribute("aria-label");
    if (aria) return aria;
    const por = host.getAttribute("aria-labelledby");
    const ref = por ? document.getElementById(por) : null;
    if (ref) return ref.textContent.replace(/\*/g, "").trim();
    const id = host.id;
    const lab = id ? document.querySelector(`label[for="${id}"]`) : null;
    return lab ? lab.textContent.replace(/\*/g, "").trim() : "Elige una opción";
  }

  function emitirCambio(host) {
    host.dispatchEvent(new Event("input", { bubbles: true }));
    host.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function definirElementos() {
    const descInner = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
    const pintar = (host, html) => descInner.set.call(host, html);

    /* ----------------- <unu-select> ----------------- */
    class UNUSelect extends HTMLElement {
      static get formAssociated() { return true; }
      static get observedAttributes() { return ["disabled"]; }

      constructor() {
        super();
        this._opciones = [];
        this._indice = -1;
        this._htmlOpciones = "";
        this._listo = false;
        try { this._internals = this.attachInternals(); } catch (_) { this._internals = null; }
      }

      connectedCallback() {
        if (!this._listo) {
          const hijas = this.querySelectorAll("option");
          if (hijas.length) this._aplicarOpciones(this.innerHTMLOriginal());
          this._listo = true;
          // Un clic en <label for> llega al host, no al botón.
          this.addEventListener("click", (e) => { if (e.target === this) this._abrir(); });
        }
        this._pintar();
      }

      innerHTMLOriginal() {
        return descInner.get.call(this);
      }

      attributeChangedCallback() { if (this._listo) this._pintar(); }

      _aplicarOpciones(html) {
        const previo = this._indice >= 0 && this._opciones[this._indice] ? this._opciones[this._indice].value : null;
        this._htmlOpciones = html;
        this._opciones = parseOpcionesHtml(html).map((o) => ({
          value: o.value, text: o.label, label: o.label, disabled: o.disabled, selected: o.selected, dataset: o.dataset
        }));
        const conservar = previo !== null && !this._opciones.some((o) => o.selected)
          ? this._opciones.findIndex((o) => o.value === previo)
          : -1;
        this._indice = conservar !== -1 ? conservar : indiceInicial(this._opciones);
        this._sincronizarFormulario();
      }

      _pintar() {
        const sel = this._opciones[this._indice];
        const placeholder = this.getAttribute("placeholder") || "Elige una opción…";
        const vacio = !sel || sel.value === "";
        pintar(this,
          `<button type="button" class="unu-trigger${vacio ? " is-placeholder" : ""}" aria-haspopup="listbox" aria-expanded="false"${this.disabled ? " disabled" : ""}>` +
          `<span class="unu-trigger-text">${escapeHtml(sel && sel.label ? sel.label : placeholder)}</span>${ICONO_CHEVRON}</button>`);
        this._boton = this.querySelector(".unu-trigger");
        const ariaLabel = this.getAttribute("aria-label");
        if (ariaLabel) this._boton.setAttribute("aria-label", ariaLabel);
        this._boton.addEventListener("click", (e) => { e.stopPropagation(); this._abrir(); });
        this.classList.add("unu-select");
        this.classList.toggle("is-disabled", this.disabled);
      }

      _sincronizarFormulario() {
        if (!this._internals) return;
        this._internals.setFormValue(this.value);
        const falta = this.hasAttribute("required") && this.value === "";
        if (falta && this._boton) this._internals.setValidity({ valueMissing: true }, "Elige una opción de la lista.", this._boton);
        else this._internals.setValidity({});
      }

      get value() {
        const o = this._opciones[this._indice];
        return o ? o.value : "";
      }

      set value(v) {
        const i = this._opciones.findIndex((o) => o.value === String(v === null || v === undefined ? "" : v));
        this._indice = i;
        if (this._listo) this._pintar();
        this._sincronizarFormulario();
      }

      get options() { return this._opciones; }
      get selectedIndex() { return this._indice; }
      set selectedIndex(i) {
        this._indice = i >= 0 && i < this._opciones.length ? i : -1;
        if (this._listo) this._pintar();
        this._sincronizarFormulario();
      }
      get selectedOptions() { return this._opciones[this._indice] ? [this._opciones[this._indice]] : []; }
      get disabled() { return this.hasAttribute("disabled"); }
      set disabled(v) { this.toggleAttribute("disabled", Boolean(v)); }
      get required() { return this.hasAttribute("required"); }
      set required(v) { this.toggleAttribute("required", Boolean(v)); }
      get name() { return this.getAttribute("name") || ""; }
      get form() { return this._internals ? this._internals.form : null; }
      get validity() { return this._internals ? this._internals.validity : { valid: true }; }
      checkValidity() { return this._internals ? this._internals.checkValidity() : true; }
      reportValidity() { return this._internals ? this._internals.reportValidity() : true; }
      focus(opts) { if (this._boton) this._boton.focus(opts); }

      get innerHTML() { return this._htmlOpciones; }
      set innerHTML(html) {
        this._aplicarOpciones(String(html));
        if (this._listo) this._pintar();
      }

      _abrir() {
        if (this.disabled) return;
        const lista = document.createElement("div");
        lista.className = "unu-listbox";
        lista.setAttribute("role", "listbox");
        lista.setAttribute("aria-label", textoDeEtiqueta(this));
        this._opciones.forEach((o, i) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "unu-option" + (i === this._indice ? " is-selected" : "");
          b.setAttribute("role", "option");
          b.setAttribute("aria-selected", String(i === this._indice));
          b.dataset.i = String(i);
          b.disabled = o.disabled;
          b.textContent = o.label || "—";
          b.addEventListener("click", () => {
            this._indice = i;
            this._pintar();
            this._sincronizarFormulario();
            emitirCambio(this);
            cerrarDialogo();
          });
          lista.appendChild(b);
        });
        lista.addEventListener("keydown", (e) => {
          const items = Array.from(lista.querySelectorAll(".unu-option:not([disabled])"));
          const actual = items.indexOf(document.activeElement);
          let destino = -1;
          if (e.key === "ArrowDown") destino = Math.min(items.length - 1, actual + 1);
          else if (e.key === "ArrowUp") destino = Math.max(0, actual - 1);
          else if (e.key === "Home") destino = 0;
          else if (e.key === "End") destino = items.length - 1;
          else if (e.key.length === 1 && /\S/.test(e.key)) {
            const letra = e.key.toLowerCase();
            const orden = items.slice(actual + 1).concat(items.slice(0, actual + 1));
            const hit = orden.find((b) => b.textContent.trim().toLowerCase().startsWith(letra));
            if (hit) destino = items.indexOf(hit);
          }
          if (destino >= 0 && items[destino]) {
            e.preventDefault();
            items[destino].focus();
          }
        });
        const cuerpo = document.createElement("div");
        cuerpo.className = "unu-dialog-body";
        cuerpo.appendChild(lista);
        if (this._boton) this._boton.setAttribute("aria-expanded", "true");
        // En móvil la hoja tapa el «Cancelar» del formulario: se ofrece el suyo en el mismo sitio.
        let pie = null;
        if (esMovil()) {
          pie = document.createElement("div");
          pie.className = "unu-dialog-foot";
          pie.appendChild(crearBoton("Cancelar", "btn-secondary btn-sm", cerrarDialogo));
        }
        abrirDialogo({
          ancla: this._boton || this,
          titulo: textoDeEtiqueta(this),
          instruccion: esMovil() ? "Toca una opción para elegirla." : "Elige con clic, o con las flechas y Enter.",
          cuerpo,
          pie,
          clase: "unu-dialog-select",
          alCerrar: () => { if (this._boton) this._boton.setAttribute("aria-expanded", "false"); }
        });
        const foco = lista.querySelector(".is-selected") || lista.querySelector(".unu-option:not([disabled])");
        if (foco) {
          foco.focus({ preventScroll: true });
          foco.scrollIntoView({ block: "nearest" });
        }
      }
    }

    /* ----------------- <unu-date> ----------------- */
    class UNUDate extends HTMLElement {
      static get formAssociated() { return true; }
      static get observedAttributes() { return ["disabled"]; }

      constructor() {
        super();
        this._valor = "";
        this._listo = false;
        try { this._internals = this.attachInternals(); } catch (_) { this._internals = null; }
      }

      connectedCallback() {
        if (!this._listo) {
          const inicial = this.getAttribute("value");
          if (inicial) this._valor = this._normalizar(inicial);
          this._listo = true;
          this.addEventListener("click", (e) => { if (e.target === this) this._abrir(); });
        }
        this._pintar();
      }

      attributeChangedCallback() { if (this._listo) this._pintar(); }

      get conHora() { return this.hasAttribute("time"); }
      get soloHora() { return this.hasAttribute("solo-hora"); } // valor "HH:mm"

      _normalizar(v) {
        if (this.soloHora) return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || "")) ? String(v) : "";
        const { fecha, hora } = separarFechaHora(v);
        if (!esFechaIsoValida(fecha)) return "";
        return this.conHora ? `${fecha}T${hora || "00:00"}` : fecha;
      }

      _pintar() {
        const { fecha, hora } = separarFechaHora(this._valor);
        const dmy = formatearFechaDMY(fecha);
        const lleno = this.soloHora ? Boolean(this._valor) : Boolean(dmy);
        let texto = this.getAttribute("placeholder") || (this.soloHora ? "Sin hora" : "dd/mm/aaaa");
        if (lleno) texto = this.soloHora ? formatearHora12(this._valor) : (this.conHora && hora ? `${dmy} · ${formatearHora12(hora)}` : dmy);
        pintar(this,
          `<button type="button" class="unu-trigger${lleno ? "" : " is-placeholder"}" aria-haspopup="dialog"${this.disabled ? " disabled" : ""}>` +
          `<span class="unu-trigger-text">${escapeHtml(texto)}</span>${ICONO_CALENDARIO}</button>`);
        this._boton = this.querySelector(".unu-trigger");
        const aria = this.getAttribute("aria-label");
        if (aria) this._boton.setAttribute("aria-label", aria);
        this._boton.addEventListener("click", (e) => { e.stopPropagation(); this._abrir(); });
        this.classList.add("unu-select", "unu-date");
        this.classList.toggle("is-disabled", this.disabled);
        this._sincronizarFormulario();
      }

      _sincronizarFormulario() {
        if (!this._internals) return;
        this._internals.setFormValue(this._valor);
        if (this.hasAttribute("required") && !this._valor && this._boton) {
          this._internals.setValidity({ valueMissing: true }, this.soloHora ? "Elige una hora." : "Elige una fecha.", this._boton);
        } else {
          this._internals.setValidity({});
        }
      }

      get value() { return this._valor; }
      set value(v) {
        this._valor = this._normalizar(v);
        if (this._listo) this._pintar();
      }
      get disabled() { return this.hasAttribute("disabled"); }
      set disabled(v) { this.toggleAttribute("disabled", Boolean(v)); }
      get required() { return this.hasAttribute("required"); }
      set required(v) { this.toggleAttribute("required", Boolean(v)); }
      get name() { return this.getAttribute("name") || ""; }
      get form() { return this._internals ? this._internals.form : null; }
      get validity() { return this._internals ? this._internals.validity : { valid: true }; }
      checkValidity() { return this._internals ? this._internals.checkValidity() : true; }
      reportValidity() { return this._internals ? this._internals.reportValidity() : true; }
      focus(opts) { if (this._boton) this._boton.focus(opts); }

      _abrir() {
        if (this.disabled) return;
        const hoyD = new Date();
        const hoy = `${hoyD.getFullYear()}-${pad2(hoyD.getMonth() + 1)}-${pad2(hoyD.getDate())}`;
        const actual = separarFechaHora(this._valor);
        const base = esFechaIsoValida(actual.fecha) ? actual.fecha : hoy;
        const estado = {
          anio: Number(base.slice(0, 4)),
          mes: Number(base.slice(5, 7)) - 1,
          fecha: actual.fecha,
          hora: (this.soloHora ? this._valor : actual.hora) || "08:00",
          pestana: this.soloHora ? "hora" : "fecha"
        };
        const soloHora = this.soloHora;
        const conHora = this.conHora || soloHora;
        const cuerpo = document.createElement("div");
        cuerpo.className = "unu-dialog-body unu-cal";
        const pie = document.createElement("div");
        pie.className = "unu-dialog-foot";

        const confirmar = () => {
          this._valor = this._normalizar(soloHora ? estado.hora : conHora ? `${estado.fecha}T${estado.hora}` : estado.fecha);
          this._pintar();
          emitirCambio(this);
          cerrarDialogo();
        };
        const elegirDia = (iso) => {
          estado.fecha = iso;
          estado.anio = Number(iso.slice(0, 4));
          estado.mes = Number(iso.slice(5, 7)) - 1;
          if (conHora) { estado.pestana = "hora"; dibujar(); } else confirmar();
        };

        const dibujar = () => {
          cuerpo.replaceChildren();
          if (conHora && !soloHora) {
            const tabs = document.createElement("div");
            tabs.className = "unu-cal-tabs";
            tabs.setAttribute("role", "tablist");
            [["fecha", "Fecha"], ["hora", "Hora"]].forEach(([id, txt]) => {
              const t = crearBoton(txt, "unu-cal-tab" + (estado.pestana === id ? " is-active" : ""), () => { estado.pestana = id; dibujar(); });
              t.setAttribute("role", "tab");
              t.setAttribute("aria-selected", String(estado.pestana === id));
              tabs.appendChild(t);
            });
            cuerpo.appendChild(tabs);
          }
          if (!conHora || estado.pestana === "fecha") dibujarCalendario(); else dibujarHora();
          dibujarPie();
        };

        const dibujarCalendario = () => {
          const escribir = document.createElement("input");
          escribir.type = "text";
          escribir.className = "field unu-cal-input";
          escribir.setAttribute("inputmode", "numeric");
          escribir.setAttribute("autocomplete", "off");
          escribir.setAttribute("maxlength", "10");
          escribir.placeholder = "Ej.: 08/12/2026";
          escribir.setAttribute("aria-label", "Escribir la fecha como dd/mm/aaaa");
          escribir.value = formatearFechaDMY(estado.fecha);
          escribir.addEventListener("keydown", (e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            const iso = parsearFechaDMY(escribir.value);
            if (iso) elegirDia(iso); else escribir.classList.add("invalid");
          });
          escribir.addEventListener("input", () => escribir.classList.remove("invalid"));
          cuerpo.appendChild(escribir);

          const nav = document.createElement("div");
          nav.className = "unu-cal-nav";
          const mover = (delta) => {
            const d = new Date(estado.anio, estado.mes + delta, 1);
            estado.anio = d.getFullYear();
            estado.mes = d.getMonth();
            dibujar();
          };
          nav.appendChild(crearBoton("‹", "unu-cal-nav-btn", () => mover(-1)));
          nav.firstChild.setAttribute("aria-label", "Mes anterior");
          const titulo = document.createElement("strong");
          titulo.className = "unu-cal-mes";
          titulo.setAttribute("aria-live", "polite");
          titulo.textContent = `${MESES[estado.mes]} ${estado.anio}`;
          nav.appendChild(titulo);
          nav.appendChild(crearBoton("›", "unu-cal-nav-btn", () => mover(1)));
          nav.lastChild.setAttribute("aria-label", "Mes siguiente");
          cuerpo.appendChild(nav);

          const grid = document.createElement("div");
          grid.className = "unu-cal-grid";
          grid.setAttribute("role", "grid");
          DIAS_CORTOS.forEach((d) => {
            const c = document.createElement("span");
            c.className = "unu-cal-dow";
            c.textContent = d;
            grid.appendChild(c);
          });
          matrizMes(estado.anio, estado.mes).flat().forEach((celda) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "unu-cal-day" + (celda.delMes ? "" : " is-out") + (celda.iso === hoy ? " is-today" : "") + (celda.iso === estado.fecha ? " is-selected" : "");
            b.textContent = String(celda.dia);
            b.dataset.iso = celda.iso;
            b.setAttribute("aria-label", `${celda.dia} de ${MESES[Number(celda.iso.slice(5, 7)) - 1].toLowerCase()} de ${celda.iso.slice(0, 4)}`);
            if (celda.iso === estado.fecha) b.setAttribute("aria-pressed", "true");
            b.addEventListener("click", () => elegirDia(celda.iso));
            grid.appendChild(b);
          });
          grid.addEventListener("keydown", (e) => {
            const dias = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
            const cel = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.iso : null;
            if (!cel) return;
            if (e.key in dias) {
              e.preventDefault();
              const d = new Date(Number(cel.slice(0, 4)), Number(cel.slice(5, 7)) - 1, Number(cel.slice(8, 10)) + dias[e.key]);
              const iso = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
              estado.anio = d.getFullYear();
              estado.mes = d.getMonth();
              estado.fecha = estado.fecha || iso;
              dibujar();
              const destino = cuerpo.querySelector(`[data-iso="${iso}"]`);
              if (destino) destino.focus();
            }
          });
          cuerpo.appendChild(grid);
          const ayuda = document.createElement("p");
          ayuda.className = "unu-cal-ayuda";
          ayuda.textContent = esMovil() ? "Toca un día para elegirlo." : "Elige un día con clic o escribe la fecha y pulsa Enter.";
          cuerpo.appendChild(ayuda);
        };

        const dibujarHora = () => {
          const [hh, mm] = estado.hora.split(":").map(Number);
          const pm = hh >= 12;
          const h12 = hh % 12 === 0 ? 12 : hh % 12;
          const aplicar = (h12Nuevo, minNuevo, pmNuevo) => {
            const h24 = (h12Nuevo % 12) + (pmNuevo ? 12 : 0);
            estado.hora = `${pad2(h24)}:${pad2(minNuevo)}`;
            dibujar();
          };
          const bloque = (titulo, valores, activo, alElegir, clase) => {
            const sec = document.createElement("div");
            sec.className = "unu-time-block";
            const t = document.createElement("span");
            t.className = "unu-time-title";
            t.textContent = titulo;
            sec.appendChild(t);
            const g = document.createElement("div");
            g.className = "unu-time-grid " + clase;
            valores.forEach((v) => {
              const b = crearBoton(typeof v === "number" ? pad2(v) : v, "unu-time-chip" + (v === activo ? " is-selected" : ""), () => alElegir(v));
              b.setAttribute("aria-pressed", String(v === activo));
              g.appendChild(b);
            });
            sec.appendChild(g);
            return sec;
          };
          cuerpo.appendChild(bloque("Hora", Array.from({ length: 12 }, (_, i) => i + 1), h12, (v) => aplicar(v, mm, pm), "is-six"));
          // De 5 en 5, más el 59 (23:59) y el minuto que ya tuviera guardado.
          const minutos = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), 59, mm])].sort((a, b) => a - b);
          cuerpo.appendChild(bloque("Minutos", minutos, mm, (v) => aplicar(h12, v, pm), "is-six"));
          cuerpo.appendChild(bloque("Momento", ["AM", "PM"], pm ? "PM" : "AM", (v) => aplicar(h12, mm, v === "PM"), "is-two"));
          const ayuda = document.createElement("p");
          ayuda.className = "unu-cal-ayuda";
          ayuda.textContent = `Elegiste ${formatearHora12(estado.hora)}. Toca Listo para guardar.`;
          cuerpo.appendChild(ayuda);
        };

        const dibujarPie = () => {
          pie.replaceChildren();
          if (!this.required) {
            pie.appendChild(crearBoton("Borrar", "btn-secondary btn-sm", () => {
              this._valor = "";
              this._pintar();
              emitirCambio(this);
              cerrarDialogo();
            }));
          }
          if (!soloHora) pie.appendChild(crearBoton("Hoy", "btn-secondary btn-sm", () => elegirDia(hoy)));
          if (conHora) pie.appendChild(crearBoton("Listo", "btn-primary btn-sm", () => { if (!estado.fecha) estado.fecha = hoy; confirmar(); }));
        };

        dibujar();
        abrirDialogo({
          ancla: this._boton || this,
          titulo: textoDeEtiqueta(this) || "Elige una fecha",
          instruccion: soloHora ? "Elige hora, minutos y momento." : "Formato dd/mm/aaaa.",
          cuerpo,
          pie,
          clase: "unu-dialog-date"
        });
        const foco = cuerpo.querySelector(".unu-cal-day.is-selected") || cuerpo.querySelector(".unu-cal-day.is-today") || cuerpo.querySelector(".unu-time-chip.is-selected");
        if (foco) foco.focus({ preventScroll: true });
      }
    }

    // Reemplaza el accesor nativo de innerHTML en la clase (los <option> del código existente siguen funcionando).
    if (!customElements.get("unu-select")) customElements.define("unu-select", UNUSelect);
    if (!customElements.get("unu-date")) customElements.define("unu-date", UNUDate);
  }

  if (enNavegador) definirElementos();

  /* ===================== Render y enlace (API del plan) ===================== */

  /** HTML de un <unu-select>. `opciones`: [{ value, label, disabled? }]. */
  function renderCustomSelect({ id, opciones, valor, placeholder, etiqueta, clase, requerido }) {
    const opts = (opciones || []).map((o) =>
      `<option value="${escapeHtml(o.value)}"${o.disabled ? " disabled" : ""}${String(o.value) === String(valor) ? " selected" : ""}>${escapeHtml(o.label)}</option>`
    ).join("");
    return `<unu-select id="${escapeHtml(id)}" class="${escapeHtml(clase || "")}"` +
      `${placeholder ? ` placeholder="${escapeHtml(placeholder)}"` : ""}` +
      `${etiqueta ? ` aria-label="${escapeHtml(etiqueta)}"` : ""}${requerido ? " required" : ""}>${opts}</unu-select>`;
  }

  /** HTML de un <unu-date> (conHora: valor "YYYY-MM-DDTHH:mm"). */
  function renderCustomDate({ id, valor, etiqueta, clase, requerido, conHora }) {
    return `<unu-date id="${escapeHtml(id)}" class="${escapeHtml(clase || "")}"` +
      `${valor ? ` value="${escapeHtml(valor)}"` : ""}${conHora ? " time" : ""}` +
      `${etiqueta ? ` aria-label="${escapeHtml(etiqueta)}"` : ""}${requerido ? " required" : ""}></unu-date>`;
  }

  /** Asegura que los controles dentro de `raiz` estén activos (no hace falta si el HTML ya los trae). */
  function bindCustomControls(raiz) {
    if (!enNavegador) return;
    const ctx = raiz || document;
    ctx.querySelectorAll("unu-select, unu-date").forEach((el) => {
      if (typeof customElements.upgrade === "function") customElements.upgrade(el);
    });
  }

  return {
    MESES,
    parseOpcionesHtml,
    indiceInicial,
    esFechaIsoValida,
    formatearFechaDMY,
    parsearFechaDMY,
    matrizMes,
    separarFechaHora,
    formatearHora12,
    calcularPaginas,
    paginar,
    renderPaginacion,
    bindPaginacion,
    calcularColumnasVisibles,
    renderCustomSelect,
    renderCustomDate,
    bindCustomControls
  };
});
