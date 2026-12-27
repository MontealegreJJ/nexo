package co.aria.widget

import org.json.JSONObject

/** Cuánto espera la burbuja, después de que Aria termina de hablar, para cerrarse sola. */
const val CERRAR_MS = 5_000L

/** Lo que respondió la función de Aria, ya leído. */
sealed class Resultado {
    data class Bien(val texto: String, val hechos: List<String>) : Resultado()
    object Desvinculado : Resultado()
    data class Fallo(val mensaje: String, val hechos: List<String>) : Resultado()
}

/** codigo 0 o j null = no hubo conexión. Las acciones hechas salen como "✓ título — detalle". */
fun leerRespuesta(codigo: Int, j: JSONObject?): Resultado {
    if (codigo == 0 || j == null) return Resultado.Fallo("No me pude conectar. Revisa el internet.", emptyList())
    if (codigo == 401 && !j.optBoolean("vinculado", true)) return Resultado.Desvinculado
    val lista = j.optJSONArray("acciones")
    val hechos = (0 until (lista?.length() ?: 0)).mapNotNull { lista?.optJSONObject(it) }.map {
        val det = it.optString("detalle")
        "✓ ${it.optString("titulo")}" + if (det.isNotBlank()) " — $det" else ""
    }
    val texto = j.optString("texto")
    if (codigo in 200..299 && texto.isNotBlank()) return Resultado.Bien(texto, hechos)
    val err = j.optString("error")
    return Resultado.Fallo(if (err.isNotBlank()) err else "Algo falló, intenta otra vez.", hechos)
}

/** La última respuesta para el widget: "Aria: …" si es de las últimas 12 h (máximo 90 letras). */
fun textoUltima(texto: String?, t: Long, ahora: Long): String? {
    val s = texto?.trim().orEmpty()
    if (s.isEmpty() || ahora - t > 12 * 3_600_000L) return null
    return "Aria: " + if (s.length > 90) s.take(89) + "…" else s
}

/** Reconocedor de voz de la app de Google: entiende mucho mejor que el básico sin internet que algunos celulares traen por defecto. */
const val RECONOCEDOR_GOOGLE = "com.google.android.googlequicksearchbox/com.google.android.voicesearch.serviceapi.GoogleRecognitionService"

/** De los reconocedores instalados ("paquete/clase"), el que conviene; null = el que tenga el sistema por defecto. */
fun elegirReconocedor(disponibles: List<String>): String? = RECONOCEDOR_GOOGLE.takeIf { it in disponibles }

/** Lo que Gemini entendió del audio (la función lo devuelve en "dicho"), para mostrarlo en la burbuja. */
fun leerDicho(j: JSONObject?): String? = j?.optString("dicho")?.trim()?.takeIf { it.isNotEmpty() }

/** Quién contestó, para mostrarlo pequeño: "Claude", "Gemini" o null si no hizo falta la IA. */
fun quienContesto(j: JSONObject?): String? = when (j?.optString("proveedor")) { "claude" -> "Claude"; "gemini" -> "Gemini"; else -> null }
