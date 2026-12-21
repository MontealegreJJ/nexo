package co.aria.widget

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import kotlin.concurrent.thread

/**
 * La única pantalla de la app: vincula el widget con la cuenta de Juan.
 * Muestra un código de 6 números para escribir en Aria → Ajustes → Aria en el reloj y el widget,
 * y revisa cada 5 s si ya quedó. Después ofrece poner el widget en la pantalla de inicio.
 */
class MainActivity : Activity() {
    private val hilo = Handler(Looper.getMainLooper())
    private lateinit var titulo: TextView
    private lateinit var codigo: TextView
    private lateinit var texto: TextView
    private lateinit var boton: Button
    private var revisando = false

    override fun onCreate(estado: Bundle?) {
        super.onCreate(estado)
        val dp = resources.displayMetrics.density
        titulo = TextView(this).apply { textSize = 14f; letterSpacing = 0.3f; typeface = Typeface.MONOSPACE; setTextColor(getColor(R.color.dorado)); text = "ARIA" }
        codigo = TextView(this).apply { textSize = 44f; letterSpacing = 0.2f; typeface = Typeface.MONOSPACE; setTextColor(getColor(R.color.claro)); gravity = Gravity.CENTER }
        texto = TextView(this).apply { textSize = 16f; setTextColor(getColor(R.color.texto)); gravity = Gravity.CENTER }
        boton = Button(this).apply { setTextColor(getColor(R.color.claro)); setBackgroundResource(R.drawable.boton); isAllCaps = false; textSize = 16f }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(getColor(R.color.fondo))
            setPadding((28 * dp).toInt(), (28 * dp).toInt(), (28 * dp).toInt(), (28 * dp).toInt())
            addView(titulo)
            addView(codigo, LinearLayout.LayoutParams(-1, -2).apply { topMargin = (24 * dp).toInt() })
            addView(texto, LinearLayout.LayoutParams(-1, -2).apply { topMargin = (16 * dp).toInt() })
            addView(boton, LinearLayout.LayoutParams(-1, (52 * dp).toInt()).apply { topMargin = (28 * dp).toInt() })
        })
    }

    override fun onResume() {
        super.onResume()
        if (Api.vinculado(this)) listo() else pedirCodigo()
    }

    override fun onPause() {
        super.onPause()
        revisando = false
        hilo.removeCallbacksAndMessages(null)
    }

    private fun pedirCodigo() {
        codigo.text = "······"
        texto.text = "Pidiendo un código…"
        boton.text = "Pedir otro código"
        boton.setOnClickListener { pedirCodigo() }
        thread {
            val r = try { Api.pedir(this, JSONObject().put("accion", "pedir_codigo").put("nombre", "Widget del celular")) } catch (e: Exception) { null }
            runOnUiThread {
                when {
                    r == null -> { codigo.text = ""; texto.text = "Sin conexión. Revisa el internet y toca el botón." }
                    r.json.optBoolean("vinculado") -> { Api.ponerVinculado(this, true); listo() }
                    r.json.has("codigo") -> {
                        val c = r.json.getString("codigo")
                        codigo.text = c.substring(0, 3) + " " + c.substring(3)
                        texto.text = "En Aria, ve a Ajustes → Aria en el reloj y el widget, y escribe este código. Vence en 10 minutos."
                        revisando = true
                        revisar()
                    }
                    else -> { codigo.text = ""; texto.text = r.json.optString("error", "No pude pedir el código") }
                }
            }
        }
    }

    /** Cada 5 s pregunta si ya se vinculó (el resumen deja de dar 401). */
    private fun revisar() {
        hilo.postDelayed({
            if (!revisando) return@postDelayed
            thread {
                val r = try { Api.pedir(this, JSONObject().put("accion", "resumen")) } catch (e: Exception) { null }
                runOnUiThread {
                    if (r?.codigo == 200) {
                        Api.prefs(this).edit().putString("ultimo", r.json.toString()).putLong("traido", System.currentTimeMillis()).apply()
                        Api.ponerVinculado(this, true)
                        listo()
                    } else revisar()
                }
            }
        }, 5_000)
    }

    private fun listo() {
        revisando = false
        AriaWidget.pintar(this)
        Actualizar.programar(this)
        Actualizar.ahora(this)
        codigo.text = "✓"
        val manager = getSystemService(AppWidgetManager::class.java)
        val puestos = manager.getAppWidgetIds(ComponentName(this, AriaWidget::class.java)).isNotEmpty()
        if (puestos) {
            texto.text = "Listo, jefe. El widget ya está en tu pantalla de inicio."
            boton.text = "Cerrar"
            boton.setOnClickListener { finish() }
        } else {
            texto.text = "Listo, jefe. Ahora pon el widget en tu pantalla de inicio."
            boton.text = "Poner el widget"
            boton.setOnClickListener {
                if (manager.isRequestPinAppWidgetSupported) manager.requestPinAppWidget(ComponentName(this, AriaWidget::class.java), null, null)
                else texto.text = "Deja presionada la pantalla de inicio → Widgets → Aria Widget."
            }
        }
    }
}
