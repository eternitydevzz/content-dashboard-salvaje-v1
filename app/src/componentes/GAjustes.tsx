"use client";
// Pantalla Ajustes (A4): conexiones fuera del onboarding, idioma de los textos generados (FR-008)
// y tope mensual de créditos (FR-012). Nunca se muestra una clave: solo «configurada» y sus 4 últimos caracteres (regla 4).
// P8 (regla 30): créditos usados este mes con GET /api/creditos, con aviso a partir del 80 % del tope.
// D.7 (docs/maqueta-nueva.html): tres temas del índice de Ajustes (MarcoAjustes): Conexiones, «Textos y límites» (#reglas) y «Mi perfil» (#perfil).
import { useEffect, useState } from "react";
import type { Marca } from "@/contratos/tipos";
import { llamar } from "@/lib/llamar";
import { cuerpoAjustes, IDIOMAS_GENERADOS } from "@/lib/configuracion-ui";
import type { ClaveTexto } from "@/i18n/textos";
import { guardarSonidos, sonidosActivos } from "@/lib/sfx";
import { Coins, Save } from "lucide-react";
import { AvisoFallo } from "./Estados";
import { Esqueleto } from "./Logs";
import { useCarga } from "./useCarga";
import { EVENTO_RECORRIDO } from "./Cabecera";
import { SelectorIdioma, useIdioma } from "./Idioma";
import { AjustesGlobales } from "./AjustesGlobales";
import { AjServidor } from "./AjServidor";
import { AjPerfil } from "./AjPerfil";
import { TuNombre } from "./TuNombre";
import { AjContrasena } from "./AjContrasena";
import { AjClaveRecuperacion } from "./AjClaveRecuperacion";
import { AjConexiones } from "./AjConexiones";
import { AjGanchos } from "./AjGanchos";
import { MarcoAjustes } from "./MarcoAjustes";

/** Etiqueta de campo como `label.et` de la maqueta (12 px, seminegrita, texto-2). */
const ET = "et !mb-0";

interface Creditos {
  usados_mes: number;
  tope: number | null;
  porcentaje: number | null;
}

/** «Créditos de este mes: N de T (P %)», o «N créditos este mes (sin tope)», y el aviso a partir del 80 %. */
function CreditosDelMes({ recarga }: { recarga: number }) {
  const { t } = useIdioma();
  const { carga, recargar } = useCarga<Creditos>("/api/creditos");
  useEffect(() => {
    if (recarga) void recargar();
    // Solo al guardar un tope nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recarga]);
  if (carga.cargando) return <Esqueleto filas={1} alto="h-8" />;
  if (carga.fallo) return <AvisoFallo tipo={carga.fallo} reintentar={recargar} />;
  const c = carga.datos!;
  const linea =
    c.tope === null
      ? t("est8.creditos_sin_tope", { n: c.usados_mes })
      : c.tope === 0
        ? t("est8.creditos_linea_tope_cero", { n: c.usados_mes })
        : t("est8.creditos_linea", { n: c.usados_mes, tope: c.tope, p: c.porcentaje ?? 0 });
  const avisar = c.tope !== null && (c.tope === 0 || (c.porcentaje ?? 0) >= 80);
  // Barra `prog` de la maqueta solo con un tope de verdad (> 0): el porcentaje lo da la API.
  const barra = c.tope !== null && c.tope > 0 ? Math.max(0, Math.min(100, c.porcentaje ?? 0)) : null;
  return (
    <div className="flex flex-col gap-2" data-creditos>
      <span className="titulo-seccion flex items-center gap-2"><Coins className="i14" />{t("est8.creditos_titulo")}</span>
      <span className="[overflow-wrap:anywhere]">{linea}</span>
      {barra !== null && (
        <div className={`prog ${avisar ? "aviso" : "ok"} !mt-0`} role="progressbar" aria-label={t("est8.creditos_titulo")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={barra}>
          <i style={{ width: `${barra}%` }} />
        </div>
      )}
      {avisar && <p role="status" className="aviso-caja [overflow-wrap:anywhere]">{t("est8.creditos_aviso")}</p>}
    </div>
  );
}

/** 5B.7: se guarda al momento y en este navegador (no pasa por «Guardar»). */
function Sonidos() {
  const { t } = useIdioma();
  const [activos, setActivos] = useState(true);
  useEffect(() => setActivos(sonidosActivos()), []);
  function cambiar(a: boolean) {
    guardarSonidos(a);
    setActivos(a);
  }
  return (
    <div className="flex flex-col gap-2">
      <label className="interruptor">
        <input type="checkbox" checked={activos} onChange={(e) => cambiar(e.target.checked)} aria-describedby="ayuda-sonidos" />
        <i aria-hidden="true" />
        <span>{t("v2.sonidos.titulo")}</span>
      </label>
      <p id="ayuda-sonidos" className="sub">{t("v2.sonidos.ayuda")}</p>
    </div>
  );
}

function Preferencias() {
  const { t } = useIdioma();
  const marca = useCarga<Marca>("/api/marca");
  const [idioma, setIdioma] = useState<string>("neutro");
  const [tope, setTope] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [hecho, setHecho] = useState(false);
  const [recargaCreditos, setRecargaCreditos] = useState(0);

  useEffect(() => {
    if (marca.carga.cargando || !marca.carga.datos) return;
    setIdioma(marca.carga.datos.idioma_textos);
    setTope(marca.carga.datos.tope_creditos_mes === null ? "" : String(marca.carga.datos.tope_creditos_mes));
  }, [marca.carga]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setFallo(null);
    setHecho(false);
    const c = cuerpoAjustes(idioma, tope);
    if (!c.ok) return setFallo(t(c.error === "tope" ? "g.aju_tope_mal" : "g.aju_idioma_mal"));
    setGuardando(true);
    const r = await llamar<Marca>("/api/marca", { metodo: "PUT", cuerpo: c.cuerpo });
    setGuardando(false);
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    setTope(r.datos.tope_creditos_mes === null ? "" : String(r.datos.tope_creditos_mes));
    setHecho(true);
    setRecargaCreditos((n) => n + 1);
  }

  return (
    <div className="caja">
      <h2 className="mb-3">{t("g.aju_preferencias")}</h2>
      {marca.carga.cargando ? (
        <Esqueleto filas={2} />
      ) : marca.carga.fallo ? (
        <AvisoFallo tipo={marca.carga.fallo} reintentar={marca.recargar} />
      ) : (
        <form className="flex flex-col gap-3" onSubmit={(e) => void guardar(e)}>
          <div className="rejilla g2 !gap-3">
          <label className="flex flex-col gap-1.5">
            <span className={ET}>{t("g.aju_idioma")}</span>
            <select value={idioma} onChange={(e) => setIdioma(e.target.value)} aria-describedby="ayuda-idioma">
              {IDIOMAS_GENERADOS.map((i) => (
                <option key={i} value={i}>{t(`g.aju_idioma_${i}` as ClaveTexto)}</option>
              ))}
            </select>
            <span id="ayuda-idioma" className="sub">{t("g.aju_idioma_ayuda")}</span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={ET}>{t("g.aju_tope")}</span>
            <input value={tope} onChange={(e) => setTope(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={12} aria-describedby="ayuda-tope" />
            <span id="ayuda-tope" className="sub">{t("g.aju_tope_ayuda")}</span>
          </label>
          </div>
          <div className="fila">
            <span className="sp" />
            <button type="submit" className="btn btn-primario" disabled={guardando}><Save />{guardando ? t("g.aju_guardando") : t("g.aju_guardar")}</button>
          </div>
          {fallo && <p role="alert" className="aviso-caja [overflow-wrap:anywhere]">{fallo}</p>}
          {hecho && <p role="status" className="aviso-caja info">{t("g.aju_guardado")}</p>}
        </form>
      )}
      <div className="mt-4 border-t border-[var(--borde)] pt-4">
        <CreditosDelMes recarga={recargaCreditos} />
      </div>
    </div>
  );
}

/** Las preferencias de este navegador: idioma, sonidos y el recorrido guiado. */
function LaApp() {
  const { t } = useIdioma();
  return (
    <section className="caja">
      <h2>{t("d7.ajustes.la_app")}</h2>
      <div className="pila mt">
        <TuNombre />
        <SelectorIdioma />
        <Sonidos />
        <div className="fila e">
          <div className="crece">
            <b>{t("d7.ajustes.rec_titulo")}</b>
            <p className="xs">{t("d7.ajustes.rec_sub")}</p>
          </div>
          <button type="button" className="btn btn-borde btn-peq" onClick={() => window.dispatchEvent(new Event(EVENTO_RECORRIDO))}>{t("d7.ajustes.rec_repetir")}</button>
        </div>
      </div>
    </section>
  );
}

type Tema = "conexiones" | "reglas" | "perfil";
/** De la dirección al tema. «#contrasena» (enlace de /contrasena-nueva) y «#mi-perfil» (Conexiones → Drive) están dentro de Mi perfil. */
export function temaDeAncla(ancla: string): Tema {
  const a = ancla.replace("#", "");
  return a === "reglas" ? "reglas" : ["perfil", "mi-perfil", "contrasena"].includes(a) ? "perfil" : "conexiones";
}

export function GAjustes() {
  const { t } = useIdioma();
  const [tema, setTema] = useState<Tema>("conexiones");
  useEffect(() => {
    const leer = () => setTema(temaDeAncla(window.location.hash));
    leer();
    window.addEventListener("hashchange", leer);
    window.addEventListener("popstate", leer);
    return () => {
      window.removeEventListener("hashchange", leer);
      window.removeEventListener("popstate", leer);
    };
  }, []);
  // Los tres temas quedan montados (hidden): al volver a uno no se pierde lo escrito.
  return (
    <MarcoAjustes aqui={tema} texto={t("g.aju_sub")} alElegir={(id) => (id === "conexiones" || id === "reglas" || id === "perfil") && setTema(id)}>
      <div hidden={tema !== "conexiones"} data-tema-ajustes="conexiones">
        <div className="pila">
          <AjConexiones />
          {/* F1b (A11): Servidor central, solo para el superadmin (la API responde 403 a los demás y no se pinta). */}
          <AjServidor />
        </div>
      </div>
      <div hidden={tema !== "reglas"} data-tema-ajustes="reglas">
        <div className="pila">
          <Preferencias />
          {/* Decisión 3.6: «Ganchos que aprenden» y el aspecto del gancho, ajustes de la marca. */}
          <AjGanchos />
          {/* F5b (v2): «Ajustes globales», solo el superadmin en modo central; si no, no pinta nada. */}
          <AjustesGlobales />
        </div>
      </div>
      <div hidden={tema !== "perfil"} data-tema-ajustes="perfil">
        <div className="pila">
          {/* E4: «Mi perfil», en modo central para quien no tiene Ajustes globales; si no, no pinta nada. */}
          <AjPerfil />
          <LaApp />
          {/* «Contraseña», en modo central para todos (también el superadmin); si no, no pinta nada. */}
          <AjContrasena />
          <AjClaveRecuperacion />
        </div>
      </div>
    </MarcoAjustes>
  );
}
