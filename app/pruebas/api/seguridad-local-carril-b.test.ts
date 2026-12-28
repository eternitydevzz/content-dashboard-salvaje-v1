// Auditoría 17-dic, seguridad local menor (carril B): S1-2 (PUT conexiones solo la persona), S1-3 (las claves
// mclips_ valen) y S1-4 (ubicaciones por marca).
import { describe, it, expect, beforeEach } from "vitest";
import type Database from "better-sqlite3";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import { crearClaveCli } from "@/lib/claves-cli";
import { reiniciarLimites } from "@/lib/limite";
import { crearUbicacion, existeUbicacion, listarUbicaciones, ubicacionParaCuenta } from "@/lib/ubicaciones";
import { guardarMarca } from "@/lib/marca";
import * as sesion from "@/app/api/sesion/route";
import * as conexion from "@/app/api/conexiones/[servicio]/route";
import * as marcaRuta from "@/app/api/marca/route";

let db: Database.Database;

const ponerClave = (r: Request) => conexion.PUT(r, params({ servicio: "pexels" }));
const cuerpoClave = { secreto: "clave-de-pexels-larga" };
const conClave = (clave: string, metodo: string, ruta: string, cuerpo?: unknown) =>
  new Request(`http://127.0.0.1:4317${ruta}`, {
    method: metodo,
    headers: { authorization: `Bearer ${clave}`, "x-mclips-quien": "claude_cli", "content-type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });

describe("modo local", () => {
  let cookie: string;
  let ids: { marca_id: string; persona_id: string };
  beforeEach(async () => {
    ({ db } = prepararApp());
    reiniciarLimites();
    cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
    ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  });

  it("S1-2: una clave de CLI/MCP no cambia las claves de conexión (403 solo_persona); la persona sí", async () => {
    const { clave } = crearClaveCli(db, ids, "Claude Code");
    const r = await ponerClave(conClave(clave, "PUT", "/api/conexiones/pexels", cuerpoClave));
    expect(r.status).toBe(403);
    expect((await r.json()).error.codigo).toBe("solo_persona");
    expect((await ponerClave(peticion("PUT", "/api/conexiones/pexels", { cookie, cuerpo: cuerpoClave }))).status).toBe(200);
  });

  it("S1-3: en modo local las claves mclips_ siguen valiendo", async () => {
    const { clave } = crearClaveCli(db, ids, "Claude Code");
    expect((await marcaRuta.GET(conClave(clave, "GET", "/api/marca"))).status).toBe(200);
  });

  it("S1-4: las ubicaciones de otro cliente no se ven ni se pueden usar", () => {
    const T = "2026-12-17T00:00:00Z";
    db.prepare("INSERT INTO marca (id, nombre, creado_en, actualizado_en) VALUES ('ZZOTRA', 'Otro cliente', ?, ?)").run(T, T);
    const mia = crearUbicacion(db, ids, { ciudad: "Madrid", pais: "España", latitud: 40.4, longitud: -3.7 });
    const ajena = crearUbicacion(db, { ...ids, marca_id: "ZZOTRA" }, { ciudad: "Lima", pais: "Perú", latitud: -12, longitud: -77 });
    expect(listarUbicaciones(db, ids.marca_id).map((u) => u.id)).toEqual([mia.id]);
    expect(existeUbicacion(db, mia.id, ids.marca_id)).toBe(true);
    expect(existeUbicacion(db, ajena.id, ids.marca_id)).toBe(false);
    expect(() => guardarMarca(db, ids.marca_id, { ubicacion_defecto_id: ajena.id })).toThrow(/no existe/);
    // Aunque quedara apuntada (datos de antes), al publicar no se usa la de otro cliente.
    db.prepare("UPDATE marca SET ubicacion_defecto_id = ? WHERE id = ?").run(ajena.id, ids.marca_id);
    db.prepare("INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, creado_en, actualizado_en) VALUES ('C1', ?, ?, 'instagram', 'yo', ?, ?)").run(ids.marca_id, ids.persona_id, T, T);
    expect(ubicacionParaCuenta(db, ids.marca_id, "C1")).toBeNull();
  });
});
