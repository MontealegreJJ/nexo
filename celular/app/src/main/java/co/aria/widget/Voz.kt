package co.aria.widget

import kotlin.math.sqrt

/** Qué hacer después de cada pedacito de audio. */
enum class Decision { SEGUIR, LISTO, NADA }

/**
 * Decide cuándo Juan terminó de hablar, mirando el volumen de cada cuadro de [CUADRO_MS] ms.
 * Los primeros cuadros miden el ruido del lugar; hay voz cuando el volumen pasa ~3 veces ese ruido
 * varios cuadros seguidos (un golpe suelto no cuenta). Termina tras un silencio de [SILENCIO_MS],
 * sin voz en [ESPERA_MS] (NADA) o al llegar a [MAXIMO_MS].
 */
class Detector {
    companion object {
        const val CUADRO_MS = 30
        const val SILENCIO_MS = 1100
        const val ESPERA_MS = 6000
        const val MAXIMO_MS = 20000
        private const val CALIBRAR = 8 // cuadros (~240 ms)
        private const val SEGUIDOS = 4 // cuadros con voz para decir que sí habló (~120 ms)
    }

    private var cuadros = 0
    private var ruido = 0.0
    private var umbral = 600.0
    private var seguidos = 0
    private var silencio = 0
    var hablo = false
        private set

    fun paso(nivel: Double): Decision {
        cuadros++
        if (cuadros <= CALIBRAR) {
            ruido += nivel
            if (cuadros == CALIBRAR) umbral = (ruido / CALIBRAR * 3).coerceIn(400.0, 2000.0)
        }
        if (nivel > umbral) {
            seguidos++
            silencio = 0
            if (seguidos >= SEGUIDOS) hablo = true
        } else {
            seguidos = 0
            silencio++
        }
        val ms = cuadros * CUADRO_MS
        return when {
            hablo && silencio * CUADRO_MS >= SILENCIO_MS -> Decision.LISTO
            ms >= MAXIMO_MS -> if (hablo) Decision.LISTO else Decision.NADA
            !hablo && ms >= ESPERA_MS -> Decision.NADA
            else -> Decision.SEGUIR
        }
    }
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
