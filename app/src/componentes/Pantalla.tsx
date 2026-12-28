"use client";
// Marco común de las pantallas (D.7, como docs/maqueta-nueva.html): el título, una frase debajo si hace falta y los botones de la
// pantalla a la derecha. Mientras no esté construida, el aviso de «en construcción».
import type { ClaveTexto } from "@/i18n/textos";
import { useIdioma } from "./Idioma";

export function Pantalla({ titulo, texto, acciones, children }: { titulo: ClaveTexto; texto?: React.ReactNode; acciones?: React.ReactNode; children?: React.ReactNode }) {
  const { t } = useIdioma();
  return (
    <section className="flex flex-col gap-4" aria-labelledby="titulo-pantalla">
      <header className="tit">
        <div>
          <h1 id="titulo-pantalla">{t(titulo)}</h1>
          {texto && <p>{texto}</p>}
        </div>
        {acciones && <div className="fila">{acciones}</div>}
      </header>
      {children ?? <p className="sub">{t("pantalla.en_construccion")}</p>}
    </section>
  );
}
