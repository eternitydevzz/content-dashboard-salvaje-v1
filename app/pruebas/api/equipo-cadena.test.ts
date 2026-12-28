// AU.1 · la cadena entre varias personas, cada una en su equipo (su SQLite y su carpeta), SIN Supabase: el central es el doble
// en memoria. Corre siempre. Aquí, lo que decide la app cuando lo que hace un equipo llega a otro por el central. Los permisos
// (RLS), el SQL de verdad, Vault, Storage, el email y las funciones servidas NO se prueban aquí: siguen en pruebas/central (con
// Supabase) y en central/pruebas. Las piezas sueltas: bandeja-central, programadas-central, reglas-equipo y central-revision.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { prepararApp, peticion, params } from "../ayuda";
import { DobleCentral, MATEO, ID_JOHN, activarModoCentral, desactivarModoCentral } from "../doble-central";
import { crearVersion, entrarComo } from "../central-fixtura";
import { nuevoEquipo, en, atenderTodos, cerrarPublicada, type Equipo } from "../central/ayuda-central";
import { vaciarBandeja } from "@/lib/central/bandeja";
import { sincronizarCuentas } from "@/lib/central/cuentas-central";
import { personaDelToken } from "@/lib/central/clientes";
import { tokenCentralDe } from "@/lib/central/sesion-central";
import { aplicarEstadoPost } from "@/lib/estado-publicacion";
import { olvidarTokens } from "@/lib/confirmacion";
import { reiniciarLimites } from "@/lib/limite";
import * as previaRuta from "@/app/api/publicaciones/vista-previa/route";
import * as publicarRuta from "@/app/api/publicaciones/route";
import * as revisionRuta from "@/app/api/central/revision/route";
import * as revisarRuta from "@/app/api/central/revision/[id]/route";

// La app pregunta sola a Zernio a los 5 s de enviar: aquí cada publicación se cierra a mano, cuando toca en la historia.
vi.mock("@/lib/estado-publicacion", async (original) => ({ ...(await original<typeof import("@/lib/estado-publicacion")>()), seguirPublicacion: async () => "pendiente" }));

const LUCIA = { id: "6b1d2a3c-0000-4000-8000-00000000000e", email: "lucia@prueba.local", contrasena: "prueba-1234" };
const PACHECO = { id: "6b1d2a3c-0000-4000-8000-00000000000d", email: "pacheco@prueba.local", contrasena: "prueba-1234" };
const OFICIAL = "01JCUENTAJOHNOFICIAL00000"; // compartida: publican mateo y lucía
const PROPIA = "01JCUENTAJOHNMATEO0000000";
const HUELLA = JSON.stringify(["0123456789abcdef", "fedcba9876543210"]);
const MIN = 60_000;
const DIA = 24 * 60 * MIN;

type Fila = Record<string, unknown>;

/** El doble con las funciones de esta cadena, según su última migración. shortcut: sin permisos (RLS y roles van con Supabase). */
class DobleCadena extends DobleCentral {
  private vivas(cuenta: unknown): Fila[] {
    return this.filas("publicacion").filter((p) => p.cuenta_social_id === cuenta && !p.eliminado_en && p.estado !== "fallida" && p.publicada_en);
  }
  override clienteCon(token: string | null): SupabaseClient {
    const base = super.clienteCon(token);
    const uid = token ? personaDelToken(token) : null;
    const rpc = async (nombre: string, a: Record<string, string> = {}) => {
      const envio = this.tabla("envio_revision").get(a.envio);
      switch (nombre) {
        case "publicaciones_de_cuenta_con_feed":
          return { data: this.vivas(a.cuenta).filter((p) => String(p.publicada_en) >= a.desde).map((p) => ({ ...p })), error: null };
        case "puede_revisar":
          return { data: uid === PACHECO.id, error: null };
        case "pedir_cambios":
          Object.assign(envio!, { estado: "cambios", comentario: a.comentario });
          return { data: null, error: null };
        case "dar_check":
          this.tabla("membresia").get(`m-${a.persona}-${a.cliente}`)!.en_prueba = false;
          return { data: null, error: null };
        case "aprobar_envio": {
          // El 1.º sin hora (si nadie ha subido en 30 min) y cada siguiente 31–45 min después del anterior.
          envio!.estado = "aprobado";
          const recientes = this.vivas(envio!.cuenta_social_id).map((p) => Date.parse(String(p.publicada_en))).filter((t) => t > Date.now() - 30 * MIN);
          let cuando = recientes.length ? Math.max(...recientes) : Date.now();
          const encargos = (envio!.version_ids as string[]).map((version_id, i) => {
            const datos: Fila = { version_id, cuenta_social_id: envio!.cuenta_social_id, tipo: envio!.tipo, envio_id: envio!.id };
            if (i > 0 || recientes.length) datos.programada_para = new Date((cuando += 31 * MIN)).toISOString();
            const fila = { id: `enc-${envio!.id}-${i}`, cliente_id: envio!.cliente_id, pedido_por: uid, ejecuta: envio!.clipper_id, tipo: "publicar", estado: "pendiente", datos, resultado: null };
            this.poner("encargo", fila);
            return fila;
          });
          return { data: encargos, error: null };
        }
        case "tomar_encargos": {
          const e = this.filas("encargo").find((x) => x.ejecuta === uid && x.estado === "pendiente"); // uno cada vez
          if (e) e.estado = "en_curso";
          return { data: e ? [{ ...e }] : [], error: null };
        }
        default:
          return base.rpc(nombre as never);
      }
    };
    return { ...base, auth: base.auth, from: base.from, rpc } as unknown as SupabaseClient;
  }
}

interface Puesto {
  equipo: Equipo;
  persona: string;
  cookie: string;
  token: string;
}

let doble: DobleCadena;
let mateo: Puesto;
let lucia: Puesto;
let pacheco: Puesto;
let carpetas: string[];

async function abrir(u: typeof MATEO, nombre: string): Promise<Puesto> {
  const equipo = nuevoEquipo(nombre);
  carpetas.push(equipo.datos);
  return en(equipo, async () => {
    const { cookie, tokenLocal } = await entrarComo(u);
    const token = (await tokenCentralDe(tokenLocal))!;
    await sincronizarCuentas(equipo.db, token, ID_JOHN);
    return { equipo, persona: u.id, cookie, token };
  });
}

beforeEach(async () => {
  carpetas = [prepararApp().datos];
  olvidarTokens();
  reiniciarLimites();
  activarModoCentral();
  doble = new DobleCadena();
  doble.instalar();
  doble.rlsPersona = true; // cada fila sube con la sesión de su persona
  for (const u of [MATEO, LUCIA, PACHECO]) doble.usuario(u);
  doble.cliente(ID_JOHN, "John · Digital Guidance");
  doble.membresia(MATEO.id, ID_JOHN, "clipper"); // en prueba
  doble.membresia(LUCIA.id, ID_JOHN, "clipper");
  doble.tabla("membresia").get(`m-${LUCIA.id}-${ID_JOHN}`)!.en_prueba = false;
  doble.membresia(PACHECO.id, ID_JOHN, "director");
  doble.poner("cuenta_social", { id: OFICIAL, cliente_id: ID_JOHN, red: "instagram", usuario: "johnoficial", clipper_id: null, compartida: true, zernio_cuenta_id: "66b2e19d8c3f5a7e9d0b1c2d" });
  doble.poner("cuenta_social", { id: PROPIA, cliente_id: ID_JOHN, red: "instagram", usuario: "john.clips.mateo", clipper_id: MATEO.id, compartida: false, zernio_cuenta_id: "66b2e19d8c3f5a7e9d0b1c2e" });
  mateo = await abrir(MATEO, "mateo");
  lucia = await abrir(LUCIA, "lucia");
  pacheco = await abrir(PACHECO, "pacheco");
});

afterEach(() => {
  doble.quitar();
  desactivarModoCentral();
  for (const p of [mateo, lucia, pacheco]) p?.equipo.db.close();
  for (const c of carpetas) fs.rmSync(c, { recursive: true, force: true });
});

const versionDe = (p: Puesto, huella?: string): string => {
  const { version } = crearVersion(p.equipo.db, p.equipo.datos, { marca_id: ID_JOHN, persona_id: p.persona });
  if (huella) p.equipo.db.prepare("UPDATE version SET huella_dhash = ? WHERE id = ?").run(huella, version);
  return version;
};
const pedirPrevia = (p: Puesto, version_id: string, cuenta_social_id = OFICIAL) =>
  en(p.equipo, () => previaRuta.POST(peticion("POST", "/api/publicaciones/vista-previa", { cookie: p.cookie, cuerpo: { version_id, cuenta_social_id, tipo: "trial" } })));
const codigo = async (r: Response) => ({ status: r.status, codigo: ((await r.json()) as { error?: { codigo: string } }).error?.codigo });
const subir = (p: Puesto) => en(p.equipo, () => vaciarBandeja(p.equipo.db, p.token));

/** Las dos rutas de la app (vista previa y confirmar): devuelve la publicación, que queda «pendiente» hasta que Zernio diga. */
async function publicar(p: Puesto, version: string, cuenta = OFICIAL): Promise<{ id: string; zernio_post_id: string }> {
  const previa = await pedirPrevia(p, version, cuenta);
  expect(previa.status, await previa.clone().text()).toBe(200);
  const { token_confirmacion } = (await previa.json()) as { token_confirmacion: string };
  const r = await en(p.equipo, () => publicarRuta.POST(peticion("POST", "/api/publicaciones", { cookie: p.cookie, cuerpo: { confirmar: true, token_confirmacion } })));
  expect(r.status, await r.clone().text()).toBe(201);
  const { publicacion } = (await r.json()) as { publicacion: { id: string; estado: string; zernio_post_id: string } };
  expect(publicacion.estado).toBe("pendiente");
  return publicacion;
}

const enviar = async (version_ids: string[]): Promise<string> => {
  const r = await en(mateo.equipo, () =>
    revisionRuta.POST(peticion("POST", "/api/central/revision", { cookie: mateo.cookie, cuerpo: { cuenta_social_id: OFICIAL, version_ids, enlace_drive: "https://drive.google.com/drive/folders/mateo" } })),
  );
  expect(r.status, await r.clone().text()).toBe(201);
  return ((await r.json()) as { envio: { id: string } }).envio.id;
};
const revisar = async (id: string, cuerpo: Fila) => {
  const r = await en(pacheco.equipo, () => revisarRuta.POST(peticion("POST", `/api/central/revision/${id}`, { cookie: pacheco.cookie, cuerpo }), params({ id })));
  expect(r.status, await r.clone().text()).toBe(200);
};
const verRevision = (p: Puesto) => en(p.equipo, async () => (await revisionRuta.GET(peticion("GET", "/api/central/revision", { cookie: p.cookie }))).json());
const atender = () => en(mateo.equipo, () => atenderTodos(mateo.equipo.db, mateo.token));
const encargosDe = (envio: string) => doble.filas("encargo").filter((e) => (e.datos as Fila).envio_id === envio) as { estado: string; datos: { programada_para?: string }; resultado: { publicacion_id: string; estado: string; reprogramada?: Fila } }[];
const horasEnCentral = () => doble.filas("publicacion").map((p) => Date.parse(String(p.publicada_en))).sort((a, b) => a - b);
const huecosMin = (horas: number[]) => horas.slice(1).map((h, i) => (h - horas[i]) / MIN);

describe("publicar en una cuenta compartida desde dos equipos", () => {
  it("lucía publica: pendiente en el central, sin «subido», y ya frena a mateo (30 min); al confirmarla Zernio llega «subido» con su hora", async () => {
    doble.tabla("membresia").get(`m-${MATEO.id}-${ID_JOHN}`)!.en_prueba = false;
    const pub = await publicar(lucia, versionDe(lucia));
    expect(await subir(lucia)).toMatchObject({ fallidas: 0 });
    expect(doble.filas("publicacion")).toMatchObject([{ id: pub.id, persona_id: LUCIA.id, cuenta_social_id: OFICIAL, estado: "pendiente", zernio_post_id: pub.zernio_post_id }]);
    expect(doble.filas("evento_clip")).toEqual([]);

    // En el Mac de mateo no hay nada de lucía: lo sabe por el central.
    expect(mateo.equipo.db.prepare("SELECT COUNT(*) AS n FROM publicacion").get()).toEqual({ n: 0 });
    const v = versionDe(mateo);
    expect(await codigo(await pedirPrevia(mateo, v))).toEqual({ status: 409, codigo: "regla_30_minutos" });
    expect((await pedirPrevia(mateo, v, PROPIA)).status).toBe(200); // en otra cuenta, sí

    // Zernio la publicó hace 40 min: el central aprende esa hora, no la del envío, y mateo ya puede.
    const salio = new Date(Math.floor(Date.now() / 1000) * 1000 - 40 * MIN).toISOString(); // la app guarda segundos enteros
    cerrarPublicada(lucia.equipo.db, pub.id, salio);
    await subir(lucia);
    expect(Date.parse(String(doble.tabla("publicacion").get(pub.id)!.publicada_en))).toBe(Date.parse(salio));
    expect(doble.filas("evento_clip")).toMatchObject([{ id: pub.id, tipo: "subido", persona_id: LUCIA.id }]);
    expect((await pedirPrevia(mateo, v)).status).toBe(200);
  });

  it("si Zernio rechaza la de lucía, deja de frenar a mateo y no cuenta como «subido»", async () => {
    doble.tabla("membresia").get(`m-${MATEO.id}-${ID_JOHN}`)!.en_prueba = false;
    const pub = await publicar(lucia, versionDe(lucia));
    await subir(lucia);
    const v = versionDe(mateo);
    expect(await codigo(await pedirPrevia(mateo, v))).toEqual({ status: 409, codigo: "regla_30_minutos" });
    aplicarEstadoPost(lucia.equipo.db, { marca_id: ID_JOHN, persona_id: LUCIA.id }, pub.id, { id: pub.zernio_post_id, status: "failed" }, "prueba");
    await subir(lucia);
    expect((await pedirPrevia(mateo, v)).status).toBe(200);
    expect(doble.filas("evento_clip")).toEqual([]);
  });

  it.each([
    { dias: 2, espera: { status: 409, codigo: "regla_4_dias" } },
    { dias: 5, espera: { status: 200, codigo: undefined } },
  ])("el mismo vídeo que publicó lucía hace $dias días: mateo recibe $espera.status; otro vídeo siempre pasa", async ({ dias, espera }) => {
    doble.tabla("membresia").get(`m-${MATEO.id}-${ID_JOHN}`)!.en_prueba = false;
    const pub = await publicar(lucia, versionDe(lucia, HUELLA));
    cerrarPublicada(lucia.equipo.db, pub.id, new Date(Date.now() - dias * DIA).toISOString());
    await subir(lucia);
    expect(await codigo(await pedirPrevia(mateo, versionDe(mateo, HUELLA)))).toEqual(espera);
    expect((await pedirPrevia(mateo, versionDe(mateo))).status).toBe(200);
  });
});

describe("revisión: mateo (en prueba) → pacheco → la app de mateo → el central", () => {
  it("pide cambios, aprueba, salen los 5 escalonados, frenan a lucía y, con el check, mateo publica solo", async () => {
    const versiones = Array.from({ length: 5 }, () => versionDe(mateo));
    expect(await codigo(await pedirPrevia(mateo, versiones[0]))).toEqual({ status: 403, codigo: "en_prueba" });

    const primero = await enviar(versiones);
    expect((await verRevision(pacheco)).cola.map((e: { id: string }) => e.id)).toEqual([primero]);
    await revisar(primero, { accion: "cambios", comentario: "Más corto el gancho" });
    expect((await verRevision(mateo)).mios).toMatchObject([{ id: primero, estado: "cambios", comentario: "Más corto el gancho" }]);
    expect(await atender()).toBe(0); // pedir cambios no publica nada

    const segundo = await enviar(versiones);
    await revisar(segundo, { accion: "aprobar" });
    expect(await atender()).toBe(5);
    const encargos = encargosDe(segundo);
    expect(encargos.map((e) => [e.estado, e.resultado.estado]), JSON.stringify(encargos)).toEqual(Array(5).fill(["hecho", "pendiente"]));

    // Las 5 suben al central con su hora, a 30 min o más entre sí; solo la que ya ha salido cuenta como «subido».
    expect(await subir(mateo)).toMatchObject({ fallidas: 0 });
    expect(doble.filas("publicacion")).toHaveLength(5);
    expect(Math.min(...huecosMin(horasEnCentral()))).toBeGreaterThanOrEqual(30);
    const yaSale = encargos.filter((e) => !e.datos.programada_para);
    expect(yaSale).toHaveLength(1);
    cerrarPublicada(mateo.equipo.db, yaSale[0].resultado.publicacion_id);
    await subir(mateo);
    expect(doble.filas("evento_clip")).toMatchObject([{ id: yaSale[0].resultado.publicacion_id, tipo: "subido", persona_id: MATEO.id }]);
    expect(await codigo(await pedirPrevia(lucia, versionDe(lucia)))).toEqual({ status: 409, codigo: "regla_30_minutos" });

    // Sigue en prueba hasta el check; después publica directo en su cuenta.
    const nueva = versionDe(mateo);
    expect(await codigo(await pedirPrevia(mateo, nueva, PROPIA))).toEqual({ status: 403, codigo: "en_prueba" });
    await revisar(await enviar([nueva]), { accion: "check" });
    expect(await verRevision(mateo)).toMatchObject({ en_prueba: false, puede_publicar: true });
    await publicar(mateo, nueva, PROPIA);
  });

  it("lucía sube a la cuenta entre la aprobación y el Mac de mateo: sus encargos se reprograman y ninguno falla ni pisa a otro", async () => {
    const envio = await enviar(Array.from({ length: 3 }, () => versionDe(mateo)));
    await revisar(envio, { accion: "aprobar" });
    expect(encargosDe(envio)[0].datos.programada_para).toBeUndefined(); // al aprobar, la cuenta estaba libre
    await publicar(lucia, versionDe(lucia));
    await subir(lucia);

    expect(await atender()).toBe(3);
    const encargos = encargosDe(envio);
    expect(encargos.map((e) => e.estado), JSON.stringify(encargos)).toEqual(Array(3).fill("hecho"));
    expect(encargos[0].resultado.reprogramada).toMatchObject({ antes: null });
    await subir(mateo);
    expect(horasEnCentral()).toHaveLength(4); // la de lucía y las 3 de mateo
    expect(Math.min(...huecosMin(horasEnCentral()))).toBeGreaterThanOrEqual(30);
  });
});
