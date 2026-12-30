// Utilidades: ids, plata, fechas (siempre fechas locales 'YYYY-MM-DD')

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function plata(n, { signo = false } = {}) {
  const v = Math.round(Number(n) || 0);
  const s = Math.abs(v).toLocaleString('es-CO');
  const pre = v < 0 ? '−' : (signo && v > 0 ? '+' : '');
  return `${pre}$${s}`;
}

export function plataCorta(n) {
  const v = Math.round(Number(n) || 0), a = Math.abs(v), sg = v < 0 ? '−' : '';
  if (a >= 1e6) return `${sg}$${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',')} M`;
  if (a >= 1e3) return `${sg}$${Math.round(a / 1e3)} mil`;
  return `${sg}$${a}`;
}

const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hoy = () => iso(new Date());
export function aFecha(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); }
export const diasMes = (y, m) => new Date(y, m, 0).getDate(); // m: 1..12
export const fechaDia = (y, m, dia) => new Date(y, m - 1, Math.min(dia, diasMes(y, m)));
export const periodo = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const periodoDe = (s) => s.slice(0, 7);
export function sumarMeses(y, m, n) { const t = y * 12 + (m - 1) + n; return [Math.floor(t / 12), (t % 12) + 1]; }
export function moverPeriodo(p, n) { const [y, m] = p.split('-').map(Number); const [a, b] = sumarMeses(y, m, n); return `${a}-${pad(b)}`; }
export function diasEntre(a, b) { // b - a en días
  const A = typeof a === 'string' ? aFecha(a) : a, B = typeof b === 'string' ? aFecha(b) : b;
  return Math.round((Date.UTC(B.getFullYear(), B.getMonth(), B.getDate()) - Date.UTC(A.getFullYear(), A.getMonth(), A.getDate())) / 864e5);
}
export function sumarDias(s, n) { const d = aFecha(s); d.setDate(d.getDate() + n); return iso(d); }

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const nombreMes = (p) => { const [y, m] = p.split('-').map(Number); return `${MESES[m - 1]} ${y}`; };
export const mesCorto = (m) => MESES[m - 1].slice(0, 3);
export function fechaBonita(s, { dia = false } = {}) {
  const d = typeof s === 'string' ? aFecha(s) : s;
  const t = `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
  return dia ? `${DIAS[d.getDay()]} ${t}` : t;
}
export function fechaRelativa(s) {
  const n = diasEntre(hoy(), s);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  if (n > 1 && n < 7) return `en ${n} días`;
  if (n < -1 && n > -7) return `hace ${-n} días`;
  return fechaBonita(s);
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);

// "¿Puedes abrirme YouTube?" → "abre YouTube": así una orden sencilla no tiene que pasar por la IA
const VERBOS = { abrir: 'abre', abras: 'abre', cerrar: 'cierra', cierres: 'cierra', subir: 'sube', subas: 'sube', bajar: 'baja', bajes: 'baja', poner: 'pon', pongas: 'pon', buscar: 'busca', busques: 'busca', pausar: 'pausa', pauses: 'pausa', silenciar: 'silencia', minimizar: 'minimiza', maximizar: 'maximiza', bloquear: 'bloquea', prender: 'prende', apagar: 'apaga', apagues: 'apaga', prendas: 'prende', encender: 'enciende', mostrar: 'muestra', reproducir: 'reproduce' };
export function directa(t) {
  const s = String(t).trim().replace(/^[¿¡\s]*(?:(?:pues|bueno|a ver|listo|ok|dale|entonces)[\s,]+)+/i, '');
  const m = s.match(/^[¿¡\s]*((?:(?:oye|hola|hey)[\s,]+)?(?:aria\b[\s,.]*)?)[¿¡\s]*(?:por favor[\s,]+)?(?:me\s+)?(?:puedes|podr[ií]as|quiero que|necesito que)\s+(?:por favor\s+)?(?:me\s+)?([a-z]+?)(?:me|le|la|lo)?(?=[\s?!.,]|$)(.*)$/i);
  const v = m && VERBOS[m[2].toLowerCase()];
  return v ? (m[1] + v + m[3]).replace(/[\s?!]+$/, '') : s;
}

// ---------- el PhoneBox: "a descansar" (apaga la pantalla), "despierta" y sus páginas ----------
// Lo hace el programa del PC (pc/PhoneBox.cs), que es el que está conectado a ese celular.
const BOX = '(?:(?:ph|f)on(?:e|o)?[\\s-]?(?:box|vox|bos)|motorola)';
const DEL_BOX = `(?:\\s+(?:(?:en|de)\\s+(?:el\\s+)?|del\\s+|al\\s+)${BOX})?`;
const AHORRO = '(?:modo\\s+)?(?:de\\s+)?(?:ahorro(?:\\s+de\\s+(?:bateria|energia))?|descanso)';
const DESCANSAR = new RegExp('^(?:' + [
  `(?:(?:ve|vete|ponte|pon|manda|deja)\\s+)?(?:(?:el\\s+|al\\s+)?${BOX}\\s+)?a\\s+(?:descansar|dormir)${DEL_BOX}`,
  '(?:ya\\s+)?puedes\\s+descansar', '(?:ya\\s+)?descansa(?:\\s+ya)?', 'duermete', 'modo\\s+descanso', 'ahorra\\s+(?:bateria|energia)',
  `apaga(?:le)?\\s+(?:la\\s+pantalla${DEL_BOX}|el\\s+${BOX})`,
  `(?:activa|pon|ponle|prende|enciende)\\s+(?:el\\s+)?(?:modo\\s+)?(?:de\\s+)?ahorro\\s+de\\s+(?:bateria|energia)${DEL_BOX}`,
  `(?:pon|deja)\\s+(?:el\\s+)?${BOX}\\s+en\\s+${AHORRO}`,
].join('|') + ')$');
const DESPERTAR = new RegExp('^(?:' + [
  `(?:ya\\s+)?despierta(?:te)?\\s+(?:el\\s+|al\\s+)?${BOX}`, `(?:prende|enciende)\\s+(?:la\\s+pantalla${DEL_BOX}|el\\s+${BOX})`, `quita(?:le)?\\s+(?:el\\s+)?${AHORRO}${DEL_BOX}`,
].join('|') + ')$');
const PAG_BOX = { inicio: 'home', principal: 'home', aria: 'aria', claude: 'claude', macros: 'macros', atajos: 'macros', botones: 'macros', pc: 'pc', computador: 'pc', discord: 'discord', obs: 'obs' };
const RE_PAG_BOX = new RegExp(`^(?:abre|pon|ponme|muestra|muestrame|ve\\s+a|pasa\\s+a|cambia\\s+a)\\s+(?:(?:la\\s+)?pagina\\s+)?(?:del?\\s+)?(?:el\\s+|la\\s+|los\\s+|las\\s+)?([a-z]+)\\s+en\\s+(?:el\\s+)?${BOX}$`);
export const pelada = (t) => sinTildes(directa(t)).replace(/[¿?¡!.,]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:oye|hola|hey) )?(?:aria )?/, '').replace(/^(?:por favor|porfa) | (?:por favor|porfa)$/g, '');
// Sin decir qué: despierta la pantalla del PhoneBox si el PC está prendido y, si está apagado, lo prende (pc: true)
const DESPIERTA = /^(?:(?:ya )?(?:despierta(?:te)?|levantate)|arriba|a levantarse|wake up|(?:ya )?es hora de (?:despertar|levantar)(?:se|te)?|hora de (?:despertar|levantar)(?:se|te)?)(?: ya| ahora)?(?: aria)?$/;
/** Frase → { accion: 'descansar' | 'despertar' | 'pagina', que? }, o null si no es para el PhoneBox. */
export function ordenPhoneBox(frase) {
  const n = pelada(frase);
  if (DESCANSAR.test(n)) return { accion: 'descansar' };
  if (DESPIERTA.test(n)) return { accion: 'despertar', pc: true };
  if (DESPERTAR.test(n)) return { accion: 'despertar' };
  const p = PAG_BOX[n.match(RE_PAG_BOX)?.[1]];
  return p ? { accion: 'pagina', que: p } : null;
}

/** Reglas para que la IA pase la voz a texto sin inventar. La lista de palabras la tentaba: con mal audio armaba frases con ellas. */
export const reglasDictado = (palabras) => `Regla principal: escribe SOLO lo que de verdad se oye. Nunca completes, adivines ni inventes. Si el audio es ruido o silencio, o no distingues con claridad la mayor parte de lo que dice, responde exactamente [nada]. Es mucho mejor [nada] que una frase inventada: con lo que escribas se anota plata y se manejan aparatos.
Casi siempre son frases cortas, pero puede decir cualquier cosa.
Solo para la ortografía, si oyes con claridad uno de estos nombres se escribe así (que estén en la lista no quiere decir que los haya dicho): ${palabras.slice(0, 80).join(', ')}, Discord, YouTube, WhatsApp, Spotify, PhoneBox.
Las cifras van en número ("25 mil", "1.200.000") y las horas como "a las 5", "11 y media".
Responde con el texto dicho y nada más, sin comillas ni comentarios.`;

// Apagar el PC: solo con la frase completa, nunca porque la IA lo suponga. pc/Control.cs espera 20 segundos y no fuerza nada.
const PC = '(?:el |mi )?(?:pc|computador|compu|computadora)';
const APAGAR = new RegExp(`^apaga(?:me)? ${PC}(?: ya| ahora| de una)?$`), NO_APAGAR = new RegExp(`^(?:no (?:lo )?apagues(?: ${PC})?|no apagar|cancela el apagado|dejalo prendido|deja ${PC} prendido)$`);
// La IA local del PC (pc/Ia.cs): apagada suelta la tarjeta de video y los correos siguen con Gemini
const IA = '(?:la )?(?:ia|i a|inteligencia artificial)(?: (?:del|de el|de mi|en el) (?:pc|computador|compu)| local)?', JUEGO = '(?:el )?modo (?:de )?(?:juegos?|gamer|gaming)';
const APAGAR_IA = new RegExp(`^(?:(?:(?:apaga|desactiva|quita|desconecta) ${IA})|(?:(?:activa|pon|ponte en|prende|entra (?:en|a)l?) )?${JUEGO}|(?:ya )?voy a jugar(?: ya| ahora)?)$`);
const PRENDER_IA = new RegExp(`^(?:(?:(?:prende|enciende|activa|conecta) ${IA})|(?:quita|apaga|desactiva|sal de|sal del|termina) ${JUEGO}|ya (?:termine|acabe|deje) de jugar|ya no voy a jugar(?: mas)?)$`);
/** Todo lo que se le puede pedir al PC o al PhoneBox desde cualquier aparato sin decir "en el PC". */
export function ordenCasa(frase) {
  const n = pelada(frase);
  return NO_APAGAR.test(n) ? { accion: 'no_apagar' } : APAGAR.test(n) ? { accion: 'apagar' } : APAGAR_IA.test(n) ? { accion: 'apagar_ia' } : PRENDER_IA.test(n) ? { accion: 'prender_ia' } : ordenPhoneBox(frase);
}

// Prender el PC, dicho de muchas formas. Tiene que ser la frase completa: "recuérdame prender el PC" o "¿está prendido?" no lo prenden.
const EL_PC = '(?:(?:el|mi|al|a mi|la) )?(?:pc|p c|computador|compu|computadora|ordenador|torre|cpu)(?: (?:de|en) (?:la |mi )?(?:casa|pieza|cuarto|habitacion|escritorio)| del cuarto)?';
const PRENDER = /* @__PURE__ */ new RegExp(`^(?:me )?(?:(?:(?:quiero|necesito|toca|hay que|vamos a|vas a|voy a|se puede) (?:que )?(?:me )?)?(?:prend(?:e|er|es|as|a)|enc(?:ie|e)nd(?:e|er|es|as|a)|arran(?:ca|car|cas|que|ques)|inicia(?:r|s)?|activ(?:a|ar|as|e|es)|despierta|despertar|levant(?:a|ar|as|e|es)|(?:pon|poner|echa|echar)(?:me)? a (?:andar|funcionar|trabajar))(?:me|le)? ${EL_PC}|(?:necesito|quiero|voy a) (?:(?:usar|abrir|entrar a|tener) )?${EL_PC}(?: (?:prendid|encendid)[oa])?)(?: (?:ya|ahora|de una|rapido|mismo|aria|por favor|porfa))*$`);
/** ¿Está pidiendo que se prenda el PC? */
export const pidePrender = (frase) => PRENDER.test(pelada(frase));

const ESO = /^(?:(?:pues|entonces|si|bueno|listo|dale|pero) )?(?:(apagalo)|(prendelo|enciendelo)|((?:ya )?(?:se apago|esta apagado|quedo apagado)))(?: ya| ahora| de una| del todo)?$/;
/** "Apágalo", "préndelo" o "¿ya se apagó?" cuando lo último que se habló (vista: [{texto, t}]) fue del PC: la frase completa. Si no, la misma. */
export function completar(frase, vista, ahora = Date.now()) {
  const m = pelada(frase).match(ESO), u = m && (vista || []).filter((x) => x.texto && !x.solo).at(-1);
  if (!u || ahora - u.t > 10 * 60000) return frase;
  const t = sinTildes(u.texto).toLowerCase();
  if (!/\b(pc|compu|computador|computadora)\b/.test(t) || /\b(ia|phone ?box|pantalla|musica|volumen)\b/.test(t)) return frase;
  return m[1] ? 'apaga el PC' : m[2] ? 'prende el PC' : '¿está apagado el PC?';
}

// ---------- ¿la IA escribió lo que se dijo o se lo inventó? ----------
/** Cuánto habló de verdad, en ms: pedazos de 50 ms por encima del ruido del cuarto (las pausas cortas cuentan). `pcm` en 16 bits. */
export function msDeVoz(pcm, hz) {
  const n = Math.round(hz / 20), f = [];
  for (let i = 0; i + n <= pcm.length; i += n) { let s = 0; for (let k = i; k < i + n; k++) s += pcm[k] * pcm[k]; f.push(Math.sqrt(s / n)); }
  if (!f.length) return 0;
  const piso = [...f].sort((a, b) => a - b)[Math.floor(f.length * 0.15)];
  const voz = f.map((v) => v > Math.max(60, piso * 1.6));
  let total = 0;
  for (let i = 0; i < voz.length;) {
    if (!voz[i]) { i++; continue; }
    let fin = i; // sigue mientras el silencio no pase de 300 ms
    for (let k = i; k < voz.length && k - fin <= 6; k++) if (voz[k]) fin = k;
    if (fin - i >= 2) total += fin - i + 1; // más corto que eso es un golpe, no una palabra
    i = fin + 1;
  }
  return total * 50;
}
/** true = no hubo voz, o el texto ni de lejos cabe en lo que duró (hablando rápido salen unas 18 letras por segundo). Con la
 *  voz bajita se mide de menos, por eso se le regala segundo y medio: lo principal son las reglas del dictado, esto es un respaldo. */
export const dudoso = (texto, ms) => ms < 150 || String(texto).length / 22 > ms / 1000 + 1.5;

/** "busca en internet quién ganó" / "averigua en Google el precio de…" → lo que hay que buscar; null si no pide eso. */
export function pideInternet(t) {
  const m = String(t).trim().replace(/^[¿¡]/, '').match(/^(?:(?:hola|oye|hey)[\s,]+)?(?:aria[\s,]+)?(?:por favor[\s,]+)?(?:me\s+)?(?:(?:puedes|podr[ií]as)\s+)?(?:b[uú]sca(?:r|me|rme)?|averigua(?:r|me|rme)?|investiga(?:r|me|rme)?|consulta(?:r|me|rme)?|mira(?:r|me)?)\s+(.+)$/i);
  if (!m || !/\ben (?:el |la )?(?:internet|web)\b/i.test(m[1])) return null;
  const q = m[1].replace(/\s*\ben (?:el |la )?(?:internet|web)\b[\s,:]*/i, ' ').replace(/\s+por favor[.!?]*$/i, '').replace(/[.!?\s]+$/, '').trim();
  return q.length > 2 ? q : null;
}

// ---------- el texto para decirlo en voz alta (la app y los aparatos) ----------
// Que suene como se habla: "$25.000" → "veinticinco mil pesos", "7–10 p. m." → "siete a diez de la noche".
// Las cifras van en palabras: la voz rápida de ElevenLabs lee mal los números largos (los decía cifra por cifra).
const UNID = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
  'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const DECE = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CENT = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
/** 2006563 → "dos millones seis mil quinientos sesenta y tres". uno: cómo termina si acaba en 1 ('uno', 'un' o 'una') */
export function enPalabras(n, uno = 'uno') {
  if (n >= 1e6) {
    const m = Math.floor(n / 1e6), r = n % 1e6;
    return `${m === 1 ? 'un millón' : `${enPalabras(m, 'un')} millones`}${r ? ' ' + enPalabras(r, uno) : ''}`;
  }
  if (n >= 1000) {
    const m = Math.floor(n / 1000), r = n % 1000;
    return `${m === 1 ? 'mil' : `${enPalabras(m, 'un')} mil`}${r ? ' ' + enPalabras(r, uno) : ''}`;
  }
  if (n === 100) return 'cien';
  if (n > 100) return `${CENT[Math.floor(n / 100)]}${n % 100 ? ' ' + enPalabras(n % 100, uno) : ''}`;
  if (n >= 30) return `${DECE[Math.floor(n / 10)]}${n % 10 ? ' y ' + enPalabras(n % 10, uno) : ''}`;
  return n === 1 ? uno : n === 21 ? { un: 'veintiún', una: 'veintiuna' }[uno] || 'veintiuno' : UNID[n];
}
const FEMENINAS = /^(horas?|semanas?|entregas?|tarjetas?|cuotas?|vez|veces|cosas?|noches?|tareas?|deudas?|compras?|personas?|páginas?|citas?|facturas?|metas?|clases?|quincenas?|alertas?|llantas?)$/i;
const dePlata = (n, una, varias) => `${enPalabras(n, 'un')}${n >= 1e6 && n % 1e6 === 0 ? ' de' : ''} ${n === 1 ? una : varias}`;
const VECES = { mil: 1e3, k: 1e3, m: 1e6 };
export function paraDecir(texto) {
  return String(texto).replace(/[*_#`>]/g, '').replace(/https?:\/\/\S+/g, '')
    // teléfonos y números largos sin puntos: cifra por cifra, de a tres
    .replace(/(?<![\p{L}\d$.,])\d{7,}(?![\p{L}\d.,]\d|\d|\s*pesos)/gu, (x) => x.replace(/\d{3}(?=\d{3})/g, '$&, ').replace(/\d/g, (d) => UNID[d] + ' ').replace(/ ,/g, ',').trim())
    .replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1')
    .replace(/([−-])?(US)?\$\s?(\d+)(?:,(\d{1,2})(?!\d))?(?:\s?(mil|millones|millón|[mk])(?![\p{L}\d]))?/giu, (_, menos, us, n, dec, por) => {
      const v = Number(`${n}.${dec || 0}`) * (por ? VECES[por.toLowerCase()] || 1e6 : 1), cent = us && !por ? Math.round((v % 1) * 100) : 0;
      return `${menos ? 'menos ' : ''}${us ? dePlata(cent ? Math.floor(v) : Math.round(v), 'dólar', 'dólares') : dePlata(Math.round(v), 'peso', 'pesos')}${cent ? ` con ${enPalabras(cent, 'un')} centavo${cent === 1 ? '' : 's'}` : ''}`;
    })
    .replace(/(\d)\s*[–-]\s*(?=\d)/g, '$1 a ')
    .replace(/(\d{1,2})(:\d{2})?\s*p\. ?m\./g, (m, h, mm) => `${h}${mm || ''} de la ${Number(h) >= 7 && Number(h) !== 12 ? 'noche' : 'tarde'}`)
    .replace(/(\d{1,2})(:\d{2})?\s*a\. ?m\./g, (m, h, mm) => `${h}${mm || ''} de la ${Number(h) === 12 ? 'noche' : 'mañana'}`)
    .replace(/(?<![\d:])(\d{1,2}):(\d{2})(?![\d:])/g, (m, h, mm) => `${enPalabras(Number(h), 'una')}${{ '00': '', 30: ' y media', 15: ' y cuarto' }[mm] ?? ` y ${enPalabras(Number(mm))}`}`)
    .replace(/°C?/g, ' grados').replace(/(\d)\s*%/g, '$1 por ciento')
    .replace(/(\d)\s*km\/h\b/g, '$1 kilómetros por hora').replace(/(\d)\s*km\b/g, '$1 kilómetros').replace(/(\d)\s*min\b/g, '$1 minutos').replace(/(?<!\d)1\s*h\b/g, '1 hora').replace(/(\d)\s*h\b/g, '$1 horas')
    .replace(/(?<!\d)1(?= de (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre))/g, 'primero')
    // lo demás, menos lo que va pegado a letras (Pulsar N160, Carrera 114A)
    .replace(/(?<![\p{L}\d.,:/])(\d{1,12})(?:,(\d{1,3}))?(?![\p{L}\d:/]|[.,]\d)/gu, (m, n, dec, k, todo) => {
      const sigue = todo.slice(k + m.length).match(/^ (\p{L}+)/u)?.[1] || '';
      const uno = /(^|\s)las? $/.test(todo.slice(0, k)) || FEMENINAS.test(sigue) ? 'una' : sigue && !/^(de|del|y|o|a|en|con|por|para|que|al|es|está|la|el)$/i.test(sigue) ? 'un' : 'uno';
      const cero = n.length > 1 && n[0] === '0' ? 'cero ' : '';
      return cero + enPalabras(Number(n), dec ? 'uno' : uno) + (dec ? ` coma ${dec[0] === '0' ? 'cero ' : ''}${enPalabras(Number(dec))}` : '');
    })
    .replace(/\s+/g, ' ').trim();
}
// Lo largo se parte en dos: suena la primera frase mientras llega el resto, así empieza a hablar antes. Gasta lo mismo.
export function partirVoz(t) {
  if (t.length < 110) return [t];
  const re = /[.!?…]+\s+(?=[¿¡"“]?[A-ZÁÉÍÓÚÑ0-9])/g;
  for (let m; (m = re.exec(t));) {
    const k = m.index + m[0].length;
    if (k >= 30 && t.length - k >= 40) return [t.slice(0, k).trim(), t.slice(k).trim()];
  }
  return [t];
}
