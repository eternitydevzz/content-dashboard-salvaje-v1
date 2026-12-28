// E3 · GET /api/conexiones/estado: la tarjeta «Conexiones de tu equipo» de Ajustes en una llamada. Solo lectura:
// - las conexiones guardadas (sin claves: de Zernio solo si hay una, regla 4),
// - ffmpeg, ffprobe, Python y Claude Code de este equipo (--version, como GET /api/sistema/requisitos; nunca `claude -p`).
// Las sesiones de Claude y Codex no se miran aquí: eso es «Probar» (POST /api/conexiones/:servicio/probar).
import { ok, conSesion } from "@/lib/api";
import { listarConexiones } from "@/lib/conexiones";
import { comprobarRequisitos } from "@/lib/requisitos";
import { filasConexiones, REQUISITOS_SISTEMA } from "@/lib/conexiones-estado";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IDS_REQUISITOS: readonly string[] = [...REQUISITOS_SISTEMA, "claude"];

export const GET = conSesion("conexion.estado", async (_req, ctx) => {
  const requisitos = (await comprobarRequisitos()).filter((r) => IDS_REQUISITOS.includes(r.id));
  const conexiones = listarConexiones(ctx.db, ctx.marca_id);
  return ok({ conexiones, requisitos, filas: filasConexiones({ conexiones, requisitos }) });
});
