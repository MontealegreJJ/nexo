package co.aria.widget

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * El dibujo del orbe de Aria: una esfera de puntos que gira, con brillo y tres aros partidos, en el color de la app.
 * Lo usan el orbe vivo ([OrbeView]) y las imágenes quietas (el widget, el mosaico del reloj). Este archivo es el
 * mismo en celular/ y en reloj/: si cambia uno, cambiar el otro.
 */
class OrbePintor(private val color1: Int, private val color2: Int, puntos: Int = 190) {
    private val px = FloatArray(puntos)
    private val py = FloatArray(puntos)
    private val pz = FloatArray(puntos)
    private val pBrillo = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pPunto = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pAro = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; color = color1 }
    private val arco = RectF()

    init {
        for (i in 0 until puntos) { // puntos repartidos parejo sobre la esfera (espiral de Fibonacci)
            val y = 1f - 2f * (i + 0.5f) / puntos
            val r = sqrt(1f - y * y)
            val a = i * 2.39996f
            px[i] = r * cos(a); py[i] = y; pz[i] = r * sin(a)
        }
    }

    /** [radio]: hasta dónde llega el brillo. [crece]: cuánto se infla (0 = quieto). [nivel]: volumen de la voz, 0..1. */
    fun dibujar(c: Canvas, cx: Float, cy: Float, radio: Float, giro: Float, crece: Float = 0f, nivel: Float = 0f, t: Float = 0f) {
        val r = radio * 0.55f * (1f + crece)
        val fuerza = (0.55f + nivel * 0.4f).coerceIn(0f, 1f)
        pBrillo.shader = RadialGradient(cx, cy, radio, intArrayOf(alfa(color1, fuerza), alfa(color2, fuerza * 0.38f), alfa(color2, 0f)), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
        c.drawCircle(cx, cy, radio, pBrillo)

        val co = cos(giro); val se = sin(giro)
        for (i in px.indices) {
            val x = px[i] * co + pz[i] * se
            val k = (pz[i] * co - px[i] * se + 1f) / 2f // 0 = atrás, 1 = al frente
            val onda = 1f + nivel * 0.22f * sin(py[i] * 6f + t * 9f + px[i] * 3f) // la voz deforma la esfera
            pPunto.color = alfa(if (k > 0.5f) color1 else color2, 0.2f + 0.8f * k)
            c.drawCircle(cx + x * r * onda, cy + py[i] * r * onda, radio * (0.0075f + 0.015f * k), pPunto)
        }

        aro(c, cx, cy, radio * 0.71f, giro * 0.9f, 1.1f, radio * 0.013f)
        aro(c, cx, cy, radio * 0.80f, giro * -0.6f, 0.5f, radio * 0.009f)
        aro(c, cx, cy, radio * 0.90f, giro * 0.35f, 2.0f, radio * 0.022f)
    }

    private fun aro(c: Canvas, cx: Float, cy: Float, r: Float, desde: Float, largo: Float, grueso: Float) {
        pAro.strokeWidth = grueso
        pAro.alpha = 150
        arco.set(cx - r, cy - r, cx + r, cy + r)
        for (j in 0 until 3) c.drawArc(arco, grados(desde + j * 2.0944f), grados(largo), false, pAro)
    }

    /** Una imagen quieta de [lado] píxeles, con fondo transparente. */
    fun imagen(lado: Int, giro: Float = 0.6f, crece: Float = 0f): Bitmap =
        Bitmap.createBitmap(lado, lado, Bitmap.Config.ARGB_8888).also { dibujar(Canvas(it), lado / 2f, lado / 2f, lado / 2f, giro, crece) }

    private fun grados(r: Float) = (r * 180f / PI).toFloat()
    private fun alfa(color: Int, a: Float) = Color.argb((a * 255).toInt().coerceIn(0, 255), Color.red(color), Color.green(color), Color.blue(color))
}
