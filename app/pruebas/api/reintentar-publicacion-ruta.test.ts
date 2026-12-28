// Reintento manual de una publicación (FR-028b) de punta a punta POR LA RUTA (noche A2, hueco (d)3):
// publicación fallida con Zernio falso → POST /api/publicaciones/vista-previa { reintentar_id } → POST /api/publicaciones
// con el token → estado final, con un solo envío nuevo a /v2/posts. Sin simulación para Zernio (MCLIPS_SIMULAR=0 solo
// mientras dura cada llamada) y con el fetch global cambiado por uno falso: nunca sale a internet. Sin renderizar:
// la versión son filas en la base y un archivo mínimo.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as cuentas from "@/app/api/cuentas/route";
import * as previa from "@/app/api/publicaciones/vista-previa/route";
import * as publicar from "@/app/api/publicaciones/route";
import { nuevoId } from "@/lib/ulid";
import { olvidarTokens, emitirToken } from "@/lib/confirmacion";
import { reiniciarLimites } from "@/lib/limite";
import { guardarClave } from "@/lib/conexiones";
import { fetchFalso } from "@/integraciones/comun/fetch-falso";
import { MARCA_EN_DUDA } from "@/lib/publicaciones";
import { recuperarTrasCierre } from "@/lib/cola";
import type Database from "better-sqlite3";

// 6.3: la versión de la API de Zernio que usa la app, para probar «v2» sin cambiar la constante.
const version_api = vi.hoisted(() => ({ actual: "v1" as "v1" | "v2" }));
vi.mock("@/integraciones/zernio/cliente", async (importOriginal) =>
  Object.defineProperty({ ...(await importOriginal<object>()) }, "API_ZERNIO", { get: () => version_api.actual, enumerable: true }),
);

const CLAVE = "zk_clave_de_prueba_reintento_1234";
const grabada = (status: number, cuerpo: unknown) => ({ _origen: "prueba", status, cuerpo });

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let cuenta: string;
let version: string;

function crearVersion(): string {
  const ahora = new Date().toISOString();
  const bruto = nuevoId(), clip = nuevoId(), v = nuevoId();
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(bruto, ids.marca_id, ids.persona_id, ahora, ahora);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 30, ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, ahora, ahora);
  const ruta = `versiones/${v}.mp4`;
  fs.mkdirSync(path.join(datos, "versiones"), { recursive: true });
  fs.writeFileSync(path.join(datos, ruta), "video de prueba");
  db.prepare(
    "INSERT INTO version (id, marca_id, persona_id, clip_id, formato, descripcion, huella_dhash, ruta, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'vertical_completo', 'Gancho corto #uno', ?, ?, 1, ?, ?)",
  ).run(v, ids.marca_id, ids.persona_id, clip, `h-${v}`, ruta, ahora, ahora);
  return v;
}

/** Zernio falso: subida bien; GET /v2/posts con `lista`; POST /v2/posts con `crear`. */
function zernio(crear: { status: number; cuerpo: unknown }, lista: { status: number; cuerpo: unknown } = grabada(200, { data: [], pagination: { nextCursor: null, hasMore: false } })) {
  return fetchFalso((metodo, url) => {
    if (url.pathname.startsWith("/v2/media/uploads")) return grabada(200, { uploadUrl: "https://almacen.invalid/s", id: "SUB1", url: "https://media.zernio.com/v.mp4", expiresIn: 3600 });
    if (metodo === "PUT") return grabada(200, null);
    if (url.pathname.endsWith("/v2/posts") && metodo === "GET") return grabada(lista.status, lista.cuerpo);
    if (url.pathname.endsWith("/v2/posts") && metodo === "POST") return grabada(crear.status, crear.cuerpo);
    return grabada(404, { error: "no previsto" });
  });
}
/** 202: aceptada; sale después. */
const PUBLICADO = grabada(202, { id: "P_REINTENTO", status: "scheduled", platforms: [{ platform: "instagram", status: "pending" }] });
const RECHAZADO = grabada(400, { error: "contenido no válido" });

/** Ejecuta `fn` sin simulación y con el fetch global cambiado por el de Zernio falso. */
async function sinSimular<T>(f: ReturnType<typeof fetchFalso>, fn: () => Promise<T>): Promise<T> {
  const antes = process.env.MCLIPS_SIMULAR;
  process.env.MCLIPS_SIMULAR = "0";
  vi.stubGlobal("fetch", f.fetch);
  try {
    return await fn();
  } finally {
    process.env.MCLIPS_SIMULAR = antes;
    vi.unstubAllGlobals();
  }
}

const vistaPrevia = (cuerpo: object) => previa.POST(peticion("POST", "/api/publicaciones/vista-previa", { cookie, cuerpo }));
const confirmar = (token: unknown) => publicar.POST(peticion("POST", "/api/publicaciones", { cookie, cuerpo: { confirmar: true, token_confirmacion: token } }));
const envios = (f: ReturnType<typeof fetchFalso>) => f.llamadas.filter((l) => l.metodo === "POST" && l.url.pathname.endsWith("/v2/posts"));
const lista = async () => (await (await publicar.GET(peticion("GET", "/api/publicaciones", { cookie }))).json()).publicaciones as { id: string; estado: string; reintentable: boolean; zernio_post_id?: string | null }[];
/** Como si la persona quitara la clave de Zernio en Ajustes → Conexiones (la fila de la conexión, borrada). */
const quitarClave = () => db.prepare("UPDATE conexion SET eliminado_en = ? WHERE marca_id = ? AND servicio = 'zernio'").run(new Date().toISOString(), ids.marca_id);
const filas = () => (db.prepare("SELECT COUNT(*) n FROM publicacion").get() as { n: number }).n;

async function tokenDe(r: Response): Promise<string> {
  expect(r.status, await r.clone().text()).toBe(200);
  return (await r.json()).token_confirmacion;
}

/** Una publicación que Zernio rechazó (400), hecha por la ruta: queda fallida y reintentable. */
async function fallidaPorLaRuta(): Promise<string> {
  const token = await tokenDe(await vistaPrevia({ version_id: version, cuenta_social_id: cuenta, tipo: "trial" }));
  const f = zernio(RECHAZADO);
  const r = await sinSimular(f, () => confirmar(token));
  expect((await r.json()).error.codigo).toBe("publicacion_fallida");
  expect(envios(f)).toHaveLength(1);
  const l = await lista();
  expect(l).toHaveLength(1);
  expect(l[0]).toMatchObject({ estado: "fallida", reintentable: true });
  return l[0].id;
}

beforeEach(async () => {
  version_api.actual = "v1";
  ({ db, datos } = prepararApp());
  olvidarTokens();
  reiniciarLimites();
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  const r = await cuentas.POST(peticion("POST", "/api/cuentas", { cookie, cuerpo: { red: "instagram", usuario: "prueba_reintento", zernio_cuenta_id: "66b2e19d8c3f5a7e9d0b1c2d" } }));
  expect(r.status).toBe(201);
  cuenta = (await r.json()).cuenta.id;
  version = crearVersion();
  guardarClave(db, ids, "zernio", CLAVE);
});
afterEach(() => vi.unstubAllGlobals());

describe("reintentar una publicación fallida por la ruta (FR-028b)", () => {
  it("vista previa { reintentar_id } → confirmar: la misma fila queda pendiente (202), con un solo envío nuevo y la misma clave de idempotencia", async () => {
    const id = await fallidaPorLaRuta();
    const r = await vistaPrevia({ reintentar_id: id });
    const token = await tokenDe(r.clone());
    expect((await r.json()).que_pasara).toMatch(/Reintento/);
    const f = zernio(PUBLICADO);
    const c = await sinSimular(f, () => confirmar(token));
    expect(c.status, await c.clone().text()).toBe(201);
    expect((await c.json()).publicacion).toMatchObject({ id, estado: "pendiente", zernio_post_id: "P_REINTENTO" });
    expect(envios(f)).toHaveLength(1);
    expect(envios(f)[0].cabeceras["idempotency-key"]).toBe(id);
    expect(filas()).toBe(1);
    expect((await lista())[0]).toMatchObject({ id, estado: "pendiente", reintentable: false });
    expect(JSON.stringify(db.prepare("SELECT * FROM error_app").all()) + JSON.stringify(db.prepare("SELECT * FROM actividad").all())).not.toContain(CLAVE);
  });

  it("si en la comprobación Zernio ya la tiene, queda publicada sin reenviarla", async () => {
    const id = await fallidaPorLaRuta();
    const token = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    // H2 (FR-028b): el post de Zernio es posterior a la publicación (uno anterior sería ajeno).
    const yaEsta = { id: "PX", content: "Gancho corto #uno", status: "published", createdAt: new Date().toISOString(), platforms: [{ platform: "instagram", accountId: "66b2e19d8c3f5a7e9d0b1c2d", status: "published" }] };
    const f = zernio(PUBLICADO, grabada(200, { data: [yaEsta], pagination: { nextCursor: null, hasMore: false } }));
    const c = await sinSimular(f, () => confirmar(token));
    expect(c.status, await c.clone().text()).toBe(201);
    expect((await c.json()).publicacion).toMatchObject({ id, estado: "publicada", zernio_post_id: "PX" });
    expect(envios(f)).toHaveLength(0);
  });

  it("doble confirmación con el mismo token: la segunda da 400 token_invalido y no envía nada más", async () => {
    const id = await fallidaPorLaRuta();
    const token = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    const f = zernio(PUBLICADO);
    expect((await sinSimular(f, () => confirmar(token))).status).toBe(201);
    const otra = await sinSimular(f, () => confirmar(token));
    expect(otra.status).toBe(400);
    expect((await otra.json()).error.codigo).toBe("token_invalido");
    expect(envios(f)).toHaveLength(1);
    expect(filas()).toBe(1);
  });

  it("dos vistas previas del mismo reintento: tras confirmar una, el token de la otra ya no reenvía (409 no_reintentable)", async () => {
    const id = await fallidaPorLaRuta();
    const t1 = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    const t2 = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    const f = zernio(PUBLICADO);
    expect((await sinSimular(f, () => confirmar(t1))).status).toBe(201);
    const r = await sinSimular(f, () => confirmar(t2));
    expect(r.status, await r.clone().text()).toBe(409);
    expect((await r.json()).error.codigo).toBe("no_reintentable");
    expect(envios(f)).toHaveLength(1);
    expect((await lista())[0]).toMatchObject({ id, estado: "pendiente" });
  });

  it("un token de otra acción o inventado no sirve (400 token_invalido) y no publica nada", async () => {
    const id = await fallidaPorLaRuta();
    const { token: deOtraAccion } = emitirToken("buscar_competencia", ids.marca_id, { reintentar_id: id });
    const f = zernio(PUBLICADO);
    for (const token of [deOtraAccion, "conf_inventado"]) {
      const r = await sinSimular(f, () => confirmar(token));
      expect(r.status).toBe(400);
      expect((await r.json()).error.codigo).toBe("token_invalido");
    }
    expect(envios(f)).toHaveLength(0);
    expect((await lista())[0]).toMatchObject({ id, estado: "fallida", reintentable: true });
  });

  it("no se puede reintentar una publicada (409 no_reintentable) ni una que no existe (404), y no se da token", async () => {
    const token = await tokenDe(await vistaPrevia({ version_id: version, cuenta_social_id: cuenta, tipo: "trial" }));
    const f = zernio(PUBLICADO);
    expect((await sinSimular(f, () => confirmar(token))).status).toBe(201);
    const publicada = (await lista())[0].id;
    const r = await vistaPrevia({ reintentar_id: publicada });
    expect(r.status).toBe(409);
    const j = await r.json();
    expect(j.error.codigo).toBe("no_reintentable");
    expect(j.token_confirmacion).toBeUndefined();
    const n = await vistaPrevia({ reintentar_id: "NOEXISTE" });
    expect(n.status).toBe(404);
    expect((await n.json()).error.codigo).toBe("no_encontrado"); // regla 13 (H13)
    expect(envios(f)).toHaveLength(1);
  });

  it("sin clave de Zernio el reintento no llega a Zernio y la publicación sigue fallida y reintentable", async () => {
    const id = await fallidaPorLaRuta();
    const token = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    quitarClave();
    const f = zernio(PUBLICADO);
    const r = await sinSimular(f, () => confirmar(token));
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect((await r.json()).error.codigo).toBe("sin_clave");
    expect(f.llamadas).toHaveLength(0);
    expect((await lista())[0]).toMatchObject({ id, estado: "fallida", reintentable: true });
  });

  it("sin clave de Zernio una publicación nueva tampoco sale ni deja fila", async () => {
    quitarClave();
    const token = await tokenDe(await vistaPrevia({ version_id: version, cuenta_social_id: cuenta, tipo: "trial" }));
    const f = zernio(PUBLICADO);
    const r = await sinSimular(f, () => confirmar(token));
    expect((await r.json()).error.codigo).toBe("sin_clave");
    expect(f.llamadas).toHaveLength(0);
    expect(filas()).toBe(0);
  });

  it("H27: sin clave de Zernio la vista previa (nueva o reintento) ya responde sin_clave y no da token", async () => {
    const id = await fallidaPorLaRuta();
    quitarClave();
    const f = zernio(PUBLICADO);
    for (const cuerpo of [{ version_id: crearVersion(), cuenta_social_id: cuenta, tipo: "trial" }, { reintentar_id: id }]) {
      const r = await sinSimular(f, () => vistaPrevia(cuerpo));
      expect(r.status).toBe(400);
      const j = await r.json();
      expect(j.error).toMatchObject({ codigo: "sin_clave", mensaje_en: expect.stringMatching(/Zernio key/) });
      expect(j.token_confirmacion).toBeUndefined();
    }
    expect(f.llamadas).toHaveLength(0);
  });
});

describe("6.3: una publicación dudosa de v1 nunca se reenvía por v2", () => {
  const api = (id: string) => (db.prepare("SELECT zernio_api FROM publicacion WHERE id = ?").get(id) as { zernio_api: string }).zernio_api;

  /** Envío sin respuesta clara (500): queda pendiente, sin id y con su error. */
  async function dudosaPorLaRuta(): Promise<string> {
    const token = await tokenDe(await vistaPrevia({ version_id: version, cuenta_social_id: cuenta, tipo: "trial" }));
    const r = await sinSimular(zernio(grabada(500, {})), () => confirmar(token));
    expect((await r.json()).error.codigo).toBe("publicacion_incierta");
    const l = await lista();
    expect(l[0]).toMatchObject({ estado: "pendiente", reintentable: true });
    return l[0].id;
  }

  /** «Reintentar» entero, como la pantalla: vista previa y, si da token, confirmar. Devuelve los envíos que llegaron a Zernio. */
  async function reintentar(id: string, f = zernio(PUBLICADO)) {
    const v = await sinSimular(zernio(PUBLICADO), () => vistaPrevia({ reintentar_id: id }));
    const j = await v.json();
    if (j.token_confirmacion) await sinSimular(f, () => confirmar(j.token_confirmacion));
    return { envios: envios(f).length, status: v.status, error: j.error };
  }

  it("dudosa de v1 con la app en v2: 0 envíos, sin botón, y dice que se cree una publicación nueva", async () => {
    const id = await dudosaPorLaRuta();
    version_api.actual = "v2";
    const r = await reintentar(id);
    expect(r.envios).toBe(0);
    expect(r.status).toBe(409);
    expect(r.error).toMatchObject({ codigo: "en_duda_otra_version", mensaje: expect.stringMatching(/crea una publicación nueva/), mensaje_en: expect.stringMatching(/create a new post/) });
    expect((await lista())[0]).toMatchObject({ id, estado: "pendiente", reintentable: false });
  });

  it("un token de antes del cambio de versión tampoco la envía", async () => {
    const id = await dudosaPorLaRuta();
    const token = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    version_api.actual = "v2";
    const f = zernio(PUBLICADO);
    expect((await sinSimular(f, () => confirmar(token))).status).toBe(409);
    expect(envios(f)).toHaveLength(0);
  });

  it.each([
    ["Zernio rechaza el reintento (429)", () => zernio(grabada(429, { error: "rate limit" }))],
    ["no hay red al subir el vídeo", () => fetchFalso((metodo, url) => {
      if (metodo === "GET" && url.pathname.endsWith("/v2/posts")) return grabada(200, { data: [], pagination: { nextCursor: null, hasMore: false } });
      throw new TypeError("fetch failed");
    })],
  ])("la duda no se pierde: dudosa de v1 → reintento en v1 que falla (%s) → fallida → en v2, 0 envíos", async (_caso, falso) => {
    const id = await dudosaPorLaRuta();
    await reintentar(id, falso());
    expect((await lista())[0]).toMatchObject({ id, estado: "fallida", reintentable: true });
    await reintentar(id, falso()); // otra vez: la marca se conserva
    version_api.actual = "v2";
    expect((await reintentar(id)).envios).toBe(0);
    expect((await lista())[0]).toMatchObject({ id, estado: "fallida", reintentable: false });
  });

  it.each(["sin_conexion: No hay red.", "duplicado (409): ya estaba"])("una fallida antigua de v1 con el error «%s» cuenta como dudosa", async (texto) => {
    const id = await fallidaPorLaRuta();
    db.prepare("UPDATE error_app SET texto = ? WHERE id = (SELECT error_id FROM publicacion WHERE id = ?)").run(texto, id);
    version_api.actual = "v2";
    expect((await reintentar(id)).envios).toBe(0);
  });

  it("un fallo claro de v1 (Zernio dijo que no) sí se reintenta en v2, una sola vez, y queda apuntada la v2", async () => {
    const id = await fallidaPorLaRuta();
    expect(api(id)).toBe("v1");
    version_api.actual = "v2";
    expect((await reintentar(id)).envios).toBe(1);
    expect(api(id)).toBe("v2");
    expect((await lista())[0]).toMatchObject({ id, estado: "pendiente", zernio_post_id: "P_REINTENTO" });
  });

  it("con la misma versión, una dudosa se sigue pudiendo reintentar", async () => {
    const id = await dudosaPorLaRuta();
    expect((await reintentar(id)).envios).toBe(1);
  });
});

describe("6.2: reintentos con la API v2", () => {
  const error = (id: string) => (db.prepare("SELECT e.texto FROM publicacion p JOIN error_app e ON e.id = p.error_id WHERE p.id = ?").get(id) as { texto: string }).texto;
  const vacia = grabada(200, { data: [], pagination: { nextCursor: null, hasMore: false } });

  it.each([
    [422, "idempotency_key_reused", /últimas 24 horas/, /last 24 hours/],
    [409, "idempotency_conflict", /aún está procesando/, /still processing/],
  ])("%i %s: Zernio ya recibió un envío con esa clave → fallida con la marca de duda, y lo dice en los dos idiomas", async (status, code, es, en) => {
    const id = await fallidaPorLaRuta();
    const token = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    const f = zernio(grabada(status, { error: { code, message: "x" } }));
    const { error: e } = await (await sinSimular(f, () => confirmar(token))).json();
    expect(e).toMatchObject({ codigo: "publicacion_fallida", mensaje: expect.stringMatching(es), mensaje_en: expect.stringMatching(en) });
    expect(envios(f)).toHaveLength(1);
    expect((await lista())[0]).toMatchObject({ id, estado: "fallida", zernio_post_id: null });
    expect(error(id).startsWith(MARCA_EN_DUDA)).toBe(true);
  });

  it("si la lista de Zernio no se acaba (tope de páginas), 0 envíos y la publicación queda como estaba", async () => {
    const id = await fallidaPorLaRuta();
    const token = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    const f = zernio(PUBLICADO, grabada(200, { data: [], pagination: { nextCursor: "otra", hasMore: true } }));
    const r = await sinSimular(f, () => confirmar(token));
    expect((await r.json()).error.codigo).toBe("no_se_pudo_comprobar");
    expect(f.llamadas.every((l) => l.metodo === "GET")).toBe(true);
    expect((await lista())[0]).toMatchObject({ id, estado: "fallida", reintentable: true });
  });

  it("si Zernio la tiene pero aún no ha salido, queda pendiente con su id (no publicada) y no se reenvía", async () => {
    const id = await fallidaPorLaRuta();
    const token = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    const enCamino = { id: "PY", content: "Gancho corto #uno", status: "publishing", createdAt: new Date().toISOString(), platforms: [{ platform: "instagram", accountId: "66b2e19d8c3f5a7e9d0b1c2d", status: "processing" }] };
    const f = zernio(PUBLICADO, grabada(200, { ...(vacia.cuerpo as object), data: [enCamino] }));
    expect((await (await sinSimular(f, () => confirmar(token))).json()).publicacion).toMatchObject({ id, estado: "pendiente", zernio_post_id: "PY" });
    expect(envios(f)).toHaveLength(0);
  });

  it("una que Zernio aceptó y luego falló: al reenviarla se olvida su id viejo, y si ese envío queda en duda, es dudosa", async () => {
    const id = await fallidaPorLaRuta();
    db.prepare("UPDATE publicacion SET zernio_post_id = 'VIEJO' WHERE id = ?").run(id);
    const token = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    const r = await sinSimular(zernio(grabada(500, {})), () => confirmar(token));
    expect((await r.json()).error.codigo).toBe("publicacion_incierta");
    expect((await lista())[0]).toMatchObject({ id, estado: "pendiente", zernio_post_id: null, reintentable: true });
  });

  it("corte a mitad: la app se cierra tras enviar → al abrir queda dudosa, y al reintentar se encuentra en Zernio sin reenviarla", async () => {
    const id = await fallidaPorLaRuta();
    db.prepare("UPDATE publicacion SET estado = 'pendiente', error_id = NULL WHERE id = ?").run(id); // así la deja el corte
    recuperarTrasCierre(db);
    expect((await lista())[0]).toMatchObject({ id, estado: "pendiente", reintentable: true });
    const token = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    const llego = { id: "PZ", content: "Gancho corto #uno", status: "published", createdAt: new Date().toISOString(), platforms: [{ platform: "instagram", accountId: "66b2e19d8c3f5a7e9d0b1c2d", status: "published" }] };
    const f = zernio(PUBLICADO, grabada(200, { ...(vacia.cuerpo as object), data: [llego] }));
    expect((await (await sinSimular(f, () => confirmar(token))).json()).publicacion).toMatchObject({ id, estado: "publicada", zernio_post_id: "PZ" });
    expect(envios(f)).toHaveLength(0);
  });

  it("externalId: un envío dudoso se encuentra por nuestro id aunque Zernio guarde otro texto → 0 reenvíos", async () => {
    const token = await tokenDe(await vistaPrevia({ version_id: version, cuenta_social_id: cuenta, tipo: "trial" }));
    const primero = zernio(grabada(500, {}));
    await sinSimular(primero, () => confirmar(token));
    const { id } = (await lista())[0];
    expect((envios(primero)[0].cuerpo as { externalId?: string }).externalId).toBe(id);
    const otra = await tokenDe(await vistaPrevia({ reintentar_id: id }));
    const llego = { id: "PEXT", externalId: id, content: "otro texto", status: "published", createdAt: new Date().toISOString(), platforms: [{ platform: "instagram", accountId: "66b2e19d8c3f5a7e9d0b1c2d", status: "published" }] };
    const f = zernio(PUBLICADO, grabada(200, { ...(vacia.cuerpo as object), data: [llego] }));
    expect((await (await sinSimular(f, () => confirmar(otra))).json()).publicacion).toMatchObject({ id, estado: "publicada", zernio_post_id: "PEXT" });
    expect(envios(f)).toHaveLength(0);
    expect(f.llamadas[0].url.searchParams.get("externalId")).toBe(id);
  });
});
