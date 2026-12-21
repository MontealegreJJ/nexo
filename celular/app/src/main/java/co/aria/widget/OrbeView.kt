package co.aria.widget

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.os.SystemClock
import android.view.View
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * El orbe de Aria: una esfera dorada viva.
 * - REPOSO: respira despacio.
 * - ESCUCHANDO: late con el nivel del micrófono (si se escucha dentro de la app).
 * - PENSANDO: un arco da vueltas alrededor.
 * - HABLANDO: el borde se deforma y el brillo crece con el volumen real de la voz (nivelObjetivo, 0..1).
 */
class OrbeView(ctx: Context) : View(ctx) {
    enum class Modo { REPOSO, ESCUCHANDO, PENSANDO, HABLANDO }

    var modo = Modo.REPOSO
        set(v) { field = v; if (v != Modo.HABLANDO) simular = false; invalidate() }

    /** Volumen de la voz o del micrófono, 0..1. Se puede poner desde cualquier hilo. */
    @Volatile var nivelObjetivo = 0f

    /** Sin medición de audio (respaldo): se mueve con un ritmo de habla aproximado. */
    @Volatile var simular = false

    private var nivel = 0f
    private var animando = true
    private val inicio = SystemClock.uptimeMillis()
    private val camino = Path()
    private val arco = RectF()

    private val pBrillo = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pCuerpo = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pReflejo = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pAnillo = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = 0xFFFFB020.toInt() }
    private val pArco = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = 0xFFFFD27A.toInt(); strokeCap = Paint.Cap.ROUND }

    fun pausar() { animando = false }
    fun reanudar() { if (!animando) { animando = true; postInvalidateOnAnimation() } }

    override fun onDetachedFromWindow() { animando = false; super.onDetachedFromWindow() }

    override fun onDraw(canvas: Canvas) {
        val t = (SystemClock.uptimeMillis() - inicio) / 1000f
        val objetivo = if (simular) (0.25f + 0.55f * abs(sin(t * 9.5f)) * abs(sin(t * 2.3f + 1f))) else nivelObjetivo
        // sube rápido y baja suave, como un vúmetro
        nivel += (objetivo - nivel) * (if (objetivo > nivel) 0.45f else 0.12f)

        val cx = width / 2f
        val cy = height / 2f
        val r0 = min(width, height) / 2f * 0.58f

        val respiro = 0.035f * sin(t * 1.7f)
        val (crece, deforma) = when (modo) {
            Modo.REPOSO -> respiro to 0.025f
            Modo.ESCUCHANDO -> (0.04f + nivel * 0.18f) to (0.04f + nivel * 0.16f)
            Modo.PENSANDO -> (respiro * 0.6f) to 0.035f
            Modo.HABLANDO -> (nivel * 0.16f) to (0.035f + nivel * 0.26f)
        }
        val r = r0 * (1f + crece)
        val vel = if (modo == Modo.HABLANDO) 1.8f else 1f

        // halo exterior: más fuerte cuando habla
        val alfaHalo = (70 + nivel * 150).toInt().coerceIn(0, 255)
        pBrillo.shader = RadialGradient(cx, cy, r * 1.75f, intArrayOf(Color.argb(alfaHalo, 245, 158, 11), Color.argb(alfaHalo / 3, 245, 158, 11), Color.TRANSPARENT), floatArrayOf(0.45f, 0.7f, 1f), Shader.TileMode.CLAMP)
        canvas.drawCircle(cx, cy, r * 1.75f, pBrillo)

        // anillos tipo HUD
        pAnillo.strokeWidth = r * 0.018f
        pAnillo.alpha = (90 + 60 * sin(t * 1.3f)).toInt()
        canvas.drawCircle(cx, cy, r * 1.28f, pAnillo)
        pAnillo.alpha = (45 + 30 * sin(t * 0.9f + 2f)).toInt()
        canvas.drawCircle(cx, cy, r * 1.48f, pAnillo)

        // cuerpo: borde vivo hecho de ondas que giran
        camino.reset()
        val n = 96
        for (i in 0..n) {
            val a = (2 * PI * i / n).toFloat()
            val d = 1f + deforma * (0.55f * sin(3 * a + t * 2.1f * vel) + 0.30f * sin(5 * a - t * 3.3f * vel) + 0.15f * sin(7 * a + t * 4.7f * vel))
            val x = cx + cos(a) * r * d
            val y = cy + sin(a) * r * d
            if (i == 0) camino.moveTo(x, y) else camino.lineTo(x, y)
        }
        camino.close()
        val centro = Color.rgb(255, (233 + nivel * 22).toInt().coerceAtMost(255), (168 + nivel * 60).toInt().coerceAtMost(255))
        pCuerpo.shader = RadialGradient(cx - r * 0.25f, cy - r * 0.3f, r * 1.25f, intArrayOf(centro, 0xFFFFB020.toInt(), 0xFFF59E0B.toInt(), 0xFF7A3E00.toInt()), floatArrayOf(0f, 0.35f, 0.75f, 1f), Shader.TileMode.CLAMP)
        canvas.drawPath(camino, pCuerpo)

        // reflejo de luz
        pReflejo.shader = RadialGradient(cx - r * 0.32f, cy - r * 0.38f, r * 0.42f, intArrayOf(Color.argb(150, 255, 255, 255), Color.TRANSPARENT), null, Shader.TileMode.CLAMP)
        canvas.drawCircle(cx - r * 0.32f, cy - r * 0.38f, r * 0.42f, pReflejo)

        // pensando: arco que da vueltas
        if (modo == Modo.PENSANDO) {
            pArco.strokeWidth = r * 0.06f
            val rr = r * 1.28f
            arco.set(cx - rr, cy - rr, cx + rr, cy + rr)
            canvas.drawArc(arco, (t * 260f) % 360f, 70f, false, pArco)
            canvas.drawArc(arco, (t * 260f + 180f) % 360f, 30f, false, pArco)
        }

        if (animando) postInvalidateOnAnimation()
    }
}
