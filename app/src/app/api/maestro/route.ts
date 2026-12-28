// Maestro, el tutor de la app (28-dic, Cristian; como el de la Academy). Contesta dudas de uso con Claude (sin herramientas).
// GET  /api/maestro → 200 { usados, tope }: las preguntas de hoy de esta persona.
// POST /api/maestro { pregunta, historial?, idioma? } → 200 { respuesta, usados, tope } · 400 pregunta_invalida ·
//   409 claude_no_conectado · 429 tope_maestro · 502 respuesta_invalida. No guarda la conversación: el historial lo manda el navegador.
// El tope cuenta las preguntas contestadas hoy (actividad «maestro.preguntar» con resultado ok): una que falla no gasta.
import type Database from "better-sqlite3";
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { pedirJsonAClaude, respuestaInvalida } from "@/lib/ia";
import { inicioDelDiaLocal } from "@/lib/edicion-chat";
import { TOPE_MAESTRO } from "@/lib/maestro";
import { construirPromptMaestro, leerPedidoMaestro, leerRespuestaMaestro, SITIO_MAESTRO } from "@/lib/maestro-chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIPO = "maestro.preguntar";

function usadosHoy(db: Database.Database, persona_id: string): number {
  const fila = db.prepare("SELECT COUNT(*) AS n FROM actividad WHERE persona_id = ? AND tipo = ? AND resultado = 'ok' AND creado_en >= ?").get(persona_id, TIPO, inicioDelDiaLocal(new Date()));
  return (fila as { n: number }).n;
}

export const GET = conSesion("maestro.usos", async (_req, ctx) => ok({ usados: usadosHoy(ctx.db, ctx.persona_id), tope: TOPE_MAESTRO }));

export const POST = conSesion(TIPO, async (req, ctx) => {
  const pedido = leerPedidoMaestro(await leerJson(req));
  const usados = usadosHoy(ctx.db, ctx.persona_id);
  if (usados >= TOPE_MAESTRO)
    throw new ErrorApiLocal("tope_maestro", `Hoy ya has hecho tus ${TOPE_MAESTRO} preguntas a Maestro. Mañana tienes otras ${TOPE_MAESTRO}.`, 429, { mensaje_en: `You have used today's ${TOPE_MAESTRO} questions to Maestro. You get ${TOPE_MAESTRO} more tomorrow.` });
  const ids = { marca_id: ctx.marca_id, persona_id: ctx.persona_id };
  const respuesta = leerRespuestaMaestro(await pedirJsonAClaude(ctx.db, ids, SITIO_MAESTRO, construirPromptMaestro(pedido), { timeoutMs: 60_000 }));
  return ok({ respuesta: respuesta ?? respuestaInvalida(ctx.db, ids, SITIO_MAESTRO, "sin texto en «respuesta»"), usados: usados + 1, tope: TOPE_MAESTRO });
});
