// GET /api/trials (v2, F4b, V2-FR-028): «Trials activos», «Ganadores» y si esta persona puede pasarlos al feed.
// Front fácil 2c: también `por_subir` (versiones limpias sin subir) y `pendientes` (Trial programados o a la espera).
import { ok, conSesion } from "@/lib/api";
import { listarTrials } from "@/lib/trials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("trial.listar", async (_req, ctx) => ok({ ...listarTrials(ctx.db, ctx.marca_id), puede_pasar_feed: true }));
