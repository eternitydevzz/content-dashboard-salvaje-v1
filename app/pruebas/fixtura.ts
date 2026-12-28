// Datos de prueba: cuenta, clip y versión (con su vídeo de mentira) de una marca.
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { nuevoId } from "@/lib/ulid";

export interface Ids {
  marca_id: string;
  persona_id: string;
}

export function crearCuenta(db: Database.Database, ids: Ids, usuario = "prueba_maestria", id = nuevoId()): string {
  const ahora = new Date().toISOString();
  db.prepare("INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, zernio_cuenta_id, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', ?, '66b2e19d8c3f5a7e9d0b1c2d', ?, ?)").run(
    id,
    ids.marca_id,
    ids.persona_id,
    usuario,
    ahora,
    ahora,
  );
  return id;
}

export function crearVersion(db: Database.Database, datos: string, ids: Ids): { version: string; clip: string } {
  const ahora = new Date().toISOString();
  const bruto = nuevoId();
  const clip = nuevoId();
  const v = nuevoId();
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(bruto, ids.marca_id, ids.persona_id, ahora, ahora);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 30, ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, ahora, ahora);
  const ruta = `versiones/${v}.mp4`;
  fs.mkdirSync(path.join(datos, "versiones"), { recursive: true });
  fs.writeFileSync(path.join(datos, ruta), "video de prueba");
  db.prepare(
    "INSERT INTO version (id, marca_id, persona_id, clip_id, formato, descripcion, huella_dhash, ruta, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'vertical_completo', 'Gancho #uno', ?, ?, 1, ?, ?)",
  ).run(v, ids.marca_id, ids.persona_id, clip, `h-${v}`, ruta, ahora, ahora);
  return { version: v, clip };
}
