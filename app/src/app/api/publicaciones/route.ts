// POST /api/publicaciones: paso 2 de 2. Solo con confirmar:true y el token de la vista previa; publica exactamente lo previsualizado.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { listarPublicaciones, ultimosTipos, LIMITE_PUBLICACIONES, LIMITE_PUBLICACIONES_MAX } from "@/lib/publicaciones";
import { consumirToken } from "@/lib/confirmacion";
import { prepararPublicacion, publicar, type PedidoPublicar } from "@/lib/publicaciones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("publicacion.publicar", async (req, ctx) => {
  const cuerpo = await leerJson(req);
  if (cuerpo.confirmar !== true || typeof cuerpo.token_confirmacion !== "string" || !cuerpo.token_confirmacion) {
    throw new ErrorApiLocal("sin_confirmacion", "Para publicar hace falta confirmar con el token de la vista previa. Pide antes la vista previa.");
  }
  const pedido = consumirToken<PedidoPublicar>("publicar", ctx.marca_id, cuerpo.token_confirmacion);
  // Las reglas y el archivo se comprueban otra vez: ha podido pasar tiempo (o otra subida) desde la vista previa.
  const preparada = prepararPublicacion(ctx.db, ctx.marca_id, pedido as unknown as Record<string, unknown>);
  // Regla 37: los avisos (p. ej. un 409 de duplicado sin id) van al lado de la publicación, en español y en inglés.
  const { avisos, avisos_en, ...publicacion } = await publicar(ctx.db, ctx, preparada);
  return ok({ publicacion, avisos, avisos_en }, 201);
});

// T8-5: ?limite= (1–1000, por defecto 500) y ?antes=<id> para seguir; `siguiente` es el cursor de la página siguiente o null.
export const GET = conSesion("publicacion.listar", async (req, ctx) => {
  const q = new URL(req.url).searchParams;
  const texto = q.get("limite");
  const limite = texto === null ? LIMITE_PUBLICACIONES : Number(texto);
  if (!Number.isInteger(limite) || limite < 1 || limite > LIMITE_PUBLICACIONES_MAX) {
    throw new ErrorApiLocal("datos_invalidos", `El límite va de 1 a ${LIMITE_PUBLICACIONES_MAX}.`, 400, { mensaje_en: `The limit goes from 1 to ${LIMITE_PUBLICACIONES_MAX}.`, campo: "limite" });
  }
  // D.2: ?desde= y ?hasta= (ISO), para el Calendario.
  const fecha = (campo: "desde" | "hasta") => {
    const v = q.get(campo);
    if (v === null) return undefined;
    if (!/^\d{4}-\d{2}-\d{2}T/.test(v) || Number.isNaN(Date.parse(v))) {
      throw new ErrorApiLocal("datos_invalidos", `La fecha de «${campo}» no es válida (usa el formato 2026-12-31T18:00:00Z).`, 400, { mensaje_en: `The date in "${campo}" is not valid (use the format 2026-12-31T18:00:00Z).`, campo });
    }
    return new Date(v).toISOString();
  };
  const [desde, hasta] = [fecha("desde"), fecha("hasta")];
  const publicaciones = listarPublicaciones(ctx.db, ctx.marca_id, { limite, antes: q.get("antes") ?? undefined, desde, hasta });
  // Mejoras 19-dic: con el último tipo de cada cuenta, Publicar propone Trial o normal sin otra petición.
  return ok({ publicaciones, siguiente: publicaciones.length === limite ? publicaciones[publicaciones.length - 1].id : null, ultimos_tipos: ultimosTipos(ctx.db, ctx.marca_id) });
});
