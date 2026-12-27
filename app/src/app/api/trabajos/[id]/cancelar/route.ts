// POST /api/trabajos/:id/cancelar (M5-3, F7-11): para un trabajo. El trabajo queda fallido con «cancelado».
//  - En espera: se quita de la cola y no llega a arrancar.
//  - En curso con un motor en marcha: se para el motor.
//  - En curso preparándose con Claude (una edición o unas versiones, aún sin motor): se para en el paso siguiente.
//  - Ya terminado, o en curso sin nada que se pueda parar: 409.
import { ok, fallo, conSesion } from "@/lib/api";
import { colaDeLaApp, leerTrabajo, SE_CANCELA_PREPARANDO } from "@/lib/trabajos";
import { cancelarMotor, pedirCancelacion } from "@/lib/motores";
import { alFallar } from "@/lib/pipeline";
import { exigirEditar } from "@/lib/central/rol-edicion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion<{ id: string }>("trabajo.cancelar", async (_req, ctx, { id }) => {
  const t = leerTrabajo(ctx.db, ctx.marca_id, id);
  if (!t) return fallo("no_encontrado", "No existe ese trabajo.", 404);
  exigirEditar(ctx);
  if (t.estado === "en_cola" && colaDeLaApp(ctx.db).cancelarEnEspera(id)) {
    // Lo que el trabajo deja en la base al no hacerse (la edición que esperaba queda fallida). Sin dominio: un estilo
    // que esperaba su prueba no queda «roto» por algo que nunca llegó a probarse.
    alFallar(ctx.db, { trabajo_id: id, marca_id: ctx.marca_id, avisar: () => undefined }, t.tipo, {});
    return ok({ cancelado: true, estaba: "en_cola" });
  }
  if (t.estado === "en_curso" && SE_CANCELA_PREPARANDO.includes(t.tipo)) {
    pedirCancelacion(id); // para el motor si lo hay; si aún se está preparando, se para en el paso siguiente
    return ok({ cancelado: true, estaba: "en_curso" });
  }
  if (!cancelarMotor(id)) return fallo("no_en_curso", "Ese trabajo no tiene nada en marcha que parar.", 409, {}, { mensaje_en: "That job has nothing running to stop." });
  return ok({ cancelado: true, estaba: "en_curso" });
});
