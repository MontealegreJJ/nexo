package co.aria.widget

import org.json.JSONArray

/** Un punto adonde mira la cámara, en pasos desde la punta izquierda y desde abajo. */
data class Lugarcito(val x: Int, val y: Int)
/** [pasos] hacia un lado. [hastaTope] = seguir hasta que ya no gire más, máximo esos pasos. */
data class Tramo(val lado: Lado, val pasos: Int, val hastaTope: Boolean = false)

/**
 * Dónde está mirando la cámara. Las V380 no lo dicen, así que se cuentan las órdenes que se le mandan (10 por segundo)
 * desde la punta izquierda y desde abajo: siempre las mismas, porque el largo de un lado al otro no se puede medir exacto. Si la mueven con otra app o se va la luz la cuenta queda mal, y hay que girarla de nuevo.
 */
class Cuello(var x: Int? = null, var y: Int? = null, var maxX: Int = 0, var maxY: Int = 0) {
    val sabe get() = x != null && y != null && maxX > 0 && maxY > 0
    fun aqui() = if (sabe) Lugarcito(x!!, y!!) else null

    @Synchronized fun paso(l: Lado) {
        if (!sabe) return
        when (l) {
            Lado.IZQUIERDA -> x = maxOf(0, x!! - 1); Lado.DERECHA -> { x = minOf(maxX + SOBRA_X, x!! + 1); if (x!! > maxX) arranques = MUCHOS }
            Lado.ABAJO -> y = maxOf(0, y!! - 1); Lado.ARRIBA -> { y = minOf(maxY + SOBRA_Y, y!! + 1); if (y!! > maxY) arranques = MUCHOS }
        }
    }
    /** Llegó a la punta de ese lado; [largo] = cuántos pasos hay desde la otra. */
    @Synchronized fun enTope(l: Lado, largo: Int) { arranques = 0; vieja = false; when (l) {
        Lado.IZQUIERDA -> { maxX = largo; x = 0 }
        Lado.ABAJO -> { maxY = largo; y = 0 }
        else -> {}
    } }
    // cada vez que arranca o frena se corre un poquito y eso se va sumando; pasar por la punta lo borra
    private var arranques = 0
    private var vieja = false // la cuenta viene de antes de reiniciar: puede estar muy corrida
    @Synchronized fun arranco() { arranques++ }

    /** Por dónde ir. Si la cuenta ya no es de fiar toca primero la punta, con unos pasos de más para llegar de verdad. */
    fun ruta(a: Lugarcito): List<Tramo> {
        val p = aqui() ?: return emptyList()
        if (arranques >= MUCHOS) {
            val r = listOf(Tramo(Lado.IZQUIERDA, if (vieja) maxX + SOBRA_X else p.x + 8), Tramo(Lado.DERECHA, a.x), Tramo(Lado.ABAJO, if (vieja) maxY + SOBRA_Y else p.y + 8), Tramo(Lado.ARRIBA, a.y))
            arranques = 0; vieja = false; return r.filter { it.pasos > 0 }
        }
        val dx = a.x - p.x; val dy = a.y - p.y
        return listOfNotNull(if (dx == 0) null else Tramo(if (dx > 0) Lado.DERECHA else Lado.IZQUIERDA, Math.abs(dx)), if (dy == 0) null else Tramo(if (dy > 0) Lado.ARRIBA else Lado.ABAJO, Math.abs(dy)))
    }
    fun texto(): String = JSONArray(listOf(x ?: -1, y ?: -1, maxX, maxY)).toString()

    companion object {
        private const val MUCHOS = 8; private const val SOBRA_X = 25; private const val SOBRA_Y = 15
        /** De punta a punta: así sabe el largo de cada lado y termina donde empieza a contar. */
        val CALIBRAR = listOf(Tramo(Lado.DERECHA, 150, true), Tramo(Lado.IZQUIERDA, 150, true), Tramo(Lado.IZQUIERDA, SOBRA_X), Tramo(Lado.ARRIBA, 100, true), Tramo(Lado.ABAJO, 100, true), Tramo(Lado.ABAJO, SOBRA_Y))
        /** Lo guardado. Tras reiniciar no se fía de la cuenta: la próxima vez pasa por la punta. */
        fun de(t: String?): Cuello = try { JSONArray(t).let { a -> Cuello(a.getInt(0).takeIf { it >= 0 }, a.getInt(1).takeIf { it >= 0 }, a.getInt(2), a.getInt(3)).apply { arranques = MUCHOS; vieja = true } } } catch (_: Exception) { Cuello() }
    }
}

/** Mientras la cámara gira todo cambia y los cuadros pesan mucho; cuando llega a la punta se vuelven livianos. */
class Quietud {
    private val pesos = ArrayDeque<Int>(); private var mayor = 0; private var vistos = 0; private var livianos = 0
    @Synchronized fun cuadro(bytes: Int) {
        vistos++; pesos.addLast(bytes); if (pesos.size > 10) pesos.removeFirst()
        val va = pesos.average().toInt(); if (vistos >= 10) mayor = maxOf(mayor, va)
        livianos = if (vistos >= 10 && (va < mayor / 4 || va < 700)) livianos + 1 else 0
    }
    /** Más de un segundo sin que nada cambie, ya pasado el arranque. */
    @Synchronized fun paro() = vistos >= 38 && livianos >= 20
}
