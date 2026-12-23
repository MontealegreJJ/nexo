package co.aria.widget

/** Dónde queda la burbuja al soltarla: pegada al borde más cercano. */
fun alBorde(x: Int, lado: Int, ancho: Int): Int = if (x + lado / 2 < ancho / 2) 0 else maxOf(0, ancho - lado)

/** Si el dedo la soltó en la franja de abajo ("Quitar"). */
fun enQuitar(y: Float, alto: Int, franja: Int): Boolean = y > alto - franja
