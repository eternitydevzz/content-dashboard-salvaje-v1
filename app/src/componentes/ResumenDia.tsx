"use client";
// El resumen del día, como el «Resumen de entrada» de la Academy (28-dic, Cristian): al entrar o recargar, Maestro saluda a
// pantalla completa (el saludo se escribe solo), con las cifras a la izquierda y lo pendiente a la derecha.
// Una vez por carga de la página; a quien entra por primera vez le sale antes el recorrido.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Check, Clapperboard, Scissors, Send, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { useIdioma } from "./Idioma";
import { useVentanaModal } from "./useVentanaModal";
import { Esfera } from "./Esfera";
import { fechaCabecera } from "./Cabecera";
import type { ResumenInicio } from "./Inicio";
import { localDe, numero } from "@/lib/formato-graficos";
import { debeSalirResumen } from "@/lib/resumen-dia";
import { leerMiNombre } from "@/lib/mi-nombre";
import type { ClaveTexto } from "@/i18n/textos";

// Por carga de la página: al navegar dentro de la app no vuelve a salir; al recargar, sí.
let yaSalio = false;

export function ResumenDelDia({ resumen, quien }: { resumen: ResumenInicio; quien?: string }) {
  const [abierto, setAbierto] = useState(() => typeof window !== "undefined" && debeSalirResumen(yaSalio, window.localStorage));
  useEffect(() => {
    yaSalio = true;
  }, []);
  return abierto ? <VentanaDelDia resumen={resumen} quien={quien} alCerrar={() => setAbierto(false)} /> : null;
}

/** Cuántas letras del saludo van escritas (todas de golpe con «reducir movimiento»). */
function useEscrito(texto: string): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const quieto = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    let i = 0;
    const reloj = setInterval(() => {
      i = quieto ? texto.length : i + 1;
      setN(i);
      if (i >= texto.length) clearInterval(reloj);
    }, 22);
    return () => clearInterval(reloj);
  }, [texto]);
  return n;
}

/** `quien`: el nombre de la persona en modo equipo. Sin él, el de «Tu nombre» de Ajustes; sin ninguno, el saludo va sin nombre. */
export function VentanaDelDia({ resumen, quien, alCerrar }: { resumen: ResumenInicio; quien?: string; alCerrar: () => void }) {
  const { t, idioma } = useIdioma();
  const modal = useVentanaModal<HTMLDivElement>(alCerrar);
  const primero = useRef<HTMLAnchorElement>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  useEffect(() => (primero.current ?? cerrar.current)?.focus(), []);
  const { cartel, camino, dia } = resumen;
  // En equipo, el nombre del perfil; en local, el que la persona puso en Ajustes («Tu nombre»).
  const [nombre] = useState(() => quien ?? (typeof window === "undefined" ? null : leerMiNombre(window.localStorage)));
  const quienEs = quien ?? nombre;
  const frase = quienEs ? t("d7.dia.frase_nombre", { nombre: quienEs }) : t("d7.dia.frase");
  const letras = useEscrito(frase);
  const cifra = (n: number | null) => (n === null ? "—" : numero(n, idioma));
  const hora = (iso: string) => new Date(iso).toLocaleTimeString(localDe(idioma), { hour: "2-digit", minute: "2-digit" });
  const fallos = (dia.fallidas ?? 0) + dia.trabajosFallidos;
  const pasos: { clave: ClaveTexto; n: number | null; href: string; icono: LucideIcon }[] = [
    { clave: "d7.dia.paso_cortar", n: camino.cortar, href: "/videos", icono: Scissors },
    { clave: "d7.dia.paso_editar", n: camino.editar, href: "/versiones", icono: Clapperboard },
    { clave: "d7.dia.paso_publicar", n: camino.publicar, href: "/publicar", icono: Send },
    { clave: "d7.dia.paso_fallos", n: fallos, href: "/publicar", icono: TriangleAlert },
  ];
  const pendientes = pasos.reduce((s, p) => s + (p.n ?? 0), 0);
  return createPortal(
    <div className="capa en-capa" onClick={(e) => e.target === e.currentTarget && alCerrar()}>
      <div ref={modal} className="en-av" role="dialog" aria-modal="true" aria-labelledby="dia-titulo">
        <button type="button" className="redondo en-cerrar" aria-label={t("v2.f2.cerrar")} onClick={alCerrar}>
          <X aria-hidden="true" />
        </button>
        <header className="en-cab">
          <Esfera tam={84} />
          <div>
            <span className="etq">{t("d7.dia.etiqueta", { fecha: fechaCabecera(new Date(), idioma) })}</span>
            <h2 id="dia-titulo" className={letras >= frase.length ? "" : "escribe"} aria-label={frase}>{frase.slice(0, letras)}</h2>
          </div>
        </header>
        <div className="en-cuerpo">
          <div className="en-grid">
            <section className="en-caja ancha">
              <span className="etq">{t("d7.dia.videos")}</span>
              <div className="en-cifras">
                <span><b>{cifra(camino.cortar)}</b><small>{t("d7.dia.por_cortar")}</small></span>
                <span><b>{cifra(camino.editar)}</b><small>{t("d7.dia.por_editar")}</small></span>
                <span><b>{cifra(camino.publicar)}</b><small>{t("d7.dia.por_publicar")}</small></span>
              </div>
            </section>
            <section className="en-caja">
              <span className="etq">{t("d7.dia.hoy_sale")}</span>
              <div className="en-cifras"><span><b>{cifra(dia.programadas?.length ?? null)}</b><small>{t("d7.dia.programadas")}</small></span></div>
              <p>{dia.programadas?.length ? dia.programadas.slice(0, 3).map((p) => `${hora(p.hora)}${p.usuario ? ` @${p.usuario}` : ""}`).join(" · ") : t("d7.dia.nada_programado")}</p>
            </section>
            <section className="en-caja">
              <span className="etq">{t("d7.dia.desde_ayer")}</span>
              <div className="en-cifras"><span><b>{cifra(dia.vistas)}</b><small>{t("d7.dia.vistas")}</small></span></div>
              {dia.vistas === null && <p>{t("d7.dia.sin_lecturas")}</p>}
            </section>
          </div>
          <section className="en-mision">
            <h3>{pendientes === 0 ? t("d7.dia.al_dia") : t(pendientes === 1 ? "d7.dia.pendientes_1" : "d7.dia.pendientes", { n: numero(pendientes, idioma) })}</h3>
            {pasos.map(({ clave, n, href, icono: Icono }) => (
              <Link key={clave} className={`en-paso${n ? "" : " hecho"}`} href={href} onClick={alCerrar}>
                <i aria-hidden="true">{n ? <Icono /> : <Check />}</i>
                <span><b>{t(clave)}</b></span>
                <em>{cifra(n)}</em>
              </Link>
            ))}
            <div className="en-acc">
              {cartel && pendientes > 0 && <Link ref={primero} className="en-luz" href={cartel.href} onClick={alCerrar}>{t("d7.dia.ir_primero")}</Link>}
              <Link className="en-fino" href="/maestro" onClick={alCerrar}>{t("d7.dia.preguntar")}</Link>
              <button ref={cerrar} type="button" className="en-fino" onClick={alCerrar}>{t("d7.dia.cerrar")}</button>
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
