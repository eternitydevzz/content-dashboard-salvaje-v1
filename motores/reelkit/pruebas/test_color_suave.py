"""F1-2 (fase 3 de la auditoría, 24-dic): el color de un reel copiado no estropea la piel de otro vídeo."""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from test_estilo_replica import estilo

INCLUIDOS = sorted((Path(__file__).resolve().parents[3] / "estilos-incluidos").glob("*/spec.json"))


@pytest.mark.parametrize("ruta", INCLUIDOS, ids=lambda p: p.parent.name)
def test_los_estilos_incluidos_solo_dan_un_toque(ruta):
    v = estilo.leer(json.loads(ruta.read_text(encoding="utf-8")))["video"]
    assert 0.9 <= v["brightness"] <= 1.1 and 0.9 <= v["contrast"] <= 1.1 and 0.85 <= v["saturation"] <= 1.15


def test_lo_suave_queda_igual_y_el_blanco_y_negro_se_respeta():
    v = estilo.leer({"look": {"video": {"brightness": 1.05, "contrast": 0.95, "saturation": 0}}})["video"]
    assert (v["brightness"], v["contrast"], v["saturation"]) == (1.05, 0.95, 0)
