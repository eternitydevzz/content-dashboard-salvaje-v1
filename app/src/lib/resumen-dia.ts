// El resumen del día que cuenta Maestro al entrar: lo programado para hoy, las vistas nuevas desde ayer y lo que falló.
// Todo sale de lo que Inicio ya ha leído; null = no se pudo leer (nunca se inventa un 0).
import { diaLocal } from "./crecimiento";
import { programadaPara } from "./publicar-ui";
import { tutorialVisto } from "./tutorial";

type Pub = { id: string; estado: string; publicada_en: string | null; cuenta_social_id?: string; reintentable?: boolean; error?: string | null };

export interface ResumenDia {
  /** Lo que sale hoy, por hora; `usuario` null si no se sabe de qué cuenta es. */
  programadas: { id: string; hora: string; usuario: string | null }[] | null;
  /** Vistas nuevas de ayer y hoy; null sin lecturas. */
  vistas: number | null;
  /** Publicaciones fallidas que aún se pueden reintentar. */
  fallidas: number | null;
  trabajosFallidos: number;
}

export function resumenDelDia(o: {
  publicaciones: Pub[] | null;
  cuentas: { id: string; usuario: string }[] | null;
  vistas: number | null;
  trabajosFallidos: number;
  hoy: string;
  diaDe?: (iso: string) => string;
}): ResumenDia {
  const diaDe = o.diaDe ?? diaLocal;
  const usuario = (id?: string) => o.cuentas?.find((c) => c.id === id)?.usuario ?? null;
  const programadas =
    o.publicaciones
      ?.flatMap((p) => {
        const hora = programadaPara({ ...p, reintentable: !!p.reintentable });
        return hora && diaDe(hora) === o.hoy ? [{ id: p.id, hora, usuario: usuario(p.cuenta_social_id) }] : [];
      })
      .sort((a, b) => a.hora.localeCompare(b.hora)) ?? null;
  const fallidas = o.publicaciones?.filter((p) => p.estado === "fallida" && p.reintentable).length ?? null;
  return { programadas, vistas: o.vistas, fallidas, trabajosFallidos: o.trabajosFallidos };
}

/** Sale una vez por carga de la página (al entrar o recargar), y no pisa el recorrido de quien entra por primera vez. */
export function debeSalirResumen(yaSalio: boolean, almacen: Pick<Storage, "getItem"> | null | undefined): boolean {
  return !yaSalio && tutorialVisto(almacen);
}
