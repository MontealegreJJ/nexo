package co.aria.widget

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.ToneGenerator
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognitionService
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Locale
import java.util.concurrent.Executors

/**
 * La burbuja: un panel pequeño sobre la pantalla de inicio con el orbe animado.
 * Al abrir escucha de una vez, le pregunta a Aria (función "reloj"), responde en voz y en texto y se cierra sola
 * unos segundos después de hablar. Tocar el orbe vuelve a escuchar; tocar fuera la cierra.
 */
class BurbujaActivity : Activity() {
    companion object {
        private const val PEDIR_VOZ = 7
        private const val PEDIR_MICROFONO = 8
        const val APLAUSO = "aplauso"
        /** Mientras está abierta, el micrófono es de ella (ver [Oido]). */
        @Volatile var abierta = false
            private set
    }

    private val hilo = Executors.newSingleThreadExecutor()
    private val principal = Handler(Looper.getMainLooper())
    private val cerrar = Runnable { if (!ocupado) finish() }

    private lateinit var orbe: OrbeView
    private lateinit var estado: TextView
    private lateinit var tu: TextView
    private lateinit var respuesta: TextView
    private lateinit var hechos: TextView

    private var tts: TextToSpeech? = null
    private var locutor: Locutor? = null
    private val foco by lazy { Foco(applicationContext) } // la música baja también mientras te escucho
    private var reconocedor: SpeechRecognizer? = null
    private var ocupado = false
    private var escuchando = false
    private var pendiente: String? = null // respuesta que llegó antes de que la voz estuviera lista
    private var vozFallo = false

    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics).toInt()
    private fun texto(tam: Float, color: Int, negrilla: Boolean = false) = TextView(this).apply {
        setTextSize(TypedValue.COMPLEX_UNIT_SP, tam)
        setTextColor(color)
        gravity = Gravity.CENTER
        if (negrilla) typeface = Typeface.DEFAULT_BOLD
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(8f) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        abierta = true
        val ancho = (resources.displayMetrics.widthPixels * 0.86f).toInt()
        val columna = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            background = GradientDrawable().apply {
                cornerRadius = dp(28f).toFloat()
                setColor((Tema.fondo(this@BurbujaActivity) and 0xFFFFFF) or 0xF2000000.toInt())
                setStroke(dp(1f), (Tema.p1(this@BurbujaActivity) and 0xFFFFFF) or 0x66000000)
            }
            setPadding(dp(20f), dp(18f), dp(20f), dp(20f))
            minimumWidth = ancho
        }
        val titulo = texto(12f, Tema.p1(this), negrilla = true).apply { text = "ARIA"; letterSpacing = 0.3f; typeface = Typeface.MONOSPACE }
        orbe = OrbeView(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(160f), dp(160f)).apply { topMargin = dp(6f) }
            contentDescription = "Hablarle a Aria"
            isClickable = true
            setOnClickListener { if (!ocupado && !escuchando) escuchar() }
        }
        estado = texto(13f, Tema.tenue(this)).apply { text = "Un segundo…" } // "Te escucho" solo cuando el micrófono ya graba
        tu = texto(14f, Tema.texto(this)).apply { visibility = View.GONE }
        respuesta = texto(17f, Tema.claro(this)).apply { visibility = View.GONE }
        hechos = texto(13f, Tema.p1(this)).apply { visibility = View.GONE; gravity = Gravity.START }
        listOf(titulo, orbe, estado, tu, respuesta, hechos).forEach { columna.addView(it) }
        setContentView(columna)
        window.setLayout(ancho, LinearLayout.LayoutParams.WRAP_CONTENT)

        tts = TextToSpeech(this) { st ->
            if (isDestroyed) return@TextToSpeech
            if (st != TextToSpeech.SUCCESS) { vozSinArrancar(); return@TextToSpeech }
            val t = tts ?: return@TextToSpeech
            val r = t.setLanguage(Locale("es", "CO"))
            val ok = if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) t.setLanguage(Locale("es")) >= 0 else true
            if (ok) locutor = Locutor(this, t,
                nivel = { orbe.nivelObjetivo = it },
                alEmpezar = { simulado -> orbe.modo = OrbeView.Modo.HABLANDO; orbe.simular = simulado },
                alTerminar = { if (!ocupado) { orbe.modo = OrbeView.Modo.REPOSO; cerrarLuego() } },
                voz = { Api.vozEscogida(applicationContext) }, pedir = { t, n -> Api.voz(applicationContext, t, n) }, foco = foco)
            if (ok) pendiente?.let { pendiente = null; locutor?.decir(it) } else vozSinArrancar()
        }
        abrir(intent)
    }

    /** Con aplausos Juan está lejos: se prende la pantalla y un pitido corto le dice que ya puede hablar. */
    private fun abrir(i: Intent) {
        if (!i.getBooleanExtra(APLAUSO, false)) { escuchar(); return }
        if (Build.VERSION.SDK_INT >= 27) {
            setTurnScreenOn(true)
            setShowWhenLocked(!getSystemService(KeyguardManager::class.java).isDeviceSecure) // con clave puesta, no se salta el bloqueo
        }
        try { ToneGenerator(AudioManager.STREAM_MUSIC, 80).also { t -> t.startTone(ToneGenerator.TONE_PROP_BEEP, 120); principal.postDelayed({ t.release() }, 400) } } catch (_: Exception) {}
        principal.postDelayed({ if (!isDestroyed && !ocupado && !escuchando) escuchar() }, 220)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (!ocupado && !escuchando) abrir(intent)
    }

    override fun onResume() { super.onResume(); orbe.reanudar() }
    override fun onPause() { super.onPause(); orbe.pausar() }

    override fun onDestroy() {
        abierta = false
        grabando = false
        principal.removeCallbacks(cerrar)
        locutor?.parar()
        foco.soltar()
        reconocedor?.destroy()
        tts?.shutdown()
        hilo.shutdownNow()
        super.onDestroy()
    }

    private fun cerrarLuego() { foco.soltar(); principal.removeCallbacks(cerrar); principal.postDelayed(cerrar, CERRAR_MS) }

    // ---------- escuchar ----------
    private fun escuchar() {
        principal.removeCallbacks(cerrar)
        locutor?.parar() ?: tts?.stop()
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), PEDIR_MICROFONO); return
        }
        foco.tomar()
        if (grabar()) return // la voz la entiende Gemini (el reconocedor del celular entendía otra cosa)
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { escucharConGoogle(); return }
        val r = reconocedor ?: crearReconocedor().also { reconocedor = it }
        r.cancel()
        escuchando = true
        estado.text = "Un segundo…"; orbe.modo = OrbeView.Modo.REPOSO
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(p: Bundle?) {
                Log.d("Aria", "micrófono listo")
                estado.text = "Te escucho…"; orbe.modo = OrbeView.Modo.ESCUCHANDO
                orbe.performHapticFeedback(HapticFeedbackConstants.CONFIRM) // aviso en la mano: ya puedes hablar
            }
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(v: Float) { orbe.nivelObjetivo = ((v + 2f) / 12f).coerceIn(0f, 1f) }
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() { estado.text = "Un momento…" }
            override fun onError(e: Int) { escuchando = false; noTeEscuche() }
            override fun onResults(b: Bundle?) {
                escuchando = false
                orbe.modo = OrbeView.Modo.REPOSO
                val dicho = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim()
                if (!dicho.isNullOrEmpty()) enviar(dicho) else noTeEscuche()
            }
            override fun onPartialResults(b: Bundle?) {
                b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { tu.visibility = View.VISIBLE; tu.text = it }
            }
            override fun onEvent(t: Int, b: Bundle?) {}
        })
        r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CO")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        })
    }

    // ---------- grabar la voz nosotros mismos ----------
    @Volatile private var grabando = false

    /** Graba hasta que Juan calla (ver [Detector]) y manda el audio. false si el micrófono no arrancó. */
    private fun grabar(): Boolean {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return false
        val hz = 16000
        val min = AudioRecord.getMinBufferSize(hz, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        if (min <= 0) return false
        val rec = try {
            AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, hz, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, hz))
        } catch (e: Exception) { return false }
        if (rec.state != AudioRecord.STATE_INITIALIZED) { rec.release(); return false }
        try { rec.startRecording() } catch (e: Exception) { rec.release(); return false }
        escuchando = true; grabando = true
        estado.text = "Te escucho…"; orbe.modo = OrbeView.Modo.ESCUCHANDO
        orbe.performHapticFeedback(HapticFeedbackConstants.CONFIRM) // ya puedes hablar
        Thread {
            val cuadro = hz * Detector.CUADRO_MS / 1000
            val buf = ShortArray(cuadro)
            val todo = ShortArray(hz * Detector.MAXIMO_MS / 1000 + cuadro)
            var n = 0
            val det = Detector(); val filtro = PasaAlto(hz)
            var tope = 0.0
            var fin = Decision.SEGUIR
            while (grabando && fin == Decision.SEGUIR) {
                val leidos = rec.read(buf, 0, cuadro)
                if (leidos <= 0) { fin = Decision.NADA; break }
                val k = minOf(leidos, todo.size - n)
                System.arraycopy(buf, 0, todo, n, k); n += k
                val v = nivel(buf, leidos)
                val agudo = filtro.nivel(buf, leidos)
                tope = maxOf(tope, agudo)
                principal.post { orbe.nivelObjetivo = maxOf(v / 4000.0, agudo / 1200.0).toFloat().coerceIn(0f, 1f) } // con los agudos se mueve aunque Juan esté lejos
                fin = det.paso(v, agudo)
            }
            try { rec.stop() } catch (_: Exception) {}
            rec.release()
            Log.i("Aria", "voz: $fin en ${n * 1000L / hz} ms, agudos hasta ${tope.toInt()}")
            val seguir = grabando
            grabando = false
            if (!seguir) return@Thread // se cerró la burbuja
            val wav = if (fin == Decision.LISTO) Base64.encodeToString(aWav(reforzar(todo.copyOf(n)), hz), Base64.NO_WRAP) else null
            principal.post {
                escuchando = false
                if (isFinishing || isDestroyed) return@post
                if (wav != null) enviar(null) { Api.hablarAudio(it, wav) } else noTeEscuche()
            }
        }.start()
        return true
    }

    /** El de la app de Google si está; el del sistema puede ser el básico sin internet, que entiende otra cosa. */
    private fun crearReconocedor(): SpeechRecognizer {
        val hay = packageManager.queryIntentServices(Intent(RecognitionService.SERVICE_INTERFACE), 0)
            .map { "${it.serviceInfo.packageName}/${it.serviceInfo.name}" }
        val cual = elegirReconocedor(hay)?.let { ComponentName.unflattenFromString(it) }
        return if (cual != null) SpeechRecognizer.createSpeechRecognizer(this, cual) else SpeechRecognizer.createSpeechRecognizer(this)
    }

    private fun noTeEscuche() {
        if (ocupado) return // un error tardío del dictado no tapa el "Pensando…"
        orbe.modo = OrbeView.Modo.REPOSO
        foco.soltar()
        estado.text = "No te escuché. Toca el orbe y habla"
        cerrarLuego()
    }

    /** Sin reconocedor en el celular: la pantallita de dictado de Google. */
    private fun escucharConGoogle() {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CO")
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Dime")
        }
        try { startActivityForResult(intent, PEDIR_VOZ) } catch (_: Exception) { estado.text = "Este celular no tiene dictado por voz" }
    }

    @Deprecated("API de Activity")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != PEDIR_VOZ) return
        val dicho = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim()
        if (resultCode == RESULT_OK && !dicho.isNullOrEmpty()) enviar(dicho) else noTeEscuche()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != PEDIR_MICROFONO) return
        if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) escuchar()
        else estado.text = "Sin permiso del micrófono no te puedo escuchar"
    }

    // ---------- preguntarle a Aria ----------
    private fun enviar(dicho: String) = enviar(dicho) { Api.hablar(it, dicho) }

    /** [dicho] null = va audio: lo que se entendió llega en la respuesta. */
    private fun enviar(dicho: String?, pedir: (android.content.Context) -> Api.Respuesta) {
        principal.removeCallbacks(cerrar)
        ocupado = true
        setFinishOnTouchOutside(false) // mientras piensa, un toque afuera no bota la respuesta
        tu.visibility = if (dicho != null) View.VISIBLE else View.GONE; tu.text = "“${dicho.orEmpty()}”"
        respuesta.visibility = View.GONE; hechos.visibility = View.GONE
        estado.text = "Pensando…"
        orbe.modo = OrbeView.Modo.PENSANDO
        hilo.execute {
            val app = applicationContext
            val r = try { pedir(app) } catch (e: Exception) { null }
            val res = leerRespuesta(r?.codigo ?: 0, r?.json)
            val entendido = leerDicho(r?.json)
            val sinSenal = leerPrender(r?.json)?.let { !Prender.mandar(it) } == true
            if (res is Resultado.Bien) { Api.guardarUltima(app, res.texto) }
            if (Tema.guardar(app, r?.json?.optJSONObject("tema"))) { AriaWidget.pintar(app); BurbujaServicio.repintar(app) }
            principal.post {
                if (isFinishing || isDestroyed) return@post
                ocupado = false
                setFinishOnTouchOutside(true)
                if (entendido != null) { tu.visibility = View.VISIBLE; tu.text = "“$entendido”" }
                orbe.modo = OrbeView.Modo.REPOSO
                when (res) {
                    is Resultado.Bien -> {
                        val pedido = leerPedido(r?.json)
                        val problema = pedido?.let { Abrir.hacer(this, it) }
                        if (pedido != null && problema == null) { finish(); return@post } // ya se abrió: la burbuja se quita
                        val texto = problema ?: if (sinSenal) "No pude mandar la señal. Revisa que el celular esté en el wifi de la casa." else res.texto
                        mostrar(texto, if (problema == null && !sinSenal) res.hechos else emptyList(), quienContesto(r?.json)); decir(texto)
                    }
                    is Resultado.Desvinculado -> { Api.ponerVinculado(this, false); mostrar("Vincula el widget primero: abre Aria Widget y escribe el código en la app.", emptyList()); cerrarLuego() }
                    is Resultado.Fallo -> { mostrar(res.mensaje, res.hechos); cerrarLuego() }
                }
            }
        }
    }

    private fun mostrar(texto: String, lista: List<String>, quien: String? = null) {
        estado.text = if (quien != null) "$quien · toca el orbe para seguir" else "Toca el orbe para seguir"
        respuesta.visibility = View.VISIBLE
        respuesta.text = texto
        hechos.visibility = if (lista.isEmpty()) View.GONE else View.VISIBLE
        hechos.text = lista.joinToString("\n")
    }

    private fun decir(texto: String) {
        val l = locutor
        when {
            l != null -> l.decir(texto)
            vozFallo -> cerrarLuego()
            else -> pendiente = texto // la voz aún está arrancando: la dice cuando esté lista
        }
    }

    private fun vozSinArrancar() {
        vozFallo = true
        if (pendiente != null) { pendiente = null; cerrarLuego() }
    }

}
