package co.aria.widget

import android.content.Context
import android.graphics.Canvas
import android.os.SystemClock
import android.view.View
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.sin

/**
 * El orbe de Aria, vivo (el dibujo está en [OrbePintor]).
 * - REPOSO: gira despacio y respira.
 * - ESCUCHANDO: late con el nivel del micrófono.
 * - PENSANDO: gira rápido.
 * - HABLANDO: la esfera se deforma con el volumen real de la voz (nivelObjetivo, 0..1).
 */
class OrbeView(ctx: Context) : View(ctx) {
    enum class Modo { REPOSO, ESCUCHANDO, PENSANDO, HABLANDO }

    var modo = Modo.REPOSO
        set(v) { field = v; if (v != Modo.HABLANDO) simular = false; if (v == Modo.REPOSO || v == Modo.PENSANDO) nivelObjetivo = 0f; invalidate() }

    /** Volumen de la voz o del micrófono, 0..1. Se puede poner desde cualquier hilo. */
    @Volatile var nivelObjetivo = 0f

    /** Sin medición de audio (respaldo): se mueve con un ritmo de habla aproximado. */
    @Volatile var simular = false

    private var pintor = OrbePintor(Tema.p1(ctx), Tema.p2(ctx))
    private var nivel = 0f
    private var giro = 0.6f
    private var velocidad = 0.35f
    private var animando = true
    private val inicio = SystemClock.uptimeMillis()
    private var antes = inicio

    /** Vuelve a leer el color de la app. */
    fun retenir() { pintor = OrbePintor(Tema.p1(context), Tema.p2(context)); invalidate() }

    fun pausar() { animando = false }
    fun reanudar() { if (!animando) { animando = true; antes = SystemClock.uptimeMillis(); postInvalidateOnAnimation() } }

    override fun onDetachedFromWindow() { animando = false; super.onDetachedFromWindow() }

    override fun onDraw(canvas: Canvas) {
        val ahora = SystemClock.uptimeMillis()
        val t = (ahora - inicio) / 1000f
        val dt = ((ahora - antes) / 1000f).coerceIn(0f, 0.1f)
        antes = ahora
        val objetivo = if (simular) 0.25f + 0.55f * abs(sin(t * 9.5f)) * abs(sin(t * 2.3f + 1f)) else nivelObjetivo
        // sube rápido y baja suave, como un vúmetro
        nivel += (objetivo - nivel) * (if (objetivo > nivel) 0.45f else 0.12f)
        val quiere = when (modo) { Modo.REPOSO -> 0.35f; Modo.ESCUCHANDO -> 0.8f; Modo.PENSANDO -> 3f; Modo.HABLANDO -> 1.1f }
        velocidad += (quiere - velocidad) * 0.08f // cambia de ritmo sin saltos
        giro += dt * velocidad
        val crece = 0.03f * sin(t * 1.7f) + if (modo == Modo.ESCUCHANDO || modo == Modo.HABLANDO) nivel * 0.2f else 0f
        pintor.dibujar(canvas, width / 2f, height / 2f, min(width, height) / 2f, giro, crece, nivel, t)
        if (animando) postInvalidateOnAnimation()
    }
}
