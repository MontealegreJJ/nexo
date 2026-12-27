package co.aria.widget

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.SystemClock
import android.util.Log
import kotlin.concurrent.thread

/**
 * Espera los dos aplausos o "Hola Aria" en el celular del PhoneBox. El audio se mira en el momento y se bota: ni se guarda ni sale de aquí.
 * Si otro programa está usando el micrófono (el PC, cuando está prendido) lo suelta: Android le daría silencio a uno de los dos.
 */
class Oido(private val ctx: Context, private val sinMicrofono: () -> Unit, private val alAplaudir: () -> Unit) {
    companion object {
        private const val HZ = 16000
        fun puesto(ctx: Context) = Api.esCasa(ctx) && Api.prefs(ctx).getBoolean("aplausos", false)
        /** Se puede apagar aparte de los aplausos. */
        fun conNombre(ctx: Context) = Api.prefs(ctx).getBoolean("hola_aria", true)
        fun permiso(ctx: Context) = ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    }

    @Volatile private var vive = true
    private val audio = ctx.getSystemService(AudioManager::class.java)
    private val reintento = Reintento()
    private var palabra: Palabra? = null
    private var sinPalabra = false

    fun empezar() { thread(name = "oido", isDaemon = true) { while (vive) { if (libre(-1)) { if (oir()) reintento.bien() else negado() }; dormir(1500) }; palabra?.close(); palabra = null } }
    fun parar() { vive = false }

    private fun dormir(ms: Long) = try { Thread.sleep(ms) } catch (_: InterruptedException) {}
    private fun libre(mia: Int) = permiso(ctx) && !BurbujaActivity.abierta && audio.activeRecordingConfigurations.none { it.clientAudioSessionId != mia }

    /** El micrófono está libre y hay permiso, pero Android no lo da: casi siempre porque el servicio arrancó por detrás. */
    private fun negado() {
        if (!vive || !libre(-1) || !reintento.toca(SystemClock.elapsedRealtime())) return
        Log.w("Aria", "oído: Android no da el micrófono"); sinMicrofono()
    }

    private fun llamo(x: ShortArray): Boolean {
        if (sinPalabra || !conNombre(ctx)) return false
        return try {
            val p = palabra ?: Palabra.preparar(ctx)?.let { Palabra(it) }?.also { palabra = it; Log.i("Aria", "hola aria: listo") }
            if (p == null) { sinPalabra = true; return false }
            val t = SystemClock.elapsedRealtime(); val si = p.oye(x)
            if (p.nota.isNotEmpty()) Log.i("Aria", "${p.nota} (${SystemClock.elapsedRealtime() - t} ms)")
            si
        } catch (e: Throwable) { Log.w("Aria", "hola aria", e); sinPalabra = true; false } // sin ella quedan los aplausos
    }

    /** Oye hasta que haya dos aplausos o alguien más use el micrófono. false = Android no lo dio (ni abre o llega en silencio). */
    @SuppressLint("MissingPermission") // lo revisa libre()
    private fun oir(): Boolean {
        val min = AudioRecord.getMinBufferSize(HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        if (min <= 0) return false
        val rec = try { AudioRecord(MediaRecorder.AudioSource.MIC, HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, HZ * 4)) } catch (e: Exception) { Log.w("Aria", "oído", e); return false }
        var oyo = false; var mudo = 0; var bien = false
        try {
            if (rec.state != AudioRecord.STATE_INITIALIZED) return false
            rec.startRecording()
            val det = Aplausos(); val n = HZ * Aplausos.MS / 1000; val buf = ShortArray(n)
            var cuadros = 0; val trozo = ShortArray(n * 5); var van = 0; var trabajo = 0L
            while (vive) {
                val k = rec.read(buf, 0, n)
                if (k <= 0) { bien = false; break }
                if (!bien && (0 until k).any { buf[it].toInt() != 0 }) { bien = true; Log.i("Aria", "oído: oyendo") }
                if (det.paso(buf, k)) { oyo = true; break }
                if (k == n) { System.arraycopy(buf, 0, trozo, van, n); van += n }
                if (van == trozo.size) {
                    van = 0
                    val t = SystemClock.elapsedRealtimeNanos(); val si = llamo(trozo); trabajo += SystemClock.elapsedRealtimeNanos() - t
                    if (si) { oyo = true; break }
                }
                if (cuadros % 6000 == 5999) { Log.d("Aria", "hola aria: ${trabajo / 600_000_000} % de un núcleo"); trabajo = 0 } // en el último minuto
                if (det.nota.isNotEmpty()) Log.d("Aria", "aplausos: ${det.nota}")
                if (++cuadros % 50 == 0 && !libre(rec.audioSessionId)) break // cada medio segundo
                mudo = if (buf.all { it.toInt() == 0 }) mudo + 1 else 0
                if (mudo == 500) { bien = false; break }
            }
        } catch (e: Exception) { Log.w("Aria", "oído", e); bien = false } finally {
            try { rec.stop() } catch (_: Exception) {}
            rec.release() // suelto antes de abrir la burbuja, que graba lo que Juan diga
        }
        if (oyo) { Log.i("Aria", "me llamaron"); alAplaudir(); dormir(3000) }
        return bien || !libre(-1)
    }
}
