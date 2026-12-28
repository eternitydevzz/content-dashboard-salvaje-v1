// GET/POST /api/cuentas: cuentas propias que publican por Zernio (solo Instagram), en la SQLite.
import { ok, conSesion, leerJson } from "@/lib/api";
import { listarCuentas, crearCuenta, versionesListasPorCuenta } from "@/lib/cuentas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("cuenta.listar", async (_req, ctx) =>
  ok({ cuentas: listarCuentas(ctx.db, ctx.marca_id), versiones_listas: versionesListasPorCuenta(ctx.db, ctx.marca_id) }),
);

export const POST = conSesion("cuenta.crear", async (req, ctx) => ok({ cuenta: crearCuenta(ctx.db, ctx, await leerJson(req)) }, 201));
