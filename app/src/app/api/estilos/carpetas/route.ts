// GET /api/estilos/carpetas (F7, V2-FR-060): el menú de estilos en carpetas y subcarpetas. Solo los validados cuya
// carpeta pasa el validador; los que no, en `rotos` (no salen en el menú). Como GET /api/estilos, carga antes
// los estilos del zip de entrega (estilos-incluidos/) que la marca nunca tuvo (dueño, 22-dic).
import { ok, conSesion } from "@/lib/api";
import { arbolDeEstilos } from "@/lib/estilos-carpetas";
import { importarEstilosIncluidos } from "@/lib/estilos";
import { estilosDelMenu, estilosRotos } from "@/lib/estilos-menu";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("estilo.carpetas", async (_req, ctx) => {
  importarEstilosIncluidos(ctx.db, { marca_id: ctx.marca_id, persona_id: ctx.persona_id });
  return ok({
    carpetas: arbolDeEstilos(estilosDelMenu(ctx.db, ctx.marca_id)),
    rotos: estilosRotos(ctx.db, ctx.marca_id),
  });
});
