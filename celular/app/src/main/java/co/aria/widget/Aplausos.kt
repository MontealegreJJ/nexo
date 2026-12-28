package co.aria.widget

import kotlin.math.sqrt

/**
 * Reconoce dos aplausos, sin IA y sin guardar audio. Recibe cuadros de [MS] ms a 16 kHz.
 * Un aplauso sube de golpe, tiene agudos y se apaga rápido (la voz y la música no; un golpe en la mesa no tiene agudos).
 * Tienen que ser justo dos, parecidos, separados entre [CERCA] y [LEJOS] ms, y después silencio: así no cuenta una ovación.
 * El PC tiene el mismo detector en pc/Aplausos.cs: si cambia uno, cambia el otro.
 */
class Aplausos {
    companion object {
        const val MS = 10
        const val CERCA = 180
        const val LEJOS = 1100
        const val MINIMO = 1800.0 // más bajo que esto es teclear o un clic
        private const val VECES = 7.0 // cuánto más fuerte que el ruido del lugar
        private const val BRILLO = 0.10
        private const val APAGA = 150 // ms para bajar a la tercera parte
        private const val CALLA = 450 // ms sin otro golpe después del segundo
        private const val CASTIGO = 900
        private const val TECLAS = 3 // con tantos golpecitos agudos antes (2 s) o en medio, es alguien tecleando
    }

    private var t = 0
    private var fondo = 200.0
    private var a = 0.0 // los tres cuadros anteriores
    private var b = 0.0
    private var c = 0.0
    private var golpe = -1 // cuándo empezó el golpe que se está midiendo
    private var pico = 0.0
    private var agudo = 0.0
    private var primero = -1
    private var fuerza1 = 0.0
    private var segundo = -1
    private var castigado = false
    private val teclas = ArrayDeque<Int>() // cuándo sonó cada golpecito
    private var callado = 0 // hasta cuándo un golpecito puede ser el eco de un golpe
    private var sordo = 0 // hasta cuándo no se le para bolas a nada
    /** Lo último que pasó, para poder ajustarlo mirando el registro. */
    var nota = ""
        private set

    /** true justo cuando se completan los dos aplausos. */
    fun paso(x: ShortArray, n: Int): Boolean {
        var e = 0.0; var d = 0.0; var antes = if (n > 0) x[0].toDouble() else 0.0
        for (i in 0 until n) { val v = x[i].toDouble(); e += v * v; d += (v - antes) * (v - antes); antes = v }
        return paso(if (n > 0) sqrt(e / n) else 0.0, if (e > 0) d / e else 0.0)
    }

    fun paso(nivel: Double, brillo: Double): Boolean {
        t += MS
        nota = ""
        val previo = minOf(a, b, c)
        a = b; b = c; c = nivel
        if (golpe >= 0) {
            if (nivel > pico) { pico = nivel; agudo = maxOf(agudo, brillo) }
            if (nivel <= pico * 0.33) return cerrarGolpe()
            if (t - golpe > APAGA) { reiniciar(CASTIGO, "largo"); fondo = maxOf(fondo, nivel * 0.5) } // voz, música
            return false
        }
        if (t >= callado && nivel > 500 && nivel > fondo * 2 && nivel > previo * 2.2 && brillo >= 0.6 && t - (teclas.lastOrNull() ?: -99) > 40) { teclas.addLast(t); if (teclas.size > 9) teclas.removeFirst() }
        if (t < sordo) {
            if (castigado && nivel > MINIMO && nivel > fondo * VECES) sordo = t + CASTIGO // sigue la bulla: hasta que haya silencio
            seguirFondo(nivel); return false
        }
        castigado = false
        if (nivel > MINIMO && nivel > fondo * VECES && nivel > previo * 4) { golpe = t; pico = nivel; agudo = brillo; return false }
        seguirFondo(nivel)
        if (segundo >= 0 && t - segundo >= CALLA) {
            val tecleando = teclas.count { it > primero - 2000 && it != primero && it != segundo } >= TECLAS
            reiniciar(CASTIGO, if (tecleando) "teclado" else "DOS APLAUSOS"); return !tecleando
        }
        if (segundo < 0 && primero >= 0 && t - primero > LEJOS) { primero = -1; nota = "uno solo" }
        return false
    }

    private fun cerrarGolpe(): Boolean {
        val cuando = golpe
        golpe = -1
        sordo = t + 60 // el eco
        callado = t + 200
        if (agudo < BRILLO) { reiniciar(300, "golpe sordo ${pico.toInt()}"); return false }
        nota = "golpe ${pico.toInt()} fondo ${fondo.toInt()} brillo ${(agudo * 100).toInt()}"
        when {
            segundo >= 0 -> reiniciar(CASTIGO, "más de dos")
            primero >= 0 && cuando - primero < CERCA -> reiniciar(CASTIGO, "muy seguidos")
            primero >= 0 && (pico > fuerza1 * 4 || fuerza1 > pico * 4) -> { primero = cuando; fuerza1 = pico }
            primero >= 0 -> segundo = cuando
            else -> { primero = cuando; fuerza1 = pico }
        }
        return false
    }

    private fun seguirFondo(nivel: Double) { fondo = (fondo * 0.985 + nivel * 0.015).coerceAtLeast(20.0) }
    private fun reiniciar(ms: Int, por: String) { golpe = -1; primero = -1; segundo = -1; sordo = t + ms; castigado = ms == CASTIGO; nota = por }
}
