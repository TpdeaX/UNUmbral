/**
 * UNUmbral — lib/spotlightTour.js
 * Guía paso a paso con foco (spotlight). Capa en `popover="manual"` (top-layer, sin recortes) y la app
 * queda `inert` mientras dura. Solo arranca desde «Guía paso a paso» / «?»; nunca sola.
 * La parte pura (posición de la tarjeta, pasos) se prueba con node:test.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory(root);
  } else {
    root.UNUSpotlightTour = factory(root);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const PASOS = [
    {
      vista: "view-hoy",
      objetivo: '.nav-tab[data-view="view-hoy"]',
      titulo: "Hoy y feriados",
      texto: "Tu día de un vistazo: la clase en curso, la siguiente y los avisos. Los feriados nacionales del Perú se marcan solos y ese día no cuenta como falta."
    },
    {
      vista: "view-horario",
      objetivo: '.nav-tab[data-view="view-horario"]',
      titulo: "Horario",
      texto: "Tu semana en una parrilla. Toca un bloque para ver o editar la clase, o añade una desde Nuevo."
    },
    {
      vista: "view-cursos",
      objetivo: '.nav-tab[data-view="view-cursos"]',
      titulo: "Cursos y notas",
      texto: "Notas, asistencia y la nota que necesitas para aprobar cada asignatura."
    },
    {
      vista: "view-tareas",
      objetivo: '.nav-tab[data-view="view-tareas"]',
      titulo: "Tareas",
      texto: "Pendientes ordenados por plazo e importancia. Lo más urgente aparece primero."
    },
    {
      vista: "view-malla",
      objetivo: '.nav-tab[data-view="view-malla"]',
      titulo: "Malla curricular",
      texto: "Tu avance en el plan 2024-I. Importa tu Informe Académico en un clic y mira qué cursos puedes llevar ahora."
    },
    {
      vista: null,
      objetivo: "#btn-quick-add",
      titulo: "Añadir algo nuevo",
      texto: "Desde aquí creas una clase, una tarea o un curso sin cambiar de pantalla."
    },
    {
      vista: null,
      objetivo: '[data-eco-app="calm"]',
      titulo: "SOS Calma",
      texto: "Si te sientes desbordado, este acceso abre la pausa guiada de Atelier Diario."
    }
  ];

  /**
   * Coloca la tarjeta debajo del objetivo si cabe, si no encima; centrada y dentro de la pantalla.
   * @returns {{ top: number, left: number, lado: 'abajo'|'arriba' }}
   */
  function calcularPosicionTarjeta(rect, tarjeta, vista, margen) {
    const m = margen === undefined ? 12 : margen;
    const abajo = rect.top + rect.height + m;
    const cabeAbajo = abajo + tarjeta.height <= vista.height - 8;
    const top = cabeAbajo ? abajo : Math.max(8, rect.top - tarjeta.height - m);
    const centro = rect.left + rect.width / 2;
    const left = Math.min(Math.max(8, centro - tarjeta.width / 2), Math.max(8, vista.width - tarjeta.width - 8));
    return { top: Math.round(top), left: Math.round(left), lado: cabeAbajo ? "abajo" : "arriba" };
  }

  function etiquetaPaso(i, total) {
    return `Paso ${i + 1} de ${total}`;
  }

  const enNavegador = typeof document !== "undefined";
  let activo = null;

  function reducirMovimiento() {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /**
   * @param {{ pasos?: typeof PASOS, alMostrar?: (paso: object) => void, alTerminar?: () => void }} [opciones]
   */
  function iniciar(opciones) {
    if (!enNavegador || activo) return false;
    const cfg = opciones || {};
    const pasos = (cfg.pasos || PASOS).slice();
    const app = document.getElementById("app");
    const previo = document.activeElement;
    let i = 0;

    const capa = document.createElement("div");
    capa.id = "unu-tour";
    capa.className = "unu-tour";
    capa.setAttribute("popover", "manual");
    capa.setAttribute("role", "dialog");
    capa.setAttribute("aria-modal", "true");
    capa.setAttribute("aria-label", "Guía paso a paso");
    capa.innerHTML =
      '<div class="unu-tour-ring" aria-hidden="true"></div>' +
      '<div class="unu-tour-card">' +
      '<p class="unu-tour-paso"></p><h3 class="unu-tour-titulo"></h3><p class="unu-tour-texto"></p>' +
      '<div class="unu-tour-acciones">' +
      '<button type="button" class="btn-text-action" data-tour="saltar">Saltar guía</button>' +
      '<span class="unu-tour-nav">' +
      '<button type="button" class="btn-secondary btn-sm" data-tour="atras">Anterior</button>' +
      '<button type="button" class="btn-primary btn-sm" data-tour="sigue">Siguiente →</button>' +
      "</span></div></div>";
    document.body.appendChild(capa);

    const ring = capa.querySelector(".unu-tour-ring");
    const card = capa.querySelector(".unu-tour-card");
    const q = (s) => capa.querySelector(s);

    function colocar() {
      const paso = pasos[i];
      const el = document.querySelector(paso.objetivo);
      if (!el) {
        ring.style.display = "none";
        card.style.top = "50%";
        card.style.left = "50%";
        card.style.transform = "translate(-50%, -50%)";
        return;
      }
      card.style.transform = "";
      ring.style.display = "";
      const r = el.getBoundingClientRect();
      const pad = 6;
      ring.style.top = Math.round(r.top - pad) + "px";
      ring.style.left = Math.round(r.left - pad) + "px";
      ring.style.width = Math.round(r.width + pad * 2) + "px";
      ring.style.height = Math.round(r.height + pad * 2) + "px";
      const pos = calcularPosicionTarjeta(
        { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2 },
        { width: card.offsetWidth, height: card.offsetHeight },
        { width: innerWidth, height: innerHeight }
      );
      card.style.top = pos.top + "px";
      card.style.left = pos.left + "px";
    }

    function mostrar() {
      const paso = pasos[i];
      if (paso.vista && typeof cfg.alMostrar === "function") cfg.alMostrar(paso);
      q(".unu-tour-paso").textContent = etiquetaPaso(i, pasos.length);
      q(".unu-tour-titulo").textContent = paso.titulo;
      q(".unu-tour-texto").textContent = paso.texto;
      q('[data-tour="atras"]').disabled = i === 0;
      const ultimo = i === pasos.length - 1;
      q('[data-tour="sigue"]').textContent = ultimo ? "Finalizar" : "Siguiente →";
      const el = document.querySelector(paso.objetivo);
      if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest", inline: "nearest" });
      requestAnimationFrame(() => { colocar(); q('[data-tour="sigue"]').focus({ preventScroll: true }); });
    }

    function cerrar() {
      document.removeEventListener("keydown", teclas, true);
      removeEventListener("resize", colocar);
      if (app) app.inert = false;
      const quitar = () => {
        if (capa.matches && capa.matches(":popover-open")) capa.hidePopover();
        capa.remove();
        activo = null;
        if (previo && typeof previo.focus === "function") previo.focus({ preventScroll: true });
        if (typeof cfg.alTerminar === "function") cfg.alTerminar();
      };
      capa.classList.add("is-closing");
      setTimeout(quitar, reducirMovimiento() ? 120 : 160);
    }

    function teclas(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrar(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); avanzar(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); if (i > 0) { i -= 1; mostrar(); } }
    }

    function avanzar() {
      if (i >= pasos.length - 1) cerrar();
      else { i += 1; mostrar(); }
    }

    capa.addEventListener("click", (e) => {
      const b = e.target.closest("[data-tour]");
      if (!b) return;
      const a = b.dataset.tour;
      if (a === "saltar") cerrar();
      else if (a === "atras") { if (i > 0) { i -= 1; mostrar(); } }
      else avanzar();
    });

    if (app) app.inert = true;
    if (typeof capa.showPopover === "function") capa.showPopover();
    document.addEventListener("keydown", teclas, true);
    addEventListener("resize", colocar);
    activo = { cerrar };
    mostrar();
    return true;
  }

  function cerrarGuia() {
    if (activo) activo.cerrar();
  }

  return { PASOS, calcularPosicionTarjeta, etiquetaPaso, iniciar, cerrar: cerrarGuia };
});
