// A5: GET /api/metricas/zernio → mejores horas y seguidores por día con el periodo anterior, leídos de Zernio.
// Con 402 o 403 (analíticas sin contratar) esa parte sale null sin error ni Logs. Fetch falso: nunca sale a internet.
import { describe, it, expect, beforeEach } from "vitest";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as zernioRuta from "@/app/api/metricas/zernio/route";
import { leerAnaliticaZernio } from "@/lib/metricas";
import { guardarClave } from "@/lib/conexiones";
import { fetchFalso } from "@/integraciones/comun/fetch-falso";
import type Database from "better-sqlite3";

const g = (status: number, cuerpo: unknown) => ({ _origen: "prueba", status, cuerpo });
const lista = (data: unknown[]) => ({ data, pagination: { nextCursor: null, hasMore: false } });
const cuenta = (date: string, followers: number, followersGrowth: number) => lista([{ date, metrics: { followers, followersGrowth } }]);
// Los mismos datos que en v1: el miércoles es 3 (en la app, 2) y la interacción llega sumada (510,3 × 15).
const HORAS = lista([{ dayOfWeek: 3, hour: 18, postCount: 15, metrics: { engagement: 7654.5 } }]);
/** El panel de v2: los días, el total de la ventana y el de la anterior. */
const PANEL = (q: URLSearchParams) => (q.get("granularity") === "day" ? cuenta("2026-12-20", 1250, 3) : q.get("toDate") === "2026-12-21" ? cuenta("2026-11-22", 1250, 18) : cuenta("2026-10-23", 1232, 12));
type Falsa = { status: number; cuerpo: unknown | ((q: URLSearchParams) => unknown) };
const zernio = (horas: Falsa, panel: Falsa) =>
  fetchFalso((_m, url) => {
    const r = url.pathname === "/v2/metrics/posts" ? horas : url.pathname === "/v2/metrics/accounts" ? panel : { status: 404, cuerpo: {} };
    return g(r.status, typeof r.cuerpo === "function" ? r.cuerpo(url.searchParams) : r.cuerpo);
  });

let db: Database.Database;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
const errores = () => (db.prepare("SELECT COUNT(*) AS n FROM error_app").get() as { n: number }).n;

beforeEach(async () => {
  ({ db } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
});

describe("leerAnaliticaZernio", () => {
  const hoy = new Date("2026-12-21T10:00:00Z");

  it("con acceso: las horas y los seguidores de los últimos 30 días frente a los 30 anteriores", async () => {
    guardarClave(db, ids, "zernio", "zk_clave_de_prueba_a5_1234");
    const f = zernio(g(200, HORAS), g(200, PANEL));
    const a = await leerAnaliticaZernio(db, ids, { fetch: f.fetch, simular: false, ahora: hoy });
    expect(a).toEqual({
      horas: [{ dia: 2, hora: 18, interaccion: 510.3, publicaciones: 15 }],
      seguidores: { dias: expect.any(Array), seguidores: { actual: 1250, ganados: 18 }, antes: { actual: 1232, ganados: 12 } },
    });
    // Los 30 días de la ventana, en orden; los que Zernio no da, a 0.
    expect(a.seguidores!.dias).toHaveLength(30);
    expect(a.seguidores!.dias.slice(-2)).toEqual([{ dia: "2026-12-20", ganados: 3 }, { dia: "2026-12-21", ganados: 0 }]);
    expect(a.seguidores!.dias[0]).toEqual({ dia: "2026-11-22", ganados: 0 });
    const ventanas = f.llamadas.filter((l) => l.url.pathname === "/v2/metrics/accounts").map(({ url: { searchParams: q } }) => [q.get("granularity"), q.get("fromDate"), q.get("toDate")].join(" "));
    expect(ventanas.sort()).toEqual(["day 2026-11-22 2026-12-21", "total 2026-10-23 2026-11-21", "total 2026-11-22 2026-12-21"]);
  });

  it.each([402, 403])("con %i (add-on sin contratar) esa parte es null, sin error y sin Logs", async (status) => {
    guardarClave(db, ids, "zernio", "zk_clave_de_prueba_a5_1234");
    const f = zernio(g(status, { error: { code: status === 402 ? "analytics_addon_required" : "feature_not_available", message: "Analytics access required" } }), g(200, PANEL));
    const a = await leerAnaliticaZernio(db, ids, { fetch: f.fetch, simular: false, ahora: hoy });
    expect(a.horas).toBeNull();
    expect(a.seguidores?.seguidores).toEqual({ actual: 1250, ganados: 18 });
    expect(errores()).toBe(0);
  });

  it("otro fallo (500) también la oculta, pero queda en Logs", async () => {
    guardarClave(db, ids, "zernio", "zk_clave_de_prueba_a5_1234");
    const a = await leerAnaliticaZernio(db, ids, { fetch: zernio(g(200, HORAS), g(500, {})).fetch, simular: false, ahora: hoy });
    expect(a.seguidores).toBeNull();
    expect(errores()).toBe(1);
  });

  it("sin clave de Zernio no llama a nada", async () => {
    const f = zernio(g(200, HORAS), g(200, PANEL));
    expect(await leerAnaliticaZernio(db, ids, { fetch: f.fetch, simular: false })).toEqual({ horas: null, seguidores: null });
    expect(f.llamadas).toHaveLength(0);
  });
});

describe("GET /api/metricas/zernio", () => {
  it("en simulación responde con las grabadas", async () => {
    const r = await zernioRuta.GET(peticion("GET", "/api/metricas/zernio", { cookie }));
    expect(r.status).toBe(200);
    const { analitica } = await r.json();
    expect(analitica.horas).toHaveLength(3);
    expect(analitica.seguidores.seguidores).toEqual({ actual: 1250, ganados: 18 });
  });
});
