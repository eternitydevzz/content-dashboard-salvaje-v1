// PUT /api/cuentas/:id. Modo local (regla 20): cambia la ubicación propia de la cuenta (null = usar la de la marca), las
// metas diarias (migración 0037) y el id de la cuenta en Zernio (F7-33).
// DELETE /api/cuentas/:id (F7-33, solo modo local): quita la cuenta sin borrar sus publicaciones ni sus métricas.
// Modo central (F3a): además asigna (`clipper_id`) y comparte (`compartida`); todo se escribe primero en el central.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { cambiarCuentaLocal, quitarCuentaLocal } from "@/lib/cuentas";
import { hayCentral } from "@/lib/central/config";
import { cambiarCuentaCentral, exigirTokenCentral } from "@/lib/central/cuentas-central";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PUT = conSesion<{ id: string }>("cuenta.ubicacion", async (req, ctx, { id }) => {
  const datos = await leerJson(req);
  if (!hayCentral()) return ok({ cuenta: cambiarCuentaLocal(ctx.db, ctx.marca_id, id, datos) });
  const token = await exigirTokenCentral(req);
  return ok({ cuenta: await cambiarCuentaCentral(ctx.db, token, ctx.marca_id, id, datos, { rol: ctx.rol_central }) });
});

export const DELETE = conSesion<{ id: string }>("cuenta.quitar", async (_req, ctx, { id }) => {
  if (hayCentral()) {
    throw new ErrorApiLocal("solo_local", "Con servidor central, las cuentas no se quitan desde aquí.", 409, { mensaje_en: "With a central server, accounts are not removed from here." });
  }
  quitarCuentaLocal(ctx.db, ctx.marca_id, id);
  return ok({ quitada: id });
});
