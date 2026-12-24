"""F2-10: el avance que cuenta HyperFrames llega a la barra, y no ensucia el mensaje de error."""
import pytest

from comun import motor
from reelkit import ejecutar

KIT = '''import sys
print("$ hyperframes render")
print('  ████░░  25%  Starting frame capture')
print('@hf-progress {"code":"start_browsers","pct":25}')
print('@hf-progress {"code":"capture","done":9,"total":10,"pct":80}')
print('@hf-progress roto')
print("[INFO] ruido", file=sys.stderr)
print("AVISO: algo que contar")
sys.exit(int(sys.argv[1]))
'''


def test_el_avance_llega_y_la_salida_queda_limpia(tmp_path):
    (tmp_path / "reelkit.py").write_text(KIT, encoding="utf-8")
    vistos = []
    salida = ejecutar.correr_kit(tmp_path, ["0"], tmp_path, "render_fallido", "x", vistos.append)
    assert vistos == [0.25, 0.8]
    assert "AVISO: algo que contar" in salida and "$ hyperframes render" in salida
    assert "hf-progress" not in salida and "INFO" not in salida and "█" not in salida


def test_si_falla_da_el_error_del_motor(tmp_path):
    (tmp_path / "reelkit.py").write_text(KIT, encoding="utf-8")
    with pytest.raises(motor.ErrorMotor) as e:
        ejecutar.correr_kit(tmp_path, ["3"], tmp_path, "render_fallido", "No se pudo")
    assert e.value.codigo == "render_fallido"
