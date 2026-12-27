"""Reencuadre 9:16 que sigue la cara (adaptado de worker/video/reframe.py de Content-Dashboard-2, proyecto del dueño).

Las piezas puras se prueban con caras inventadas; el detector YuNet real solo si su modelo está.
"""
from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

import pytest

from recortar import reencuadre as r


def muestras(cxs, cut_en=()):
    return [r.Sample(t=i / r.SAMPLE_FPS, faces=[] if cx is None else [r.Face(cx=cx, cy=0.4, w=0.1, h=0.18)],
                     cut=i in cut_en) for i, cx in enumerate(cxs)]


def test_tamano_del_recorte():
    assert r.crop_size(1920, 1080) == (608, 1080)
    assert r.crop_size(1080, 1920) == (1080, 1920)  # ya es vertical: todo el cuadro


def test_una_cara_a_la_derecha_lleva_la_camara_a_la_derecha():
    s = muestras([0.8] * 25)
    r.assign_tracks(s)
    objetivos, cortes, cambios = r.choose_targets(s, 0.3164, [])
    camino = r.smooth_path([x.t for x in s], objetivos, cortes, 0.3164)
    assert camino[-1] == pytest.approx(0.8, abs=0.01) and cambios == 0


def test_sin_cara_la_camara_vuelve_al_centro():
    s = muestras([0.8] * 5 + [None] * 30)
    r.assign_tracks(s)
    objetivos, cortes, _ = r.choose_targets(s, 0.3164, [])
    camino = r.smooth_path([x.t for x in s], objetivos, cortes, 0.3164)
    assert camino[-1] == pytest.approx(0.5, abs=0.02)


def test_la_camara_no_salta_salvo_en_corte():
    s = muestras([0.3] * 10 + [0.7] * 20)
    r.assign_tracks(s)
    objetivos, cortes, _ = r.choose_targets(s, 0.3164, [])
    camino = r.smooth_path([x.t for x in s], objetivos, cortes, 0.3164)
    saltos = [abs(b - a) for a, b in zip(camino, camino[1:])]
    assert max(saltos) <= r.MAX_SPEED / r.SAMPLE_FPS + 1e-6
    s2 = muestras([0.3] * 10 + [0.7] * 20, cut_en={10})
    r.assign_tracks(s2)
    o2, c2, _ = r.choose_targets(s2, 0.3164, [])
    camino2 = r.smooth_path([x.t for x in s2], o2, c2, 0.3164)
    assert camino2[10] == pytest.approx(0.7, abs=0.01)  # corte seco


def test_expresion_de_ffmpeg_sigue_los_puntos_clave():
    s = muestras([0.3] * 10 + [0.7] * 20)
    r.assign_tracks(s)
    o, c, _ = r.choose_targets(s, 0.3164, [])
    tiempos = [x.t for x in s]
    puntos = r.keyframes(tiempos, r.smooth_path(tiempos, o, c, 0.3164), c)
    expr = r.crop_x_expression(puntos, 0.0, 1920, 608)
    assert expr.startswith("if(lt(t,") and len(puntos) >= 2
    assert "if(" in expr and expr.count("(") == expr.count(")")


def test_voz_en_tramos():
    spans = r.speech_spans([{"inicio": 0, "fin": 1}, {"inicio": 1.2, "fin": 2}, {"inicio": 5, "fin": 6}])
    assert spans == [(0, 2), (5, 6)]
    assert r.speaking_at(spans, 1.5) and not r.speaking_at(spans, 3.5)


@pytest.mark.lento
def test_detector_real_si_esta_el_modelo():
    modelo = os.environ.get("MCLIPS_YUNET_MODELO")
    if not modelo or not Path(modelo).is_file():
        pytest.skip("define MCLIPS_YUNET_MODELO con la ruta de face_detection_yunet_2026may.onnx")
    det = r.FaceFinder(Path(modelo))
    import numpy as np
    assert det.detect(np.zeros((360, 640, 3), dtype=np.uint8)) == []


def test_muchos_cortes_de_plano_no_cuelgan_los_puntos_clave():
    # Cada corte seco añade 2-3 puntos fijos: con ~60 cortes nunca se bajaba de MAX_KEYFRAMES y el bucle no acababa.
    n = 300
    tiempos = [i / 10 for i in range(n)]
    posiciones = [0.2 if (i // 5) % 2 else 0.8 for i in range(n)]
    cortes = [i > 0 and i % 5 == 0 for i in range(n)]
    puntos = r.keyframes(tiempos, posiciones, cortes)
    assert 2 <= len(puntos) <= r.MAX_KEYFRAMES
    assert puntos[0][0] == 0.0 and puntos[-1][0] == round(tiempos[-1], 3)


# ------------------------------------------------------------------ F1-14 y «a quién seguir» (fase 4.3), con caras inventadas
def _dos_personas(n, actividad, grande="B", cut_en=()):
    """Plano a dos: A a la izquierda (0,25) y B a la derecha (0,75), lejos (no entran juntas en el recorte).
    `actividad(i)` = (la de A, la de B) en la muestra i. Pistas fijas: A = 1, B = 2."""
    out = []
    for i in range(n):
        a, b = actividad(i)
        ha, hb = (0.18, 0.24) if grande == "B" else (0.24, 0.18)
        out.append(r.Sample(t=i / r.SAMPLE_FPS, cut=i in cut_en, faces=[
            r.Face(cx=0.25, cy=0.4, w=ha * 0.6, h=ha, activity=a, track=1),
            r.Face(cx=0.75, cy=0.4, w=hb * 0.6, h=hb, activity=b, track=2)]))
    return out


def test_f1_14_tras_un_corte_no_ensena_a_uno_y_salta_al_otro():
    """Tras el corte, B sale más grande pero quien habla es A, que empieza a moverse 0,4 s después del corte. Antes: la
    cámara enseñaba a B esos 0,4 s y saltaba a A."""
    fps = r.SAMPLE_FPS
    corte = int(5 * fps)
    medio = corte + int(0.4 * fps)
    s = _dos_personas(int(10 * fps), lambda i: (8.0, 0.0) if i < corte or i >= medio else (0.0, 0.0), cut_en={corte})
    objetivos, cortes, _ = r.choose_targets(s, 0.3164, [(0.0, 10.0)])
    dos_s = [objetivos[i] for i in range(corte, corte + int(2 * fps))]
    assert set(dos_s) == {0.25}, "en los 2 s tras el corte la cámara no cambia de persona"
    assert not any(cortes[corte + 1:corte + int(2 * fps)]), "ni hay un corte seco añadido en esos 2 s"


def test_tras_un_corte_sin_nadie_hablando_sigue_a_la_cara_mas_grande():
    fps = r.SAMPLE_FPS
    corte = int(3 * fps)
    s = _dos_personas(int(6 * fps), lambda i: (0.0, 0.0), cut_en={corte})
    objetivos, _, cambios = r.choose_targets(s, 0.3164, [])
    assert set(objetivos[corte:]) == {0.75} and cambios == 0


def test_en_automatico_quien_habla_sigue_ganando_la_camara_pasado_el_principio():
    fps = r.SAMPLE_FPS
    # A habla 4 s; después habla B: la cámara cambia a B (el comportamiento de siempre, lejos de un corte).
    s = _dos_personas(int(10 * fps), lambda i: (8.0, 0.0) if i < 4 * fps else (0.0, 8.0), grande="A")
    objetivos, _, cambios = r.choose_targets(s, 0.3164, [(0.0, 10.0)])
    assert objetivos[0] == 0.25 and objetivos[-1] == 0.75 and cambios == 1


@pytest.mark.parametrize("persona, cx", [("izquierda", 0.25), ("derecha", 0.75)])
def test_con_la_persona_elegida_no_cambia_nunca_aunque_hable_la_otra(persona, cx):
    fps = r.SAMPLE_FPS
    s = _dos_personas(int(10 * fps), lambda i: (8.0, 0.0) if i < 4 * fps else (0.0, 8.0))
    objetivos, cortes, cambios = r.choose_targets(s, 0.3164, [(0.0, 10.0)], persona)
    assert set(objetivos) == {cx} and cambios == 0 and not any(cortes)


def test_persona_desconocida_es_automatico():
    s = muestras([0.8] * 10)
    r.assign_tracks(s)
    assert r.choose_targets(s, 0.3164, [], "nadie") == r.choose_targets(s, 0.3164, [])


def test_la_opcion_persona_del_motor_solo_admite_auto_izquierda_o_derecha():
    from comun import motor
    from recortar import ejecutar

    assert ejecutar.leer_persona({}) == "auto"
    assert ejecutar.leer_persona({"persona": "izquierda"}) == "izquierda"
    with pytest.raises(motor.ErrorMotor) as e:
        ejecutar.leer_persona({"persona": "arriba"})
    assert e.value.codigo == "opciones_invalidas"


def test_f7_30_un_video_hdr_se_pasa_a_color_normal_antes_de_recortar(monkeypatch, tmp_path):
    from comun import motor
    from recortar import ejecutar

    class Ctx:
        def __init__(self):
            self.avisos = []

        def aviso(self, t):
            self.avisos.append(t)

    video = tmp_path / "v.mov"
    monkeypatch.setattr(motor, "es_hdr", lambda v: True)
    monkeypatch.setattr(motor, "tiene_zscale", lambda: True)
    f = ejecutar.con_sdr(ejecutar.FILTRO, video)
    assert f.startswith("zscale=") and f.endswith(ejecutar.FILTRO)  # el mismo filtro que usa la edición, y después el recorte
    ctx = Ctx()
    ejecutar.avisar_si_hdr(ctx, video)
    assert ctx.avisos == []  # se convierte bien: nada que avisar
    # sin zscale solo cambia la etiqueta: se sigue avisando de los colores
    monkeypatch.setattr(motor, "tiene_zscale", lambda: False)
    ejecutar.avisar_si_hdr(ctx, video)
    assert len(ctx.avisos) == 1 and "HDR" in ctx.avisos[0]
    # un vídeo normal no cambia
    monkeypatch.setattr(motor, "es_hdr", lambda v: False)
    assert ejecutar.con_sdr(ejecutar.FILTRO, video) == ejecutar.FILTRO

