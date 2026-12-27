"""Q1: control de calidad del reel (motores/reelkit/calidad.py).

Umbrales de la tabla Q1 de docs/CALIDAD-MOTOR-2026-12-13.md. El control nunca bloquea: si una medida no se puede
calcular, sale con estado «sin_medir» y el reel se entrega igual.
"""
from __future__ import annotations

import json
import subprocess

import jsonschema
import pytest

from pathlib import Path

from conftest import MOTORES, ejecutar_motor, esquema, hace_falta
from test_cortes import archivos, kit  # noqa: F401 - fixtures

from reelkit import calidad as q


# ------------------------------------------------------------------ umbrales

@pytest.mark.parametrize("s, estado", [(15, "verde"), (30, "verde"), (45, "verde"), (12, "ambar"), (50, "ambar"),
                                       (60, "ambar"), (61, "rojo"), (9.9, "rojo")])
def test_duracion(s, estado):
    assert q.estado_duracion(s) == estado


@pytest.mark.parametrize("n, total, dur, estado", [(0, 0, 30, "verde"), (1, 0.5, 30, "ambar"), (2, 0.8, 30, "rojo"),
                                                   (1, 1.0, 30, "rojo")])  # 1 s de 30 = 3,3 % > 3 %
def test_silencios(n, total, dur, estado):
    assert q.estado_silencios(n, total, dur) == estado


@pytest.mark.parametrize("s, estado", [(0.1, "verde"), (0.30, "verde"), (0.4, "ambar"), (0.5, "ambar"), (0.51, "rojo")])
def test_hueco_maximo(s, estado):
    assert q.estado_hueco(s) == estado


@pytest.mark.parametrize("v, estado", [(3.0, "verde"), (2.8, "verde"), (2.5, "ambar"), (2.3, "ambar"), (2.2, "rojo")])
def test_ritmo(v, estado):
    assert q.estado_ritmo(v) == estado


@pytest.mark.parametrize("s, estado", [(0.0, "verde"), (0.4, "verde"), (0.7, "ambar"), (1.0, "ambar"), (1.2, "rojo")])
def test_primera_palabra(s, estado):
    assert q.estado_primera(s) == estado


@pytest.mark.parametrize("n, estado", [(8, "verde"), (6, "verde"), (4, "ambar"), (3, "ambar"), (2, "rojo")])
def test_palabras_en_3_s(n, estado):
    assert q.estado_palabras_3s(n) == estado


@pytest.mark.parametrize("palabra, estado", [("Y", "rojo"), ("entonces,", "rojo"), ("Bueno", "rojo"), ("Hoy", "verde"),
                                             ("", "verde")])
def test_conector_inicial(palabra, estado):
    assert q.estado_conector(palabra) == estado


@pytest.mark.parametrize("t, estado", [(0.0, "verde"), (0.5, "verde"), (2.0, "ambar"), (None, "rojo")])
def test_gancho(t, estado):
    assert q.estado_gancho(t) == estado


@pytest.mark.parametrize("f, estado", [(0.9, "verde"), (0.85, "verde"), (0.75, "ambar"), (0.69, "rojo")])
def test_cobertura(f, estado):
    assert q.estado_cobertura(f) == estado


@pytest.mark.parametrize("n, dur, estado", [(5, 30, "verde"), (6, 30, "verde"), (2, 30, "ambar"), (0, 30, "rojo")])
def test_resaltadas(n, dur, estado):
    assert q.estado_resaltadas(n, dur) == estado


@pytest.mark.parametrize("s, estado", [(2.0, "verde"), (3.5, "verde"), (5.0, "ambar"), (6.5, "rojo")])
def test_cambio_visual(s, estado):
    assert q.estado_cambio_visual(s) == estado


@pytest.mark.parametrize("palabra, inicio, pantalla, dur, estado", [
    ("GRATIS", 25.0, 5.0, 30.0, "verde"),
    ("PALABRA", 25.0, 5.0, 30.0, "rojo"),
    ("GRATIS", 25.0, 0.8, 30.0, "rojo"),
    ("DOS PALABRAS", 25.0, 5.0, 30.0, "ambar"),
    ("SUPERCALIFRAGIL", 25.0, 5.0, 30.0, "ambar"),
    ("GRATIS", 10.0, 20.0, 30.0, "ambar"),       # empieza antes del 70 %
    ("GRATIS", 28.5, 1.5, 30.0, "ambar"),        # menos de 2 s en pantalla
    (None, None, None, 30.0, "rojo"),            # sin cierre
])
def test_cierre(palabra, inicio, pantalla, dur, estado):
    assert q.estado_cierre(palabra, inicio, pantalla, dur) == estado


@pytest.mark.parametrize("lufs, pico, estado", [(-14, -1.5, "verde"), (-16, -1, "verde"), (-13, -2, "verde"),
                                                (-14, -0.5, "ambar"), (-18, -3, "ambar"), (-21, -3, "rojo"),
                                                (-9, -1, "rojo")])
def test_volumen(lufs, pico, estado):
    assert q.estado_volumen(lufs, pico) == estado


def test_semaforo():
    m = lambda e: {"estado": e}  # noqa: E731
    assert q.semaforo([m("verde"), m("verde")]) == "verde"
    assert q.semaforo([m("verde"), m("sin_medir")]) == "verde"
    assert q.semaforo([m("verde"), m("ambar")]) == "ambar"
    assert q.semaforo([m("ambar"), m("rojo"), m("verde")]) == "rojo"


def test_al_reloj_del_reel():
    segs = [[1.0, 3.0], [5.0, 9.0]]
    assert q.al_reel(0.5, segs, 1.0) == 0.0
    assert q.al_reel(2.0, segs, 1.0) == 1.0
    assert q.al_reel(4.0, segs, 1.0) == 2.0
    assert q.al_reel(6.0, segs, 2.0) == 1.5


def test_palabras_fuera_del_montaje_no_cuentan(tmp_path):
    """Prueba real del 14-dic (edición 7): «Ok,» (0,15 s, duración 0) cae antes del primer tramo; su audio está
    cortado. No es la primera palabra del Reel ni cuenta en las demás medidas de palabras."""
    (tmp_path / "spec.json").write_text(json.dumps({"captions": {"highlight": []}}), encoding="utf-8")
    (tmp_path / "segments.json").write_text(json.dumps({"speed": 1.0, "segments": [[4.0, 10.0]]}), encoding="utf-8")
    palabras = [{"text": "Ok,", "start": 0.15, "end": 0.15}, {"text": "listo", "start": 1.0, "end": 2.0},
                {"text": "Escúchame", "start": 4.2, "end": 4.9}, {"text": "bien", "start": 4.9, "end": 5.3},
                {"text": "fuera", "start": 11.0, "end": 11.5}]
    (tmp_path / "transcript.json").write_text(json.dumps({"words": palabras}), encoding="utf-8")
    res = {m["id"]: m for m in q.calcular(tmp_path / "no-existe.mp4", tmp_path)["medidas"]}
    assert res["primera_palabra"]["valor"] == 0.2
    assert "Escúchame" in res["conector"]["texto_es"]
    assert res["palabras_3s"]["valor"] == 2


def test_un_estilo_copiado_no_se_mide_por_lo_que_no_lleva():
    """F1-3: rojo por «Palabras resaltadas: 0» en un estilo que no resalta, y por la voz en uno de texto y música."""
    assert q.no_aplican({"captions": {}}) == set()
    assert q.no_aplican({"modo": "identico", "look": {"caption": {}}}) == {"resaltadas"}
    musical = {"modo": "identico", "formato": "texto_musica", "audio": {"voz": "silenciar"}}
    assert "ritmo" in q.no_aplican({**musical, "music": "m.mp3"})
    assert "ritmo" not in q.no_aplican(musical)  # sin canción la voz se queda


def test_un_pico_alto_se_dice_como_pico(tmp_path, monkeypatch):
    monkeypatch.setattr(q, "medir_volumen", lambda _v: (-14.1, -0.4))
    m = q.calcular(tmp_path / "no.mp4", tmp_path)["medidas"][-1]
    assert m["id"] == "volumen" and m["estado"] == "ambar" and "pico" in m["texto_es"] and "−14 LUFS" not in m["arreglo_es"]


def test_palabra_que_cruza_el_borde_de_un_tramo_cuenta():
    assert [w["text"] for w in q.palabras_montadas(
        [{"text": "a", "start": 3.8, "end": 4.3}, {"text": "b", "start": 4.0, "end": 4.0}, {"text": "c", "start": 3.0, "end": 3.9}],
        [[4.0, 10.0]])] == ["a", "b"]


# ------------------------------------------------------------------ una medida que falla no bloquea

def test_una_medida_que_falla_queda_sin_medir(tmp_path):
    """Sin reel ni proyecto legibles, todas las medidas salen «sin_medir» y no se lanza nada."""
    res = q.calcular(tmp_path / "no-existe.mp4", tmp_path)
    assert res["semaforo"] in ("verde", "ambar", "rojo")
    assert res["medidas"] and all(m["estado"] == "sin_medir" for m in res["medidas"])
    for m in res["medidas"]:
        assert set(m) == {"id", "valor", "estado", "texto_es", "texto_en", "arreglo_es"}


# ------------------------------------------------------------------ integración

def test_el_motor_escribe_calidad_json(crear_trabajo, archivos, kit):  # noqa: F811
    hace_falta("ffmpeg", "ffprobe")
    entrada = crear_trabajo("reelkit", archivos)
    proc, res = ejecutar_motor("reelkit", entrada, {"MCLIPS_REELKIT": str(kit)})
    assert res["estado"] == "ok", (proc.stderr, res)
    jsonschema.validate(res, esquema("resultado.schema.json"))
    calidad = res["datos"]["calidad"]
    assert calidad["semaforo"] in ("verde", "ambar", "rojo")
    ids = [m["id"] for m in calidad["medidas"]]
    assert ids == ["duracion", "silencios", "hueco_maximo", "ritmo", "primera_palabra", "palabras_3s", "conector",
                   "gancho", "cobertura", "resaltadas", "cambio_visual", "cierre", "texto_cara", "volumen"]
    por_id = {m["id"]: m for m in calidad["medidas"]}
    assert por_id["duracion"]["estado"] == "rojo" and abs(por_id["duracion"]["valor"] - 8 / 1.08) < 0.3
    assert por_id["silencios"]["estado"] == "verde"            # el tono no para
    assert por_id["primera_palabra"]["estado"] == "verde"      # «Hola» a 0,1 s
    assert por_id["gancho"]["estado"] == "rojo"                # sin hook ni teaser
    assert por_id["cierre"]["estado"] == "rojo"                # el spec de prueba no tiene cierre
    assert por_id["volumen"]["estado"] != "sin_medir"
    for m in calidad["medidas"]:
        assert m["texto_es"] and m["texto_en"]
        assert (m["arreglo_es"] == "") == (m["estado"] in ("verde", "sin_medir")), m
    en_disco = json.loads((entrada.parent / "salida" / "calidad.json").read_text(encoding="utf-8"))
    assert en_disco == calidad
    assert "salida/calidad.json" in [a["ruta"] for a in res["archivos"]]


def test_volumen_medido_con_ebur128(tmp_path):
    """Dos tonos, uno 20 dB más bajo: ebur128 da 20 LU de diferencia y el pico baja lo mismo."""
    hace_falta("ffmpeg")
    medidas = []
    for db in (0, -20):
        ruta = tmp_path / f"tono{db}.m4a"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
                        "-af", f"volume={db}dB", "-c:a", "aac", str(ruta)], check=True)
        medidas.append(q.medir_volumen(ruta))
    (l0, p0), (l1, p1) = medidas
    assert -30 < l0 < -15 and p0 < -10
    assert abs((l0 - l1) - 20) < 1.5 and abs((p0 - p1) - 20) < 1.5


@pytest.mark.render
@pytest.mark.lento
def test_render_real_corto_da_calidad_json(crear_trabajo, tmp_path):
    """F9 «hecho cuando»: render de verdad (kit copiado + HyperFrames, ~30 s) de un vídeo sintético de ~12 s con voz de
    `say` y el estilo de serie: sale calidad.json con el semáforo, el volumen normalizado y el énfasis automático."""
    hace_falta("ffmpeg", "ffprobe", "npx", "say")
    if not list((Path.home() / ".cache" / "hyperframes" / "chrome").glob("*/*")):
        pytest.skip("HyperFrames no tiene su Chromium en ~/.cache/hyperframes/chrome (la primera vez lo descarga)")
    texto = ("Eh, hoy te cuento tres trucos para grabar mejor. Primero, luz de frente. Segundo, frases cortas. "
             "Tercero, mira a la cámara. Y es gratis. Comenta GUIA y te lo mando.")
    voz = tmp_path / "voz.aiff"
    subprocess.run(["say", "-v", "Paulina", "-o", str(voz), texto], check=True)
    clip = tmp_path / "clip.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=540x960:rate=30", "-i", str(voz),
                    "-shortest", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac",
                    str(clip)], check=True)
    dur = q.duracion_s(clip)
    palabras = texto.split()
    paso = (dur - 0.4) / len(palabras)
    tr = tmp_path / "transcripcion.json"
    tr.write_text(json.dumps({"palabras": [{"texto": w, "inicio": round(0.2 + i * paso, 3),
                                            "fin": round(0.2 + (i + 0.85) * paso, 3)} for i, w in enumerate(palabras)]},
                             ensure_ascii=False), encoding="utf-8")
    spec = json.loads((MOTORES / "reelkit" / "estilos" / "maestria" / "spec.json").read_text(encoding="utf-8"))
    spec["cta"]["keyword"] = "GUIA"
    ruta_spec = tmp_path / "spec.json"
    ruta_spec.write_text(json.dumps(spec, ensure_ascii=False), encoding="utf-8")
    entrada = crear_trabajo("reelkit", {"video": clip, "transcripcion": tr, "spec": ruta_spec}, {"velocidad": 1.1})
    proc, res = ejecutar_motor("reelkit", entrada, {"MCLIPS_REELKIT": ""})
    assert res["estado"] == "ok", (proc.stderr[-2000:], res["error"])
    calidad = json.loads((entrada.parent / "salida" / "calidad.json").read_text(encoding="utf-8"))
    assert calidad["semaforo"] in ("verde", "ambar", "rojo") and calidad == res["datos"]["calidad"]
    por_id = {m["id"]: m for m in calidad["medidas"]}
    assert por_id["volumen"]["estado"] == "verde", por_id["volumen"]
    assert por_id["conector"]["valor"] == "hoy"            # «Eh,» fuera (Q3)
    assert por_id["resaltadas"]["valor"] >= 1               # Q2
    assert por_id["cierre"]["estado"] == "verde", por_id["cierre"]
    assert all(m["estado"] != "sin_medir" for m in calidad["medidas"]), calidad


def test_f7_31_un_video_completo_de_61_a_90_s_no_sale_en_rojo_solo_por_durar():
    assert q.estado_duracion(75) == q.ROJO  # un clip normal de 75 s, sí
    assert q.estado_duracion(75, completo=True) != q.ROJO
    assert q.estado_duracion(95, completo=True) == q.ROJO  # pasado el tope del vídeo completo, también
    assert q.estado_duracion(30, completo=True) == q.VERDE


# ------------------------------------------------------------------ fase 4.2: texto sobre la cara (con números, sin vídeo)
def test_texto_sobre_cara_verde_si_no_la_toca():
    # cara de 600 a 1000; rótulo arriba y subtítulos abajo
    assert q.texto_sobre_cara((600, 1000), [(300, 450), (1300, 1400)]) == (0, q.VERDE)


def test_texto_sobre_cara_rojo_si_tapa_ojos_o_boca():
    # ojos y boca: de 700 a 940 (25 %–85 % de la cara). Un subtítulo de 800 a 900 tapa 100 px.
    assert q.texto_sobre_cara((600, 1000), [(300, 450), (800, 900)]) == (100, q.ROJO)


def test_texto_sobre_cara_ambar_si_solo_roza_la_frente_o_la_barbilla():
    assert q.texto_sobre_cara((600, 1000), [(560, 680)])[1] == q.AMBAR  # frente
    assert q.texto_sobre_cara((600, 1000), [(960, 1100)])[1] == q.AMBAR  # barbilla


def test_textos_del_reel_lee_la_posicion_final_del_html():
    index = '<div id="rotulo" class="clip" style="position:absolute;top:300px;left:60px"></div><style>#rotulo-t { display:inline-block; font-size:60px; }</style>'
    caps = ".cap, .cap.solo { top:auto; bottom:735px; }\n.cap, .cap.solo { top:auto; bottom:500px; }\n.cap .in, .cap.solo .in { font-size:100px; font-weight:900; }"
    assert q.textos_del_reel(index, caps) == [(300.0, 300 + 60 * 1.15 * 2), (1920 - 500 - 120, 1420.0)]
    assert q.textos_del_reel("", "") == []


def test_sin_cara_medida_queda_sin_medir_nunca_verde(tmp_path):
    # Sin detector (o sin cara) el motor no pone spec.cara: la medida sale «sin medir».
    import json

    (tmp_path / "spec.json").write_text(json.dumps({"scenes": []}), encoding="utf-8")
    (tmp_path / "segments.json").write_text(json.dumps({"speed": 1, "segments": [[0, 5]]}), encoding="utf-8")
    (tmp_path / "transcript.json").write_text(json.dumps({"words": []}), encoding="utf-8")
    m = {x["id"]: x for x in q.calcular(tmp_path / "no-hay.mp4", tmp_path)["medidas"]}["texto_cara"]
    assert m["estado"] == q.SIN_MEDIR
