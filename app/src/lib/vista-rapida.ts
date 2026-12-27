// Fase 5.4 · Vista rápida: una edición montada sin renderizar (POST /api/clips/:id/editar { vista_rapida: true }) se ve en
// <hyperframes-player> y espera el sí de la persona. «Renderizar» sigue desde lo ya montado: el spec de la edición ya
// lleva los gráficos, el B-roll y la frase del rótulo que eligió Claude, así que no se le vuelve a llamar. «Descartar»
// borra solo lo montado.
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "./api";
import { ahoraIso } from "./fechas";
import { carpetaTrabajo, raizProyecto } from "./motores";
import { obtenerEdicion, type Edicion } from "./ediciones";
import { colaDeLaApp } from "./trabajos";
import { SEGMENTO, VENDOR } from "./vista-previa-estilo";

const noExiste = () => new ErrorApiLocal("no_encontrado", "No existe esa edición.", 404, { mensaje_en: "That edit does not exist." });
const estaMontada = (e: Edicion) => !!e.compuesta_en && !e.clip_id && !!e.trabajo_id;
/** Donde el motor dejó el reel montado (motores/reelkit/ejecutar.py, opciones.solo_componer). */
const carpetaMontada = (trabajo_id: string) => path.join(carpetaTrabajo(trabajo_id), "salida", "proyecto");

/**
 * Renderiza la edición montada: un trabajo `reelkit` normal con la misma entrada, sin `solo_componer`. Dos clics dan un
 * solo trabajo: el segundo devuelve el que ya va. 404 no_encontrado; 409 no_montada si no está esperando.
 */
export function renderizarMontada(db: Database.Database, ids: { marca_id: string; persona_id: string }, edicion_id: string): { trabajo_id: string } {
  const e = obtenerEdicion(db, ids.marca_id, edicion_id);
  if (!e) throw noExiste();
  if (!estaMontada(e)) {
    const enMarcha = e.trabajo_id && db.prepare("SELECT 1 FROM trabajo WHERE id = ? AND estado IN ('en_cola','en_curso') AND eliminado_en IS NULL").get(e.trabajo_id);
    if (enMarcha) return { trabajo_id: e.trabajo_id! }; // doble clic: ya se está renderizando
    throw new ErrorApiLocal("no_montada", "Esta edición no está esperando para renderizar.", 409, { mensaje_en: "This edit is not waiting to be rendered." });
  }
  const anterior = e.trabajo_id!;
  const fila = db.prepare("SELECT entrada_json FROM trabajo WHERE id = ? AND marca_id = ?").get(anterior, ids.marca_id) as { entrada_json: string } | undefined;
  if (!fila) throw noExiste();
  const entrada = JSON.parse(fila.entrada_json) as { opciones?: Record<string, unknown> };
  const { solo_componer: _fuera, ...opciones } = entrada.opciones ?? {};
  const t = colaDeLaApp(db).encolar({ ...ids, tipo: "reelkit", entrada: { ...entrada, opciones } }); // sin disco: 507 y la edición sigue montada
  db.prepare("UPDATE edicion SET trabajo_id = ?, estado = 'en_cola', compuesta_en = NULL, actualizado_en = ? WHERE id = ?").run(t.id, ahoraIso(), e.id);
  fs.rmSync(carpetaTrabajo(anterior), { recursive: true, force: true }); // lo montado ya no hace falta: el render monta el suyo
  return { trabajo_id: t.id };
}

/** Descarta la edición montada: desaparece de la lista y se borra solo lo montado (el clip y el estilo no se tocan). */
export function descartarMontada(db: Database.Database, marca_id: string, edicion_id: string): void {
  const e = obtenerEdicion(db, marca_id, edicion_id);
  if (!e) throw noExiste();
  if (!estaMontada(e)) throw new ErrorApiLocal("no_montada", "Solo se puede descartar una vista rápida que aún no se ha renderizado.", 409, { mensaje_en: "Only a quick preview that has not been rendered yet can be discarded." });
  const ahora = ahoraIso();
  db.prepare("UPDATE edicion SET eliminado_en = ?, actualizado_en = ? WHERE id = ?").run(ahora, ahora, e.id);
  fs.rmSync(carpetaTrabajo(e.trabajo_id!), { recursive: true, force: true });
}

/** El archivo que pide el reproductor: el player y el runtime del repo, o uno de lo montado (sin salir de su carpeta). */
export function archivoDeVistaRapida(db: Database.Database, marca_id: string, edicion_id: string, ruta: string[]): string | null {
  const e = obtenerEdicion(db, marca_id, edicion_id);
  if (!e || !estaMontada(e)) return null;
  if (ruta.length === 1 && VENDOR.has(ruta[0])) return path.join(raizProyecto(), "motores", "comun", "vendor", "hyperframes-player", ruta[0]);
  if (!ruta.length || !ruta.every((s) => SEGMENTO.test(s))) return null;
  try {
    const base = fs.realpathSync(carpetaMontada(e.trabajo_id!));
    const pedido = path.join(base, ...ruta);
    const real = fs.realpathSync(pedido);
    if (real !== pedido || !real.startsWith(base + path.sep) || !fs.lstatSync(real).isFile()) return null;
    return real;
  } catch {
    return null;
  }
}
