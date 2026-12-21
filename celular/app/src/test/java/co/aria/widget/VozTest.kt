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
