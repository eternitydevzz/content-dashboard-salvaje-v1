// D.4 · PATCH /api/publicaciones/:id cambia la hora de una programada con UNA llamada de cambio a Zernio y sin enviar nada.
// Lo que no se puede mover no llega a Zernio; si Zernio dice que no, la hora de aquí no cambia. Zernio falso con memoria.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type Database from "better-sqlite3";
import { cookieDe, params, peticion, prepararApp } from "../ayuda";
import { crearCuenta, crearVersion, entrarComo, type Ids } from "../central-fixtura";
import { DobleCentral, ANA, MATEO, ID_JOHN, activarModoCentral, desactivarModoCentral } from "../doble-central";
import * as sesion from "@/app/api/sesion/route";
import * as ruta from "@/app/api/publicaciones/[id]/route";
import { fetchFalso } from "@/integraciones/comun/fetch-falso";
import { guardarClave } from "@/lib/conexiones";
import { reiniciarLimites } from "@/lib/limite";
import { publicacionesEnVuelo } from "@/lib/publicaciones";
import { registrarError } from "@/lib/registro";
import { nuevoId } from "@/lib/ulid";

const DIA = 86_400_000;
const dentroDe = (ms: number) => new Date(Date.now() + ms).toISOString();
const grabada = (status: number, cuerpo: unknown) => ({ _origen: "prueba", status, cuerpo });

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: Ids;
let cuenta: string;
let zernio: ReturnType<typeof fetchFalso>;
let post: { id: string; status: string; scheduledFor?: string };
/** Lo que contesta el cambio; null = lo aplica. `aplica`: lo aplica aunque conteste un error. */
let alCambiar: { status: number; cuerpo: unknown; aplica?: boolean } | null;
let simularAntes: string | undefined;

function programada(o: { estado?: string; cuando?: string | null; zernio?: string | null; error?: string; persona?: string; marca?: string; cuenta?: string } = {}): string {
  const suyos = { marca_id: o.marca ?? ids.marca_id, persona_id: o.persona ?? ids.persona_id };
  const { version } = crearVersion(db, datos, suyos);
  const id = nuevoId(), t = new Date(Date.now() - DIA).toISOString();
  const cuando = o.cuando === undefined ? dentroDe(DIA) : o.cuando;
  const error = o.error ? registrarError(db, { ...ids, sitio: "prueba", texto: o.error }).id : null;
  db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, zernio_post_id, zernio_api, publicada_en, error_id, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'normal', ?, ?, 'v2', ?, ?, ?, ?)").run(
    id, suyos.marca_id, suyos.persona_id, version, o.cuenta ?? cuenta, o.estado ?? "pendiente", o.zernio === undefined ? "POST1" : o.zernio, cuando, error, t, t,
  );
  if (o.zernio === undefined && cuando) post = { id: "POST1", status: "scheduled", scheduledFor: cuando };
  return id;
}
const horaDe = (id: string) => (db.prepare("SELECT publicada_en FROM publicacion WHERE id = ?").get(id) as { publicada_en: string | null }).publicada_en;
const mover = async (id: string, cuerpo: unknown, c = cookie) => {
  const r = await ruta.PATCH(peticion("PATCH", `/api/publicaciones/${id}`, { cookie: c, cuerpo }), params({ id }));
  return { status: r.status, cuerpo: await r.json() };
};
const cambios = () => zernio.llamadas.filter((l) => l.metodo !== "GET");

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  reiniciarLimites();
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  cuenta = crearCuenta(db, ids);
  guardarClave(db, ids, "zernio", "zk_clave_de_prueba_mover_1234");
  alCambiar = null;
  zernio = fetchFalso((metodo, url) => {
    if (url.pathname !== "/v2/posts/POST1") return grabada(404, { error: { code: "post_not_found" } });
    if (metodo === "GET") return grabada(200, post);
    if (metodo !== "PATCH") return grabada(500, "no previsto");
    const pedida = (zernio.llamadas.at(-1)!.cuerpo as { scheduledFor: string }).scheduledFor;
    if (!alCambiar || alCambiar.aplica) post = { ...post, scheduledFor: pedida };
    return alCambiar ? grabada(alCambiar.status, alCambiar.cuerpo) : grabada(200, post);
  });
  simularAntes = process.env.MCLIPS_SIMULAR;
  process.env.MCLIPS_SIMULAR = "0";
  vi.stubGlobal("fetch", zernio.fetch);
});
afterEach(() => {
  process.env.MCLIPS_SIMULAR = simularAntes;
  vi.unstubAllGlobals();
});

describe("PATCH /api/publicaciones/:id", () => {
  it("mueve una programada: cambia su hora aquí y hace una sola llamada de cambio", async () => {
    const id = programada();
    const nueva = dentroDe(3 * DIA);
    const r = await mover(id, { programada_para: nueva, antes: horaDe(id) });
    expect(r.status, JSON.stringify(r.cuerpo)).toBe(200);
    expect(r.cuerpo.publicacion).toMatchObject({ id, estado: "pendiente", publicada_en: nueva, zernio_post_id: "POST1" });
    expect(horaDe(id)).toBe(nueva);
    expect(cambios().map((l) => [l.metodo, l.url.pathname, l.cuerpo])).toEqual([["PATCH", "/v2/posts/POST1", { scheduledFor: nueva }]]);
  });

  it("publicada, fallida, en duda, sin hora, ya pasada, de otra marca, de una cuenta quitada o enviándose: 409 y cero llamadas a Zernio", async () => {
    const t = new Date().toISOString();
    db.prepare("INSERT INTO marca (id, nombre, creado_en, actualizado_en) VALUES ('OTRA', 'Otra', ?, ?)").run(t, t);
    const quitada = crearCuenta(db, ids, "quitada");
    db.prepare("UPDATE cuenta_social SET eliminado_en = ? WHERE id = ?").run(t, quitada);
    const enviandose = programada();
    publicacionesEnVuelo().add(enviandose);
    const casos: Record<string, string> = {
      publicada: programada({ estado: "publicada" }),
      fallida: programada({ estado: "fallida" }),
      "en duda": programada({ zernio: null, error: "sin respuesta" }),
      "en duda sin error anotado": programada({ zernio: null }),
      "sin hora": programada({ cuando: null }),
      "ya pasada": programada({ cuando: dentroDe(-60_000) }),
      "de otra marca": programada({ marca: "OTRA", cuenta: crearCuenta(db, { ...ids, marca_id: "OTRA" }, "ajena") }),
      "cuenta quitada": programada({ cuenta: quitada }),
      enviándose: enviandose,
      "no existe": "01NOEXISTE",
    };
    for (const [nombre, id] of Object.entries(casos)) expect((await mover(id, { programada_para: dentroDe(3 * DIA) })).status, nombre).toBe(409);
    publicacionesEnVuelo().delete(enviandose);
    expect(zernio.llamadas).toEqual([]);
  });

  it("fecha pasada, a más de 60 días o mal escrita: 400 y cero llamadas", async () => {
    const id = programada();
    const antes = horaDe(id);
    for (const mala of [dentroDe(-60_000), dentroDe(61 * DIA), "mañana", "", undefined]) expect((await mover(id, { programada_para: mala })).status, String(mala)).toBe(400);
    expect(zernio.llamadas).toEqual([]);
    expect(horaDe(id)).toBe(antes);
  });

  it("si Zernio dice que no, la hora no cambia y llega su motivo", async () => {
    const id = programada();
    const antes = horaDe(id);
    alCambiar = { status: 400, cuerpo: { error: { code: "invalid_resource_state", message: "The post is publishing." } } };
    const r = await mover(id, { programada_para: dentroDe(3 * DIA) });
    expect(r.status).toBe(502);
    expect(r.cuerpo.error.mensaje).toContain("The post is publishing.");
    expect(r.cuerpo.error.mensaje_en).toContain("The post is publishing.");
    expect(horaDe(id)).toBe(antes);
    expect(cambios()).toHaveLength(1);
  });

  it("un 500: mira en Zernio cómo quedó; si no se aplicó, no cambia; si se aplicó, la hora se pone al día. Nunca lo repite", async () => {
    const id = programada();
    const antes = horaDe(id);
    alCambiar = { status: 500, cuerpo: {} };
    expect((await mover(id, { programada_para: dentroDe(3 * DIA) })).status).toBe(502);
    expect(horaDe(id)).toBe(antes);
    expect(cambios()).toHaveLength(1);
    alCambiar = { status: 500, cuerpo: {}, aplica: true };
    const nueva = dentroDe(4 * DIA);
    expect((await mover(id, { programada_para: nueva })).status).toBe(200);
    expect(horaDe(id)).toBe(nueva);
    expect(cambios()).toHaveLength(2);
  });

  it("si en Zernio ya no está programada (saliendo, publicada, fallida o borrada), no se toca: cambiar una fallida la volvería a enviar", async () => {
    const id = programada();
    for (const status of ["publishing", "published", "failed", "partial", "cancelled", "draft"]) {
      post = { ...post, status };
      expect((await mover(id, { programada_para: dentroDe(3 * DIA) })).status, status).toBe(409);
    }
    db.prepare("UPDATE publicacion SET zernio_post_id = 'BORRADO' WHERE id = ?").run(id);
    expect((await mover(id, { programada_para: dentroDe(3 * DIA) })).status).toBe(409);
    expect(cambios()).toEqual([]);
  });

  it("si otra pestaña ya la movió (`antes` no cuadra): 409 ya_movida sin llamar; si la movieron en Zernio, se pone al día aquí", async () => {
    const id = programada();
    const r = await mover(id, { programada_para: dentroDe(3 * DIA), antes: dentroDe(2 * DIA) });
    expect([r.status, r.cuerpo.error.codigo]).toEqual([409, "ya_movida"]);
    expect(zernio.llamadas).toEqual([]);
    const enZernio = dentroDe(5 * DIA);
    post = { ...post, scheduledFor: enZernio };
    const s = await mover(id, { programada_para: dentroDe(3 * DIA), antes: horaDe(id) });
    expect([s.status, s.cuerpo.error.codigo]).toEqual([409, "ya_movida"]);
    expect(horaDe(id)).toBe(enZernio);
    expect(cambios()).toEqual([]);
  });

  it("las reglas de publicar valen: a menos de 30 minutos de otra de la cuenta, 409 sin cambiar nada; consigo misma no choca", async () => {
    programada({ cuando: dentroDe(3 * DIA), zernio: "OTRO" });
    const id = programada();
    const antes = horaDe(id);
    const r = await mover(id, { programada_para: dentroDe(3 * DIA + 10 * 60_000) });
    expect([r.status, r.cuerpo.error.codigo]).toEqual([409, "regla_30_minutos"]);
    expect(cambios()).toEqual([]);
    expect(horaDe(id)).toBe(antes);
    expect((await mover(id, { programada_para: new Date(Date.parse(antes!) + 5 * 60_000).toISOString() })).status).toBe(200);
  });
});

describe("en modo equipo", () => {
  let doble: DobleCentral;
  beforeEach(() => {
    vi.unstubAllGlobals();
    process.env.MCLIPS_SIMULAR = "1"; // el doble ocupa el fetch: Zernio va simulado
    activarModoCentral();
    doble = new DobleCentral().instalar();
    doble.usuario(MATEO);
    doble.usuario(ANA);
    doble.cliente(ID_JOHN, "John · Digital Guidance");
  });
  afterEach(() => {
    doble.quitar();
    desactivarModoCentral();
  });
  const preparar = async (persona_id: string) => {
    ids = { marca_id: ID_JOHN, persona_id };
    cuenta = crearCuenta(db, ids, `equipo_${persona_id.slice(-4)}`);
    const id = programada({ zernio: `65f1c0a9e2b5af0012ab34ce@${dentroDe(DIA)}~abc${persona_id.slice(-2)}` });
    db.prepare("DELETE FROM bandeja_central").run();
    return id;
  };
  const subidas = () => (db.prepare("SELECT fila FROM bandeja_central WHERE tabla = 'publicacion'").all() as { fila: string }[]).map((f) => JSON.parse(f.fila));

  it("el cambio llega al central; un clipper mueve la suya y no la de otra persona; quien dirige, cualquiera", async () => {
    doble.membresia(MATEO.id, ID_JOHN, "director");
    doble.membresia(ANA.id, ID_JOHN, "clipper");
    doble.poner("membresia", { ...doble.filas("membresia").find((m) => m.persona_id === ANA.id)!, en_prueba: false });
    const mateo = await entrarComo(MATEO);
    const ana = await entrarComo(ANA);
    const deMateo = await preparar(MATEO.id);
    expect((await mover(deMateo, { programada_para: dentroDe(3 * DIA) }, ana.cookie)).status).toBe(403);
    expect(subidas()).toEqual([]);
    const deAna = await preparar(ANA.id);
    const nueva = dentroDe(4 * DIA);
    const r = await mover(deAna, { programada_para: nueva }, ana.cookie);
    expect(r.status, JSON.stringify(r.cuerpo)).toBe(200);
    expect(subidas()).toMatchObject([{ id: deAna, estado: "pendiente", publicada_en: nueva }]);
    expect((await mover(deAna, { programada_para: dentroDe(5 * DIA) }, mateo.cookie)).status).toBe(200);
  });

  it("un clipper en prueba no mueve (tampoco publica directo)", async () => {
    doble.membresia(ANA.id, ID_JOHN, "clipper"); // el doble la crea en prueba
    const ana = await entrarComo(ANA);
    const id = await preparar(ANA.id);
    const r = await mover(id, { programada_para: dentroDe(3 * DIA) }, ana.cookie);
    expect([r.status, r.cuerpo.error.codigo]).toEqual([403, "en_prueba"]);
    expect(subidas()).toEqual([]);
  });
});
