package co.aria.widget

import kotlin.math.sqrt

/** Qué hacer después de cada pedacito de audio. */
enum class Decision { SEGUIR, LISTO, NADA }

/**
 * Decide cuándo Juan terminó de hablar, con dos medidas de cada cuadro de [CUADRO_MS] ms: el volumen total y el de los agudos
 * (ver [PasaAlto]). Desde lejos la voz llega casi igual de fuerte que el pito de los ventiladores del PC (575 Hz), pero en los
 * agudos le gana por mucho. Es voz lo que sobresale del ruido del lugar en cualquiera de las dos.
 * En cada cuadro se vuelve a mirar todo lo oído: si Juan habló apenas sonó el pitido, el ruido de verdad solo se conoce después.
 * Termina tras un silencio de [SILENCIO_MS]; a los [ESPERA_MS] sin voz clara, NADA, o LISTO si algo se alcanzó a oír (que decida
 * quien transcribe: es mejor que un "no te escuché"); o al llegar a [MAXIMO_MS].
 */
class Detector {
    companion object {
        const val CUADRO_MS = 30
        const val SILENCIO_MS = 1100
        const val ESPERA_MS = 6000
        const val MAXIMO_MS = 20000
        private const val ARRANQUE_MS = 390 // el micrófono se ajusta y puede colarse el pitido
        private const val SILENCIO_CORTO_MS = 1800 // con muy poquita voz, por si fue un ruido y apenas va a hablar
        private const val POCA = 12
        private const val SEGUIDOS = 4 // cuadros con voz para decir que sí habló (~120 ms)
        private const val VENTANA = 66 // cuadros para medir el ruido (~2 s)
        // cuántas veces el ruido, lo mínimo, lo máximo (más que eso ya es voz, no el cuarto), y cuánto de su propia voz: por debajo de eso ya se calló
        private val TOTAL = Medida(1.6, 150.0, 2000.0, 0.30)
        private val AGUDOS = Medida(3.2, 45.0, 900.0, 0.45)
    }

    private class Medida(val veces: Double, val minimo: Double, val maximo: Double, val suya: Double)

    private inner class Pista(val m: Medida) {
        private val ultimos = DoubleArray(3)
        val oido = ArrayList<Double>()
        private var ruido = Double.MAX_VALUE
        fun entra(v: Double, guardar: Boolean) {
            ultimos[cuadros % 3] = v
            if (!guardar) return
            oido.add(ultimos.average())
            if (oido.size >= 10) ruido = minOf(ruido, parte(oido.takeLast(VENTANA), 0.25))
        }
        fun umbral() = (ruido * m.veces).coerceIn(m.minimo, m.maximo)
        fun umbral(voz: BooleanArray) = maxOf(umbral(), parte(oido.filterIndexed { i, _ -> voz[i] }, 0.75) * m.suya)
    }

    private var cuadros = 0
    private val total = Pista(TOTAL)
    private val agudos = Pista(AGUDOS)
    var hablo = false
        private set

    private fun parte(x: List<Double>, p: Double) = x.sorted()[(x.size * p).toInt()]
    private fun voz(ut: Double, ua: Double) = BooleanArray(total.oido.size) { total.oido[it] > ut || agudos.oido[it] > ua }

    fun paso(nivel: Double, agudo: Double = 0.0): Decision {
        cuadros++
        val ms = cuadros * CUADRO_MS
        val sirve = ms > ARRANQUE_MS
        total.entra(nivel, sirve); agudos.entra(agudo, sirve)
        val n = total.oido.size
        if (n < 10) return Decision.SEGUIR
        val voz = voz(total.umbral(), agudos.umbral())
        val cuantos = voz.count { it }
        var seguidos = 0; var racha = 0
        for (v in voz) { seguidos = if (v) seguidos + 1 else 0; racha = maxOf(racha, seguidos) }
        hablo = racha >= SEGUIDOS
        if (hablo) {
            var fin = 0; seguidos = 0
            voz(total.umbral(voz), agudos.umbral(voz)).forEachIndexed { i, v -> seguidos = if (v) seguidos + 1 else 0; if (seguidos >= 3) fin = i + 1 }
            if ((n - fin) * CUADRO_MS >= (if (cuantos < POCA) SILENCIO_CORTO_MS else SILENCIO_MS)) return Decision.LISTO
        }
        return when {
            ms >= MAXIMO_MS -> if (hablo) Decision.LISTO else Decision.NADA
            !hablo && ms >= ESPERA_MS -> if (cuantos >= SEGUIDOS) Decision.LISTO else Decision.NADA
            else -> Decision.SEGUIR
        }
    }
}

/** Deja pasar de 1.000 Hz para arriba (dos filtros seguidos). Recuerda dónde iba entre un cuadro y el siguiente. */
class PasaAlto(hz: Int, corte: Double = 1000.0) {
    private val a1: Double; private val a2: Double; private val b0: Double
    private val m = Array(2) { DoubleArray(4) }

    init {
        val w = 2 * Math.PI * corte / hz; val c = Math.cos(w); val alfa = Math.sin(w) / Math.sqrt(2.0)
        b0 = (1 + c) / 2 / (1 + alfa); a1 = -2 * c / (1 + alfa); a2 = (1 - alfa) / (1 + alfa)
    }

    private fun filtra(k: Int, x: Double): Double {
        val e = m[k]
        val y = b0 * (x - 2 * e[0] + e[1]) - a1 * e[2] - a2 * e[3]
        e[1] = e[0]; e[0] = x; e[3] = e[2]; e[2] = y
        return y
    }

    /** Volumen de los agudos de los primeros [n] valores. */
    fun nivel(pcm: ShortArray, n: Int): Double {
        if (n <= 0) return 0.0
        var s = 0.0
        for (i in 0 until n) { val y = filtra(1, filtra(0, pcm[i].toDouble())); s += y * y }
        return sqrt(s / n)
    }
}

/** Sube el volumen de lo que quedó bajito, para que se entienda mejor al pasarlo a texto. Lo que ya suena bien no cambia. */
fun reforzar(pcm: ShortArray): ShortArray {
    if (pcm.isEmpty()) return pcm
    val altos = IntArray(pcm.size) { Math.abs(pcm[it].toInt()) }.also { it.sort() }
    val alto = altos[(altos.size * 0.995).toInt().coerceAtMost(altos.size - 1)] // un golpe suelto no cuenta
    val g = (14000.0 / maxOf(alto, 1)).coerceIn(1.0, 12.0)
    if (g == 1.0) return pcm
    return ShortArray(pcm.size) { (pcm[it] * g).toInt().coerceIn(-32768, 32767).toShort() }
}

/** Volumen (raíz cuadrática media) de los primeros [n] valores. */
fun nivel(pcm: ShortArray, n: Int): Double {
    if (n <= 0) return 0.0
    var s = 0.0
    for (i in 0 until n) s += pcm[i].toDouble() * pcm[i]
    return sqrt(s / n)
}

/** Audio de 16 bits y un canal a WAV (encabezado de 44 bytes + datos). */
fun aWav(pcm: ShortArray, frecuencia: Int): ByteArray {
    val datos = pcm.size * 2
    val w = ByteArray(44 + datos)
    fun txt(i: Int, s: String) = s.forEachIndexed { k, c -> w[i + k] = c.code.toByte() }
    fun n32(i: Int, v: Int) { for (k in 0..3) w[i + k] = (v shr (8 * k)).toByte() }
    fun n16(i: Int, v: Int) { for (k in 0..1) w[i + k] = (v shr (8 * k)).toByte() }
    txt(0, "RIFF"); n32(4, 36 + datos); txt(8, "WAVE")
    txt(12, "fmt "); n32(16, 16); n16(20, 1); n16(22, 1); n32(24, frecuencia); n32(28, frecuencia * 2); n16(32, 2); n16(34, 16)
    txt(36, "data"); n32(40, datos)
    pcm.forEachIndexed { k, v -> n16(44 + k * 2, v.toInt()) }
    return w
}
