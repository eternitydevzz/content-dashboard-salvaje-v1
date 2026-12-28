// La regla de 30–45 min entre subidas a la misma cuenta (FR-031): cuándo subir algo sin chocar con otra subida.
import type Database from "better-sqlite3";

const MIN = 60_000;
/** Lo que se deja de margen al reprogramar (lo que tarda en prepararse y enviarse). */
const MARGEN_REPROGRAMAR = 2 * MIN;
/** FR-031: el mínimo entre subidas a la misma cuenta; al reprogramar, el hueco es de 31 a 45 min. */
const MINUTOS_ENTRE_SUBIDAS = 30;

/**
 * Las subidas de la cuenta que mira la regla de 30 minutos: las de este equipo publicadas o pendientes (publicada_en o,
 * si no, creado_en) y los fijados enviados (P4-3).
 */
function subidasDeCuenta(db: Database.Database, cuentaId: string): number[] {
  const locales = db
    .prepare(
      `SELECT COALESCE(publicada_en, creado_en) AS cuando FROM publicacion WHERE cuenta_social_id = ? AND estado IN ('pendiente','publicada') AND eliminado_en IS NULL
       UNION ALL
       SELECT COALESCE(publicada_en, actualizado_en) FROM fijado WHERE cuenta_social_id = ? AND estado IN ('en_zernio','dudoso','publicada') AND eliminado_en IS NULL`,
    )
    .all(cuentaId, cuentaId) as { cuando: string }[];
  return locales.map((f) => Date.parse(f.cuando)).filter(Number.isFinite);
}

const chocaCon = (momentos: number[], t: number) => momentos.some((m) => Math.abs(t - m) < MINUTOS_ENTRE_SUBIDAS * MIN);

/**
 * Primera hora libre de la cuenta a partir de ahora + 2 min (redondeada al minuto): si choca (< 30 min) con
 * una subida (subidasDeCuenta), esa subida + 31–45 min al azar, hasta que no choque.
 */
export function horaLibre(
  db: Database.Database,
  cuentaId: string,
  ahora: Date = new Date(),
  azar: () => number = Math.random,
): Date {
  const momentos = subidasDeCuenta(db, cuentaId);
  const alMinuto = (t: number) => Math.ceil(t / MIN) * MIN;
  let t = alMinuto(ahora.getTime() + MARGEN_REPROGRAMAR);
  for (let i = 0; i <= momentos.length; i++) {
    const choca = momentos.filter((m) => Math.abs(t - m) < MINUTOS_ENTRE_SUBIDAS * MIN);
    if (!choca.length) break;
    t = alMinuto(Math.max(...choca) + (31 + azar() * 14) * MIN);
  }
  return new Date(t);
}

/** Cuándo subir algo ahora a la cuenta (P4-3, fijados): null = ya (no choca con nada); si no, la primera hora libre. */
export function horaParaSubir(db: Database.Database, cuentaId: string, ahora: Date = new Date()): Date | null {
  if (!chocaCon(subidasDeCuenta(db, cuentaId), ahora.getTime())) return null;
  return horaLibre(db, cuentaId, ahora);
}
