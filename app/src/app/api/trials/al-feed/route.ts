// POST /api/trials/al-feed { publicacion_id } (v2, F4b): una persona marca que ha pasado un Trial Reel al feed en
// Instagram (Zernio no lo hace por API). Devuelve cómo hacerlo, en español y en inglés.
import { ok, conSesion, leerJson } from "@/lib/api";
import { pasarAlFeed } from "@/lib/trials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("trial.al_feed", async (req, ctx) => {
  const { publicacion_id } = await leerJson(req);
  return ok(pasarAlFeed(ctx.db, ctx, publicacion_id));
});
