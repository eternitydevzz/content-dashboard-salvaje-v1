"""Carrusel gratis con la plantilla de la marca (B3): `motores/carrusel/plantilla.py`, sin Codex y sin red."""
from __future__ import annotations

import socket

import pytest
from PIL import Image

from carrusel import plantilla
from comun import letras

MARCA = {"handle": "@marca.prueba", "azul": "#1A79FB"}
SLIDES = [{"texto": "Tres pasos para ordenar tu semana de trabajo sin perder la cabeza"},
          {"titular": "Paso 1", "texto": "Apunta todo lo pendiente en una sola lista."},
          {"texto": "Comenta GUIA y te mando la plantilla completa hoy mismo."}]


def test_cada_slide_sale_a_1080x1350(tmp_path):
    avisos = plantilla.renderizar(SLIDES, MARCA, tmp_path)
    assert avisos == []
    for n in (1, 2, 3):
        with Image.open(tmp_path / f"{n}.png") as im:
            assert im.size == (1080, 1350)


def test_avisa_si_el_texto_desborda_la_caja(tmp_path):
    largo = [{"texto": "palabra " * 400}, {"texto": "corto"}]
    avisos = plantilla.renderizar(largo, MARCA, tmp_path)
    assert len(avisos) == 1 and "1" in avisos[0]
    with Image.open(tmp_path / "1.png") as im:
        assert im.size == (1080, 1350)


def test_titulo_y_texto_no_se_pegan():
    """F3-1: «respondes tarde Si tardas…» salía todo seguido."""
    b = plantilla._bloques({"texto": "Error 1: respondes tarde", "debajo": "Si tardas, habló con otro."}, False)
    assert [x[0] for x in b] == ["Error 1: respondes tarde", "Si tardas, habló con otro."]
    assert b[0][1] > b[1][1]


@pytest.mark.skipif(not plantilla._letra_emoji(), reason="sin letra de emojis en este equipo")
def test_los_emojis_se_pintan_de_color(tmp_path):
    """F3-5: salían como cajas. El fuego es naranja: hay píxeles que no son ni tinta, ni fondo, ni acento."""
    plantilla.renderizar([{"texto": "a"}, {"titular": "Esto 🔥 va 👩‍💻 1️⃣ bien"}], {"azul": "#1A79FB"}, tmp_path)
    with Image.open(tmp_path / "2.png") as im:
        rojizos = sum(n for n, (r, g, b) in im.convert("RGB").getcolors(1 << 24) if r > 200 and b < 90)
    assert rojizos > 300
    assert [p for p, e in plantilla._partes("va 👩‍💻 1️⃣ 🇲🇽") if e] == ["👩‍💻", "1️⃣", "🇲🇽"]


def test_cero_peticiones_de_red(tmp_path, monkeypatch):
    def sin_red(*_a, **_k):
        raise AssertionError("el carrusel con plantilla abrió la red")
    monkeypatch.setattr(socket.socket, "connect", sin_red)
    monkeypatch.setattr(socket, "create_connection", sin_red)
    monkeypatch.setattr(socket, "getaddrinfo", sin_red)
    plantilla.renderizar(SLIDES, MARCA, tmp_path)
    assert "http" not in open(plantilla.__file__, encoding="utf-8").read()


def test_solo_letras_del_repo(tmp_path):
    assert plantilla.ruta_letra("Inter", 900).is_relative_to(letras.CARPETA)
    with pytest.raises(KeyError):
        plantilla.ruta_letra("Comic Sans", 400)


def test_pone_el_logo_y_el_color_de_la_marca(tmp_path):
    logo = tmp_path / "logo.png"
    Image.new("RGBA", (200, 100), (255, 0, 0, 255)).save(logo)
    plantilla.renderizar(SLIDES[:1], {"azul": "#00AA00"}, tmp_path / "s", logo=logo)
    with Image.open(tmp_path / "s" / "1.png") as im:
        im = im.convert("RGB")
        assert im.getpixel((5, 5)) == (0, 170, 0)  # portada con el color de la marca
        assert (255, 0, 0) in {c for _, c in im.getcolors(1 << 20)}  # el logo está


def test_color_que_no_es_hex_usa_el_azul_por_defecto(tmp_path):
    plantilla.renderizar(SLIDES[:1], {"azul": "rojo; rm"}, tmp_path)
    with Image.open(tmp_path / "1.png") as im:
        assert im.convert("RGB").getpixel((5, 5)) == (0x1A, 0x79, 0xFB)


def test_una_palabra_mas_ancha_que_la_caja_se_parte_y_no_se_sale(tmp_path):
    """Revisión final B3: una URL larga no baja el titular a la mínima ni se dibuja fuera del borde, ni lleva «…»."""
    url = "https://www.ejemplo-de-una-direccion-muy-larga.com/una/ruta/que/no/cabe/en/una/linea"
    avisos = plantilla.renderizar([{"titular": "Mira esto", "texto": url}], MARCA, tmp_path)
    assert avisos == []
    letra = plantilla.ImageFont.truetype(str(plantilla.ruta_letra("Inter", 400)), 60)
    lineas = plantilla._lineas(url, letra, 400)
    assert len(lineas) > 1 and "".join(lineas) == url
    assert all(letra.getlength(l) <= 400 for l in lineas)
