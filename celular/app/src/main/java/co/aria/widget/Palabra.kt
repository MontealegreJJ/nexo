package co.aria.widget

import android.content.Context
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import java.io.File
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * "Hola Aria" en el celular del PhoneBox, sin internet y sin gastar: lo reconoce Vosk (alphacephei.com, Apache 2.0).
 * El audio se mira y se bota. Es la misma regla de pc/Palabra.cs (ahí está explicada): si cambia una, cambia la otra.
 */
class Palabra(modelo: File) : AutoCloseable {
    private val m = Model(modelo.path)
    private val rec = Recognizer(m, 16000f, GRAMATICA).apply { setWords(true) }
    private val puerta = Compuerta()
    private val cola = ShortArray(25600) // los últimos 1,6 segundos, para la segunda opinión
    private var pico = 250.0
    private var seguidos = 0
    var nota = ""; private set

    /** Pedazos de 50 ms a 16 kHz. true cuando oye "hola aria". */
    fun oye(x: ShortArray): Boolean {
        nota = ""
        val abierta = puerta.abierta
        for (b in puerta.paso(x)) if (mirar(b)) return true
        if (abierta && !puerta.abierta) { rec.reset(); seguidos = 0 }
        return false
    }

    private fun mirar(crudo: ShortArray): Boolean {
        pico = max(250.0, max(nivel(crudo), pico * 0.995))
        val g = max(1.0, 2500 / pico) // de lejos la voz llega bajita
        val x = ShortArray(crudo.size) { (crudo[it] * g).coerceIn(-32768.0, 32767.0).toInt().toShort() }
        System.arraycopy(cola, x.size, cola, 0, cola.size - x.size); System.arraycopy(x, 0, cola, cola.size - x.size, x.size)
        if (rec.acceptWaveForm(x, x.size)) { seguidos = 0; return confirma(rec.result) }
        val va = rec.partialResult
        seguidos = if (COMO.any { "hola $it" in va }) seguidos + 1 else 0
        if (seguidos < 4) return false
        seguidos = 0
        return confirma(rec.finalResult) // no espera a que termine de hablar
    }

    private fun confirma(json: String): Boolean {
        val c = seguridad(json)
        if (c == 0.0) return false
        val si = c >= SEGURA && segunda()
        nota = (if (si) "HOLA ARIA " else "parecido a hola aria ") + (c * 100).toInt()
        return si
    }

    private fun segunda(): Boolean = Recognizer(m, 16000f).use { r ->
        val nada = ShortArray(4800)
        r.acceptWaveForm(nada, nada.size); r.acceptWaveForm(cola, cola.size); r.acceptWaveForm(nada, nada.size)
        saluda(JSONObject(r.finalResult).optString("text"))
    }

    override fun close() { rec.close(); m.close() }

    companion object {
        const val SEGURA = 0.6
        private const val GRAMATICA = """["hola aria","hola","maría","hola maría","área","historia","la historia","arriba","haría","habría","ahora","diaria","mariana","adriana","aire","una","sola","señora","[unk]"]"""

        /** Deja el modelo donde Vosk lo pueda leer (la primera vez lo copia de la app). Null si esta app se compiló sin él. */
        fun preparar(ctx: Context): File? {
            val dir = File(ctx.filesDir, "vosk-es"); val listo = File(dir, "listo-0.42")
            if (listo.exists()) return dir
            if (ctx.assets.list("vosk-es").isNullOrEmpty()) return null
            dir.deleteRecursively()
            fun copiar(de: String, a: File) {
                val hijos = ctx.assets.list(de).orEmpty()
                if (hijos.isEmpty()) ctx.assets.open(de).use { e -> a.outputStream().use { e.copyTo(it) } }
                else { a.mkdirs(); hijos.forEach { copiar("$de/$it", File(a, it)) } }
            }
            copiar("vosk-es", dir); listo.createNewFile()
            return dir
        }
    }
}

fun nivel(x: ShortArray): Double { var e = 0.0; for (v in x) e += v.toDouble() * v; return if (x.isEmpty()) 0.0 else sqrt(e / x.size) }

/** Dicho rápido, "Aria" suena "área": también vale si va pegado a "hola". */
private val COMO = setOf("aria", "área", "haría")

/** Qué tan segura fue la frase "hola aria" en lo que devolvió Vosk (0 = no está). */
fun seguridad(json: String): Double {
    val ws = try { JSONObject(json).optJSONArray("result") } catch (_: Exception) { null } ?: return 0.0
    var mejor = 0.0
    for (i in 1 until ws.length()) {
        val a = ws.getJSONObject(i - 1); val b = ws.getJSONObject(i)
        if (a.optString("word") == "hola" && b.optString("word") in COMO) mejor = max(mejor, min(a.optDouble("conf", 0.0), b.optDouble("conf", 0.0)))
    }
    return mejor
}

private val SALUDA = Regex("""(^|\s)hola(\s+\S+){0,2}\s*$""")
/** Con todas las palabras del español, si de verdad saludó sale "hola …" (a Aria la escribe haría, área, años…). */
fun saluda(texto: String) = SALUDA.containsMatchIn(texto)

/** En silencio el reconocedor no trabaja. Guarda el último medio segundo, para no perder el comienzo de lo que se diga. */
class Compuerta {
    private var fondo = Double.MAX_VALUE
    private var quedan = 0
    private val antes = ArrayDeque<ShortArray>()
    val abierta get() = quedan > 0

    /** Los pedazos que hay que mirar ahora (ninguno si todo sigue callado). */
    fun paso(x: ShortArray): List<ShortArray> {
        val n = nivel(x)
        fondo = max(20.0, min(n, fondo * 1.005))
        if (n > fondo * 1.25 + 10) quedan = 20 // un segundo más
        if (quedan <= 0) { antes.addLast(x.copyOf()); if (antes.size > 10) antes.removeFirst(); return emptyList() }
        quedan--
        return (antes + listOf(x)).also { antes.clear() }
    }
}
