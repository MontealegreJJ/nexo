/**
 * Aria · correo — script de Google para tu propia cuenta de Gmail.
 *
 * Cada 15 minutos mira lo nuevo de la bandeja de entrada, se lo pasa a Aria y hace lo que ella diga:
 *   - importante, extracto o factura → estrella + etiqueta "Aria/Importante" (y Aria te avisa al celular)
 *   - basura (promociones, boletines) → a la papelera. Gmail la guarda 30 días y desde Aria la puedes recuperar.
 *     En modo "ensayo" no bota nada: solo le pone la etiqueta "Aria/Basura".
 * Cada conversación revisada queda con la etiqueta "Aria"; si llega una respuesta nueva (sin leer) se revisa otra vez.
 * Sirve para varias cuentas: instálalo en cada Gmail (personal, profesional, universidad…) con la misma ARIA_CLAVE.
 * En Aria → Correo cada cuenta tiene su nombre y su modo (botar, solo marcar o solo avisar).
 * A Aria solo le llega el remitente, el asunto, los nombres de los adjuntos y el inicio del texto (700 letras).
 * La excepción son los extractos de tus tarjetas: de esos manda también el PDF, tal como llegó (cerrado con su clave).
 * Tu PC lo abre, lo lee y lo borra de la nube. De las facturas de Claro, Movistar, Tigo o ETB manda el detalle de lo que cobran.
 * Lo que solo importa un rato se limpia solo: a los 3 días van a la papelera los avisos de inicio de sesión, los envíos
 * exitosos y las compras en camino; a los 7 días las citas, los pagos rechazados y lo demás pierden la estrella (no se borran).
 *
 * Versión 2 (27 de diciembre).
 * Si ya lo tenías instalado: borra todo lo que hay, pega este archivo y guarda. No hay que volver a ejecutar "instalar".
 *
 * Cómo instalarlo (una sola vez):
 *   1. Abre script.google.com con tu cuenta de Gmail → Nuevo proyecto → borra lo que hay y pega este archivo.
 *   2. Engranaje (Configuración del proyecto) → Propiedades del script → Agregar: ARIA_CLAVE = la clave que te da Aria.
 *   3. Arriba elige la función "instalar" y toca Ejecutar. Google pide permiso para tu Gmail: acéptalo
 *      (si sale "Google no verificó esta app": Configuración avanzada → Ir a … (no seguro); la app es tuya).
 * Para apagarlo: elige "desinstalar" y Ejecutar.
 */
const URL_ARIA = 'https://dbrdygqbuwprosvalicd.supabase.co/functions/v1/correo';
const POR_VUELTA = 40;       // hilos por vuelta (cada vuelta tiene 6 minutos de límite)
const PRIMERA_VEZ = '7d';     // la primera vez revisa la última semana

function instalar() {
  desinstalar();
  ScriptApp.newTrigger('revisar').timeBased().everyMinutes(15).create();
  etiqueta_('Aria'); etiqueta_('Aria/Importante'); etiqueta_('Aria/Basura');
  const r = revisar();
  Logger.log('Listo: Aria revisa este correo (' + Session.getActiveUser().getEmail() + ') cada 15 minutos. Primera vuelta: ' + JSON.stringify(r));
}

function desinstalar() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'revisar').forEach((t) => ScriptApp.deleteTrigger(t));
}

function revisar() {
  const clave = PropertiesService.getScriptProperties().getProperty('ARIA_CLAVE');
  if (!clave) throw new Error('Falta ARIA_CLAVE: Configuración del proyecto → Propiedades del script');
  const visto = etiqueta_('Aria'), imp = etiqueta_('Aria/Importante'), bas = etiqueta_('Aria/Basura');
  const filtro = 'in:inbox -label:Aria newer_than:' + PRIMERA_VEZ;
  const respuestas = 'in:inbox label:Aria is:unread newer_than:2d';
  const hilos = GmailApp.search(filtro, 0, POR_VUELTA).concat(GmailApp.search(respuestas, 0, 20));
  const promos = ids_(GmailApp.search('in:inbox newer_than:' + PRIMERA_VEZ + ' category:promotions', 0, 200));
  const social = ids_(GmailApp.search('in:inbox newer_than:' + PRIMERA_VEZ + ' category:social', 0, 200));
  const cache = CacheService.getScriptCache();
  const yo = Session.getActiveUser().getEmail().toLowerCase();
  const correos = [], porId = {};
  for (const h of hilos) {
    const ms = h.getMessages();
    const m = ms[ms.length - 1];
    const id = m.getId();
    if (porId[id] || cache.get('m:' + id)) continue; // ese mensaje ya se revisó
    const de = m.getFrom();
    const correo = (de.match(/<([^>]+)>/) || [null, de])[1].trim().toLowerCase();
    if (correo === yo) { h.addLabel(visto); continue; } // lo que te mandas a ti mismo no se toca
    let texto = '';
    try { texto = m.getPlainBody() || ''; } catch (e) { texto = ''; }
    let adjuntos = [];
    try { adjuntos = m.getAttachments({ includeInlineImages: false }).map((a) => a.getName()); } catch (e) { adjuntos = []; }
    porId[id] = h;
    correos.push({
      id: id, de: de, asunto: h.getFirstMessageSubject() || m.getSubject() || '(sin asunto)', fecha: m.getDate().toISOString(),
      texto: texto.replace(/\s+/g, ' ').slice(0, 700), adjuntos: adjuntos, conocido: conocido_(correo),
      promo: !!promos[h.getId()], social: !!social[h.getId()],
    });
  }
  const r = UrlFetchApp.fetch(URL_ARIA, {
    method: 'post', contentType: 'application/json', headers: { 'x-aria-clave': clave },
    payload: JSON.stringify({ cuenta: yo, v: 2, correos: correos }), muteHttpExceptions: true,
  });
  const cod = r.getResponseCode();
  let j = {};
  try { j = JSON.parse(r.getContentText()); } catch (e) { j = {}; }
  if (cod !== 200) throw new Error('Aria respondió ' + cod + ': ' + (j.error || r.getContentText().slice(0, 200)));
  // lo que pediste recuperar desde Aria vuelve a la bandeja
  for (const id of j.recuperar || []) {
    try { const h = GmailApp.getMessageById(id).getThread(); h.moveToInbox(); h.removeLabel(bas); } catch (e) { /* ya no existe */ }
  }
  const pdfs = mandarExtractos_(j.pedir || [], yo, clave);
  const facturas = mandarFacturas_(j, yo, clave);
  const vencidos = vencer_(j.vencer || [], imp, yo, clave);
  if (j.reintentar) return { revisados: 0, reintentar: true, error: j.error };
  let n = { importante: 0, papelera: 0, marcar: 0, nada: 0, extractos: pdfs, facturas: facturas, vencidos: vencidos };
  for (const a of j.acciones || []) {
    const h = porId[a.id];
    if (!h) continue;
    if (a.accion === 'importante') { h.addLabel(imp); const ms = h.getMessages(); ms[ms.length - 1].star(); }
    else if (a.accion === 'marcar') h.addLabel(bas);
    h.addLabel(visto);
    if (a.accion === 'papelera') h.moveToTrash();
    cache.put('m:' + a.id, '1', 21600);
    n[a.accion] = (n[a.accion] || 0) + 1;
  }
  return n;
}

// Los PDF de los extractos que Aria pidió. Si el correo solo trae un enlace, se lo dice para que no lo vuelva a pedir.
function mandarExtractos_(ids, yo, clave) {
  let n = 0;
  for (const id of ids) {
    try {
      const pdfs = GmailApp.getMessageById(id).getAttachments({ includeInlineImages: false })
        .filter((a) => (/\.pdf$/i.test(a.getName()) || a.getContentType() === 'application/pdf') && a.getSize() < 4400000).slice(0, 3);
      const envios = pdfs.length ? pdfs.map((a, i) => ({ id: id, n: i, nombre: a.getName(), datos: Utilities.base64Encode(a.getBytes()) })) : [{ id: id, nada: true }];
      for (const x of envios) {
        const manda = (e) => UrlFetchApp.fetch(URL_ARIA, { method: 'post', contentType: 'application/json', headers: { 'x-aria-clave': clave }, payload: JSON.stringify({ cuenta: yo, extracto: e }), muteHttpExceptions: true }).getResponseCode();
        const cod = manda(x);
        if (cod === 200 && !x.nada) n++;
        else if (cod === 400 && x.n === 0) manda({ id: id, nada: true }); // no era un PDF de verdad: que no lo vuelva a pedir
      }
    } catch (e) { Logger.log('Extracto ' + id + ': ' + e); }
  }
  return n;
}

function mandar_(clave, cosa) {
  cosa.v = 2;
  return UrlFetchApp.fetch(URL_ARIA, { method: 'post', contentType: 'application/json', headers: { 'x-aria-clave': clave }, payload: JSON.stringify(cosa), muteHttpExceptions: true }).getResponseCode();
}

// La factura electrónica viene en un ZIP con el PDF y un XML que trae cada cobro con su valor: solo se manda el XML.
function xmlDe_(m) {
  const as = m.getAttachments({ includeInlineImages: false });
  for (const a of as) {
    if (/\.xml$/i.test(a.getName())) return a.getDataAsString('UTF-8');
    if (!/\.zip$/i.test(a.getName()) || a.getSize() > 8000000) continue;
    const x = Utilities.unzip(a.copyBlob().setContentType('application/zip')).filter((b) => /\.xml$/i.test(b.getName()))[0];
    if (x) return x.getDataAsString('UTF-8');
  }
  return '';
}
function mandarFacturas_(j, yo, clave) {
  let n = 0;
  // la primera vez trae las del último año, para tener con qué comparar
  const guardado = PropertiesService.getScriptProperties();
  for (const dom of j.historial || []) {
    if (guardado.getProperty('hist:' + dom)) continue;
    try {
      const ms = [].concat.apply([], GmailApp.search('from:' + dom + ' newer_than:1y has:attachment', 0, 15).map((h) => h.getMessages()));
      const nuevas = {}; (j.facturas || []).forEach((id) => (nuevas[id] = true)); // esas van al final, cuando ya haya con qué comparar
      ms.sort((a, b) => a.getDate() - b.getDate()).filter((m) => !nuevas[m.getId()]).slice(-15).forEach((m) => {
        const xml = xmlDe_(m);
        if (xml && mandar_(clave, { cuenta: yo, factura: { id: m.getId(), de: m.getFrom(), asunto: m.getSubject(), fecha: m.getDate().toISOString(), xml: xml } }) === 200) n++;
      });
      guardado.setProperty('hist:' + dom, '1');
    } catch (e) { Logger.log('Facturas de ' + dom + ': ' + e); }
  }
  for (const id of j.facturas || []) {
    try {
      const xml = xmlDe_(GmailApp.getMessageById(id));
      if (mandar_(clave, { cuenta: yo, factura: xml ? { id: id, xml: xml } : { id: id, nada: true } }) === 200) n++;
    } catch (e) { Logger.log('Factura ' + id + ': ' + e); }
  }
  return n;
}

// Correos que ya no importan. No toca una conversación donde contestaste o donde llegó algo más nuevo.
function vencer_(lista, imp, yo, clave) {
  const hechos = [];
  for (const v of lista) {
    let hecho = 'nada';
    try {
      const m = GmailApp.getMessageById(v.id), h = m.getThread(), ms = h.getMessages();
      const mio = ms.some((x) => x.getFrom().toLowerCase().indexOf(yo) >= 0), ultimo = ms[ms.length - 1].getId() === v.id;
      if (v.accion === 'papelera' && ultimo && !mio) { h.moveToTrash(); hecho = 'papelera'; }
      else { m.unstar(); if (ultimo) h.removeLabel(imp); hecho = 'soltar'; }
    } catch (e) { /* ya no existe */ }
    hechos.push({ id: v.id, accion: hecho });
  }
  if (hechos.length) mandar_(clave, { cuenta: yo, vencidos: hechos });
  return hechos.length;
}

function etiqueta_(nombre) { return GmailApp.getUserLabelByName(nombre) || GmailApp.createLabel(nombre); }
function ids_(hilos) { const o = {}; hilos.forEach((h) => (o[h.getId()] = true)); return o; }
// ¿Le has escrito a esta dirección? (se recuerda 6 horas para no buscar cada vez)
function conocido_(correo) {
  if (!correo || correo.indexOf('@') < 0) return false;
  const cache = CacheService.getScriptCache(), k = 'c:' + correo.slice(0, 200);
  const g = cache.get(k);
  if (g !== null) return g === '1';
  const si = GmailApp.search('in:sent to:' + correo, 0, 1).length > 0;
  cache.put(k, si ? '1' : '0', 21600);
  return si;
}
