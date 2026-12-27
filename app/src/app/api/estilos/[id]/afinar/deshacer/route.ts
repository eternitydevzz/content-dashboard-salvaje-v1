// POST /api/estilos/:id/afinar/deshacer (F7-16): vuelve a la receta que el estilo tenía antes del último «Afinar» y lanza
// la prueba otra vez. No llama a Claude ni gasta créditos. 202 { trabajo_id } (el de la prueba nueva, regla 2).
// 404 no_encontrado; 409 sin_anterior (no hay a qué volver) o afinando (se está afinando o probando).
import { exigirCrearEstilos } from "@/lib/central/rol-edicion";
import { ok, conSesion } from "@/lib/api";
import { deshacerAfinado } from "@/lib/afinar-estilo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion<{ id: string }>("estilo.afinar_deshacer", async (_req, ctx, { id }) => {
  exigirCrearEstilos(ctx);
  const { prueba_trabajo_id } = deshacerAfinado(ctx.db, { marca_id: ctx.marca_id, persona_id: ctx.persona_id }, id);
  return ok({ trabajo_id: prueba_trabajo_id }, 202);
});
