// F7-2: una clave guardada que ya no se puede abrir (la clave maestra cambió: copia restaurada en otro equipo, Llavero
// cambiado) no sale como «configurada». Antes la pantalla decía «Clave guardada» y, al usarla, la app decía que faltaba.
import { describe, it, expect, beforeEach } from "vitest";
import { randomBytes } from "node:crypto";
import type Database from "better-sqlite3";
import { prepararApp, peticion } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import { fijarProveedorClave } from "@/lib/cifrado";
import { guardarClave, leerSecreto, listarConexiones, obtenerConexion, probarConexion } from "@/lib/conexiones";
import { filasConexiones } from "@/lib/conexiones-estado";

const SECRETO = "zr_prueba_ABCDEFGH12345678wxyz";
let db: Database.Database;
let ids: { marca_id: string; persona_id: string };

beforeEach(async () => {
  ({ db } = prepararApp());
  await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
});

const cambiarClaveMaestra = () => {
  const otra = randomBytes(32);
  fijarProveedorClave(() => otra);
};

describe("F7-2 · clave que no se puede abrir", () => {
  it("con la clave maestra de siempre: configurada, con sus 4 últimos", () => {
    guardarClave(db, ids, "zernio", SECRETO);
    expect(obtenerConexion(db, ids.marca_id, "zernio")).toMatchObject({ estado: "configurada", configurada: true, ultimos4: "wxyz" });
  });

  it("si cambia la clave maestra: «ilegible», nunca configurada, sin 4 últimos y sin secreto", () => {
    guardarClave(db, ids, "zernio", SECRETO);
    cambiarClaveMaestra();
    expect(obtenerConexion(db, ids.marca_id, "zernio")).toMatchObject({ estado: "ilegible", configurada: false, ultimos4: null });
    expect(leerSecreto(db, ids.marca_id, "zernio")).toBeUndefined();
    expect(listarConexiones(db, ids.marca_id).filter((c) => c.estado === "ilegible").map((c) => c.servicio)).toEqual(["zernio"]);
  });

  it("también si la conexión ya estaba probada o en error: manda que no se puede leer", () => {
    guardarClave(db, ids, "zernio", SECRETO);
    db.prepare("UPDATE conexion SET estado = 'probada' WHERE servicio = 'zernio'").run();
    cambiarClaveMaestra();
    expect(obtenerConexion(db, ids.marca_id, "zernio").estado).toBe("ilegible");
  });

  it("al ponerla otra vez vuelve a estar configurada", () => {
    guardarClave(db, ids, "zernio", SECRETO);
    cambiarClaveMaestra();
    guardarClave(db, ids, "zernio", "zr_prueba_nueva_clave_0000abcd");
    expect(obtenerConexion(db, ids.marca_id, "zernio")).toMatchObject({ estado: "configurada", configurada: true, ultimos4: "abcd" });
  });

  it("«Probar» una clave ilegible dice que hay que ponerla otra vez, no que falta", async () => {
    guardarClave(db, ids, "zernio", SECRETO);
    cambiarClaveMaestra();
    process.env.MCLIPS_SIMULAR = "0";
    try {
      const e = await probarConexion(db, ids, "zernio").catch((x) => x);
      expect(e.codigo).toBe("clave_ilegible");
      expect(e.message).toMatch(/no se puede leer en este equipo/i);
    } finally {
      process.env.MCLIPS_SIMULAR = "1";
    }
  });

  it("en «Conexiones de tu equipo» la fila de Zernio sale en rojo con su motivo, no en verde", () => {
    guardarClave(db, ids, "zernio", SECRETO);
    cambiarClaveMaestra();
    const fila = filasConexiones({ conexiones: listarConexiones(db, ids.marca_id), requisitos: [], drive: "no_aplica" }).find((f) => f.id === "zernio");
    expect(fila).toMatchObject({ semaforo: "mal", motivo: "clave_ilegible" });
  });
});
