"use client";
// E3 · «Conexiones de tu equipo», con los grupos de docs/maqueta-nueva.html (D.7): Claude, Codex, Zernio, Google Drive y ffmpeg/Python
// con el estado real de este equipo (GET /api/conexiones/estado) y su chip ok/aviso/mal. «Reconectar» abre, en la misma
// fila, el flujo que ya existía: probar la sesión de Claude o Codex (nunca `claude -p`), guardar o probar la clave de
// Zernio (nunca se enseña), dónde va la carpeta de Drive y qué programa falta con cómo instalarlo. Lo demás de la tarjeta
// de claves de la v1 (ScrapeCreators, Pexels, Pixabay, Blender) sigue en «Otras conexiones». Al pie, «Repetir onboarding».
import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { ChevronDown, FolderOpen, Image, Monitor, Plug, Send, Sparkles, UserRound, type LucideIcon } from "lucide-react";
import type { ConexionPublica } from "@/contratos/tipos";
import type { ClaveTexto } from "@/i18n/textos";
import { conexionesVisibles } from "@/lib/conexiones-ui";
import { filasConexiones, REQUISITOS_SISTEMA, type DatosConexiones, type FilaEstadoConexion, type IdFilaConexion, type Semaforo } from "@/lib/conexiones-estado";
import { FilaConexion, VistaRequisitos } from "./Onboarding";
import { AvisoFallo } from "./Estados";
import { Esqueleto } from "./Logs";
import { useCarga } from "./useCarga";
import { useIdioma } from "./Idioma";
import { AjOnboarding } from "./AjOnboarding";

const CHIP: Record<Semaforo, string> = { ok: "ok", aviso: "aviso", mal: "mal", neutro: "gris" };
const NOMBRE: Record<IdFilaConexion, ClaveTexto> = {
  claude: "v2.e3.n_claude",
  codex: "v2.e3.n_codex",
  zernio: "v2.e3.n_zernio",
  drive: "v2.e3.n_drive",
  sistema: "v2.e3.n_sistema",
};
const ICONO: Record<IdFilaConexion, LucideIcon> = { claude: Sparkles, zernio: Send, sistema: Monitor, codex: Image, drive: FolderOpen };
/** D.7: lo imprescindible, separado de lo opcional. */
const HACEN_FALTA: IdFilaConexion[] = ["claude", "zernio", "sistema"];
const CUANDO_LAS_NECESITES: IdFilaConexion[] = ["codex", "drive"];
/** Las que tienen fila propia; el resto de conexiones visibles de la v1 van en «Otras conexiones». */
const PRINCIPALES: readonly string[] = ["claude", "codex", "zernio"];
const NOMBRE_PROGRAMA: Record<string, string> = { ffmpeg: "ffmpeg", ffprobe: "ffprobe", python: "Python" };

function textoChip(f: FilaEstadoConexion, t: ReturnType<typeof useIdioma>["t"]): string {
  if (f.motivo === "conectado") return t(f.id === "claude" ? "v2.e3.claude_conectado" : "v2.e3.codex_conectado");
  if (f.motivo === "faltan") return t("v2.e3.faltan", { lista: (f.faltan ?? []).map((id) => NOMBRE_PROGRAMA[id] ?? id).join(", ") });
  return t(`v2.e3.${f.motivo}` as ClaveTexto);
}

function AyudaDrive({ central }: { central: boolean }) {
  const { t } = useIdioma();
  // «Mi perfil» (AjPerfil) solo se pinta para quien no tiene Ajustes globales: si no está, solo la explicación.
  const [perfil, setPerfil] = useState<HTMLElement | null>(null);
  useEffect(() => setPerfil(central ? document.getElementById("mi-perfil") : null), [central]);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="sub min-w-0 flex-1 basis-[220px] [overflow-wrap:anywhere]">{t(central ? "v2.e3.drive_ayuda_central" : "v2.e3.drive_ayuda_local")}</p>
      {perfil && (
        <button
          type="button"
          className="btn btn-borde btn-peq"
          onClick={() => {
            // Está en otro tema de Ajustes: primero se abre (GAjustes oye hashchange) y luego se enfoca.
            window.history.replaceState(null, "", "#mi-perfil");
            flushSync(() => window.dispatchEvent(new Event("hashchange")));
            perfil.scrollIntoView({ behavior: "smooth", block: "start" });
            (perfil.querySelector<HTMLElement>("input, select, textarea, button") ?? perfil).focus();
          }}
        >
          <UserRound aria-hidden="true" />
          {t("v2.e3.drive_ir_perfil")}
        </button>
      )}
    </div>
  );
}

export interface DatosEstado extends DatosConexiones {
  filas: FilaEstadoConexion[];
}

/** La tarjeta con los datos ya cargados (también para las pruebas). */
export function AjConexionesVista({ datos, alRecargar }: { datos: DatosEstado; alRecargar: () => void }) {
  const { t } = useIdioma();
  const [conexiones, setConexiones] = useState<ConexionPublica[]>(datos.conexiones);
  const [abierta, setAbierta] = useState<IdFilaConexion | null>(null);
  useEffect(() => setConexiones(datos.conexiones), [datos.conexiones]);
  // Al probar o guardar desde «Reconectar», el chip cambia al momento (sin volver a mirar los programas).
  const filas = useMemo(() => filasConexiones({ conexiones, requisitos: datos.requisitos, drive: datos.drive }), [conexiones, datos.requisitos, datos.drive]);
  const cambiar = (nueva: ConexionPublica) => setConexiones((l) => l.map((x) => (x.servicio === nueva.servicio ? nueva : x)));
  const central = datos.drive !== "sin_central";
  const otras = conexionesVisibles(conexiones).filter((c) => !PRINCIPALES.includes(c.servicio));
  const requisitosSistema = datos.requisitos.filter((r) => (REQUISITOS_SISTEMA as readonly string[]).includes(r.id));

  function panel(id: IdFilaConexion) {
    if (id === "drive") return <AyudaDrive central={central} />;
    if (id === "sistema") return <VistaRequisitos requisitos={requisitosSistema} alRecargar={alRecargar} />;
    const c = conexiones.find((x) => x.servicio === id);
    return c ? <ul><FilaConexion c={c} alCambiar={cambiar} /></ul> : null;
  }

  const fila = (id: IdFilaConexion) => {
    const f = filas.find((x) => x.id === id);
    if (!f) return null;
    const nombre = t(NOMBRE[id]);
    const abierto = abierta === id;
    const Icono = ICONO[id];
    return (
      <li key={id} className="border-t border-[var(--borde)] first:border-t-0" data-fila={id}>
        <div className="con">
          <span className="log" aria-hidden="true"><Icono /></span>
          <div>
            <b>{nombre}</b>{" "}
            <span className={`chip ${CHIP[f.semaforo]} whitespace-normal [overflow-wrap:anywhere]`} data-semaforo={f.semaforo}>{textoChip(f, t)}</span>
            <p className="xs">{t(`d7.ajustes.para_${id}`)}</p>
          </div>
          <button
            type="button"
            className="btn btn-borde btn-peq"
            aria-expanded={abierto}
            aria-controls={`reconectar-${id}`}
            aria-label={t("v2.e3.reconectar_de", { nombre })}
            onClick={() => setAbierta(abierto ? null : id)}
          >
            {t("v2.e3.reconectar")}
          </button>
        </div>
        {abierto && (
          <div id={`reconectar-${id}`} className="pb-4">
            {panel(id)}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="pila" data-aj-conexiones>
      <section className="caja">
        <h2>{t("d7.ajustes.hacen_falta")}</h2>
        <ul className="mt">{HACEN_FALTA.map(fila)}</ul>
      </section>
      <section className="caja">
        <h2>{t("d7.ajustes.cuando")}</h2>
        <ul className="mt">{CUANDO_LAS_NECESITES.map(fila)}</ul>
      </section>
      {otras.length > 0 && (
        <details className="mas">
          <summary>
            <Plug aria-hidden="true" />
            <span>{t("v2.e3.otras")}</span>
            <ChevronDown aria-hidden="true" />
          </summary>
          <div>
            <p className="s">{t("v2.e3.otras_sub")}</p>
            <ul>
              {otras.map((c) => <FilaConexion key={c.servicio} c={c} alCambiar={cambiar} />)}
            </ul>
          </div>
        </details>
      )}
      <AjOnboarding enLinea />
    </div>
  );
}

export function AjConexiones() {
  const { t } = useIdioma();
  const { carga, recargar, refrescar } = useCarga<DatosEstado>("/api/conexiones/estado");
  if (carga.cargando) {
    return (
      <div className="caja">
        <h2>{t("v2.e3.titulo")}</h2>
        <div className="mt-3"><Esqueleto filas={5} /></div>
      </div>
    );
  }
  if (carga.fallo) {
    return (
      <div className="caja">
        <h2>{t("v2.e3.titulo")}</h2>
        <div className="mt-3"><AvisoFallo tipo={carga.fallo} reintentar={recargar} /></div>
      </div>
    );
  }
  return <AjConexionesVista datos={carga.datos} alRecargar={refrescar} />;
}
