// POST /api/brutos/:id/recuperar (F5-5): saca un vídeo original de la papelera.
import { exigirEditar } from "@/lib/central/rol-edicion";
import { ok, fallo, conSesion } from "@/lib/api";
import { recuperarBruto } from "@/lib/brutos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion<{ id: string }>("bruto.recuperar", async (_req, ctx, { id }) => {
  exigirEditar(ctx);
  const b = recuperarBruto(ctx.db, ctx.marca_id, id);
  if (!b) return fallo("no_encontrado", "Ese vídeo ya no está en la papelera.", 404, {}, { mensaje_en: "That video is no longer in the trash." });
  return ok(b);
});
