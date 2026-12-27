package co.aria.widget

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class VozTest {
    private val ruido = 80.0
    private val voz = 3000.0

    /** Pasa [n] cuadros con el mismo nivel y devuelve la última decisión. */
    private fun Detector.pasar(nivel: Double, n: Int): Decision {
        var d = Decision.SEGUIR
        repeat(n) { if (d == Decision.SEGUIR) d = paso(nivel) }
        return d
    }

    private val cuadrosPorSeg = 1000 / Detector.CUADRO_MS

    @Test fun soloSilencioTerminaSinNada() {
        val d = Detector()
        assertEquals(Decision.SEGUIR, d.pasar(ruido, 5 * cuadrosPorSeg))
        assertEquals(Decision.NADA, d.pasar(ruido, 2 * cuadrosPorSeg))
    }

    @Test fun hablaYCallaTermina() {
        val d = Detector()
        d.pasar(ruido, 10)
        assertEquals(Decision.SEGUIR, d.pasar(voz, 2 * cuadrosPorSeg))
        assertEquals(Decision.SEGUIR, d.pasar(ruido, cuadrosPorSeg))
        assertEquals(Decision.LISTO, d.pasar(ruido, cuadrosPorSeg))
    }

    @Test fun pausaCortaNoCorta() {
        val d = Detector()
        d.pasar(ruido, 10)
        d.pasar(voz, cuadrosPorSeg)
        assertEquals(Decision.SEGUIR, d.pasar(ruido, cuadrosPorSeg * 7 / 10))
        assertEquals(Decision.SEGUIR, d.pasar(voz, cuadrosPorSeg))
    }

    @Test fun hablarSinParaTerminaEnElMaximo() {
        val d = Detector()
        assertEquals(Decision.SEGUIR, d.pasar(voz, 19 * cuadrosPorSeg))
        assertEquals(Decision.LISTO, d.pasar(voz, 2 * cuadrosPorSeg))
    }

    @Test fun golpeSueltoNoCuentaComoVoz() {
        val d = Detector()
        d.pasar(ruido, 10)
        d.pasar(voz, 1)
        assertEquals(Decision.NADA, d.pasar(ruido, 7 * cuadrosPorSeg))
    }

    // ---- el cuarto de Juan: un pito constante de 575 Hz (nivel ~450) y una voz que desde lejos llega a 1,3 veces eso ----
    private val pito = 450.0
    private val agudosPito = 45.0
    private fun Detector.cuarto(n: Int): Decision = pares(n) { pito + (it % 3) * 25 to agudosPito + (it % 4) * 6 }
    /** Voz bajita: en el volumen total casi no se nota; en los agudos sí. Cada 8 cuadros baja, como entre sílabas. */
    private fun Detector.vozBajita(n: Int): Decision = pares(n) { if (it % 8 == 7) 470.0 to 90.0 else 600.0 to 260.0 }
    private fun Detector.pares(n: Int, f: (Int) -> Pair<Double, Double>): Decision {
        var d = Decision.SEGUIR
        for (i in 0 until n) { if (d != Decision.SEGUIR) break; val (g, a) = f(i); d = paso(g, a) }
        return d
    }

    @Test fun vozBajitaConPitoDeFondoSeOye() {
        val d = Detector()
        assertEquals(Decision.SEGUIR, d.cuarto(cuadrosPorSeg))
        assertEquals(Decision.SEGUIR, d.vozBajita(2 * cuadrosPorSeg))
        assertTrue(d.hablo)
        assertEquals(Decision.LISTO, d.cuarto(2 * cuadrosPorSeg))
    }

    @Test fun hablarApenasSuenaElPitidoTambienSirve() {
        val d = Detector()
        d.vozBajita(cuadrosPorSeg * 3 / 2)
        assertEquals(Decision.LISTO, d.cuarto(3 * cuadrosPorSeg))
    }

    @Test fun elPitidoDeAriaNoCuentaComoVozNiSubeLaExigencia() {
        val d = Detector()
        d.pares(6) { 3000.0 to 2500.0 }
        assertEquals(Decision.SEGUIR, d.cuarto(3 * cuadrosPorSeg))
        assertTrue(!d.hablo)
        d.vozBajita(2 * cuadrosPorSeg)
        assertEquals(Decision.LISTO, d.cuarto(2 * cuadrosPorSeg))
    }

    @Test fun soloElPitoDelCuartoTerminaSinNada() = assertEquals(Decision.NADA, Detector().cuarto(7 * cuadrosPorSeg))

    @Test fun pasaAltoQuitaElPitoYDejaLosAgudos() {
        fun tono(f: Int) = ShortArray(16000) { (3000 * Math.sin(2 * Math.PI * f * it / 16000)).toInt().toShort() }
        assertTrue(PasaAlto(16000).nivel(tono(575), 16000) < 700.0)
        assertTrue(PasaAlto(16000).nivel(tono(2500), 16000) > 1900.0)
    }

    @Test fun reforzarSubeLoBajitoSinPasarse() {
        val bajito = ShortArray(16000) { if (it % 2 == 0) 500 else -500 }
        val r = reforzar(bajito)
        assertTrue(r.max() in 5000..32767)
        val fuerte = ShortArray(16000) { if (it % 2 == 0) 20000 else -20000 }
        assertEquals(20000, reforzar(fuerte).max().toInt())
        assertEquals(0, reforzar(ShortArray(100)).max().toInt())
    }

    @Test fun wavLlevaEncabezadoCorrecto() {
        val w = aWav(shortArrayOf(1, -1, 300), 16000)
        assertEquals(44 + 6, w.size)
        assertEquals("RIFF", String(w, 0, 4))
        assertEquals("WAVE", String(w, 8, 4))
        assertEquals("data", String(w, 36, 4))
        val le = { i: Int -> (w[i].toInt() and 0xff) or ((w[i + 1].toInt() and 0xff) shl 8) or ((w[i + 2].toInt() and 0xff) shl 16) or ((w[i + 3].toInt() and 0xff) shl 24) }
        assertEquals(16000, le(24))
        assertEquals(6, le(40))
        assertEquals(36 + 6, le(4))
        assertTrue(w[44] == 1.toByte() && w[45] == 0.toByte() && w[46] == 0xff.toByte() && w[47] == 0xff.toByte())
    }

    @Test fun nivelDeUnCuadro() {
        assertEquals(0.0, nivel(ShortArray(10), 10), 0.001)
        assertEquals(1000.0, nivel(ShortArray(10) { if (it % 2 == 0) 1000 else -1000 }, 10), 0.001)
    }
}
