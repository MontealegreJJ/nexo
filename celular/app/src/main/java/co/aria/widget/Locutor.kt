package co.aria.widget

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.sqrt

/**
 * Hace hablar a Aria midiendo el volumen de su voz mientras suena, para que el orbe se mueva a ese ritmo.
 * La voz se genera primero en un archivo WAV (TextToSpeech.synthesizeToFile) y se reproduce con AudioTrack,
 * calculando el volumen (RMS) de cada pedacito. Si algo de eso falla, habla normal y el orbe simula el ritmo.
 */
class Locutor(
    private val ctx: Context,
    private val tts: TextToSpeech,
    private val nivel: (Float) -> Unit,
    private val alEmpezar: (simulado: Boolean) -> Unit,
    private val alTerminar: () -> Unit,
) {
    private val principal = Handler(Looper.getMainLooper())
    @Volatile private var actual: String? = null
    @Volatile private var pista: AudioTrack? = null
    private val textos = HashMap<String, String>()

    init {
        tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String) {
                if (id.startsWith("normal-") && id == actual) principal.post { alEmpezar(true) }
            }
            override fun onDone(id: String) {
                if (id != actual) return
                if (id.startsWith("archivo-")) reproducir(File(ctx.cacheDir, "$id.wav"), id)
                else principal.post { terminar(id) }
            }
            @Deprecated("Requerido por la interfaz")
            override fun onError(id: String) { if (id == actual) { if (id.startsWith("archivo-")) hablarNormal(textos[id] ?: "") else principal.post { terminar(id) } } }
        })
    }

    fun decir(texto: String) {
        parar()
        val id = "archivo-" + System.nanoTime()
        actual = id
        textos[id] = texto
        val archivo = File(ctx.cacheDir, "$id.wav")
        val r = try { tts.synthesizeToFile(texto, Bundle(), archivo, id) } catch (e: Exception) { TextToSpeech.ERROR }
        if (r != TextToSpeech.SUCCESS) hablarNormal(texto)
    }

    private fun hablarNormal(texto: String) {
        val id = "normal-" + System.nanoTime()
        actual = id
        tts.speak(texto, TextToSpeech.QUEUE_FLUSH, null, id)
    }

    fun parar() {
        actual = null
        textos.clear()
        try { tts.stop() } catch (_: Exception) { }
        pista?.let { try { it.pause(); it.flush() } catch (_: Exception) { } }
        nivel(0f)
    }

    private fun terminar(id: String) {
        if (actual != id) return // la pararon (o empezó otra): no se avisa que terminó
        actual = null
        nivel(0f)
        alTerminar()
    }

    /** Lee el WAV (PCM de 16 bits), lo reproduce y va midiendo el volumen. */
    private fun reproducir(archivo: File, id: String) {
        Thread {
            var simulado = false
            try {
                val bytes = archivo.readBytes()
                val wav = leerWav(bytes) ?: throw IllegalStateException("WAV no soportado")
                val canal = if (wav.canales == 1) AudioFormat.CHANNEL_OUT_MONO else AudioFormat.CHANNEL_OUT_STEREO
                val minimo = AudioTrack.getMinBufferSize(wav.frecuencia, canal, AudioFormat.ENCODING_PCM_16BIT)
                val t = AudioTrack.Builder()
                    .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                    .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(wav.frecuencia).setChannelMask(canal).build())
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .setBufferSizeInBytes(minimo.coerceAtLeast(2048))
                    .build()
                pista = t
                principal.post { alEmpezar(false) }
                t.play()
                val paso = (wav.frecuencia * wav.canales * 2 / 30).let { it - it % (2 * wav.canales) } // ~33 ms
                var i = wav.inicio
                val fin = (wav.inicio + wav.largo).coerceAtMost(bytes.size)
                while (i < fin && actual == id) {
                    val n = minOf(paso, fin - i)
                    nivel(rms(bytes, i, n))
                    t.write(bytes, i, n)
                    i += n
                }
                if (actual == id) { t.stop() } // deja sonar lo que quedó en el búfer
                Thread.sleep(120)
                t.release()
                pista = null
            } catch (e: Exception) {
                simulado = true
            } finally {
                archivo.delete()
            }
            if (simulado && actual == id) hablarNormal(textos[id] ?: "")
            else principal.post { terminar(id) }
        }.start()
    }

    private fun rms(b: ByteArray, desde: Int, n: Int): Float {
        val bb = ByteBuffer.wrap(b, desde, n).order(ByteOrder.LITTLE_ENDIAN)
        var suma = 0.0
        var k = 0
        while (bb.remaining() >= 2) { val s = bb.short.toDouble(); suma += s * s; k++ }
        if (k == 0) return 0f
        val r = sqrt(suma / k) / 32768.0
        return (r * 4.5).toFloat().coerceIn(0f, 1f)
    }

    private class Wav(val frecuencia: Int, val canales: Int, val inicio: Int, val largo: Int)

    private fun leerWav(b: ByteArray): Wav? {
        if (b.size < 44 || String(b, 0, 4) != "RIFF" || String(b, 8, 4) != "WAVE") return null
        val bb = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN)
        var pos = 12
        var frecuencia = 0; var canales = 0; var bits = 0; var formato = 0
        while (pos + 8 <= b.size) {
            val idTrozo = String(b, pos, 4)
            val tam = bb.getInt(pos + 4)
            val datos = pos + 8
            when (idTrozo) {
                "fmt " -> { formato = bb.getShort(datos).toInt(); canales = bb.getShort(datos + 2).toInt(); frecuencia = bb.getInt(datos + 4); bits = bb.getShort(datos + 14).toInt() }
                "data" -> {
                    if (formato != 1 || bits != 16 || frecuencia <= 0 || canales !in 1..2) return null
                    val largo = if (tam <= 0 || datos + tam > b.size) b.size - datos else tam
                    return Wav(frecuencia, canales, datos, largo)
                }
            }
            pos = datos + tam + (tam and 1)
            if (tam < 0) return null
        }
        return null
    }
}
