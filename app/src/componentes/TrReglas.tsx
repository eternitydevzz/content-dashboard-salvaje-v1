"use client";
// Reglas de publicación de la pantalla Trial Reels (maqueta `trials`): las de la v1 (FR-031) más el ganador.
// Se abren con «Cómo funciona», dentro de una ventana (el título lo pone la ventana).
import { useIdioma } from "./Idioma";

const REGLAS = ["video", "cuenta", "subidas", "ganador"] as const;

export function TrReglas() {
  const { t } = useIdioma();
  return (
    <>
      <ul className="lista">
        {REGLAS.map((r) => (
          <li key={r}>
            <b className="min-w-[120px]">{t(`d7.publicar.tri_regla_${r}`)}</b>
            <span className="s">{t(`d7.publicar.tri_regla_${r}_sub`)}</span>
          </li>
        ))}
      </ul>
      <p className="ay">{t("d7.publicar.tri_reglas_todos")}</p>
    </>
  );
}
