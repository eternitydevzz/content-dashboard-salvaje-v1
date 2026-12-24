// F5-3 · copias de seguridad. GET = lista; POST = crea una; PUT { nombre } = restaurarla al volver a abrir la app.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { crearCopia, listarCopias, pedirRestauracion } from "@/lib/copias";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("sistema.copias", async () => ok(listarCopias()), { soloPersona: true });

export const POST = conSesion("sistema.copiar", async (_req, ctx) => {
  await crearCopia(ctx.db);
  return ok(listarCopias());
}, { soloPersona: true });

export const PUT = conSesion("sistema.restaurar", async (req) => {
  const { nombre } = await leerJson(req);
  if (typeof nombre !== "string") throw new ErrorApiLocal("datos_invalidos", "Di qué copia quieres restaurar.", 400, { campo: "nombre" });
  pedirRestauracion(nombre);
  return ok(listarCopias());
}, { soloPersona: true });
