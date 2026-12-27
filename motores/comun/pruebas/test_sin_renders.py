"""Regla del dueño (2026-12-26): las pruebas no renderizan. Ni HyperFrames ni Blender, salvo con MCLIPS_CON_RENDER=1.

Dos barreras, las dos en motores/conftest.py:
  1. la marca `render`: la prueba que renderiza de verdad se salta;
  2. si una prueba SIN marca intenta `hyperframes … render` o abrir Blender, el programa no arranca y la prueba falla.
Aquí no se renderiza nada: se llama a los programas de pega que pone la barrera.
"""
from __future__ import annotations

import os
import shutil
import subprocess

import pytest

import conftest

pytestmark = pytest.mark.skipif(not conftest.SIN_RENDER, reason="con MCLIPS_CON_RENDER=1 no hay barrera que probar")


def olvidar(antes: int) -> None:
    """Deja el registro como estaba: el intento de esta prueba es a propósito y no debe hacerla fallar."""
    with open(os.environ["MCLIPS_RENDER_INTENTOS"], "r+", encoding="utf-8") as f:
        f.truncate(antes)


def test_hyperframes_render_no_arranca_y_queda_apuntado():
    if not os.environ.get("MCLIPS_NPX_REAL"):
        pytest.skip("falta el programa npx")
    antes = conftest.renders_intentados()
    proc = subprocess.run(["npx", "--yes", "hyperframes@0.10.10", "render", ".", "-o", "x.mp4"], capture_output=True, text=True)
    despues = conftest.renders_intentados()
    olvidar(antes)
    assert proc.returncode == conftest.SALIDA_BLOQUEADO
    assert "MCLIPS_CON_RENDER=1" in proc.stderr
    assert despues > antes  # con esto, la prueba que lo intentó falla al acabar (ver _sin_renders)


def test_npx_sin_render_sigue_siendo_el_de_verdad():
    if not os.environ.get("MCLIPS_NPX_REAL"):
        pytest.skip("falta el programa npx")
    antes = conftest.renders_intentados()
    proc = subprocess.run(["npx", "--version"], capture_output=True, text=True)
    assert proc.returncode == 0 and proc.stdout.strip()[0].isdigit()
    assert conftest.renders_intentados() == antes


def test_blender_no_arranca_y_queda_apuntado():
    antes = conftest.renders_intentados()
    proc = subprocess.run([os.environ["MCLIPS_BLENDER"], "-b", "--factory-startup"], capture_output=True, text=True)
    despues = conftest.renders_intentados()
    olvidar(antes)
    assert proc.returncode == conftest.SALIDA_BLOQUEADO
    assert despues > antes


def test_el_blender_de_la_barrera_no_es_el_del_equipo():
    assert shutil.which("blender") is None or os.environ["MCLIPS_BLENDER"] != shutil.which("blender")
    assert "Blender.app" not in os.environ["MCLIPS_BLENDER"]


@pytest.mark.render
def test_una_prueba_con_la_marca_render_solo_corre_si_se_pide():
    assert os.environ.get("MCLIPS_CON_RENDER") == "1"
