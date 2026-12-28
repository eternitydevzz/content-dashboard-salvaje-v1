"use client";
// Idioma de la interfaz (es/en) y marca de la app (5B.8, lib/marca-app.ts). Se recuerdan en este navegador.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { traducir, type ClaveTexto, type IdiomaInterfaz } from "@/i18n/textos";
import { ATRIBUTO_IDIOMA_PENDIENTE } from "@/lib/idioma-head";
import { ATRIBUTO_MARCA_PENDIENTE, MARCA_MAESTRIA, aplicarMarca, guardarMarcaApp, leerMarcaApp, type MarcaApp } from "@/lib/marca-app";

const CLAVE = "mclips_idioma";

interface ValorIdioma {
  idioma: IdiomaInterfaz;
  cambiar: (i: IdiomaInterfaz) => void;
  t: (clave: ClaveTexto, vars?: Record<string, string | number>) => string;
  marca: MarcaApp;
  /** Pone la marca en toda la app y la recuerda; con `recordar` a false, solo la enseña (pasos del onboarding). */
  ponerMarca: (m: MarcaApp, recordar?: boolean) => void;
  /** D.8 · La imagen de fondo va por su cuenta (FondoMarca): quien pone el nombre, el logo o el color no la sabe, y ponerMarca la conserva. */
  ponerFondo: (fondo: string | null) => void;
}

const Contexto = createContext<ValorIdioma | null>(null);

export function ProveedorIdioma({ children }: { children: React.ReactNode }) {
  const [idioma, setIdioma] = useState<IdiomaInterfaz>("es");
  // La guardada se lee tras hidratar (el servidor no la sabe): SCRIPT_MARCA ya ha puesto el color y tapa el nombre y el logo hasta entonces.
  const [marca, setMarca] = useState<MarcaApp>(MARCA_MAESTRIA);
  const marcaActual = useRef<MarcaApp>(MARCA_MAESTRIA);
  const [marcaLeida, setMarcaLeida] = useState(false);

  useEffect(() => {
    const guardado = localStorage.getItem(CLAVE);
    if (guardado === "es" || guardado === "en") setIdioma(guardado);
    marcaActual.current = leerMarcaApp(localStorage);
    setMarca(marcaActual.current);
    setMarcaLeida(true);
  }, []);

  useEffect(() => {
    document.documentElement.lang = idioma;
    // U6-6: SCRIPT_IDIOMA tapa la página con inglés guardado; se destapa cuando ya se pinta en ese idioma, no antes.
    let guardado: string | null = null;
    try {
      guardado = localStorage.getItem(CLAVE);
    } catch {
      // sin almacenamiento: nada que esperar
    }
    if (guardado !== "en" || idioma === "en") document.documentElement.removeAttribute(ATRIBUTO_IDIOMA_PENDIENTE);
  }, [idioma]);

  const cambiar = useCallback((i: IdiomaInterfaz) => {
    setIdioma(i);
    localStorage.setItem(CLAVE, i);
  }, []);

  useEffect(() => {
    if (marcaLeida) document.documentElement.removeAttribute(ATRIBUTO_MARCA_PENDIENTE);
  }, [marcaLeida]);

  const poner = useCallback((m: MarcaApp, recordar: boolean) => {
    marcaActual.current = m;
    setMarca(m);
    aplicarMarca(document.documentElement, m);
    if (recordar) guardarMarcaApp(localStorage, m);
  }, []);
  const ponerMarca = useCallback((m: MarcaApp, recordar = true) => poner({ ...m, fondo: marcaActual.current.fondo }, recordar), [poner]);
  const ponerFondo = useCallback((fondo: string | null) => {
    if (fondo !== marcaActual.current.fondo) poner({ ...marcaActual.current, fondo }, true);
  }, [poner]);

  const t = useCallback((clave: ClaveTexto, vars?: Record<string, string | number>) => traducir(idioma, clave, { app: marca.nombre, ...vars }), [idioma, marca.nombre]);

  return <Contexto.Provider value={{ idioma, cambiar, t, marca, ponerMarca, ponerFondo }}>{children}</Contexto.Provider>;
}

export function useIdioma(): ValorIdioma {
  const v = useContext(Contexto);
  if (!v) throw new Error("useIdioma fuera de ProveedorIdioma");
  return v;
}

/** `compacto` (F1, tarjeta de la barra lateral): sin la palabra «Idioma» a la vista (sigue para lectores de pantalla). */
export function SelectorIdioma({ compacto = false }: { compacto?: boolean }) {
  const { idioma, cambiar, t } = useIdioma();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className={compacto ? "sr-only" : "sub"}>{t("app.idioma")}</span>
      <select
        value={idioma}
        onChange={(e) => cambiar(e.target.value as IdiomaInterfaz)}
        className={compacto ? "!w-auto !rounded-lg !px-2 !py-0.5 text-xs" : "w-auto py-1.5"}
        aria-label={t("app.idioma")}
      >
        <option value="es">Español</option>
        <option value="en">English</option>
      </select>
    </label>
  );
}
