/**
 * UNUmbral — lib/supabaseSync.js
 * Sincronización ligera con Supabase REST (sin dependencias externas)
 * Comparte la configuración `atelier_cloud_sync_v1` con Atelier Diario y OMNI ARENA.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory();
  } else {
    const mod = factory();
    root.UNUmbralCloudSync = mod;
    Object.assign(root, mod);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CONFIG_KEY = "atelier_cloud_sync_v1";
  const LAST_SYNC_KEY = "unumbral_last_cloud_sync_v1";
  const session = typeof module !== "undefined" && module.exports
    ? require("./cloudSession.js")
    : globalThis.UNUmbralCloudSession;

  const BORRADOS_KEY = "unumbral_borrados_v1";
  const MAX_BORRADOS = 5000;
  const TIMEOUT_MS = 10000;
  const TABLAS = ["ciclos", "cursos", "clases", "tareas", "eventos", "asistencia", "excepciones", "ajustes", "malla_progreso"];
  const CAMPO_CLAVE = { ajustes: "clave", malla_progreso: "codigo" };

  /* Marcas de borrado: { "tabla/clave": msDelBorrado }. Sin ellas, la nube revive lo que borraste. */
  function leerBorrados() {
    try {
      const v = JSON.parse(localStorage.getItem(BORRADOS_KEY) || "{}");
      return v && typeof v === "object" ? v : {};
    } catch {
      return {};
    }
  }

  function guardarBorrados(mapa) {
    let entradas = Object.entries(mapa || {});
    // shortcut: solo las 5000 marcas más recientes; si algún día no alcanza, pasarlas a IndexedDB.
    if (entradas.length > MAX_BORRADOS) entradas = entradas.sort((a, b) => b[1] - a[1]).slice(0, MAX_BORRADOS);
    try {
      localStorage.setItem(BORRADOS_KEY, JSON.stringify(Object.fromEntries(entradas)));
    } catch {
      // Sin espacio: el borrado local sigue siendo válido.
    }
  }

  function marcarBorrado(tabla, clave, ts = Date.now()) {
    const mapa = leerBorrados();
    mapa[`${tabla}/${clave}`] = ts;
    guardarBorrados(mapa);
  }

  /**
   * Fusión registro por registro de un respaldo remoto sobre lo local. No toca la base:
   * devuelve qué escribir y qué borrar en cada tabla.
   * Gana el `updatedAt` más reciente (sin marca = 0) y lo borrado después de su última edición no revive.
   */
  function fusionarRespaldo(local, remoto, borradosLocales) {
    const borrados = { ...(borradosLocales || {}) };
    for (const [k, t] of Object.entries((remoto && remoto.borrados) || {})) {
      borrados[k] = Math.max(Number(borrados[k]) || 0, Number(t) || 0);
    }
    const ts = (r) => Number(r && r.updatedAt) || 0;
    const borradoDespues = (tabla, clave, r) => {
      const t = borrados[`${tabla}/${clave}`];
      return t !== undefined && t >= ts(r);
    };
    const escribir = {};
    const eliminar = {};

    for (const tabla of TABLAS) {
      const campo = CAMPO_CLAVE[tabla] || "id";
      const mios = new Map(((local && local[tabla]) || []).map((r) => [String(r[campo]), r]));
      const borrar = new Set();
      for (const [clave, r] of mios) if (borradoDespues(tabla, clave, r)) borrar.add(clave);

      let nuevos = (Array.isArray(remoto && remoto[tabla]) ? remoto[tabla] : []).filter((r) => {
        if (!r) return false;
        const clave = String(r[campo]);
        const mio = mios.get(clave);
        return !borradoDespues(tabla, clave, r) && !(mio && ts(mio) > ts(r));
      });

      // El índice único [clase_id+fecha] abortaría toda la restauración: queda una marca por sesión.
      if (tabla === "asistencia") {
        const sesion = (r) => (r.clase_id ? `${r.clase_id}|${r.fecha}` : `id:${r.id}`);
        const misSesiones = new Map();
        for (const [clave, r] of mios) if (!borrar.has(clave)) misSesiones.set(sesion(r), r);
        const elegidos = new Map();
        for (const r of nuevos) {
          const previo = elegidos.get(sesion(r)) || misSesiones.get(sesion(r));
          if (previo && previo.id !== r.id && ts(previo) > ts(r)) continue;
          elegidos.set(sesion(r), r);
        }
        for (const [k, r] of elegidos) {
          const mio = misSesiones.get(k);
          if (mio && mio.id !== r.id) borrar.add(String(mio.id));
        }
        nuevos = [...elegidos.values()];
      }

      escribir[tabla] = nuevos;
      eliminar[tabla] = [...borrar].map((clave) => mios.get(clave)[campo]);
    }

    return { escribir, eliminar, borrados };
  }

  async function authHeaders(cfg) {
    const token = await session.accessToken(cfg);
    return { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${token || cfg.supabaseAnonKey}` };
  }

  function normalizeSupabaseUrl(input) {
    const raw = String(input || "").trim().replace(/\/+$/, "");
    const dash = raw.match(/supabase\.com\/dashboard\/project\/([a-z0-9]{15,})/i);
    if (dash) return `https://${dash[1].toLowerCase()}.supabase.co`;
    if (/^[a-z0-9]{15,}$/i.test(raw)) return `https://${raw.toLowerCase()}.supabase.co`;
    const api = raw.match(/^(https:\/\/[a-z0-9-]+\.supabase\.co)/i);
    if (api) return api[1].toLowerCase();
    return raw;
  }

  /** Nunca mostrar errores crudos: sin red, proyecto pausado, 404 o tiempo agotado se explican igual. */
  function friendlyCloudError(status) {
    if (status === 401 || status === 403) {
      return "Modo local activo · Supabase no dio permiso: inicia sesión (o revisa la Anon Key). Tus datos siguen guardados en este dispositivo.";
    }
    return "Modo local activo · No se pudo conectar con Supabase (tu proyecto puede estar pausado o sin conexión). Tus datos siguen guardados en este dispositivo.";
  }

  function getCloudConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          supabaseUrl: normalizeSupabaseUrl(parsed.supabaseUrl || ""),
          supabaseAnonKey: String(parsed.supabaseAnonKey || "").trim(),
          spaceCode: String(parsed.spaceCode || "mi-espacio").trim().toLowerCase() || "mi-espacio",
          autoSync: parsed.autoSync !== false
        };
      }
    } catch {
      // Ignore storage error
    }
    return {
      supabaseUrl: "",
      supabaseAnonKey: "",
      spaceCode: "mi-espacio",
      autoSync: true
    };
  }

  function isCloudConfigured(cfg) {
    const c = cfg || getCloudConfig();
    return Boolean(
      c.supabaseUrl &&
      c.supabaseUrl.startsWith("https://") &&
      c.supabaseAnonKey &&
      c.supabaseAnonKey.length > 20 &&
      c.spaceCode &&
      c.spaceCode.length >= 3
    );
  }

  function saveCloudConfig(next) {
    const clean = {
      supabaseUrl: normalizeSupabaseUrl(next && next.supabaseUrl),
      supabaseAnonKey: String((next && next.supabaseAnonKey) || "").trim(),
      spaceCode: String((next && next.spaceCode) || "mi-espacio").trim().toLowerCase() || "mi-espacio",
      autoSync: next && next.autoSync !== undefined ? Boolean(next.autoSync) : true
    };
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(clean));
    } catch {
      // Ignore storage error
    }
    return clean;
  }

  function importCloudToken(rawText) {
    try {
      const parsed = JSON.parse(String(rawText || "").trim());
      if (!parsed || !parsed.supabaseUrl || !parsed.supabaseAnonKey) return null;
      return saveCloudConfig(parsed);
    } catch {
      return null;
    }
  }

  function getLastCloudSyncAt() {
    try {
      return Number(localStorage.getItem(LAST_SYNC_KEY) || "0") || 0;
    } catch {
      return 0;
    }
  }

  function setLastCloudSyncAt(ts) {
    try {
      localStorage.setItem(LAST_SYNC_KEY, String(Number(ts) || Date.now()));
    } catch {
      // Ignore
    }
  }

  async function pushEcosystemScope(scope, payload, updatedAt) {
    const cfg = getCloudConfig();
    if (!isCloudConfigured(cfg) || typeof fetch !== "function") {
      return { ok: false, message: "Configura Supabase primero." };
    }
    const ts = Number(updatedAt) || Date.now();
    const url = `${cfg.supabaseUrl}/rest/v1/ecosystem_state?on_conflict=space_code,scope`;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders(cfg)),
          Prefer: "resolution=merge-duplicates,return=minimal"
        },
        body: JSON.stringify({
          space_code: cfg.spaceCode,
          scope: scope,
          payload: payload,
          updated_at: ts
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      if (!res.ok) {
        return { ok: false, message: friendlyCloudError(res.status) };
      }
      setLastCloudSyncAt(ts);
      return { ok: true, updatedAt: ts, message: `Sincronizado en «${cfg.spaceCode}».` };
    } catch (err) {
      return { ok: false, message: friendlyCloudError() };
    }
  }

  async function pullEcosystemScope(scope) {
    const cfg = getCloudConfig();
    if (!isCloudConfigured(cfg) || typeof fetch !== "function") {
      return { ok: false, row: null, message: "Configura Supabase primero." };
    }
    const url = `${cfg.supabaseUrl}/rest/v1/ecosystem_state?space_code=eq.${encodeURIComponent(cfg.spaceCode)}&scope=eq.${encodeURIComponent(scope)}&select=payload,updated_at&limit=1`;
    try {
      const res = await fetch(url, {
        method: "GET",
        headers: await authHeaders(cfg),
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      if (!res.ok) {
        return { ok: false, row: null, message: friendlyCloudError(res.status) };
      }
      const rows = await res.json();
      const row = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
      return { ok: true, row, message: row ? "Respaldo encontrado en nube." : "Sin datos previos en nube para este espacio." };
    } catch (err) {
      return { ok: false, row: null, message: friendlyCloudError() };
    }
  }

  return {
    friendlyCloudError,
    normalizeSupabaseUrl,
    getCloudConfig,
    isCloudConfigured,
    saveCloudConfig,
    importCloudToken,
    getLastCloudSyncAt,
    setLastCloudSyncAt,
    pushEcosystemScope,
    pullEcosystemScope,
    TABLAS,
    leerBorrados,
    guardarBorrados,
    marcarBorrado,
    fusionarRespaldo
  };
});
