// POST /api/ediciones/:id/descartar (fase 5.4, vista rápida): quita la edición montada que no se va a renderizar y borra
// solo lo montado. 404 no_encontrado; 409 no_montada.
import { ok, conSesion } from "@/lib/api";
import { exigirEditar } from "@/lib/central/rol-edicion";
import { descartarMontada } from "@/lib/vista-rapida";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion<{ id: string }>("edicion.descartar", async (_req, ctx, { id }) => {
  exigirEditar(ctx);
  descartarMontada(ctx.db, ctx.marca_id, id);
  return ok({ descartada: true });
});
