// F2 · equipo y clientes (lib/central/equipo.ts) con el doble del central. La barrera de verdad (RLS y funciones) se
// prueba en central/pruebas/equipo.test.ts y en pruebas/central/equipo-integracion.test.ts contra el local.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { prepararApp } from "../ayuda";
import { DobleCentral, MATEO, ANA, CRISTIAN, ID_JOHN, ID_CRIS, activarModoCentral, desactivarModoCentral, jwtDePrueba } from "../doble-central";
import { listarEquipo, invitarPersona, resumenClientes, errorDeRpc, ampliarEquipo } from "@/lib/central/equipo";
import { opcionesSelectorCliente } from "@/componentes/EqClientes";
import { ErrorApiLocal } from "@/lib/api";
import type { ClienteMio } from "@/lib/central/clientes";

const PACHECO = { id: "6b1d2a3c-0000-4000-8000-00000000000d", email: "pacheco@prueba.local", contrasena: "prueba-1234" };

let doble: DobleCentral;
let rpcs: { nombre: string; args: unknown }[];
/** Lo que devuelve cada rpc del doble (si no está, data null). */
let respuestas: Record<string, (args: Record<string, unknown>) => { data: unknown; error: unknown }>;
const token = (id: string) => jwtDePrueba(id, Math.floor(Date.now() / 1000) + 3600);

beforeEach(() => {
  prepararApp();
  activarModoCentral();
  doble = new DobleCentral().instalar();
  for (const u of [MATEO, ANA, CRISTIAN, PACHECO]) doble.usuario(u);
  doble.cliente(ID_JOHN, "John · Digital Guidance");
  doble.cliente(ID_CRIS, "Cristian Ortiz");
  doble.membresia(MATEO.id, ID_JOHN, "clipper");
  doble.membresia(PACHECO.id, ID_JOHN, "director");
  doble.membresia(ANA.id, ID_CRIS, "clipper");
  doble.tabla("persona").get(PACHECO.id)!.nombre = "Pacheco";
  // Las funciones del central que la app llama: aquí solo se apuntan (sus reglas se prueban contra el local).
  rpcs = [];
  respuestas = {};
  const original = doble.clienteCon.bind(doble);
  doble.clienteCon = (t: string | null): SupabaseClient => {
    const c = original(t);
    (c as unknown as { rpc: (n: string, a: unknown) => Promise<unknown> }).rpc = async (nombre: string, args: unknown) => {
      rpcs.push({ nombre, args });
      if (respuestas[nombre]) return respuestas[nombre](args as Record<string, unknown>);
      return { data: nombre === "crear_cliente" ? "01JNUEVO000000000000000000" : null, error: null };
    };
    return c;
  };
});

afterEach(() => {
  doble.quitar();
  desactivarModoCentral();
});

describe("listarEquipo", () => {
  it("da las personas del cliente con su rol, en_prueba y responsable", async () => {
    const lista = await listarEquipo(token(PACHECO.id), ID_JOHN);
    expect(lista).toEqual([
      { persona_id: MATEO.id, nombre: "mateo", email: MATEO.email, rol: "clipper", en_prueba: true, responsable_id: null, cliente_id: ID_JOHN },
      { persona_id: PACHECO.id, nombre: "Pacheco", email: PACHECO.email, rol: "director", en_prueba: true, responsable_id: null, cliente_id: ID_JOHN },
    ]);
  });

  it("no cuenta las membresías borradas", async () => {
    doble.tabla("membresia").get(`m-${MATEO.id}-${ID_JOHN}`)!.eliminado_en = "2026-12-15T00:00:00Z";
    expect((await listarEquipo(token(PACHECO.id), ID_JOHN)).map((p) => p.persona_id)).toEqual([PACHECO.id]);
  });

  it("sin cliente (Todos los clientes) da todas las membresías que deja ver el central y los superadmin", async () => {
    const lista = await listarEquipo(token(CRISTIAN.id), null);
    expect(lista.map((p) => `${p.nombre}:${p.rol}`)).toEqual(["ana:clipper", "cristian:superadmin", "mateo:clipper", "Pacheco:director"]);
  });
});

describe("invitarPersona (la app respeta quienPuedeInvitar antes de llamar al central)", () => {
  it("pacheco (director) invita a un clipper: llama a invitar del central", async () => {
    await invitarPersona(token(PACHECO.id), { email: " Nuevo@Prueba.local ", rol: "clipper", cliente_id: ID_JOHN });
    expect(rpcs).toEqual([{ nombre: "invitar", args: { email: "nuevo@prueba.local", cliente: ID_JOHN, rol: "clipper" } }]);
  });

  it("pacheco no puede invitar a un admin: 403 sin_permiso y no llega al central", async () => {
    const e = await invitarPersona(token(PACHECO.id), { email: "x@prueba.local", rol: "admin", cliente_id: ID_JOHN }).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorApiLocal);
    expect((e as ErrorApiLocal).codigo).toBe("sin_permiso");
    expect((e as ErrorApiLocal).estado).toBe(403);
    expect(rpcs).toEqual([]);
  });

  it("mateo (clipper) no invita a nadie; tampoco en un cliente ajeno", async () => {
    for (const [quien, cliente] of [[MATEO.id, ID_JOHN], [PACHECO.id, ID_CRIS]] as const) {
      const e = await invitarPersona(token(quien), { email: "x@prueba.local", rol: "clipper", cliente_id: cliente }).catch((x) => x);
      expect((e as ErrorApiLocal).codigo).toBe("sin_permiso");
    }
    expect(rpcs).toEqual([]);
  });

  it("email mal escrito o rol desconocido: 400 datos_invalidos", async () => {
    const a = await invitarPersona(token(PACHECO.id), { email: "no-es-email", rol: "clipper", cliente_id: ID_JOHN }).catch((x) => x);
    expect((a as ErrorApiLocal).codigo).toBe("datos_invalidos");
    const b = await invitarPersona(token(CRISTIAN.id), { email: "x@prueba.local", rol: "superadmin", cliente_id: ID_JOHN }).catch((x) => x);
    expect((b as ErrorApiLocal).codigo).toBe("datos_invalidos");
  });
});

describe("errorDeRpc", () => {
  it("42501 → 403 sin_permiso; 22023 → 400; P0002 → 404; sin código (red) → 503 sin_conexion", () => {
    expect(errorDeRpc({ code: "42501", message: "x" })).toMatchObject({ codigo: "sin_permiso", estado: 403 });
    expect(errorDeRpc({ code: "22023", message: "x" })).toMatchObject({ codigo: "datos_invalidos", estado: 400 });
    expect(errorDeRpc({ code: "P0002", message: "x" })).toMatchObject({ codigo: "no_existe", estado: 404 });
    expect(errorDeRpc({ code: "", message: "fetch failed" })).toMatchObject({ codigo: "sin_conexion", estado: 503 });
  });
});

describe("opcionesSelectorCliente (V2-FR-013, pintar() de la maqueta)", () => {
  const dos: ClienteMio[] = [
    { id: ID_CRIS, nombre: "Cristian Ortiz", rol: "admin" },
    { id: ID_JOHN, nombre: "John · Digital Guidance", rol: "admin" },
  ];
  it("«Todos los clientes» solo para superadmin y admin", () => {
    expect(opcionesSelectorCliente("superadmin", dos)?.[0]).toEqual({ id: "todos", nombre: null });
    expect(opcionesSelectorCliente("admin", dos)?.[0]).toEqual({ id: "todos", nombre: null });
    expect(opcionesSelectorCliente("director", dos)?.map((o) => o.id)).toEqual([ID_CRIS, ID_JOHN]);
    expect(opcionesSelectorCliente("clipper", dos)?.map((o) => o.id)).toEqual([ID_CRIS, ID_JOHN]);
  });
  it("admin de clippers y usuario no tienen selector", () => {
    expect(opcionesSelectorCliente("admin_clippers", dos)).toBeNull();
    expect(opcionesSelectorCliente("usuario", dos)).toBeNull();
    expect(opcionesSelectorCliente(null, dos)).toBeNull();
  });
});

describe("resumenClientes", () => {
  it("cada cliente con su director, cuentas y clippers", async () => {
    doble.poner("cuenta_social", { id: "c1", cliente_id: ID_JOHN, red: "instagram", usuario: "a" });
    doble.poner("cuenta_social", { id: "c2", cliente_id: ID_JOHN, red: "tiktok", usuario: "b" });
    const r = await resumenClientes(token(CRISTIAN.id));
    expect(r).toEqual([
      { id: ID_CRIS, nombre: "Cristian Ortiz", directores: [], cuentas: 0, clippers: 1, vistas_mes: 0 },
      { id: ID_JOHN, nombre: "John · Digital Guidance", directores: ["Pacheco"], cuentas: 2, clippers: 1, vistas_mes: 0 },
    ]);
  });

  // C4: «vistas/mes» de la maqueta = vistas ganadas este mes (kpis del central, del día 1 a ahora, con la RLS del rol).
  it("las vistas del mes de cada cliente salen de kpis (del día 1 del mes a ahora)", async () => {
    respuestas.kpis = (a) => ({ data: [{ vistas: a.cliente === ID_JOHN ? 98500 : "1200" }], error: null });
    const ahora = new Date(2026, 11, 15, 12, 0, 0);
    const r = await resumenClientes(token(CRISTIAN.id), ahora);
    expect(r.map((x) => [x.nombre, x.vistas_mes])).toEqual([["Cristian Ortiz", 1200], ["John · Digital Guidance", 98500]]);
    const kpis = rpcs.filter((x) => x.nombre === "kpis").map((x) => x.args);
    expect(kpis).toContainEqual({ cliente: ID_JOHN, desde: new Date(2026, 11, 1).toISOString(), hasta: ahora.toISOString() });
  });

  it("T8-4: una sola metricas_por(null, …, 'cliente') para todos; un cliente sin fila, 0; sin kpis por cliente", async () => {
    respuestas.metricas_por = () => ({ data: [{ clave: ID_JOHN, vistas: "98500" }], error: null });
    const ahora = new Date(2026, 11, 15, 12, 0, 0);
    const r = await resumenClientes(token(CRISTIAN.id), ahora);
    expect(r.map((x) => [x.nombre, x.vistas_mes])).toEqual([["Cristian Ortiz", 0], ["John · Digital Guidance", 98500]]);
    expect(rpcs.filter((x) => x.nombre === "metricas_por").map((x) => x.args)).toEqual([
      { cliente: null, desde: new Date(2026, 11, 1).toISOString(), hasta: ahora.toISOString(), por: "cliente" },
    ]);
    expect(rpcs.filter((x) => x.nombre === "kpis")).toEqual([]);
  });

  it("si kpis falla, el error del central sube (no se inventa un 0)", async () => {
    respuestas.kpis = () => ({ data: null, error: { code: "", message: "fetch failed" } });
    await expect(resumenClientes(token(CRISTIAN.id))).rejects.toMatchObject({ codigo: "sin_conexion" });
  });
});

describe("ampliarEquipo (C4: columnas Clientes y Último acceso)", () => {
  it("añade los clientes de cada persona que deja ver el central y su último acceso", async () => {
    doble.membresia(PACHECO.id, ID_CRIS, "director");
    respuestas.ultimo_acceso = (a) => ({
      data: (a.personas as string[]).filter((id) => id !== ANA.id).map((id) => ({ persona_id: id, ultimo_acceso: id === MATEO.id ? null : "2026-12-15T10:00:00+00:00" })),
      error: null,
    });
    const lista = await ampliarEquipo(token(CRISTIAN.id), await listarEquipo(token(CRISTIAN.id), ID_JOHN));
    expect(lista.map((p) => [p.nombre, p.clientes, p.ultimo_acceso])).toEqual([
      ["mateo", ["John · Digital Guidance"], null],
      ["Pacheco", ["Cristian Ortiz", "John · Digital Guidance"], "2026-12-15T10:00:00+00:00"],
    ]);
    expect(rpcs.find((x) => x.nombre === "ultimo_acceso")!.args).toEqual({ personas: [MATEO.id, PACHECO.id] });
  });

  it("sin la función en el central (aún sin migrar) el último acceso queda sin dato, sin romper la pantalla", async () => {
    respuestas.ultimo_acceso = () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function public.ultimo_acceso" } });
    const lista = await ampliarEquipo(token(CRISTIAN.id), await listarEquipo(token(CRISTIAN.id), ID_JOHN));
    expect(lista.every((p) => p.ultimo_acceso === undefined && Array.isArray(p.clientes))).toBe(true);
  });

  it("otro error del central sube", async () => {
    respuestas.ultimo_acceso = () => ({ data: null, error: { code: "", message: "fetch failed" } });
    await expect(ampliarEquipo(token(CRISTIAN.id), await listarEquipo(token(CRISTIAN.id), ID_JOHN))).rejects.toMatchObject({ codigo: "sin_conexion" });
  });

  it("sin personas no llama al central", async () => {
    expect(await ampliarEquipo(token(CRISTIAN.id), [])).toEqual([]);
    expect(rpcs).toEqual([]);
  });
});
