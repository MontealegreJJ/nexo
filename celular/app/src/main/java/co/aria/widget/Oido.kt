package co.aria.widget

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.util.Log
import kotlin.concurrent.thread

/**
 * Espera los dos aplausos en el celular del PhoneBox. El audio se mira en el momento y se bota: ni se guarda ni sale de aquí.
 * Si otro programa está usando el micrófono (el PC, cuando está prendido) lo suelta: Android le daría silencio a uno de los dos.
 */
class Oido(private val ctx: Context, private val alAplaudir: () -> Unit) {
    companion object {
        private const val HZ = 16000
        fun puesto(ctx: Context) = Api.esCasa(ctx) && Api.prefs(ctx).getBoolean("aplausos", false)
        fun permiso(ctx: Context) = ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    }

    @Volatile private var vive = true
    private val audio = ctx.getSystemService(AudioManager::class.java)

    fun empezar() { thread(name = "oido", isDaemon = true) { while (vive) { if (libre(-1)) oir(); dormir(1500) } } }
    fun parar() { vive = false }

    private fun dormir(ms: Long) = try { Thread.sleep(ms) } catch (_: InterruptedException) {}
    private fun libre(mia: Int) = permiso(ctx) && !BurbujaActivity.abierta && audio.activeRecordingConfigurations.none { it.clientAudioSessionId != mia }

    @SuppressLint("MissingPermission") // lo revisa libre()
    private fun oir() {
        val min = AudioRecord.getMinBufferSize(HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        if (min <= 0) return
        val rec = try { AudioRecord(MediaRecorder.AudioSource.MIC, HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, HZ)) } catch (e: Exception) { Log.w("Aria", "oído", e); return }
        var oyo = false; var mudo = 0
        try {
            if (rec.state != AudioRecord.STATE_INITIALIZED) return
            rec.startRecording()
            val det = Aplausos(); val n = HZ * Aplausos.MS / 1000; val buf = ShortArray(n)
            var cuadros = 0
            while (vive) {
                val k = rec.read(buf, 0, n)
                if (k <= 0) break
                if (det.paso(buf, k)) { oyo = true; break }
                if (det.nota.isNotEmpty()) Log.d("Aria", "aplausos: ${det.nota}")
                if (++cuadros % 50 == 0 && !libre(rec.audioSessionId)) break // cada medio segundo
                mudo = if (buf.all { it.toInt() == 0 }) mudo + 1 else 0
                if (mudo == 500) { Log.w("Aria", "oído: Android está dando silencio"); break }
            }
        } catch (e: Exception) { Log.w("Aria", "oído", e) } finally {
            try { rec.stop() } catch (_: Exception) {}
            rec.release() // suelto antes de abrir la burbuja, que graba lo que Juan diga
        }
        if (oyo) { Log.i("Aria", "dos aplausos"); alAplaudir(); dormir(3000) }
        else if (mudo >= 500) dormir(30_000)
    }
}
