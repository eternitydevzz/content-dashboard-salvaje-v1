"use client";
// D.6 · Recorrido guiado: señala las zonas de la app una a una (`foco`) con un globo. Sale solo la primera vez, en Inicio y después
// del onboarding; el botón de ayuda y «Repetir el recorrido» lo relanzan (EVENTO_RECORRIDO). Solo señala: no pulsa ni guarda nada.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { llamar } from "@/lib/llamar";
import { PASOS_TUTORIAL, cajaDelFoco, marcarTutorialVisto, tutorialVisto, type PasoTutorial } from "@/lib/tutorial";
import { EVENTO_RECORRIDO, EVENTO_SESION } from "./Cabecera";
import { useIdioma } from "./Idioma";
import { useALaVista } from "./OnboardingV2";
import { useVentanaModal } from "./useVentanaModal";

const CADA_MS = 250;
/** Lo que se espera al cartel de Inicio (llega con sus datos) antes de empezar sin él. */
const ESPERA_CARTEL = 8;

/** La zona del paso, si está a la vista: ni sin pintar, ni en el menú cerrado del móvil (fuera de la pantalla). */
function zonaDe(paso: PasoTutorial): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(paso.ancla);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth ? el : null;
}

/** ¿Falta por salir el onboarding del central, que se abre solo? En local va en /bienvenida, antes de llegar a Inicio. null = sin sesión. */
async function onboardingPendiente(): Promise<boolean | null> {
  const s = await llamar<{ sesion_abierta?: boolean; modo?: string }>("/api/sesion");
  if (s.error || !s.datos.sesion_abierta) return null;
  if (s.datos.modo !== "central") return false;
  const o = await llamar<{ mostrar?: boolean }>("/api/central/formacion/onboarding");
  return !o.error && o.datos.mostrar === true;
}

export function Tutorial() {
  const ruta = usePathname();
  const [pasos, setPasos] = useState<PasoTutorial[] | null>(null);
  const [sesion, setSesion] = useState(0);

  const empezar = useCallback(() => {
    const aLaVista = PASOS_TUTORIAL.filter(zonaDe);
    if (aLaVista.length) setPasos(aLaVista);
  }, []);
  const terminar = useCallback(() => {
    marcarTutorialVisto(window.localStorage);
    setPasos(null);
  }, []);

  useEffect(() => {
    const otra = () => setSesion((n) => n + 1);
    document.documentElement.setAttribute("data-recorrido", "");
    window.addEventListener(EVENTO_RECORRIDO, empezar);
    window.addEventListener(EVENTO_SESION, otra);
    return () => {
      document.documentElement.removeAttribute("data-recorrido");
      window.removeEventListener(EVENTO_RECORRIDO, empezar);
      window.removeEventListener(EVENTO_SESION, otra);
    };
  }, [empezar]);

  // Cambiar de pantalla con el recorrido abierto (botón atrás del navegador) lo cierra: lo que señalaba ya no está.
  useEffect(() => setPasos(null), [ruta]);

  useEffect(() => {
    if (ruta !== "/" || tutorialVisto(window.localStorage)) return;
    let vivo = true;
    let reloj: ReturnType<typeof setInterval> | undefined;
    void onboardingPendiente().then((pendiente) => {
      if (!vivo || pendiente === null) return;
      let vueltas = 0;
      reloj = setInterval(() => {
        if (tutorialVisto(window.localStorage)) return clearInterval(reloj);
        // Con una ventana abierta (el onboarding, el aviso de la meta) espera a que se cierre.
        if (document.querySelector('[aria-modal="true"]')) {
          pendiente = false;
          return;
        }
        if (pendiente || (!document.querySelector(PASOS_TUTORIAL[0].ancla) && ++vueltas < ESPERA_CARTEL)) return;
        clearInterval(reloj);
        empezar();
      }, CADA_MS);
    });
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, [ruta, sesion, empezar]);

  return pasos && <Recorrido pasos={pasos} alTerminar={terminar} />;
}

function Recorrido({ pasos, alTerminar }: { pasos: PasoTutorial[]; alTerminar: () => void }) {
  const { t } = useIdioma();
  const [n, setN] = useState(0);
  const [sitio, setSitio] = useState<{ foco: React.CSSProperties; globo: React.CSSProperties } | null>(null);
  const siguiente = useRef<HTMLButtonElement>(null);
  const capa = useVentanaModal<HTMLDivElement>(alTerminar);
  useALaVista();
  const paso = pasos[n];
  const ultimo = n === pasos.length - 1;
  const seguir = useCallback(() => (ultimo ? alTerminar() : setN(n + 1)), [n, ultimo, alTerminar]);

  // Coloca el foco y el globo como la maqueta: debajo de la zona; si no cabe, a su derecha, encima o abajo del todo.
  useLayoutEffect(() => {
    const colocar = () => {
      const el = zonaDe(paso);
      const globo = capa.current?.querySelector<HTMLElement>(".globo");
      if (!el || !globo) return seguir();
      el.scrollIntoView?.({ block: "nearest" });
      // El ancho de la capa, no el de la ventana: innerWidth cuenta la barra de desplazamiento y descuadraba el resaltado.
      const [W, H] = [capa.current?.clientWidth || window.innerWidth, capa.current?.clientHeight || window.innerHeight];
      const r = el.getBoundingClientRect();
      const [ancho, alto] = [globo.offsetWidth, globo.offsetHeight];
      const caja = cajaDelFoco(r, W, H);
      const { x0, y0, x1, redondo } = caja;
      let y1 = caja.y1;
      const alLado = W - x1 > ancho + 32;
      if (!redondo && H - y1 <= alto + 24 && y0 <= alto + 24 && !alLado) y1 = Math.max(y0 + 120, H - alto - 30);
      let left = Math.min(Math.max(16, (x0 + x1 - ancho) / 2), Math.max(16, W - ancho - 16));
      let top = H - alto - 14;
      if (H - y1 >= alto + 24) top = y1 + 14;
      else if (alLado) [left, top] = [x1 + 16, Math.min(y0 + 40, H - alto - 16)];
      else if (y0 > alto + 24) top = y0 - alto - 14;
      setSitio({ foco: { left: x0, top: y0, width: x1 - x0, height: y1 - y0, borderRadius: redondo ? "50%" : undefined }, globo: { left, top: Math.max(16, top) } });
    };
    colocar();
    siguiente.current?.focus({ preventScroll: true });
    window.addEventListener("resize", colocar);
    window.addEventListener("scroll", colocar, true);
    return () => {
      window.removeEventListener("resize", colocar);
      window.removeEventListener("scroll", colocar, true);
    };
  }, [paso, capa, seguir]);

  // Escape y Tab los lleva useVentanaModal. Enter sobre un botón ya lo pulsa: aquí, solo si el foco se ha ido.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || (e.key === "Enter" && !(e.target as Element).closest?.("button"))) seguir();
      else if (e.key === "ArrowLeft" && n > 0) setN(n - 1);
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [n, seguir]);

  return (
    <div ref={capa} className="tour" data-paso={paso.id}>
      <div className="foco" style={sitio?.foco} aria-hidden="true" />
      {/* Con `key`, cada paso es una ventana nueva y el lector de pantalla lee su título y su frase. */}
      <div key={paso.id} className="globo" style={sitio?.globo} role="dialog" aria-modal="true" aria-labelledby="recorrido-titulo" aria-describedby="recorrido-texto">
        <div className="fila e">
          <div className="puntos" aria-hidden="true">
            {pasos.map((p, i) => <i key={p.id} className={i <= n ? "si" : undefined} />)}
          </div>
          <span className="xs">{t("d7.ajustes.rec_de", { n: n + 1, total: pasos.length })}</span>
        </div>
        <h2 id="recorrido-titulo">{t(paso.titulo)}</h2>
        <p id="recorrido-texto" className="s">{t(paso.texto)}</p>
        <div className="fila mt">
          {n > 0 && <button type="button" className="btn btn-texto btn-peq" onClick={() => setN(n - 1)}>{t("d7.ajustes.rec_atras")}</button>}
          <span className="crece" />
          {!ultimo && <button type="button" className="btn btn-texto btn-peq" onClick={alTerminar}>{t("d7.ajustes.rec_saltar")}</button>}
          <button ref={siguiente} type="button" className="btn btn-primario btn-peq" onClick={seguir}>{t(ultimo ? "d7.ajustes.rec_empezar" : "d7.ajustes.rec_siguiente")}</button>
        </div>
      </div>
    </div>
  );
}
