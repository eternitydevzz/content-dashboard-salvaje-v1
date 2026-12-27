"""F2-20: reelkit y versiones también avisan cuando falta el detector de caras (antes solo lo decía recortar): sin él los
textos van a la altura de siempre y pueden tapar la cara, y nadie lo sabía."""
from __future__ import annotations

import pytest


class Ctx:
    def __init__(self):
        self.avisos = []

    def aviso(self, texto):
        self.avisos.append(texto)


@pytest.mark.parametrize("modulo", ["reelkit.ejecutar", "versiones.ejecutar"])
def test_sin_modelo_sale_el_aviso(modulo, tmp_path, monkeypatch):
    import importlib

    monkeypatch.setenv("MCLIPS_YUNET_MODELO", str(tmp_path / "no-existe.onnx"))
    ctx = Ctx()
    importlib.import_module(modulo).avisar_sin_detector(ctx)
    assert len(ctx.avisos) == 1
    assert ctx.avisos[0].startswith("No está el detector de caras")
    assert "cara" in ctx.avisos[0].split(":", 1)[1]  # dice qué pasa por no tenerlo


@pytest.mark.parametrize("modulo", ["reelkit.ejecutar", "versiones.ejecutar"])
def test_con_modelo_no_sale_aunque_no_haya_cara(modulo, tmp_path, monkeypatch):
    import importlib

    # El modelo está; que en el plano no salga nadie no es un fallo del detector: no se avisa.
    modelo = tmp_path / "modelo.onnx"
    modelo.write_bytes(b"x")
    monkeypatch.setenv("MCLIPS_YUNET_MODELO", str(modelo))
    ctx = Ctx()
    importlib.import_module(modulo).avisar_sin_detector(ctx)
    assert ctx.avisos == []
