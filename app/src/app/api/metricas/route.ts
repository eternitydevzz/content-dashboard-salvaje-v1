// GET /api/metricas[?publicacion=<id>]: lecturas guardadas (más recientes primero). null = no disponible.
// B5: añade `proxima_lectura_en` (la próxima lectura automática de la marca; null si no hay ninguna viva).
import { ok, conSesion } from "@/lib/api";
import { listarMetricas, proximaLecturaMarca } from "@/lib/metricas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("metrica.listar", async (req, ctx) => {
  const publicacion = new URL(req.url).searchParams.get("publicacion");
  const metricas = listarMetricas(ctx.db, ctx.marca_id, publicacion || undefined);
  return ok({ metricas, proxima_lectura_en: proximaLecturaMarca(ctx.db, ctx.marca_id, new Date()) });
});
