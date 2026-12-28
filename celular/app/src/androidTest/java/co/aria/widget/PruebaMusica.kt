package co.aria.widget

import android.app.Activity
import android.app.Instrumentation
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import java.util.Collections
import java.util.Locale

/**
 * En un celular de verdad: algo hace de música y se anota qué le dice Android mientras Aria habla.
 * -3 = baja el volumen, 1 = vuelve. Sin librerías de pruebas: adb shell am instrument -w co.aria.widget.test/co.aria.widget.PruebaMusica
 */
class PruebaMusica : Instrumentation() {
    override fun onCreate(b: Bundle?) { super.onCreate(b); start() }

    override fun onStart() {
        val ctx = targetContext; val out = Bundle(); val res = ArrayList<String>()
        val audio = ctx.getSystemService(AudioManager::class.java)
        val oyo = Collections.synchronizedList(ArrayList<Int>())
        val musica = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setOnAudioFocusChangeListener({ oyo.add(it) }, Handler(Looper.getMainLooper())).build()
        fun hasta(ms: Long, f: () -> Boolean): Boolean { val t = System.currentTimeMillis(); while (System.currentTimeMillis() - t < ms) { if (f()) return true; Thread.sleep(30) }; return f() }
        fun caso(n: String, ok: Boolean) { res.add((if (ok) "PASA   " else "FALLA  ") + n + if (ok) "" else "  => $oyo") }
        var tts: TextToSpeech? = null
        try {
            var listo = 0; var fin = 0
            runOnMainSync { tts = TextToSpeech(ctx) { listo = if (it == TextToSpeech.SUCCESS) 1 else -1 } }
            hasta(8000) { listo != 0 }
            tts!!.setLanguage(Locale("es", "CO"))
            lateinit var l: Locutor
            runOnMainSync { l = Locutor(ctx, tts!!, {}, {}, { fin++ }) }
            caso("la música suena", audio.requestAudioFocus(musica) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED)
            runOnMainSync { l.decir("Hola.") }
            caso("baja cuando Aria habla", hasta(3000) { oyo.toList() == listOf(-3) })
            caso("Aria termina de hablar", hasta(12000) { fin == 1 })
            caso("vuelve al terminar", hasta(3000) { oyo.toList() == listOf(-3, 1) })
            oyo.clear()
            runOnMainSync { l.decir("Una frase bastante más larga para poder interrumpirla a la mitad.") }
            hasta(3000) { oyo.isNotEmpty() }; Thread.sleep(300)
            runOnMainSync { l.decir("Otra.") }
            hasta(12000) { fin == 2 }; hasta(3000) { oyo.size > 1 }
            caso("si contesta otra cosa, no sube y baja en el medio", oyo.toList() == listOf(-3, 1))
            oyo.clear()
            runOnMainSync { l.decir("Esta la voy a parar antes de que termine de decirla toda.") }
            hasta(3000) { oyo.isNotEmpty() }
            runOnMainSync { l.parar() }
            caso("si la callas, la música vuelve", hasta(3000) { oyo.toList() == listOf(-3, 1) })
        } catch (e: Throwable) { res.add("FALLA  $e") } finally { audio.abandonAudioFocusRequest(musica); tts?.shutdown() }
        out.putString("stream", "\n" + res.joinToString("\n") + "\n${res.count { it.startsWith("PASA") }} de ${res.size}\n")
        finish(Activity.RESULT_OK, out)
    }
}
