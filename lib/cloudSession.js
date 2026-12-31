/**
 * UNUmbral — lib/cloudSession.js
 * Sesión de Supabase Auth compartida con las otras apps web (misma clave `omni_cloud_session_v1`).
 * Mismo comportamiento que src/services/cloudSession.ts de OMNI ARENA, Atelier y Directorio.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory();
  } else {
    root.UNUmbralCloudSession = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const SESSION_KEY = "omni_cloud_session_v1";

  function getSession(url) {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      return s && s.url === url && s.accessToken && s.refreshToken ? s : null;
    } catch {
      return null;
    }
  }

  function requestToken(cfg, grant, body) {
    return fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=${grant}`, {
      method: "POST",
      headers: { apikey: cfg.supabaseAnonKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000)
    });
  }

  function store(url, data) {
    const session = {
      url,
      email: (data.user && data.user.email) || "",
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + data.expires_in * 1000
    };
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      session.sinGuardar = true; // almacenamiento lleno o bloqueado: vale solo para esta petición
    }
    return session;
  }

  async function signIn(cfg, email, password) {
    try {
      const res = await requestToken(cfg, "password", { email: String(email).trim(), password });
      if (res.ok) {
        if (store(cfg.supabaseUrl, await res.json()).sinGuardar) {
          return { ok: false, message: "El navegador no dejó guardar la sesión (almacenamiento lleno o bloqueado)." };
        }
        return { ok: true, message: "Sesión iniciada." };
      }
      const error = await res.json().catch(() => ({}));
      if (error.error_code === "email_not_confirmed") {
        return { ok: false, message: "Falta confirmar el correo: en Supabase crea el usuario con «Auto Confirm»." };
      }
      if (res.status === 429) return { ok: false, message: "Demasiados intentos: espera un minuto." };
      if (res.status === 400) return { ok: false, message: "Correo o contraseña incorrectos." };
      return { ok: false, message: "Supabase no aceptó el inicio de sesión. Revisa la dirección y la clave." };
    } catch {
      return { ok: false, message: "Sin conexión con Supabase." };
    }
  }

  function signOut(cfg) {
    const s = getSession(cfg.supabaseUrl);
    localStorage.removeItem(SESSION_KEY);
    if (!s) return;
    void fetch(`${cfg.supabaseUrl}/auth/v1/logout?scope=local`, {
      method: "POST",
      headers: { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${s.accessToken}` }
    }).catch(() => {});
  }

  const fresh = (s) => s.expiresAt - Date.now() > 60000;

  async function refresh(cfg) {
    const s = getSession(cfg.supabaseUrl);
    if (!s) return null;
    if (fresh(s)) return s.accessToken;
    try {
      const res = await requestToken(cfg, "refresh_token", { refresh_token: s.refreshToken });
      if (res.ok) {
        const data = await res.json();
        // Si mientras llegaba cerraron sesión o entraron de nuevo, no se pisa.
        const now = getSession(cfg.supabaseUrl);
        if (!now || now.refreshToken !== s.refreshToken) return now ? now.accessToken : null;
        return store(cfg.supabaseUrl, data).accessToken;
      }
      const current = getSession(cfg.supabaseUrl);
      if ([400, 401, 403].includes(res.status) && current && current.refreshToken === s.refreshToken) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
    } catch {
      // Sin red: la sesión se conserva.
    }
    return s.accessToken;
  }

  /** Token para las peticiones. null = sin sesión: se usa la clave pública, como antes. */
  async function accessToken(cfg) {
    const s = getSession(cfg.supabaseUrl);
    if (!s) return null;
    if (fresh(s)) return s.accessToken;
    const locks = typeof navigator !== "undefined" && navigator.locks;
    return locks ? locks.request(SESSION_KEY, () => refresh(cfg)) : refresh(cfg);
  }

  return { SESSION_KEY, getSession, signIn, signOut, accessToken };
});
