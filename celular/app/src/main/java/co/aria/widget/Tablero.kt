package co.aria.widget

import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.temporal.ChronoUnit
import kotlin.math.abs
import kotlin.math.roundToLong

// Qué muestra el widget y con qué palabras. Kotlin puro (sin Android) para poder probarlo en el PC.

data class Turno(val fecha: LocalDate, val ini: LocalTime, val fin: LocalTime, val tipo: String)
data class Pago(val tarjeta: String, val fecha: LocalDate, val monto: Long)
data class Bolsillos(val efectivo: Long, val nequi: Long, val bbva: Long)

private const val MENOS = "−"

/** $312.450 (como la app). */
fun plata(n: Long): String {
    val miles = abs(n).toString().reversed().chunked(3).joinToString(".").reversed()
    return (if (n < 0) MENOS else "") + "$" + miles
}

/** 45k · 136,7k · 1,25 M · $800 */
fun plataCorta(n: Long): String {
    val signo = if (n < 0) MENOS else ""
    val a = abs(n)
    fun decimales(x: Double, d: Int): String {
        val txt = String.format(java.util.Locale.ROOT, "%.${d}f", x).trimEnd('0').trimEnd('.')
        return txt.replace('.', ',')
    }
    return when {
        a < 1_000 -> signo + "$" + a
        a < 1_000_000 -> signo + decimales(a / 1_000.0, 1) + "k"
        else -> signo + decimales(a / 1_000_000.0, 2) + " M"
    }
}

private fun esDescanso(t: Turno) = t.tipo.contains("desc", ignoreCase = true)
private fun inicio(t: Turno) = LocalDateTime.of(t.fecha, t.ini)
private fun fin(t: Turno): LocalDateTime {
    val f = LocalDateTime.of(t.fecha, t.fin)
    return if (!t.fin.isAfter(t.ini)) f.plusDays(1) else f   // "18:00–00:00" o "18:00–01:00" terminan al otro día
}

/** El turno en curso o el siguiente que no ha terminado. Los descansos no cuentan. */
fun proximoTurno(turnos: List<Turno>, ahora: LocalDateTime): Turno? =
    turnos.filter { !esDescanso(it) && fin(it).isAfter(ahora) }.minByOrNull { inicio(it) }

private val DIAS = listOf("lun", "mar", "mié", "jue", "vie", "sáb", "dom")

/** 6:00 p.m. · 12:00 a.m. */
fun hora12(h: LocalTime): String {
    val h12 = if (h.hour % 12 == 0) 12 else h.hour % 12
    return "%d:%02d %s".format(h12, h.minute, if (h.hour < 12) "a.m." else "p.m.")
}

fun textoTurno(t: Turno?, hoy: LocalDate): String {
    if (t == null) return "Sin turnos cargados"
    val dia = when (ChronoUnit.DAYS.between(hoy, t.fecha)) {
        0L -> "hoy"
        1L -> "mañana"
        -1L -> "ayer"
        else -> "el ${DIAS[t.fecha.dayOfWeek.value - 1]} ${t.fecha.dayOfMonth}"
    }
    return "Turno $dia ${hora12(t.ini)} – ${hora12(t.fin)}"
}

fun proximoPago(pagos: List<Pago>): Pago? = pagos.minByOrNull { it.fecha }

fun textoPago(p: Pago?, hoy: LocalDate): String {
    if (p == null) return "Sin pagos pendientes"
    val dias = ChronoUnit.DAYS.between(hoy, p.fecha)
    if (dias < 0) return "Vencido: ${p.tarjeta} ${plata(p.monto)}"
    val cuando = when (dias) { 0L -> "hoy"; 1L -> "mañana"; else -> "en $dias días" }
    return "Pagar ${p.tarjeta}: ${plata(p.monto)} $cuando"
}

/** null si los datos son de hace menos de 2 horas. */
fun textoFrescura(actualizado: Instant?, ahora: Instant): String? {
    if (actualizado == null) return "Abre Aria para sincronizar"
    val horas = Duration.between(actualizado, ahora).toHours()
    return when {
        horas < 2 -> null
        horas < 48 -> "Datos de hace $horas h"
        else -> "Datos de hace ${horas / 24} días"
    }
}

fun textoBolsillos(b: Bolsillos?): String =
    if (b == null) "Cuadra tu plata en Aria"
    else "Efect ${plataCorta(b.efectivo)} · Nequi ${plataCorta(b.nequi)} · BBVA ${plataCorta(b.bbva)}"

/** Si ya toca pedir datos otra vez (milisegundos). Así un aviso repetido del sistema no pide datos en ciclo. */
fun debeTraer(traido: Long, ahora: Long): Boolean = ahora - traido >= 5 * 60_000

/** Redondea a pesos enteros lo que venga de JSON (a veces llega con decimales). */
fun pesos(x: Double): Long = x.roundToLong()
