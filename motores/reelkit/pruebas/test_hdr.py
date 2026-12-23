"""F2-11: un vídeo HDR (iPhone, HLG) dentro del reel hacía que HyperFrames exportara todo en HEVC HDR, varias veces más
lento. Todo lo que entra al proyecto queda en color normal (bt709)."""
from __future__ import annotations

import subprocess
import sys
import types

import pytest

from conftest import MOTORES, hace_falta

sys.path.insert(0, str(MOTORES))
from comun import motor  # noqa: E402
from reelkit import ejecutar as reelkit  # noqa: E402


def video(ruta, trc=18):
    """2 s etiquetados en el propio flujo H.264 (18 = HLG, 16 = PQ, 1 = normal)."""
    prim = 1 if trc == 1 else 9
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=180x320:rate=30:duration=2",
                    "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-bsf:v",
                    f"h264_metadata=colour_primaries={prim}:transfer_characteristics={trc}:matrix_coefficients={prim}",
                    "-c:a", "aac", str(ruta)], check=True)
    return ruta


def color(ruta):
    return subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                           "stream=color_transfer,color_primaries", "-of", "csv=p=0", str(ruta)],
                          capture_output=True, text=True, check=True).stdout.strip().strip(",")


@pytest.mark.parametrize("con_zscale", [True, False])
@pytest.mark.parametrize("trc", [18, 16])
def test_el_broll_hdr_entra_en_color_normal(tmp_path, monkeypatch, trc, con_zscale):
    hace_falta("ffmpeg", "ffprobe")
    if con_zscale and not motor.tiene_zscale():
        pytest.skip("este ffmpeg no trae zscale")
    monkeypatch.setattr(motor, "tiene_zscale", lambda: con_zscale)
    reelkit.copiar_broll({"broll_0": video(tmp_path / "hdr.mp4", trc)}, tmp_path)
    salida = tmp_path / "assets" / "broll" / "broll_0.mp4"
    assert not motor.es_hdr(salida)
    assert color(salida) == "bt709,bt709"
    assert abs(motor.duracion_imagen_s(salida) - 2) < 0.1


def test_el_broll_normal_se_copia_tal_cual(tmp_path):
    hace_falta("ffmpeg", "ffprobe")
    origen = video(tmp_path / "sdr.mp4", 1)
    reelkit.copiar_broll({"broll_0": origen}, tmp_path)
    assert (tmp_path / "assets" / "broll" / "broll_0.mp4").read_bytes() == origen.read_bytes()


def test_el_clip_hdr_se_prepara_en_color_normal(tmp_path):
    hace_falta("ffmpeg", "ffprobe")
    (tmp_path / "assets").mkdir()
    rk = types.SimpleNamespace(detect_speech=lambda *_a, **_k: [[0.0, 2.0]])
    assert reelkit.preparar_video(rk, video(tmp_path / "hdr.mp4"), tmp_path, 1.0) == 1
    assert color(tmp_path / "assets" / "talk_tight.mp4") == "bt709,bt709"
