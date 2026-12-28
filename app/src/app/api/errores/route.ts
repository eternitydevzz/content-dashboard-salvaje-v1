// GET /api/errores?estado=pendientes|todos: errores con su contador de repeticiones (FR-038).
// Mejoras 19-dic: ?formato=csv descarga el CSV (fecha, origen, mensaje, veces, estado); ?formato=reporte da { texto }
// para «Copiar reporte para el administrador» (versión, sistema, pendientes y últimos logs, saneado). No se envía nada.
import { ok, conSesion } from "@/lib/api";
import { listarActividad, listarErrores } from "@/lib/registro";
import { csvErrores, textoReporte } from "@/lib/reporte-errores";
import { versionDeLaApp } from "@/lib/sistema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("error.listar", async (req, ctx) => {
  const params = new URL(req.url).searchParams;
  const formato = params.get("formato");
  const soloPendientes = params.get("estado") === "pendientes";
  const errores = listarErrores(ctx.db, ctx.marca_id, { soloPendientes });
  if (formato === "csv") {
    return new Response(csvErrores(errores), {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="errores-${new Date().toISOString().slice(0, 10)}.csv"`,
        "cache-control": "no-store",
      },
    });
  }
  if (formato === "reporte") {
    const texto = textoReporte({
      version: versionDeLaApp(),
      sistema: `${process.platform} ${process.arch}`,
      fecha: new Date().toISOString(),
      errores,
      actividad: listarActividad(ctx.db, ctx.marca_id, { limite: 20 }),
    });
    return ok({ texto });
  }
  return ok({ errores });
});
