package co.aria.widget

import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.OffsetDateTime
import java.time.ZonedDateTime

/** Los textos que pinta el widget. `aviso` es null cuando los datos están frescos. */
data class Vista(val disponible: String, val bolsillos: String, val turno: String, val pago: String, val aviso: String?)

private fun JSONObject.numero(k: String): Long? = if (isNull(k) || !has(k)) null else pesos(optDouble(k))

private fun fechaO(s: String?): LocalDate? = try { LocalDate.parse(s) } catch (e: Exception) { null }
private fun horaO(s: String?): LocalTime? = try { LocalTime.parse(s) } catch (e: Exception) { null }
private fun instanteO(s: String?): Instant? = try { OffsetDateTime.parse(s).toInstant() } catch (e: Exception) { null }

/** Convierte la respuesta de la función "widget" (acción resumen) en lo que se ve. */
fun vistaDe(j: JSONObject, ahora: ZonedDateTime): Vista {
    val hoy = ahora.toLocalDate()
    val r = j.optJSONObject("resumen")

    val disponible = r?.numero("disponibleHoy")?.let { plata(it) } ?: "—"
    val bolsillos = r?.optJSONObject("bolsillos")?.let {
        Bolsillos(it.numero("efectivo") ?: 0, it.numero("nequi") ?: 0, it.numero("cuentaBBVA") ?: 0)
    }

    val pagos = mutableListOf<Pago>()
    val tarjetas = r?.optJSONArray("tarjetas")
    for (i in 0 until (tarjetas?.length() ?: 0)) {
        val t = tarjetas!!.optJSONObject(i) ?: continue
        val nombre = t.optString("nombre", "Tarjeta")
        val vencido = t.numero("vencido") ?: 0
        if (vencido > 0) pagos += Pago(nombre, hoy.minusDays(1), vencido)   // lo vencido va primero
        val p = t.optJSONObject("proximoPago") ?: continue
        val f = fechaO(p.optString("fecha")) ?: continue
        val monto = p.numero("monto") ?: continue
        if (monto > 0) pagos += Pago(nombre, f, monto)
    }

    val turnos = mutableListOf<Turno>()
    val ts = j.optJSONArray("turnos")
    for (i in 0 until (ts?.length() ?: 0)) {
        val t = ts!!.optJSONObject(i) ?: continue
        val f = fechaO(t.optString("fecha")) ?: continue
        val ini = horaO(t.optString("ini")) ?: continue
        val fin = horaO(t.optString("fin")) ?: continue
        turnos += Turno(f, ini, fin, t.optString("tipo"))
    }

    val actualizado = if (j.isNull("actualizado")) null else instanteO(j.optString("actualizado"))
    return Vista(
        disponible = disponible,
        bolsillos = textoBolsillos(bolsillos),
        turno = textoTurno(proximoTurno(turnos, ahora.toLocalDateTime()), hoy),
        pago = textoPago(proximoPago(pagos), hoy),
        aviso = textoFrescura(actualizado, ahora.toInstant()),
    )
}
