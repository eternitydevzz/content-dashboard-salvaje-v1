// POST /api/ediciones/:id/renderizar (fase 5.4, vista rápida): renderiza la edición que estaba montada esperando el sí.
// Sigue desde lo ya montado, sin volver a llamar a Claude. 202 { trabajo_id } (regla 2). Dos clics dan un solo trabajo.
// 404 no_encontrado; 409 no_montada; 507 sin_espacio.
import { ok, conSesion } from "@/lib/api";
import { exigirEditar } from "@/lib/central/rol-edicion";
import { renderizarMontada } from "@/lib/vista-rapida";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion<{ id: string }>("edicion.renderizar", async (_req, ctx, { id }) => {
  exigirEditar(ctx);
  return ok(renderizarMontada(ctx.db, { marca_id: ctx.marca_id, persona_id: ctx.persona_id }, id), 202);
});
