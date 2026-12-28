// Aria en el PC: trabaja oculta (solo se ve el icono junto al reloj de Windows). Abre la app en #tablero fuera de la
// pantalla, le pasa lo que hay que mostrar al panel de PhoneBox (POST local), escucha cuando se abre con --hablar (el
// orbe del panel) y hace en el PC lo que Aria pide (Control.cs) y escoge el microfono (Audio.cs).
// Se compila con el csc.exe que trae Windows (C# 5): ver instalar.ps1.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class Programa
{
    [STAThread]
    static void Main(string[] args)
    {
        bool hablar = Array.IndexOf(args, "--hablar") >= 0, nomina = Array.IndexOf(args, "--nomina") >= 0;
        bool primera;
        using (var m = new Mutex(true, "AriaWidgetPC", out primera))
        {
            if (!primera)
            {
                IntPtr h = Win.FindWindow(null, Ventana.TITULO);
                if (h != IntPtr.Zero && hablar) Win.PostMessage(h, Ventana.WM_HABLAR, IntPtr.Zero, IntPtr.Zero);
                if (h != IntPtr.Zero && nomina) Win.PostMessage(h, Ventana.WM_NOMINA, IntPtr.Zero, IntPtr.Zero);
                return;
            }
            Win.SetProcessDPIAware();
            Application.EnableVisualStyles();
            Application.Run(new Ventana(hablar));
        }
    }
}

static class Win
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string clase, string titulo);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}

class Ventana : Form
{
    public const string TITULO = "Aria widget del PC";
    public const int WM_HABLAR = 0x8001, WM_NOMINA = 0x8002; // WM_APP + 1 y + 2
    const string BASE = "https://montealegrejj.github.io/nexo/";
    const string PANEL = "http://127.0.0.1:8765/api/push/aria"; // PhoneBox, solo en este PC

    static readonly string Carpeta = AppDomain.CurrentDomain.BaseDirectory;
    readonly WebView2 web = new WebView2();
    readonly NotifyIcon bandeja = new NotifyIcon();
    readonly System.Windows.Forms.Timer reloj = new System.Windows.Forms.Timer();
    bool cerrando, lista, hablarAlAbrir, seVe;
    readonly JavaScriptSerializer json = new JavaScriptSerializer();
    volatile string ultimo;
    readonly Oido oido;
    static readonly string SIN_SALUDO = Path.Combine(Carpeta, "sin-saludo.txt"); // si existe, Juan lo apago
    readonly Presencia presencia = new Presencia();
    static readonly string VOSK = Path.Combine(Carpeta, "vosk"), SIN_NOMBRE = Path.Combine(Carpeta, "sin-hola-aria.txt");
    static readonly string SIN_APLAUSOS = Path.Combine(Carpeta, "sin-aplausos.txt"); // si existe, Juan los apago

    public Ventana(bool hablar)
    {
        hablarAlAbrir = hablar;
        Text = TITULO;
        FormBorderStyle = FormBorderStyle.FixedToolWindow;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.FromArgb(12, 7, 4);
        ClientSize = new Size(520, 760);
        Location = LEJOS;
        try { Icon = new Icon(Path.Combine(Carpeta, "aria.ico")); } catch { }
        web.Dock = DockStyle.Fill;
        web.DefaultBackgroundColor = BackColor;
        Controls.Add(web);

        var menu = new ContextMenuStrip();
        menu.Items.Add("Hablarle a Aria", null, delegate { Hablar(); });
        oido = new Oido("CABLE Output", delegate(bool nombre) { try { BeginInvoke(new Action(delegate { Llamaron(nombre); })); } catch { } }) { ConAplausos = !File.Exists(SIN_APLAUSOS), Vosk = VOSK, Quieto = Presencia.Quieto, ConNombre = Palabra.Hay(VOSK) && !File.Exists(SIN_NOMBRE) };
        var notas = new Queue<string>(); // los ultimos golpes oidos (solo que tan fuertes fueron), para poder ajustarlo
        try { foreach (var l in File.ReadAllLines(Path.Combine(Carpeta, "aplausos.log"))) notas.Enqueue(l); while (notas.Count > 299) notas.Dequeue(); } catch { } // lo de antes de reiniciar no se pierde
        notas.Enqueue(DateTime.Now.ToString("HH:mm:ss.fff ") + "--- abrio el " + DateTime.Now.ToString("dd/MM"));
        oido.Registro = delegate(string n)
        {
            notas.Enqueue(DateTime.Now.ToString("HH:mm:ss.fff ") + n); if (notas.Count > 300) notas.Dequeue();
            try { File.WriteAllLines(Path.Combine(Carpeta, "aplausos.log"), notas); } catch { }
        };
        var ap = new ToolStripMenuItem("Escuchar con dos aplausos") { Checked = oido.ConAplausos, CheckOnClick = true };
        ap.CheckedChanged += delegate
        {
            oido.ConAplausos = ap.Checked;
            try { if (ap.Checked) File.Delete(SIN_APLAUSOS); else File.WriteAllText(SIN_APLAUSOS, "apagado"); } catch { }
        };
        menu.Items.Add(ap);
        if (Palabra.Hay(VOSK))
        {
            var no = new ToolStripMenuItem("Escuchar cuando diga “Hola Aria”") { Checked = oido.ConNombre, CheckOnClick = true };
            no.CheckedChanged += delegate { oido.ConNombre = no.Checked; try { if (no.Checked) File.Delete(SIN_NOMBRE); else File.WriteAllText(SIN_NOMBRE, "apagado"); } catch { } };
            menu.Items.Add(no);
        }
        var ia = new ToolStripMenuItem("IA del PC (quítale el chulo para jugar)") { Checked = Ia.Puesta };
        ia.Click += delegate { bool si = !Ia.Puesta; ThreadPool.QueueUserWorkItem(delegate { try { Ia.Poner(si); } catch (Exception ex) { Anotar(ex); } }); };
        Ia.Cambio = delegate { try { BeginInvoke(new Action(delegate { ia.Checked = Ia.Puesta; bandeja.Text = Ia.Puesta ? "Aria" : "Aria · IA del PC apagada"; })); } catch { } };
        menu.Items.Add(ia);
        menu.Items.Add("Contraseñas de los extractos…", null, delegate { Claves.Ventana(Icon); });
        menu.Items.Add("Traer mi desprendible de Alsea…", null, delegate { TraerNomina(true); });
        solo.Checked = File.Exists(NOMINA_SOLA); solo.CheckOnClick = true;
        solo.CheckedChanged += delegate { try { if (solo.Checked) File.WriteAllText(NOMINA_SOLA, "si"); else File.Delete(NOMINA_SOLA); } catch { } };
        menu.Items.Add(solo);
        NominaAlsea.Registro = AnotarNomina;
        Claves.Cambio = delegate { MandarClaves(true); }; // hay una nueva: que intente otra vez los que no abrieron
        var sal = new ToolStripMenuItem("Saludarme por la mañana") { Checked = !File.Exists(SIN_SALUDO), CheckOnClick = true };
        sal.CheckedChanged += delegate { try { if (sal.Checked) File.Delete(SIN_SALUDO); else File.WriteAllText(SIN_SALUDO, "apagado"); } catch { } };
        menu.Items.Add(sal);
        var llega = new System.Windows.Forms.Timer { Interval = 5000 };
        llega.Tick += delegate
        {
            if (!lista || cerrando || !presencia.Llego(DateTime.Now, Presencia.Quieto()) || !sal.Checked) return;
            Luego(4000, delegate { if (web.CoreWebView2 != null) web.CoreWebView2.ExecuteScriptAsync("window.ariaSaludar && window.ariaSaludar()"); }); // la pagina puede estar entrando a la cuenta
        };
        llega.Start();
        var cop = new ToolStripMenuItem("Copias de mis datos…");
        cop.Click += delegate { try { Directory.CreateDirectory(Copias.Carpeta()); Process.Start("explorer.exe", "\"" + Copias.Carpeta() + "\""); } catch (Exception ex) { Anotar(ex); } };
        menu.Opening += delegate { try { var u = Copias.Ultima(Copias.Carpeta()); cop.Text = "Copias de mis datos (" + (u == null ? "todavía ninguna" : "última: " + u.Value.ToString("d MMM, h:mm tt", new System.Globalization.CultureInfo("es-CO"))) + ")…"; } catch { } };
        menu.Items.Add(cop);
        menu.Items.Add("Abrir la app", null, delegate { AbrirApp(BASE); });
        menu.Items.Add("Recargar", null, delegate { if (web.CoreWebView2 != null) web.CoreWebView2.Navigate(BASE + "#tablero"); });
        menu.Items.Add("Ver u ocultar la ventana", null, delegate { Ver(!seVe); });
        menu.Items.Add("Cerrar Aria", null, delegate { cerrando = true; Close(); });
        bandeja.Icon = Icon; bandeja.Text = Ia.Puesta ? "Aria" : "Aria · IA del PC apagada"; bandeja.ContextMenuStrip = menu; bandeja.Visible = true;
        Apagado.Avisar = delegate(string t) { try { BeginInvoke(new Action(delegate { avisoClave = avisoNomina = false; bandeja.ShowBalloonTip(20000, "Aria", t, ToolTipIcon.Warning); })); } catch { } };
        Apagado.Adios = delegate { try { BeginInvoke(new Action(delegate { if (web.CoreWebView2 != null) web.CoreWebView2.ExecuteScriptAsync("window.ariaAdios && window.ariaAdios()"); })); } catch { } };
        bandeja.BalloonTipClicked += delegate { if (avisoClave) { avisoClave = false; Claves.Ventana(Icon); } else if (avisoNomina) { avisoNomina = false; TraerNomina(true); } else if (!avisoListo) Apagado.Cancelar(); avisoListo = false; };
        bandeja.BalloonTipClosed += delegate { avisoClave = avisoNomina = avisoListo = false; };
        bandeja.DoubleClick += delegate { Hablar(); };

        reloj.Interval = 60000; // PhoneBox olvida lo que se le mandó si se reinicia
        reloj.Tick += delegate { AlPanel(); };
        var mt = new Thread(Microfono) { IsBackground = true }; mt.SetApartmentState(ApartmentState.MTA); mt.Start();
        Load += async delegate { await Arrancar(); oido.Empezar(); };
    }

    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams
    {
        get { var p = base.CreateParams; p.ExStyle |= 0x80; return p; } // WS_EX_TOOLWINDOW: ni barra de tareas ni Alt+Tab
    }
    // Lejos de la pantalla y no escondida: una pagina escondida se duerme y no podria escuchar
    static readonly Point LEJOS = new Point(-20000, -20000);
    void Ver(bool si)
    {
        seVe = si;
        var a = Screen.PrimaryScreen.WorkingArea;
        Location = si ? new Point(a.Right - Width - 20, a.Bottom - Height - 20) : LEJOS;
        if (si) Activate();
    }

    async Task Arrancar()
    {
        try
        {
            var op = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required --disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-background-timer-throttling --disable-renderer-backgrounding", "es-CO");
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Carpeta, "perfil"), op);
            entorno = env;
            await web.EnsureCoreWebView2Async(env);
            var c = web.CoreWebView2;
            c.Settings.IsStatusBarEnabled = false;
            c.Settings.IsZoomControlEnabled = true;
            c.PermissionRequested += delegate(object s, CoreWebView2PermissionRequestedEventArgs e)
            {
                if (DeAria(e.Uri) && e.PermissionKind == CoreWebView2PermissionKind.Microphone) e.State = CoreWebView2PermissionState.Allow;
            };
            c.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; Abrir(e.Uri); };
            c.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs e) { if (!DeAria(e.Uri)) { e.Cancel = true; Abrir(e.Uri); } };
            c.WebMessageReceived += delegate(object s, CoreWebView2WebMessageReceivedEventArgs e)
            {
                if (!DeAria(e.Source)) return;
                string t = e.WebMessageAsJson;
                if (t == null || !t.StartsWith("{")) return;
                if (t.StartsWith("{\"claves\":")) MandarClaves(false);
                else if (t.StartsWith("{\"falta_clave\":")) FaltaClave();
                else if (t.StartsWith("{\"descargas\":")) MandarDescargas(t);
                else if (t.StartsWith("{\"copia\":")) GuardarCopia(t);
                else if (t.StartsWith("{\"nomina_faltan\":")) FaltaNomina(t);
                else if (t.StartsWith("{\"pc\":")) { if (t.Length < 200000) AlPC(t); } // los textos para la IA son largos
                else if (t.Length <= 20000) { ultimo = t; AlPanel(); }
            };
            c.NavigationCompleted += delegate(object s, CoreWebView2NavigationCompletedEventArgs e)
            {
                if (e.IsSuccess) { lista = true; if (hablarAlAbrir) { hablarAlAbrir = false; Luego(2500, Hablar); } }
                else Luego(15000, delegate { c.Navigate(BASE + "#tablero"); }); // sin internet al prender: insiste
            };
            c.ProcessFailed += delegate { Luego(3000, delegate { try { c.Reload(); } catch { cerrando = true; Application.Restart(); } }); };
            c.Navigate(BASE + "#tablero");
            reloj.Start();
        }
        catch (Exception ex)
        {
            File.AppendAllText(Path.Combine(Carpeta, "error.log"), DateTime.Now + " " + ex + Environment.NewLine);
            bandeja.ShowBalloonTip(8000, "Aria", "Aria no pudo arrancar. El detalle quedó en error.log.", ToolTipIcon.Warning);
        }
    }

    static bool DeAria(string uri) { return uri != null && uri.StartsWith(BASE, StringComparison.OrdinalIgnoreCase); }
    void Luego(int ms, Action f)
    {
        var t = new System.Windows.Forms.Timer { Interval = ms };
        t.Tick += delegate { t.Stop(); t.Dispose(); if (!cerrando) f(); };
        t.Start();
    }
    // Quien llama a Aria (aplausos, orbe del PhoneBox) esta cerca del celular: se le oye por ahi mientras este sonando
    void Hablar() { Hablar(false, false); }
    void Hablar(bool pitar, bool panel) // panel: tocaron el orbe del PhoneBox
    {
        if (!lista) { hablarAlAbrir = true; return; }
        ThreadPool.QueueUserWorkItem(delegate
        {
            string mic = CelularVivo() ? "'CABLE Output'" : panel ? "'@celular'" : ""; // sin cable, que escuche el celular
            if (pitar) MostrarAria();
            if (pitar) { try { Console.Beep(880, 120); } catch { } Thread.Sleep(80); } // antes de grabar, para que no se oiga el pitido
            try { BeginInvoke(new Action(delegate { if (!cerrando) web.CoreWebView2.ExecuteScriptAsync("window.ariaHablar && window.ariaHablar(" + mic + ")"); })); } catch { }
        });
    }
    static void MostrarAria()
    {
        ThreadPool.QueueUserWorkItem(delegate
        {
            try { PhoneBox.Atender(); } catch (Exception ex) { Anotar(ex); }
            try { using (var w = new Rapido()) { w.Proxy = null; w.Encoding = System.Text.Encoding.UTF8; w.Headers["Content-Type"] = "application/json"; w.UploadString("http://127.0.0.1:8765/api/notify", "{\"title\":\"Aria\",\"text\":\"Te escucho\",\"seconds\":2,\"vibrate\":false,\"sound\":false,\"wake\":true,\"page\":\"aria\",\"countdown\":0}"); } } catch { }
        });
    }
    class Rapido : WebClient { protected override WebRequest GetWebRequest(Uri u) { var r = base.GetWebRequest(u); r.Timeout = 1500; return r; } }
    static bool CelularVivo()
    {
        try { using (var w = new Rapido()) { w.Proxy = null; return w.DownloadString("http://127.0.0.1:8765/api/phone-mic").Contains("\"state\":\"live\""); } } catch { return false; }
    }

    // Dos aplausos o "Hola Aria": un pitido corto para saber que ya se puede hablar
    DateTime aplaudio = DateTime.MinValue;
    void Llamaron(bool nombre)
    {
        if (cerrando || !lista || (DateTime.Now - aplaudio).TotalSeconds < 5) return;
        if (nombre && (ultimo ?? "").Contains("\"estado\":\"escuchando\"")) return; // ya lo estaba oyendo: que no se calle
        aplaudio = DateTime.Now;
        Hablar(true, false);
    }

    void Abrir(string uri)
    {
        if (DeAria(uri)) { AbrirApp(uri); return; }
        Uri u;
        if (Uri.TryCreate(uri, UriKind.Absolute, out u) && (u.Scheme == "https" || u.Scheme == "http")) try { Process.Start(u.AbsoluteUri); } catch { }
    }
    void AbrirApp(string uri)
    {
        Uri u;
        if (!DeAria(uri) || !Uri.TryCreate(uri, UriKind.Absolute, out u)) return;
        string chrome = @"C:\Program Files\Google\Chrome\Application\chrome.exe";
        try
        {
            if (File.Exists(chrome)) Process.Start(chrome, "--profile-directory=Default \"--app=" + u.AbsoluteUri + "\"");
            else Process.Start(u.AbsoluteUri);
        }
        catch { }
    }

    // Lo que se ve en el widget, para la página de Aria en el PhoneBox
    void AlPanel()
    {
        string t = ultimo;
        if (t == null) return;
        ThreadPool.QueueUserWorkItem(delegate
        {
            try
            {
                using (var w = new WebClient())
                {
                    w.Proxy = null;
                    w.Headers[HttpRequestHeader.ContentType] = "application/json";
                    w.UploadData(PANEL, "POST", Encoding.UTF8.GetBytes(t));
                }
            }
            catch { } // PhoneBox cerrado: no pasa nada
        });
    }

    // Las contraseñas de los extractos, solo para la pagina de Aria de este programa
    void MandarClaves(bool nueva)
    {
        if (cerrando || web.CoreWebView2 == null || !DeAria(web.CoreWebView2.Source)) return;
        web.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { claves = Claves.Leer(), nueva = nueva }));
    }
    // La copia de cada dia (Copias.cs): la pagina manda sus datos y aqui se guardan en el disco
    bool avisoCopia;
    void GuardarCopia(string t)
    {
        ThreadPool.QueueUserWorkItem(delegate
        {
            bool ok = false;
            try
            {
                Copias.Guardar(Convert.ToString(new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Deserialize<Dictionary<string, object>>(t)["copia"]), DateTime.Today, Copias.Carpeta());
                ok = true;
            }
            catch (Exception ex) { Anotar(ex); }
            try
            {
                BeginInvoke(new Action(delegate
                {
                    if (!ok && !avisoCopia) { avisoCopia = avisoListo = true; avisoClave = avisoNomina = false; bandeja.ShowBalloonTip(15000, "Aria", "No pude guardar la copia de tus datos en el disco.", ToolTipIcon.Warning); }
                    if (!cerrando && web.CoreWebView2 != null && DeAria(web.CoreWebView2.Source)) web.CoreWebView2.PostWebMessageAsJson(ok ? "{\"copia\":true}" : "{\"copia\":false}");
                }));
            }
            catch { }
        });
    }
    // Los PDF recien descargados, por si uno es el desprendible: tampoco es una orden, solo lo pide esta pagina
    void MandarDescargas(string t)
    {
        ThreadPool.QueueUserWorkItem(delegate
        {
            string resp = "{\"descargas\":[]}";
            try
            {
                var j = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
                var vistos = new HashSet<string>();
                foreach (var x in (System.Collections.ArrayList)j.Deserialize<Dictionary<string, object>>(t)["descargas"]) vistos.Add(Convert.ToString(x));
                resp = j.Serialize(new { descargas = Descargas.Nuevos(vistos) });
            }
            catch (Exception ex) { Anotar(ex); }
            try { BeginInvoke(new Action(delegate { if (!cerrando && web.CoreWebView2 != null && DeAria(web.CoreWebView2.Source)) web.CoreWebView2.PostWebMessageAsJson(resp); })); } catch { }
        });
    }
    // El desprendible de la pagina de Alsea (Nomina.cs). Solo lo busca solo si Juan lo uso una vez y salio bien.
    static readonly string NOMINA_SOLA = Path.Combine(Carpeta, "nomina-sola.txt"), NOMINA_LOG = Path.Combine(Carpeta, "nomina.log");
    readonly ToolStripMenuItem solo = new ToolStripMenuItem("Traer el desprendible solo cada quincena");
    CoreWebView2Environment entorno; NominaAlsea alsea; string[] nominaFaltan = new string[0];
    DateTime buscoNomina = DateTime.MinValue, pidioEntrar = DateTime.MinValue; bool avisoNomina, avisoListo;
    void FaltaNomina(string t)
    {
        try
        {
            var xs = new List<string>();
            foreach (var x in (System.Collections.ArrayList)json.Deserialize<Dictionary<string, object>>(t)["nomina_faltan"]) xs.Add(Convert.ToString(x));
            nominaFaltan = xs.ToArray();
        }
        catch (Exception ex) { Anotar(ex); return; }
        if (nominaFaltan.Length > 0 && solo.Checked && (DateTime.Now - buscoNomina).TotalHours > 6) TraerNomina(false);
    }
    void TraerNomina(bool aLaVista)
    {
        if (cerrando || entorno == null) return;
        if (alsea != null) { if (aLaVista) alsea.Activate(); return; }
        DateTime dia;
        if (nominaFaltan.Length == 0 || !DateTime.TryParseExact(nominaFaltan[nominaFaltan.Length - 1], "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out dia))
        {
            var h = DateTime.Today; // el ultimo dia de pago
            dia = h.Day >= 30 ? new DateTime(h.Year, h.Month, 30) : h.Day >= 15 ? new DateTime(h.Year, h.Month, 15) : new DateTime(h.Year, h.Month, 1).AddDays(-1);
        }
        buscoNomina = DateTime.Now;
        AnotarNomina("--- " + dia.ToString("yyyy-MM-dd") + (aLaVista ? " (lo pidio Juan)" : ""));
        alsea = new NominaAlsea(entorno, dia, aLaVista) { Icon = Icon };
        alsea.FormClosed += delegate { alsea = null; };
        alsea.Listo = delegate(string texto)
        {
            if (!cerrando && DeAria(web.CoreWebView2.Source)) web.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { nomina = texto }));
            if (!aLaVista) return;
            solo.Checked = true;
            avisoClave = avisoNomina = false; avisoListo = true;
            bandeja.ShowBalloonTip(15000, "Aria", "Listo, ya tengo tu desprendible. De ahora en adelante lo busco solo cada quincena.", ToolTipIcon.Info);
        };
        alsea.Fallo = delegate(string por)
        {
            if (por == "entrar")
            {
                if ((DateTime.Now - pidioEntrar).TotalHours < 20) return;
                pidioEntrar = DateTime.Now; avisoNomina = true; avisoClave = avisoListo = false;
                bandeja.ShowBalloonTip(20000, "Aria", "Para traer tu desprendible, Microsoft pide que entres otra vez. Toca aquí.", ToolTipIcon.Info);
            }
            else if (aLaVista && por != "cerrada")
            {
                avisoClave = avisoNomina = false; avisoListo = true;
                bandeja.ShowBalloonTip(15000, "Aria", por == "falta" ? "Ese desprendible todavía no sale en la página de Alsea." : "No pude llegar al desprendible. Intenta otra vez en un rato.", ToolTipIcon.Warning);
            }
        };
        alsea.Show();
    }
    static void AnotarNomina(string s)
    {
        try
        {
            var l = new List<string>(File.Exists(NOMINA_LOG) ? File.ReadAllLines(NOMINA_LOG) : new string[0]);
            l.Add(DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + s);
            if (l.Count > 200) l.RemoveRange(0, l.Count - 200);
            File.WriteAllLines(NOMINA_LOG, l);
        }
        catch { }
    }
    bool avisoClave; DateTime pidioClave = DateTime.MinValue;
    void FaltaClave()
    {
        if ((DateTime.Now - pidioClave).TotalHours < 12) return; // una o dos veces al dia, no cada vuelta
        pidioClave = DateTime.Now; avisoClave = true; avisoNomina = avisoListo = false;
        bandeja.ShowBalloonTip(20000, "Aria", "Llegó un extracto y no lo pude abrir. Toca aquí para escribir la contraseña del PDF.", ToolTipIcon.Info);
    }

    // Una orden de Aria para el PC: {pc: numero, accion, ...} -> {pc: numero, r: {...}}
    void AlPC(string t)
    {
        var h = new Thread(delegate()
        {
            object id = 0, r;
            try { var o = json.Deserialize<Dictionary<string, object>>(t); id = o["pc"]; r = Control.Hacer(o); }
            catch (Exception ex) { Anotar(ex); r = new { error = "No pude hacer eso en el PC." }; }
            string resp = new JavaScriptSerializer().Serialize(new { pc = id, r = r });
            try { BeginInvoke(new Action(delegate { if (!cerrando) web.CoreWebView2.PostWebMessageAsJson(resp); })); } catch { }
        });
        h.IsBackground = true; h.SetApartmentState(ApartmentState.STA); h.Start();
    }
    static void Anotar(Exception ex) { try { File.AppendAllText(Path.Combine(Carpeta, "error.log"), DateTime.Now + " " + ex + Environment.NewLine); } catch { } }

    // El microfono del PC: audifonos si estan; si no, el del celular mientras este sonando; si no, el del PC.
    // Solo se cambia cuando algo se conecta o se desconecta: si Juan escoge otro a mano, se respeta.
    void Microfono()
    {
        string antes = null;
        while (!cerrando)
        {
            try
            {
                bool hayCable = false;
                foreach (var a in Audio.Lista(Audio.ENTRADA)) if (Audio.Puntos(a.Value, true) == 2) hayCable = true;
                if (hayCable)
                {
                    var m = Audio.Mejor(CelularVivo());
                    if (m.HasValue && m.Value.Key != antes) { Audio.Usar(m.Value.Key); antes = m.Value.Key; }
                }
            }
            catch (Exception ex) { Anotar(ex); Thread.Sleep(60000); }
            Thread.Sleep(5000);
        }
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == WM_HABLAR) { Hablar(false, true); return; }
        if (m.Msg == WM_NOMINA) { TraerNomina(true); return; } // AriaWidget.exe --nomina
        base.WndProc(ref m);
    }
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (!cerrando && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; Ver(false); return; } // la X solo la esconde
        cerrando = true; bandeja.Visible = false; oido.Fin = true;
        base.OnFormClosing(e);
    }
}
