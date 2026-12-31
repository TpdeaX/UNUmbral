/**
 * UNUmbral — lib/deeplink.js
 * Parseo y enrutamiento puro de deep links, accesos rápidos (shortcuts) y hashes.
 */

(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory();
  } else {
    const mod = factory();
    root.UNUmbralDeepLink = mod;
    Object.assign(root, mod);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ACCIONES = {
    "nueva-tarea": "nueva-tarea", nueva_tarea: "nueva-tarea", "new-task": "nueva-tarea",
    hoy: "hoy", today: "hoy",
    horario: "horario", schedule: "horario",
    cursos: "cursos", courses: "cursos",
    tareas: "tareas", tasks: "tareas",
    malla: "malla",
    ajustes: "ajustes", settings: "ajustes"
  };

  /**
   * Parsea una URL o hash de deep link en una acción canónica.
   *
   * @param {string} url - URL nativa (ej: "unumbral://nueva-tarea") o hash web (ej: "#nueva-tarea")
   * @returns {{ accion: "nueva-tarea" | "hoy" | "horario" | "cursos" | "tareas" | "ajustes" | "ninguna", original: string }}
   */
  function parsearRutaDeepLink(url) {
    if (!url || typeof url !== "string") {
      return { accion: "ninguna", original: "" };
    }

    // Solo cuenta el segmento exacto: `?ver=x`, un hash antiguo o `unumbral://x` (nunca trozos del dominio).
    const s = url.trim().toLowerCase();
    const hallado = s.match(/[?&]ver=([^&#]+)/) || s.match(/#\/?([^/?&]+)/) || s.match(/^(?:unumbral:\/\/)?([^/?#:]+)\/?(?:[?#]|$)/);
    return { accion: (hallado && ACCIONES[hallado[1]]) || "ninguna", original: url };
  }

  /**
   * Ejecuta el manejador correspondiente a la ruta deep link parseada.
   */
  function ejecutarAccionDeepLink(ruta, manejadores = {}) {
    if (!ruta || !ruta.accion || ruta.accion === "ninguna") return false;
    const handler = manejadores[ruta.accion];
    if (typeof handler === "function") {
      handler(ruta);
      return true;
    }
    return false;
  }

  return {
    parsearRutaDeepLink,
    ejecutarAccionDeepLink
  };
});
