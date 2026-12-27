// F5-3 · copias de seguridad. GET = lista; POST = crea una; PUT { nombre } = restaurarla al volver a abrir la app.
// Fase 5.5 (otro disco): POST { externa: true } la guarda en la carpeta elegida; PUT { destino } elige esa carpeta (null
// la quita); PUT { nombre, externa: true } restaura una del otro disco.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { crearCopia, fijarDestino, listarCopias, pedirRestauracion } from "@/lib/copias";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("sistema.copias", async () => ok(listarCopias()), { soloPersona: true });

export const POST = conSesion("sistema.copiar", async (req, ctx) => {
  const cuerpo = await req.json().catch(() => ({}));
  await crearCopia(ctx.db, cuerpo?.externa === true);
  return ok(listarCopias());
}, { soloPersona: true });

export const PUT = conSesion("sistema.restaurar", async (req) => {
  const { nombre, externa, destino } = await leerJson(req);
  if (destino !== undefined) {
    if (destino !== null && typeof destino !== "string") throw new ErrorApiLocal("datos_invalidos", "Escribe la ruta de la carpeta.", 400, { mensaje_en: "Type the folder path.", campo: "destino" });
    fijarDestino(typeof destino === "string" ? destino.trim() : null);
    return ok(listarCopias());
  }
  if (typeof nombre !== "string") throw new ErrorApiLocal("datos_invalidos", "Di qué copia quieres restaurar.", 400, { campo: "nombre" });
  pedirRestauracion(nombre, externa === true);
  return ok(listarCopias());
}, { soloPersona: true });
