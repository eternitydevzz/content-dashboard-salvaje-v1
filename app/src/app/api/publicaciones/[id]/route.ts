// PATCH /api/publicaciones/:id { programada_para, antes? }: cambia la hora de una programada (D.4). Solo la persona desde
// la app: aquí no hay token de vista previa, la confirmación («Pasar de X a Y») la pide la pantalla.
import { ok, conSesion, leerJson } from "@/lib/api";
import { moverProgramada } from "@/lib/publicaciones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = conSesion<{ id: string }>(
  "publicacion.mover",
  async (req, ctx, { id }) => ok(await moverProgramada(ctx.db, ctx, id, await leerJson(req))),
  { soloPersona: true },
);
