const test = require("node:test");
const assert = require("node:assert/strict");

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => void store.set(k, String(v)),
  removeItem: (k) => void store.delete(k)
};

const session = require("../lib/cloudSession.js");
const sync = require("../lib/supabaseSync.js");

test("la sincronización manda el token de la sesión, lo renueva y sin sesión usa la clave pública", async () => {
  const cfg = { supabaseUrl: "https://nube.test", supabaseAnonKey: "clave-publica-de-prueba-000000", spaceCode: "prueba" };
  store.set("atelier_cloud_sync_v1", JSON.stringify(cfg));
  const sent = [];
  let expiresIn = 3600;
  let serial = 0;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("/auth/v1/token")) {
      serial += 1;
      return new Response(JSON.stringify({ access_token: `usuario-${serial}`, refresh_token: `r${serial}`, expires_in: expiresIn, user: { email: "p@nube.test" } }));
    }
    if (String(url).includes("/rest/v1/")) sent.push(init.headers.Authorization);
    return new Response("[]");
  };

  await sync.pullEcosystemScope("unumbral_backup");
  expiresIn = 30;
  await session.signIn(cfg, "p@nube.test", "prueba");
  expiresIn = 3600;
  await sync.pullEcosystemScope("unumbral_backup");
  session.signOut(cfg);
  await sync.pullEcosystemScope("unumbral_backup");

  assert.deepEqual(
    sent,
    ["Bearer clave-publica-de-prueba-000000", "Bearer usuario-2", "Bearer clave-publica-de-prueba-000000"]
  );
});
