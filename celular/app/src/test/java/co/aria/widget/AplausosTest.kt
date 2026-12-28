package co.aria.widget

import org.junit.Assert.assertEquals
import org.junit.Test
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin
import kotlin.random.Random

class AplausosTest {
    private val hz = 16000
    private val azar = Random(7)

    /** Un cuarto con ruido de fondo de volumen [ruido]. */
    private fun cuarto(ms: Int, ruido: Int = 60) = DoubleArray(ms * hz / 1000) { azar.nextDouble(-1.0, 1.0) * ruido }
    /** Ruido blanco que se apaga: así suena un aplauso. [cola] = eco del cuarto. */
    private fun DoubleArray.aplauso(ms: Int, fuerza: Double = 14000.0, cola: Double = 0.012) = apply {
        val i0 = ms * hz / 1000
        for (i in 0 until hz / 4) if (i0 + i < size) this[i0 + i] += azar.nextDouble(-1.0, 1.0) * fuerza * exp(-i / hz.toDouble() / cola)
    }
    private fun DoubleArray.tono(ms: Int, dura: Int, f: Double, fuerza: Double, cae: Double = 1e9) = apply {
        val i0 = ms * hz / 1000
        for (i in 0 until dura * hz / 1000) if (i0 + i < size) this[i0 + i] += sin(2 * PI * f * i / hz) * fuerza * exp(-i / hz.toDouble() / cae)
    }
    private fun veces(x: DoubleArray): Int {
        val d = Aplausos(); val n = hz * Aplausos.MS / 1000; var r = 0
        for (k in 0 until x.size / n) if (d.paso(ShortArray(n) { x[k * n + it].coerceIn(-32768.0, 32767.0).toInt().toShort() }, n)) r++
        return r
    }

    @Test fun dosAplausos() = assertEquals(1, veces(cuarto(3000).aplauso(1000).aplauso(1400)))
    @Test fun lentosYRapidos() {
        assertEquals(1, veces(cuarto(3000).aplauso(1000).aplauso(1230)))
        assertEquals(1, veces(cuarto(3000).aplauso(1000).aplauso(1700)))
        assertEquals(1, veces(cuarto(4000).aplauso(1000).aplauso(1900))) // así los dio Juan
    }
    @Test fun deLejosYConEco() = assertEquals(1, veces(cuarto(3000).aplauso(1000, 7000.0, 0.05).aplauso(1400, 6000.0, 0.05)))
    @Test fun conElVentiladorPrendido() = assertEquals(1, veces(cuarto(4000, 400).aplauso(2000).aplauso(2400)))
    @Test fun unoSoloNo() = assertEquals(0, veces(cuarto(3000).aplauso(1000)))
    @Test fun tresOUnaOvacionNo() {
        assertEquals(0, veces(cuarto(4000).aplauso(1000).aplauso(1400).aplauso(1800)))
        val x = cuarto(6000); for (k in 0 until 14) x.aplauso(1000 + k * 300)
        assertEquals(0, veces(x))
    }
    @Test fun muySeparadosNo() = assertEquals(0, veces(cuarto(4000).aplauso(1000).aplauso(2200)))
    @Test fun dobleClicNo() = assertEquals(0, veces(cuarto(3000).aplauso(1000).aplauso(1110)))
    @Test fun teclearSuaveNo() {
        val x = cuarto(4000); for (k in intArrayOf(0, 400)) x.aplauso(1000 + k, 1500.0, 0.004)
        assertEquals(0, veces(x))
    }
    /** Teclear: muchos golpecitos agudos seguidos y, de pronto, dos teclas duras (medido con el teclado de Juan). */
    @Test fun teclearDuroNo() {
        val x = cuarto(6000, 600); for (k in 0 until 9) x.aplauso(2000 + k * 120, 3600.0 + 300 * (k % 3), 0.006)
        assertEquals(0, veces(x.aplauso(3250, 12000.0, 0.008).aplauso(3600, 12000.0, 0.008)))
    }
    @Test fun aplaudirDespuesDeTeclearSi() {
        val x = cuarto(8000, 600); for (k in 0 until 9) x.aplauso(1000 + k * 120, 3600.0, 0.006)
        assertEquals(1, veces(x.aplauso(5000).aplauso(5400)))
    }
    @Test fun golpesEnLaMesaNo() = assertEquals(0, veces(cuarto(3000).tono(1000, 200, 110.0, 16000.0, 0.03).tono(1400, 200, 110.0, 16000.0, 0.03)))
    @Test fun dosSilabasNo() = assertEquals(0, veces(cuarto(3000).tono(1000, 260, 900.0, 9000.0).tono(1450, 260, 900.0, 9000.0)))
    @Test fun dosVecesSeguidasCuentaDos() = assertEquals(2, veces(cuarto(8000).aplauso(1000).aplauso(1400).aplauso(5000).aplauso(5400)))
    @Test fun silencioTotalNoFalla() = assertEquals(0, veces(DoubleArray(hz * 2)))
    @Test fun despuesDeHablarSigueSirviendo() = assertEquals(1, veces(cuarto(9000).tono(500, 2500, 700.0, 5000.0).aplauso(7000).aplauso(7400)))
}
