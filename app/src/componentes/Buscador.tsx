"use client";
// E1: el «Buscar… ⌘K» de la cabecera de docs/maqueta-v2.html, hecho paleta de órdenes. Se abre con clic, ⌘K / Ctrl+K y «/»;
// es un diálogo modal (foco atrapado, Esc cierra y devuelve el foco) con una lista que se recorre con flechas y Enter.
// Busca en todas las pantallas que se pueden abrir, salgan o no en el menú (NAVEGACION).
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Search, X, type LucideIcon } from "lucide-react";
import { useIdioma } from "./Idioma";
import type { EnlaceNav } from "./navegacion";

export interface ResultadoBusqueda {
  texto: string;
  /** Segunda línea (email, red…): también cuenta para buscar. */
  detalle?: string;
  href: string;
  icono?: LucideIcon;
}

const MAX_RESULTADOS = 40;

/** Minúsculas, sin acentos y sin espacios de sobra: «FormaCIÓN » → «formacion». */
export function normalizarBusqueda(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Los resultados de una consulta. Sin consulta, todos. Con ella, los que tienen todas sus palabras
 * en el texto o el detalle; primero los que empiezan por la consulta; como mucho MAX_RESULTADOS.
 */
export function filtrarResultados(todos: ResultadoBusqueda[], consulta: string): ResultadoBusqueda[] {
  const q = normalizarBusqueda(consulta);
  if (!q) return todos;
  const palabras = q.split(" ");
  const puntuados = todos.flatMap((r, i) => {
    const texto = normalizarBusqueda(r.texto);
    const pajar = `${texto} ${normalizarBusqueda(r.detalle ?? "")}`;
    if (!palabras.every((p) => pajar.includes(p))) return [];
    const empieza = texto.startsWith(q) || texto.split(" ").some((w) => w.startsWith(palabras[0])) ? 0 : 1;
    return [{ r, orden: [empieza, i] }];
  });
  puntuados.sort((a, b) => a.orden[0] - b.orden[0] || a.orden[1] - b.orden[1]);
  return puntuados.slice(0, MAX_RESULTADOS).map((p) => p.r);
}

/** ¿La tecla cae en un sitio donde se escribe? (ahí «/» es una barra, no el atajo). */
function escribiendoEn(objetivo: EventTarget | null): boolean {
  const el = objetivo as HTMLElement | null;
  if (!el || typeof el.closest !== "function") return false;
  return !!el.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']");
}

/** El botón de la cabecera y los atajos globales; la paleta solo existe mientras está abierta. */
export function Buscador({ enlaces }: { enlaces: EnlaceNav[] }) {
  const { t } = useIdioma();
  const [abierto, setAbierto] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const devolverFoco = useRef(false);

  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      const atajoK = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k";
      const barra = e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !escribiendoEn(e.target);
      if (!atajoK && !barra) return;
      // Con otra ventana modal abierta (onboarding, invitar…), el atajo no abre otra encima.
      if (document.querySelector('[aria-modal="true"]:not(.paleta)')) return;
      e.preventDefault();
      setAbierto((a) => {
        if (a) devolverFoco.current = true;
        return atajoK ? !a : true;
      });
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, []);

  useEffect(() => {
    if (abierto || !devolverFoco.current) return;
    devolverFoco.current = false;
    boton.current?.focus();
  }, [abierto]);

  return (
    <>
      <button
        ref={boton}
        type="button"
        className="buscar"
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-keyshortcuts="Meta+K Control+K /"
        aria-label={t("v2.e1.buscar_abrir")}
        title={t("v2.e1.buscar_abrir")}
        onClick={() => setAbierto(true)}
      >
        <Search aria-hidden="true" />
        <span className="texto">{t("v2.e1.buscar")}</span>
        <kbd aria-hidden="true">⌘K</kbd>
      </button>
      {abierto && (
        <Paleta
          enlaces={enlaces}
          alCerrar={(devolver) => {
            devolverFoco.current = devolver;
            setAbierto(false);
          }}
        />
      )}
    </>
  );
}

function Paleta({ enlaces, alCerrar }: { enlaces: EnlaceNav[]; alCerrar: (devolverFoco: boolean) => void }) {
  const { t } = useIdioma();
  const router = useRouter();
  const id = useId();
  const [consulta, setConsulta] = useState("");
  const [activo, setActivo] = useState(0);
  const entrada = useRef<HTMLInputElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);

  const pantallas = useMemo<ResultadoBusqueda[]>(() => {
    const vistos = new Set<string>();
    return enlaces.flatMap((e) => (vistos.has(e.href) ? [] : (vistos.add(e.href), [{ texto: t(e.clave), href: e.href, icono: e.icono }])));
  }, [enlaces, t]);
  const resultados = useMemo(() => filtrarResultados(pantallas, consulta), [pantallas, consulta]);
  const elegido = Math.min(activo, Math.max(resultados.length - 1, 0));

  useEffect(() => entrada.current?.focus(), []);
  useEffect(() => {
    lista.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [elegido, resultados]);

  function ir(r: ResultadoBusqueda | undefined) {
    if (!r) return;
    alCerrar(false);
    router.push(r.href);
  }

  function alTeclear(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      return alCerrar(true);
    }
    if (e.key === "Tab") {
      // Foco atrapado: Tab y Mayús+Tab dan la vuelta dentro del diálogo.
      const enfocables = [...(caja.current?.querySelectorAll<HTMLElement>("input, button") ?? [])];
      if (!enfocables.length) return;
      const i = enfocables.indexOf(document.activeElement as HTMLElement);
      const siguiente = e.shiftKey ? (i <= 0 ? enfocables.length - 1 : i - 1) : i === enfocables.length - 1 ? 0 : i + 1;
      e.preventDefault();
      return enfocables[siguiente].focus();
    }
    if (e.target !== entrada.current || !resultados.length) return;
    const n = resultados.length;
    const mover: Record<string, number> = { ArrowDown: (elegido + 1) % n, ArrowUp: (elegido - 1 + n) % n, Home: 0, End: n - 1 };
    if (e.key in mover) {
      e.preventDefault();
      setActivo(mover[e.key]);
    } else if (e.key === "Enter") {
      e.preventDefault();
      ir(resultados[elegido]);
    }
  }

  const idLista = `${id}-lista`;
  const idOpcion = (i: number) => `${id}-op-${i}`;
  const q = consulta.trim();

  return createPortal(
    <div className="capa capa-paleta" onMouseDown={(e) => e.target === e.currentTarget && alCerrar(true)}>
      <div ref={caja} className="ventana paleta" role="dialog" aria-modal="true" aria-label={t("v2.e1.titulo")} onKeyDown={alTeclear}>
        <div className="paleta-entrada">
          <Search aria-hidden="true" />
          <input
            ref={entrada}
            type="text"
            role="combobox"
            aria-expanded={resultados.length > 0}
            aria-controls={idLista}
            aria-autocomplete="list"
            aria-activedescendant={resultados.length ? idOpcion(elegido) : undefined}
            aria-label={t("v2.e1.entrada")}
            placeholder={t("v2.e1.entrada")}
            autoComplete="off"
            spellCheck={false}
            value={consulta}
            onChange={(e) => {
              setConsulta(e.target.value);
              setActivo(0);
            }}
          />
          <button type="button" className="ic" aria-label={t("v2.e1.cerrar")} title={t("v2.e1.cerrar")} onClick={() => alCerrar(true)}>
            <X aria-hidden="true" />
          </button>
        </div>
        <ul ref={lista} id={idLista} role="listbox" aria-label={t("v2.e1.resultados")} className="paleta-lista">
          {resultados.map((r, i) => {
            const Icono = r.icono ?? Search;
            return (
              <li
                key={`${r.href}-${r.texto}-${i}`}
                id={idOpcion(i)}
                role="option"
                aria-selected={i === elegido}
                className={i === elegido ? "on" : undefined}
                onMouseMove={() => i !== elegido && setActivo(i)}
                onClick={() => ir(r)}
              >
                <Icono aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <b className="block truncate">{r.texto}</b>
                  {r.detalle && <small className="block truncate">{r.detalle}</small>}
                </span>
                <span className="chip">{t("v2.e1.tipo.pantalla")}</span>
              </li>
            );
          })}
        </ul>
        {!resultados.length && <p className="paleta-vacio">{t("v2.e1.sin_resultados", { q })}</p>}
        <p className="paleta-pie">
          <span aria-live="polite">{q ? t("v2.e1.n_resultados", { n: resultados.length }) : ""}</span>
          <span className="sp" />
          <span aria-hidden="true">{t("v2.e1.ayuda")}</span>
        </p>
      </div>
    </div>,
    document.body,
  );
}
