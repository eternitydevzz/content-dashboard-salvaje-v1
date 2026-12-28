// GET /api/clips/:id/ediciones (Versiones v2, diseño 2026-12-13 §7 y §9): las ediciones del clip original (con padre_id para
// armar el árbol y su estado real) y el chat del clip, en orden. :id puede ser el clip original o uno editado. Solo lectura.
import { ok, fallo, conSesion } from "@/lib/api";
import { leerClip } from "@/lib/brutos";
import { clipOrigenDe, historialDeClip } from "@/lib/ediciones";
import { mensajesDeHoy } from "@/lib/chat-edicion";
import { inicioDelDiaLocal } from "@/lib/edicion-chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Tipo de actividad de una ruta vecina: un GET no se anota en Logs (regla 3) y el texto de un tipo nuevo va en i18n/textos.ts.
export const GET = conSesion<{ id: string }>("clip.listar", async (_req, ctx, { id }) => {
  if (!leerClip(ctx.db, ctx.marca_id, id)) return fallo("no_encontrado", "No existe ese clip.", 404, {}, { mensaje_en: "That clip does not exist." });
  const clip_origen_id = clipOrigenDe(ctx.db, ctx.marca_id, id);
  // hoy: los mensajes al chat de toda la MARCA (no del clip); sin tope desde el 28-dic. El contador del estudio lo usa tal cual.
  const hoy = { usados: mensajesDeHoy(ctx.db, ctx.marca_id, inicioDelDiaLocal(new Date())) };
  return ok({ clip_origen_id, ...historialDeClip(ctx.db, ctx.marca_id, clip_origen_id), hoy });
});
