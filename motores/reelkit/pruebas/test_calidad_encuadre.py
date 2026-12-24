"""F1-3 (24-dic): el control de calidad avisa si el marco corta la boca o los ojos. Medidas de dos reels reales del estilo 14."""
from __future__ import annotations

import json

import pytest

from recortar import reencuadre
from reelkit import calidad as q

MARCO = {"marco": {"tipo": "franjas", "alto": 0.48}, "scenes": []}


# (alto de la cara, ojos, boca) en px de 1920; el marco del estilo 14 va de 499 a 1421.
@pytest.mark.parametrize("alto, ojos, boca, corta", [
    (925, 1103, 1441, True), (1019, 1020, 1385, True), (1033, 1175, 1603, True),  # el reel con la boca cortada
    (940, 772, 1136, False), (967, 926, 1271, False), (781, 1077, 1300, False),
    (900, 520, 900, True), (900, 400, 800, True),  # los ojos, por arriba
])
def test_cuando_el_marco_corta_la_cara(alto, ojos, boca, corta):
    assert reencuadre.fuera_del_marco(alto, ojos, boca, 499, 1421) is corta


@pytest.mark.parametrize("fraccion, estado", [(0, "verde"), (0.0625, "verde"), (0.2, "ambar"), (0.34, "rojo"), (0.94, "rojo")])
def test_estado_encuadre(fraccion, estado):
    assert q.estado_encuadre(fraccion) == estado


def _medida(tmp_path, spec):
    (tmp_path / "spec.json").write_text(json.dumps(spec), encoding="utf-8")
    (tmp_path / "segments.json").write_text('{"speed": 1, "segments": [[0, 4]]}', encoding="utf-8")
    (tmp_path / "transcript.json").write_text('{"words": []}', encoding="utf-8")
    return {m["id"]: m for m in q.calcular(tmp_path / "reel.mp4", tmp_path)["medidas"]}.get("encuadre")


def test_la_boca_cortada_da_rojo_y_dice_que_hacer(tmp_path, monkeypatch):
    visto = []
    monkeypatch.setattr(reencuadre, "cara_cortada", lambda video, modelo, a, b: visto.append((a, b)) or 0.94)
    m = _medida(tmp_path, MARCO)
    assert visto == [(499, 1421)]
    assert m["estado"] == "rojo" and m["texto_es"] == "El marco corta la cara en el 94 % del vídeo." and m["arreglo_es"]
    assert m["texto_en"] == "The frame cuts the face in 94 % of the video."


def test_sin_ver_ninguna_cara_no_dice_que_este_bien(tmp_path, monkeypatch):
    monkeypatch.setattr(reencuadre, "cara_cortada", lambda *a: None)
    assert _medida(tmp_path, MARCO)["estado"] == "sin_medir"


@pytest.mark.parametrize("spec", [{"scenes": []}, {**MARCO, "scenes": [{"id": "a", "start": 0}]}])
def test_sin_marco_no_se_mide(tmp_path, spec):
    assert _medida(tmp_path, spec) is None
