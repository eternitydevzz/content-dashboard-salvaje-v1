// PATCH /api/publicaciones/:id { programada_para, antes? }: cambia la hora de una programada (D.4). Mismos permisos que
// publicar y, en modo equipo, solo la propia o con rol de dirección. Solo la persona desde la app: aquí no hay token de
// vista previa, la confirmación («Pasar de X a Y») la pide la pantalla.
import { ok, conSesion, leerJson } from "@/lib/api";
import { hayCentral } from "@/lib/central/config";
import { tokenCentralDe } from "@/lib/central/sesion-central";
import { puede } from "@/lib/permisos";
import { comprobarPublicarDirecto, moverProgramada } from "@/lib/publicaciones";
import { tokenDe } from "@/lib/sesion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = conSesion<{ id: string }>(
  "publicacion.mover",
  async (req, ctx, { id }) => {
    const local = tokenDe(req);
    const tokenCentral = hayCentral() && local ? await tokenCentralDe(local) : null;
    await comprobarPublicarDirecto(ctx, tokenCentral, local);
    const soloPropias = hayCentral() && !puede(ctx.rol_central, "revisar");
    return ok(await moverProgramada(ctx.db, ctx, id, await leerJson(req), { soloPropias, tokenCentral }));
  },
  { soloPersona: true },
);
