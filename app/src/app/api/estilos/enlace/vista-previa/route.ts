// POST /api/estilos/enlace/vista-previa { url, nombre, carpeta? } (diseño 2026-12-13 estilo-desde-enlace §2): paso 1 de 2.
// Comprueba el enlace (solo Reels de Instagram) y el nombre, dice el gasto (1 crédito) y da un token. No gasta nada.
import { exigirCrearEstilos } from "@/lib/central/rol-edicion";
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { emitirToken } from "@/lib/confirmacion";
import { estadoTope } from "@/lib/competencia";
import { leerSecreto, simulando } from "@/lib/conexiones";
import { CREDITOS_ESTILO_ENLACE, pedidoEnlaceValido, quePasaraEnlace, reelPendiente } from "@/lib/estilo-enlace";
import type { VistaPrevia } from "@/contratos/tipos";
import { CARPETA_NO_VALE, normalizarCarpeta } from "@/lib/estilos-carpetas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("estilo.enlace_vista_previa", async (req, ctx) => {
  exigirCrearEstilos(ctx);
  const cuerpo = await leerJson(req);
  const pedido: { url: string; nombre: string; carpeta?: string } = pedidoEnlaceValido(ctx.db, ctx.marca_id, cuerpo);
  // V2-FR-060: la carpeta del menú donde nacerá el estilo (opcional; sin ella, Viral). Viaja en el token.
  if (cuerpo.carpeta !== undefined) {
    const carpeta = normalizarCarpeta(cuerpo.carpeta);
    if (!carpeta) throw new ErrorApiLocal("datos_invalidos", CARPETA_NO_VALE.mensaje, 400, { mensaje_en: CARPETA_NO_VALE.mensaje_en, campo: "carpeta" });
    pedido.carpeta = carpeta;
  }
  // F7-9: con el reel de este enlace ya bajado (un intento anterior falló tras pagar), no se gasta nada ni hace falta la clave.
  const yaBajado = reelPendiente(ctx.marca_id, pedido.url) !== null;
  const coste = yaBajado ? 0 : CREDITOS_ESTILO_ENLACE;
  if (!yaBajado && !simulando() && !leerSecreto(ctx.db, ctx.marca_id, "scrapecreators")) {
    throw new ErrorApiLocal("sin_clave", "Falta la clave de ScrapeCreators. Añádela en Ajustes → Conexiones.", 400, { mensaje_en: "The ScrapeCreators key is missing. Add it in Settings → Connections." });
  }
  // Sin gasto, el tope mensual no cuenta (con 0 créditos, estadoTope avisaría igual si ya se llegó al tope).
  const tope = yaBajado ? { avisos: [] as string[], avisos_en: [] as string[], supera: false } : estadoTope(ctx.db, ctx.marca_id, coste);
  const { token, caduca_en } = emitirToken("estilo_enlace", ctx.marca_id, pedido);
  const vista: VistaPrevia & { requiere_confirmacion_extra: boolean; avisos_en: string[] } = {
    ...quePasaraEnlace(pedido.url, yaBajado),
    coste_creditos: coste,
    avisos: tope.avisos,
    avisos_en: tope.avisos_en,
    token_confirmacion: token,
    caduca_en,
    requiere_confirmacion_extra: tope.supera,
  };
  return ok(vista);
});
