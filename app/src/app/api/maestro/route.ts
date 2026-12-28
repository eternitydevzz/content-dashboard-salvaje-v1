// POST /api/maestro { pregunta, historial?, idioma? } (28-dic, Cristian; como el de la Academy): Maestro, el tutor de la app,
// contesta dudas de uso con Claude (sin herramientas). No guarda la conversación: el historial lo manda el navegador.
// Sin tope de preguntas: va por el CLI de Claude de cada persona, con su plan.
// 200 { respuesta } · 400 pregunta_invalida · 409 claude_no_conectado · 502 respuesta_invalida.
import { ok, conSesion, leerJson } from "@/lib/api";
import { pedirJsonAClaude, respuestaInvalida } from "@/lib/ia";
import { construirPromptMaestro, leerPedidoMaestro, leerRespuestaMaestro, SITIO_MAESTRO } from "@/lib/maestro-chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("maestro.preguntar", async (req, ctx) => {
  const pedido = leerPedidoMaestro(await leerJson(req));
  const ids = { marca_id: ctx.marca_id, persona_id: ctx.persona_id };
  const respuesta = leerRespuestaMaestro(await pedirJsonAClaude(ctx.db, ids, SITIO_MAESTRO, construirPromptMaestro(pedido), { timeoutMs: 60_000 }));
  return ok({ respuesta: respuesta ?? respuestaInvalida(ctx.db, ids, SITIO_MAESTRO, "sin texto en «respuesta»") });
});
