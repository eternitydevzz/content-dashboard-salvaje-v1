"use client";
// Trial Reels (v2, F4b, V2-FR-028; maqueta V.trials). Lee GET /api/trials; «Pasarlo a mi perfil» es POST /api/trials/al-feed y
// enseña cómo hacerlo en Instagram (Zernio no lo hace por API). D.7: pestañas En prueba / Ganadores / Por subir
// con miniaturas; «Subir como prueba» y «Volver a subir» llevan a Publicar (que pide su vista previa y confirmación).
// Las reglas, detrás de «Cómo funciona» (en una ventana).
import { useState } from "react";
import { CircleHelp, FlaskConical } from "lucide-react";
import { Pantalla } from "@/componentes/Pantalla";
import { TrLista, type DatosTrials, type PestanaTrials } from "@/componentes/TrLista";
import { TrReglas } from "@/componentes/TrReglas";
import { VentanaF2 } from "@/componentes/VentanaF2";
import { AvisoFallo } from "@/componentes/Estados";
import { Esqueleto } from "@/componentes/Logs";
import { useCarga } from "@/componentes/useCarga";
import { useIdioma } from "@/componentes/Idioma";
import { llamar } from "@/lib/llamar";
import type { FilaTrial } from "@/lib/trials";

export default function PaginaTrials() {
  const { t, idioma } = useIdioma();
  const { carga, recargar, refrescar } = useCarga<DatosTrials>("/api/trials");
  const [pestana, setPestana] = useState<PestanaTrials>("subidos");
  const [reglas, setReglas] = useState(false);
  const [soloPegan, setSoloPegan] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState<string | null>(null);

  async function alFeed(f: FilaTrial) {
    setEnviando(f.publicacion_id);
    const r = await llamar<{ como: string; como_en: string }>("/api/trials/al-feed", { metodo: "POST", cuerpo: { publicacion_id: f.publicacion_id } });
    setEnviando(null);
    if (r.error) return setAviso({ ok: false, texto: r.error.mensaje });
    setAviso({ ok: true, texto: `${t("d7.publicar.tri_apuntado")} ${idioma === "en" ? r.datos.como_en : r.datos.como}` });
    refrescar();
  }

  return (
    <Pantalla
      titulo="v2.nav.trials"
      texto={t("d7.publicar.tri_sub")}
      acciones={
        <button type="button" className="btn btn-texto" aria-haspopup="dialog" onClick={() => setReglas(true)}>
          <CircleHelp aria-hidden="true" />
          {t("d7.publicar.tri_reglas")}
        </button>
      }
    >
      {aviso && <p role={aviso.ok ? "status" : "alert"} className={`aviso-caja ${aviso.ok ? "info" : ""} [overflow-wrap:anywhere]`}>{aviso.texto}</p>}
      {carga.cargando ? (
        <div className="caja"><Esqueleto /></div>
      ) : carga.fallo ? (
        <AvisoFallo tipo={carga.fallo} reintentar={recargar} />
      ) : (
        <TrLista datos={carga.datos} pestana={pestana} soloPegan={soloPegan} onPestana={setPestana} onSoloPegan={setSoloPegan} onAlFeed={(f) => void alFeed(f)} enviando={enviando} />
      )}
      {/* Auditoría: en una ventana, a la vista (bajo la lista quedaba fuera de la pantalla en el móvil). */}
      {reglas && (
        <VentanaF2 titulo={t("d7.publicar.tri_reglas")} icono={FlaskConical} alCerrar={() => setReglas(false)}>
          <TrReglas />
        </VentanaF2>
      )}
    </Pantalla>
  );
}
