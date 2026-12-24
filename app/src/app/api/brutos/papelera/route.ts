// GET /api/brutos/papelera (F5-5): los vídeos originales borrados que aún se pueden recuperar.
import { ok, conSesion } from "@/lib/api";
import { listarPapelera } from "@/lib/brutos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("bruto.papelera", async (_req, ctx) => ok({ brutos: listarPapelera(ctx.db, ctx.marca_id) }));
