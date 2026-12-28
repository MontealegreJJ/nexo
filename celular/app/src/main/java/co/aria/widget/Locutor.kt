package co.aria.widget

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.Future
import kotlin.math.sqrt

/** Un pedazo de la voz natural: el mp3 y lo que falta por decir después (vacío si ya es todo). */
class Trozo(val mp3: ByteArray, val resto: String)

/** Nombre del archivo donde se guarda una frase ya dicha. Cambia con la voz, para no mezclar una con otra. */
fun nombreVoz(voz: String, texto: String): String =
    MessageDigest.getInstance("SHA-1").digest("$voz|$texto".toByteArray()).joinToString("") { "%02x".format(it) } + ".mp3"

/**
 * Baja la música de las otras apps mientras Aria escucha o habla, y la devuelve al terminar.
 * Espera un poquito para soltarla: así no sube y baja entre que escucha, piensa y contesta.
 */
class Foco(ctx: Context) {
    companion object { val VOZ: AudioAttributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build() }
    private val audio = ctx.getSystemService(AudioManager::class.java)
    private val principal = Handler(Looper.getMainLooper())
    private val pedido = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(Foco.VOZ).build()
    private var tengo = false
    private val soltar = Runnable { if (tengo) { tengo = false; audio.abandonAudioFocusRequest(pedido) } }

    fun tomar() {
        principal.removeCallbacks(soltar)
        if (!tengo) tengo = audio.requestAudioFocus(pedido) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED // si no lo dan (una llamada), Aria habla igual
    }
    fun soltar() { principal.removeCallbacks(soltar); principal.postDelayed(soltar, 500) }
}

/**
 * (Este archivo es igual en la app del celular y en la del reloj: si cambia uno, cambia el otro.)
 * Primero la voz natural (ElevenLabs, por la nube); si no llega, la voz de Android, que funciona así:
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
    /** La voz escogida en la app: null = todavía no se sabe, "" = la de Android. */
    private val voz: () -> String? = { "" },
    /** Pide a la nube la parte n del texto; null si no se pudo. Bloquea. */
    private val pedir: (texto: String, parte: Int) -> Trozo? = { _, _ -> null },
    private val foco: Foco = Foco(ctx),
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
        foco.tomar()
        if (voz() == "") { decirAndroid(texto); return }
        val id = "natural-" + System.nanoTime()
        actual = id
        Thread { natural(texto, id) }.start()
    }

    /** Suena la primera frase mientras se baja el resto. Lo que no llegue lo dice la voz de Android. */
    private fun natural(texto: String, id: String) {
        val otro = Executors.newSingleThreadExecutor()
        var falta = texto
        try {
            var parte = 0
            var sigue: Future<Trozo?>? = null
            while (actual == id) {
                val t = (if (sigue != null) sigue.get() else conseguir(texto)) ?: break
                if (actual != id) return
                parte++
                val p = parte
                sigue = if (t.resto.isNotBlank()) otro.submit<Trozo?> { pedirSeguro(texto, p) } else null
                val archivo = File(ctx.cacheDir, "$id-$p.mp3")
                try { archivo.writeBytes(t.mp3); sonarMp3(archivo, id, p == 1) } finally { archivo.delete() }
                falta = t.resto
                if (falta.isBlank()) break
            }
        } catch (e: Exception) {
            Log.w("Aria", "voz natural: $e")
        } finally { otro.shutdownNow() }
        principal.post { if (actual == id) { if (falta.isBlank()) terminar(id) else decirAndroid(falta) } }
    }

    private fun pedirSeguro(texto: String, parte: Int): Trozo? = try { pedir(texto, parte) } catch (e: Exception) { Log.w("Aria", "voz: $e"); null }

    /** Las frases cortas ya dichas ("Listo, abrí YouTube") quedan guardadas: repetirlas no gasta créditos. */
    private fun conseguir(texto: String): Trozo? {
        val v = voz()
        val guardada = if (!v.isNullOrEmpty() && texto.length <= 160) File(File(ctx.filesDir, "voz").apply { mkdirs() }, nombreVoz(v, texto)) else null
        if (guardada != null && guardada.length() > 0) { guardada.setLastModified(System.currentTimeMillis()); return Trozo(guardada.readBytes(), "") }
        val t = pedirSeguro(texto, 0) ?: return null
        if (guardada != null && t.resto.isBlank()) try {
            guardada.writeBytes(t.mp3)
            guardada.parentFile?.listFiles()?.sortedByDescending { it.lastModified() }?.drop(100)?.forEach { it.delete() }
        } catch (_: Exception) { guardada.delete() }
        return t
    }

    /** Pasa el mp3 a sonido con el decodificador de Android y lo va sonando y midiendo. */
    private fun sonarMp3(archivo: File, id: String, primera: Boolean) {
        val ex = MediaExtractor()
        var codec: MediaCodec? = null
        var salida: AudioTrack? = null
        try {
            ex.setDataSource(archivo.path)
            val formato = ex.getTrackFormat(0)
            ex.selectTrack(0)
            val c = MediaCodec.createDecoderByType(formato.getString(MediaFormat.KEY_MIME)!!)
            codec = c
            c.configure(formato, null, null, 0)
            c.start()
            val info = MediaCodec.BufferInfo()
            var hz = formato.getInteger(MediaFormat.KEY_SAMPLE_RATE); var canales = formato.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            var entro = false; var escritos = 0L
            while (actual == id) {
                if (!entro) {
                    val k = c.dequeueInputBuffer(10_000)
                    if (k >= 0) {
                        val n = ex.readSampleData(c.getInputBuffer(k)!!, 0)
                        if (n < 0) { c.queueInputBuffer(k, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); entro = true }
                        else { c.queueInputBuffer(k, 0, n, ex.sampleTime, 0); ex.advance() }
                    }
                }
                val k = c.dequeueOutputBuffer(info, 10_000)
                if (k == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { hz = c.outputFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE); canales = c.outputFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT) }
                if (k < 0) continue
                val pcm = ByteArray(info.size)
                c.getOutputBuffer(k)!!.apply { position(info.offset); get(pcm) }
                c.releaseOutputBuffer(k, false)
                if (pcm.isNotEmpty()) {
                    val t = salida ?: abrir(hz, canales).also { salida = it; pista = it; if (primera) principal.post { if (actual == id) alEmpezar(false) }; it.play() }
                    escribir(t, pcm, 0, pcm.size, hz, canales, id)
                    escritos += pcm.size / (2 * canales)
                }
                if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
            }
            salida?.let { if (actual == id) acabar(it, escritos, id) }
            if (escritos == 0L && actual == id) throw IllegalStateException("el mp3 no trajo sonido")
        } finally {
            pista = null
            try { salida?.release() } catch (_: Exception) { }
            try { codec?.release() } catch (_: Exception) { }
            ex.release()
        }
    }

    private fun abrir(hz: Int, canales: Int): AudioTrack {
        val canal = if (canales == 1) AudioFormat.CHANNEL_OUT_MONO else AudioFormat.CHANNEL_OUT_STEREO
        return AudioTrack.Builder()
            .setAudioAttributes(Foco.VOZ)
            .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(hz).setChannelMask(canal).build())
            .setTransferMode(AudioTrack.MODE_STREAM)
            .setBufferSizeInBytes(AudioTrack.getMinBufferSize(hz, canal, AudioFormat.ENCODING_PCM_16BIT).coerceAtLeast(2048))
            .build()
    }

    /** Suena un pedazo de 33 ms en 33 ms, midiendo el volumen de cada uno para el orbe. */
    private fun escribir(t: AudioTrack, b: ByteArray, desde: Int, hasta: Int, hz: Int, canales: Int, id: String) {
        val paso = (hz * canales * 2 / 30).let { it - it % (2 * canales) }
        var i = desde
        while (i < hasta && actual == id) {
            val n = minOf(paso, hasta - i)
            nivel(rms(b, i, n))
            if (t.write(b, i, n) < 0) throw IllegalStateException("no pude sonar")
            i += n
        }
    }

    /** Espera a que suene lo que quedó en el búfer: si se cierra antes, se come el final de la frase. */
    private fun acabar(t: AudioTrack, cuadros: Long, id: String) {
        // la posición se lee antes de stop(): después Android contesta 0 y no se sabe cuánto falta
        val falta = ((cuadros - t.playbackHeadPosition) * 1000 / t.sampleRate).coerceIn(0, 2500)
        t.stop()
        val tope = System.currentTimeMillis() + falta + 40
        while (actual == id && System.currentTimeMillis() < tope) Thread.sleep(20)
        nivel(0f)
    }

    private fun decirAndroid(texto: String) {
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
        foco.soltar()
    }

    private fun terminar(id: String) {
        if (actual != id) return // la pararon (o empezó otra): no se avisa que terminó
        actual = null
        nivel(0f)
        foco.soltar()
        alTerminar()
    }

    /** Lee el WAV (PCM de 16 bits), lo reproduce y va midiendo el volumen. */
    private fun reproducir(archivo: File, id: String) {
        Thread {
            var simulado = false
            try {
                val bytes = archivo.readBytes()
                val wav = leerWav(bytes) ?: throw IllegalStateException("WAV no soportado")
                val t = abrir(wav.frecuencia, wav.canales)
                pista = t
                principal.post { alEmpezar(false) }
                t.play()
                val fin = (wav.inicio + wav.largo).coerceAtMost(bytes.size)
                escribir(t, bytes, wav.inicio, fin, wav.frecuencia, wav.canales, id)
                if (actual == id) acabar(t, ((fin - wav.inicio) / (2 * wav.canales)).toLong(), id)
                pista = null
                t.release()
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
