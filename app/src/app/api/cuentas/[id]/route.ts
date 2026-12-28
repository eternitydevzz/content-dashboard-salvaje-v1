// PUT /api/cuentas/:id (regla 20): cambia la ubicación propia de la cuenta (null = usar la de la marca), las metas
// diarias (migración 0037) y el id de la cuenta en Zernio (F7-33).
// DELETE /api/cuentas/:id (F7-33): quita la cuenta sin borrar sus publicaciones ni sus métricas.
import { ok, conSesion, leerJson } from "@/lib/api";
import { cambiarCuentaLocal, quitarCuentaLocal } from "@/lib/cuentas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PUT = conSesion<{ id: string }>("cuenta.ubicacion", async (req, ctx, { id }) =>
  ok({ cuenta: cambiarCuentaLocal(ctx.db, ctx.marca_id, id, await leerJson(req)) }),
);

export const DELETE = conSesion<{ id: string }>("cuenta.quitar", async (_req, ctx, { id }) => {
  quitarCuentaLocal(ctx.db, ctx.marca_id, id);
  return ok({ quitada: id });
});
