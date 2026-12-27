// Trae el desprendible de la pagina de Alsea con la sesion que Juan deja abierta. Hace el mismo recorrido que una persona:
// Talentum -> Mis Datos -> Reportes -> Generar reporte, y lee la pagina del comprobante. La contrasena la escribe Juan en
// la ventana de Microsoft: aqui no se lee, no se guarda y en esa pagina no se toca nada.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

class NominaAlsea : Form
{
    public static string TALENTUM = "https://talentum.alsea.com.co", DATOS = "https://www.misdatosalsea.com.co";
    public Action<string> Listo;   // el texto del comprobante
    public Action<string> Fallo;   // "entrar" (Microsoft pide entrar), "falta" (esa quincena no esta), "tiempo"
    public static Action<string> Registro = delegate { };

    static readonly Point LEJOS = new Point(-20000, -20000);
    readonly CoreWebView2Environment env;
    readonly DateTime pago;
    readonly bool visible;
    readonly List<WebView2> paginas = new List<WebView2>(); // la ultima es la que se abrio de ultimas
    readonly System.Windows.Forms.Timer paso = new System.Windows.Forms.Timer { Interval = 1200 };
    readonly DateTime inicio = DateTime.Now;
    DateTime enMicrosoft = DateTime.MinValue;
    bool ocupado, termino;
    string anterior = "";

    public NominaAlsea(CoreWebView2Environment env, DateTime pago, bool visible)
    {
        this.env = env; this.pago = pago; this.visible = visible;
        Text = "Aria · tu desprendible de Alsea";
        ClientSize = new Size(1000, 760);
        StartPosition = visible ? FormStartPosition.CenterScreen : FormStartPosition.Manual;
        ShowInTaskbar = visible;
        if (!visible) { FormBorderStyle = FormBorderStyle.FixedToolWindow; Location = LEJOS; }
        paso.Tick += async delegate { if (ocupado || termino) return; ocupado = true; try { await Avanzar(); } catch (Exception ex) { Registro("error " + ex.GetType().Name); } finally { ocupado = false; } };
        Shown += async delegate
        {
            try { var w = await Nueva(); w.CoreWebView2.Navigate(TALENTUM + "/"); paso.Start(); }
            catch (Exception ex) { Registro("error " + ex.GetType().Name); Terminar(null, "tiempo"); }
        };
        FormClosed += delegate { paso.Stop(); if (!termino) { termino = true; if (Fallo != null) Fallo("cerrada"); } };
    }
    protected override bool ShowWithoutActivation { get { return !visible; } }

    async Task<WebView2> Nueva()
    {
        var w = new WebView2 { Dock = DockStyle.Fill };
        Controls.Add(w); w.BringToFront();
        await w.EnsureCoreWebView2Async(env);
        var c = w.CoreWebView2;
        c.Settings.IsPasswordAutosaveEnabled = false;
        c.Settings.IsGeneralAutofillEnabled = false;
        c.NewWindowRequested += async delegate(object s, CoreWebView2NewWindowRequestedEventArgs e)
        {
            var d = e.GetDeferral();
            try { var n = await Nueva(); e.NewWindow = n.CoreWebView2; e.Handled = true; } finally { d.Complete(); }
        };
        c.WindowCloseRequested += delegate { BeginInvoke(new Action(delegate { Quitar(w); })); };
        paginas.Add(w);
        return w;
    }
    void Quitar(WebView2 w)
    {
        if (paginas.Count < 2 || !paginas.Remove(w)) return;
        Controls.Remove(w); w.Dispose();
        paginas[paginas.Count - 1].BringToFront();
    }

    async Task Avanzar()
    {
        if ((DateTime.Now - inicio).TotalSeconds > (visible ? 900 : 120)) { Terminar(null, "tiempo"); return; }
        var c = paginas[paginas.Count - 1].CoreWebView2;
        Uri u;
        if (!Uri.TryCreate(c.Source, UriKind.Absolute, out u) || u.Scheme == "about") return;
        string sitio = u.GetLeftPart(UriPartial.Authority);
        if (sitio != TALENTUM && sitio != DATOS && sitio != DATOS.Replace("://www.", "://"))
        {
            // Microsoft: si la sesion sigue abierta pasa sola; si no, le toca a Juan
            if (enMicrosoft == DateTime.MinValue) { enMicrosoft = DateTime.Now; Nota("entrando con Microsoft"); }
            if (!visible && (DateTime.Now - enMicrosoft).TotalSeconds > 25) Terminar(null, "entrar");
            return;
        }
        enMicrosoft = DateTime.MinValue;
        int q = (pago.Month - 1) * 2 + (pago.Day <= 15 ? 1 : 2);
        string js = "(" + PASO + ")(" + (sitio == TALENTUM ? "true" : "false") + "," + pago.Year + "," + pago.Month + "," + q + ")";
        string t = await c.ExecuteScriptAsync(js);
        if (termino || string.IsNullOrEmpty(t) || t == "null") return;
        var r = new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Deserialize<Dictionary<string, object>>(t);
        string e2 = Convert.ToString(r["e"]);
        Nota(e2 + (r.ContainsKey("d") ? " " + r["d"] : ""));
        if (e2 == "listo") Terminar(Convert.ToString(r["texto"]), null);
        else if (e2 == "falta") Terminar(null, "falta");
    }
    // Solo por donde va: nada de lo que dicen las paginas
    void Nota(string s) { if (s == anterior || s == "espera") return; anterior = s; Registro(s); }

    void Terminar(string texto, string fallo)
    {
        if (termino) return;
        termino = true; paso.Stop(); Registro(fallo ?? "leido");
        if (texto != null) { if (Listo != null) Listo(texto); } else if (Fallo != null) Fallo(fallo);
        Close();
    }

    // Un paso cada vez. Despues de cada toque espera a que la pagina cambie antes de insistir.
    const string PASO = @"function (talentum, anio, mes, periodo) {
  var W = window, ya = Date.now(), cuerpo = document.body;
  if (!cuerpo || document.readyState !== 'complete' || W.__espera > ya) return { e: 'espera' };
  var ver = function (x) { return x && x.offsetParent !== null; }, txt = function (x) { return (x.innerText || x.value || '').replace(/\s+/g, ' ').trim(); };
  var toca = function (x, e, s) { W.__espera = Date.now() + s * 1000; x.click(); return { e: e }; };
  if (talentum) {
    var m = [].slice.call(document.images).filter(function (i) { return /mis datos/i.test(i.alt) && ver(i); })[0];
    if (m) return toca(m, 'menu', 20);
    var b = [].slice.call(document.querySelectorAll('button,a,input[type=button]')).filter(function (x) { return /^login/i.test(txt(x)) && ver(x); })[0];
    return b ? toca(b, 'boton de entrar', 30) : { e: 'espera' };
  }
  if (/comprobante de n/i.test(document.title) || (/neto a pagar/i.test(cuerpo.innerText) && /comprobante de n/i.test(cuerpo.innerText))) return { e: 'listo', texto: cuerpo.innerText };
  if (/cerrar/i.test(location.pathname)) { W.__espera = ya + 10000; return { e: 'sesion cerrada' }; }
  if (!/reportes\.aspx/i.test(location.pathname)) { W.__espera = ya + 15000; location.href = 'Reportes.aspx'; return { e: 'a reportes' }; }
  if (W.__pedido) return { e: 'falta', d: 'no abrio el comprobante' };
  var ss = [].slice.call(document.querySelectorAll('select')), i = -1;
  ss.some(function (s, k) { var si = [].slice.call(s.options).some(function (o) { return /^20\d\d$/.test(o.text.trim()); }); if (si) i = k; return si; });
  if (i < 0 || !ss[i + 2]) return { e: 'reportes sin listas', d: ss.length };
  var MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][mes - 1];
  var quiero = [String(anio), MES, String(periodo)], nombre = ['anio', 'mes', 'periodo'];
  for (var k = 0; k < 3; k++) {
    var s = ss[i + k], o = [].slice.call(s.options).filter(function (x) { return x.text.trim().toLowerCase().replace(/^0+(?=\d)/, '') === quiero[k]; })[0];
    if (!o) return { e: 'falta', d: nombre[k] };
    if (!o.selected) { W.__espera = ya + 4000; s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); return { e: 'escoge ' + nombre[k] }; }
  }
  var l = [].slice.call(document.querySelectorAll('label')).filter(function (x) { return /^desprendible/i.test(txt(x)); })[0], ch = l && (document.getElementById(l.htmlFor) || l.querySelector('input'));
  if (!ch) return { e: 'reportes sin casilla' };
  if (!ch.checked) return toca(ch, 'marca la casilla', 4);
  var g = [].slice.call(document.querySelectorAll('a,button,input[type=submit]')).filter(function (x) { return /^generar reporte/i.test(txt(x)); })[0];
  if (!g) return { e: 'reportes sin boton' };
  W.__pedido = true;
  return toca(g, 'generar', 30);
}";
}
