"""F1-11 (fase 2 de la auditoría, 23-dic): los ganchos de las 5 versiones, enteros y fuera de la cara."""
from __future__ import annotations

import re

import pytest

from versiones import ejecutar as v

VOZ = ("18.875 dólares es lo que hice en siete días con mi agencia de AI vendiendo aquí en Estados Unidos y en este vídeo "
       "te voy a mostrar los sistemas exactos que utilicé para que los puedas copiar.")
R = {"escala": 1.0, "velocidad": 1.0}


@pytest.mark.parametrize("aspecto", ["maestria", "classic"])
def test_cinco_ganchos_distintos_enteros_y_sin_puntos(aspecto):
    g = v.ganchos_de_titulo(VOZ, "es", aspecto, de_voz=True)
    assert len(set(g)) == 5 and not any("…" in x for x in g)
    assert all(v._cabe(x, aspecto) for x in g)
    if aspecto == "maestria":
        assert g[0] == "18.875 dólares es lo que hice en siete días"


def test_el_titulo_que_escribe_la_persona_no_se_recorta_a_60():
    t = "Los tres errores que cometí al vender mi primera casa en Miami sin tener experiencia"
    assert v.ganchos_de_titulo(t)[0] == t


def _y(grafo):
    alto = int(re.search(r"\[1:v\]scale=\d+:(\d+)", grafo).group(1))
    return int(re.search(r"\[t\]overlay=\d+:(\d+)", grafo).group(1)), alto


@pytest.mark.parametrize("formato", ["titulo_subrayado", "vertical_completo", "titulo_desaparece"])
def test_el_titulo_va_encima_o_debajo_de_la_cara(formato):
    y, alto = _y(v.filtro(formato, R, 1080, 1920, (800, 400), cara=(0.2, 0.5)))
    assert y + alto <= 384 or y >= 960


def test_con_subtitulos_quemados_no_baja_y_si_no_cabe_solo_sale_al_principio():
    grafo = v.filtro("vertical_completo", R, 1080, 1920, (800, 500), tapado=[(0.0, 2.0)], cara=(0.1, 0.5))
    assert "between(t,2.000,5.000)" in grafo


def test_en_franjas_cuenta_la_cara_encogida():
    y, alto = _y(v.filtro("franjas_titulo", R, 1080, 1920, (800, 420), cara=(0.1, 0.5)))
    assert y + alto <= 230 + 0.1 * 1459


def test_sin_cara_todo_igual_que_antes():
    assert _y(v.filtro("vertical_completo", R, 1080, 1920, (800, 400))) == (268, 400)
