package co.aria.widget

import android.Manifest
import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Typeface
import android.os.Bundle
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
    private var reconocedor: SpeechRecognizer? = null
    private var ocupado = false
    private var escuchando = false
    private var pendiente: String? = null // respuesta que llegó antes de que la voz estuviera lista
    private var vozFallo = false

    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics).toInt()
    private fun texto(tam: Float, color: Int, negrilla: Boolean = false) = TextView(this).apply {
        setTextSize(TypedValue.COMPLEX_UNIT_SP, tam)
        setTextColor(getColor(color))
        gravity = Gravity.CENTER
        if (negrilla) typeface = Typeface.DEFAULT_BOLD
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(8f) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val ancho = (resources.displayMetrics.widthPixels * 0.86f).toInt()
        val columna = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setBackgroundResource(R.drawable.fondo_burbuja)
            setPadding(dp(20f), dp(18f), dp(20f), dp(20f))
            minimumWidth = ancho
        }
        val titulo = texto(12f, R.color.dorado, negrilla = true).apply { text = "ARIA"; letterSpacing = 0.3f; typeface = Typeface.MONOSPACE }
        orbe = OrbeView(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(160f), dp(160f)).apply { topMargin = dp(6f) }
            contentDescription = "Hablarle a Aria"
            isClickable = true
            setOnClickListener { if (!ocupado && !escuchando) escuchar() }
        }
        estado = texto(13f, R.color.tenue).apply { text = "Un segundo…" } // "Te escucho" solo cuando el micrófono ya graba
        tu = texto(14f, R.color.texto).apply { visibility = View.GONE }
        respuesta = texto(17f, R.color.claro).apply { visibility = View.GONE }
        hechos = texto(13f, R.color.dorado).apply { visibility = View.GONE; gravity = Gravity.START }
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
                alTerminar = { if (!ocupado) { orbe.modo = OrbeView.Modo.REPOSO; cerrarLuego() } })
            if (ok) pendiente?.let { pendiente = null; locutor?.decir(it) } else vozSinArrancar()
        }
        escuchar()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (!ocupado && !escuchando) escuchar()
    }

    override fun onResume() { super.onResume(); orbe.reanudar() }
    override fun onPause() { super.onPause(); orbe.pausar() }

    override fun onDestroy() {
        principal.removeCallbacks(cerrar)
        locutor?.parar()
        reconocedor?.destroy()
        tts?.shutdown()
        hilo.shutdownNow()
        super.onDestroy()
    }

    private fun cerrarLuego() { principal.removeCallbacks(cerrar); principal.postDelayed(cerrar, CERRAR_MS) }

    // ---------- escuchar ----------
    private fun escuchar() {
        principal.removeCallbacks(cerrar)
        locutor?.parar() ?: tts?.stop()
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { escucharConGoogle(); return }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), PEDIR_MICROFONO); return
        }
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
        estado.text = "No te escuché. Toca el orbe y habla"
        cerrarLuego()
    }

    /** Sin reconocedor en el celular: la pantallita de dictado de Google. */
    private fun escucharConGoogle() {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CO")
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Dime, jefe")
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
    private fun enviar(dicho: String) {
        principal.removeCallbacks(cerrar)
        ocupado = true
        setFinishOnTouchOutside(false) // mientras piensa, un toque afuera no bota la respuesta
        tu.visibility = View.VISIBLE; tu.text = "“$dicho”"
        respuesta.visibility = View.GONE; hechos.visibility = View.GONE
        estado.text = "Pensando…"
        orbe.modo = OrbeView.Modo.PENSANDO
        hilo.execute {
            val app = applicationContext
            val r = try { Api.hablar(app, dicho) } catch (e: Exception) { null }
            val res = leerRespuesta(r?.codigo ?: 0, r?.json)
            // la última respuesta queda en el widget aunque el panel ya se haya cerrado
            if (res is Resultado.Bien) { Api.guardarUltima(app, res.texto); AriaWidget.pintar(app) }
            principal.post {
                if (isFinishing || isDestroyed) return@post
                ocupado = false
                setFinishOnTouchOutside(true)
                orbe.modo = OrbeView.Modo.REPOSO
                when (res) {
                    is Resultado.Bien -> { mostrar(res.texto, res.hechos); decir(res.texto) }
                    is Resultado.Desvinculado -> { Api.ponerVinculado(this, false); mostrar("Vincula el widget primero: abre Aria Widget y escribe el código en la app.", emptyList()); cerrarLuego() }
                    is Resultado.Fallo -> { mostrar(res.mensaje, res.hechos); cerrarLuego() }
                }
            }
        }
    }

    private fun mostrar(texto: String, lista: List<String>) {
        estado.text = "Toca el orbe para seguir"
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
