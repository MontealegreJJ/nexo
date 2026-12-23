// Widget de Aria para el PC: una ventana sin bordes pegada al escritorio (detrás de todo, no sale en la barra
// de tareas y sigue ahí con Win+D) que muestra la app en #tablero. También le pasa lo que se ve al panel de
// PhoneBox (POST local) y escucha cuando se abre con --hablar (el botón del panel).
// Se compila con el csc.exe que trae Windows (C# 5): ver instalar.ps1.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class Programa
{
    [STAThread]
    static void Main(string[] args)
    {
        bool hablar = Array.IndexOf(args, "--hablar") >= 0;
        if (Array.IndexOf(args, "--espera") >= 0) Thread.Sleep(4000); // el explorador se reinició: que vuelva primero
        bool primera;
        using (var m = new Mutex(true, "AriaWidgetPC", out primera))
        {
            if (!primera)
            {
                IntPtr h = Win.FindWindow(null, Ventana.TITULO);
                if (h != IntPtr.Zero && hablar) Win.PostMessage(h, Ventana.WM_HABLAR, IntPtr.Zero, IntPtr.Zero);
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
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] public static extern IntPtr SetWindowLongPtr(IntPtr h, int i, IntPtr v);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr d, int x, int y, int cx, int cy, uint f);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    public static bool EsEscritorio(IntPtr h) { var c = new StringBuilder(64); GetClassName(h, c, 64); string t = c.ToString(); return t == "Progman" || t == "WorkerW"; }
    public static IntPtr En(Point p) { return GetAncestor(WindowFromPoint(p), 2); }
    [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int n);
    [StructLayout(LayoutKind.Sequential)] public struct WINDOWPOS { public IntPtr hwnd, despues; public int x, y, cx, cy, flags; }
}

class Ventana : Form
{
    public const string TITULO = "Aria widget del PC";
    public const int WM_HABLAR = 0x8001; // WM_APP + 1
    const string BASE = "https://montealegrejj.github.io/nexo/";
    const string PANEL = "http://127.0.0.1:8765/api/push/aria"; // PhoneBox, solo en este PC
    const int BORDE = 6;

    static readonly string Carpeta = AppDomain.CurrentDomain.BaseDirectory;
    readonly string archivoSitio = Path.Combine(Carpeta, "sitio.txt");
    readonly WebView2 web = new WebView2();
    readonly NotifyIcon bandeja = new NotifyIcon();
    readonly System.Windows.Forms.Timer reloj = new System.Windows.Forms.Timer();
    readonly System.Windows.Forms.Timer capa = new System.Windows.Forms.Timer();
    bool arriba; // solo mientras se muestra el escritorio (Win+D)
    bool cerrando, lista, hablarAlAbrir;
    volatile string ultimo;

    public Ventana(bool hablar)
    {
        hablarAlAbrir = hablar;
        Text = TITULO;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        Opacity = 0.93; // deja ver un poco el fondo de pantalla
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.FromArgb(12, 7, 4);
        Padding = new Padding(BORDE);
        MinimumSize = new Size(360, 420);
        Bounds = Sitio();
        try { Icon = new Icon(Path.Combine(Carpeta, "aria.ico")); } catch { }
        web.Dock = DockStyle.Fill;
        web.DefaultBackgroundColor = BackColor;
        Controls.Add(web);

        var menu = new ContextMenuStrip();
        menu.Items.Add("Hablarle a Aria", null, delegate { Hablar(); });
        menu.Items.Add("Abrir la app", null, delegate { AbrirApp(BASE); });
        menu.Items.Add("Actualizar", null, delegate { if (web.CoreWebView2 != null) web.CoreWebView2.Navigate(BASE + "#tablero"); });
        menu.Items.Add("Volver a su sitio (derecha)", null, delegate { Bounds = DeEntrada(); Guardar(); });
        menu.Items.Add("Cerrar el widget", null, delegate { cerrando = true; Close(); });
        bandeja.Icon = Icon; bandeja.Text = "Aria"; bandeja.ContextMenuStrip = menu; bandeja.Visible = true;
        bandeja.DoubleClick += delegate { Hablar(); };

        reloj.Interval = 60000; // PhoneBox olvida lo que se le mandó si se reinicia
        reloj.Tick += delegate { AlPanel(); };
        capa.Interval = 300;
        capa.Tick += delegate { Capa(); };
        capa.Start();
        Load += async delegate { await Arrancar(); };
        ResizeEnd += delegate { Guardar(); };
    }

    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams
    {
        get { var p = base.CreateParams; p.ExStyle |= 0x80; return p; } // WS_EX_TOOLWINDOW: ni barra de tareas ni Alt+Tab
    }
    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        // el escritorio como dueño: así "Mostrar el escritorio" no la esconde
        Win.SetWindowLongPtr(Handle, -8, Win.FindWindow("Progman", null));
        int redondo = 2; Win.DwmSetWindowAttribute(Handle, 33, ref redondo, 4);
    }

    async Task Arrancar()
    {
        try
        {
            var op = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required", "es-CO");
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Carpeta, "perfil"), op);
            await web.EnsureCoreWebView2Async(env);
            var c = web.CoreWebView2;
            c.Settings.IsNonClientRegionSupportEnabled = true; // se arrastra desde la hora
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
                if (t != null && t.StartsWith("{") && t.Length < 20000) { ultimo = t; AlPanel(); }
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
            bandeja.ShowBalloonTip(8000, "Aria", "El widget no pudo arrancar. El detalle quedó en error.log.", ToolTipIcon.Warning);
        }
    }

    static bool DeAria(string uri) { return uri != null && uri.StartsWith(BASE, StringComparison.OrdinalIgnoreCase); }
    void Luego(int ms, Action f)
    {
        var t = new System.Windows.Forms.Timer { Interval = ms };
        t.Tick += delegate { t.Stop(); t.Dispose(); if (!cerrando) f(); };
        t.Start();
    }
    void Hablar()
    {
        if (!lista) { hablarAlAbrir = true; return; }
        web.CoreWebView2.ExecuteScriptAsync("window.ariaHablar && window.ariaHablar()");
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

    // "Mostrar el escritorio" pone el fondo por encima de todas las ventanas: el widget sube con él, y al
    // pasar a otra app vuelve detrás.
    void Capa()
    {
        IntPtr f = Win.GetForegroundWindow();
        bool quiere = arriba;
        if (Win.EsEscritorio(f)) { if (!arriba && Win.EsEscritorio(Win.En(new Point(Left + Width / 2, Top + Height / 2)))) quiere = true; }
        else if (f != Handle && f != IntPtr.Zero) quiere = false;
        if (quiere == arriba) return;
        arriba = quiere;
        if (!arriba) Win.SetWindowPos(Handle, new IntPtr(-2), 0, 0, 0, 0, 0x13); // deja de ser "siempre visible"
        Win.SetWindowPos(Handle, new IntPtr(arriba ? -1 : 1), 0, 0, 0, 0, 0x13); // sin mover, sin tamaño, sin activar
    }

    // ---- sitio y tamaño ----
    static Rectangle DeEntrada()
    {
        var a = Screen.PrimaryScreen.WorkingArea;
        int an = Math.Min(660, a.Width - 40);
        return new Rectangle(a.Right - an - 20, a.Top + 20, an, a.Height - 40);
    }
    Rectangle Sitio()
    {
        try
        {
            var p = File.ReadAllText(archivoSitio).Split(',');
            var r = new Rectangle(int.Parse(p[0]), int.Parse(p[1]), int.Parse(p[2]), int.Parse(p[3]));
            foreach (var s in Screen.AllScreens) { var i = Rectangle.Intersect(s.WorkingArea, r); if (i.Width > 200 && i.Height > 150) return r; }
        }
        catch { }
        return DeEntrada();
    }
    void Guardar()
    {
        try { File.WriteAllText(archivoSitio, Left + "," + Top + "," + Width + "," + Height); } catch { }
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == WM_HABLAR) { Hablar(); return; }
        if (m.Msg == 0x46) // WM_WINDOWPOSCHANGING: detrás de las demás ventanas
        {
            var p = (Win.WINDOWPOS)Marshal.PtrToStructure(m.LParam, typeof(Win.WINDOWPOS));
            p.despues = new IntPtr(arriba ? -1 : 1); p.flags &= ~0x4; // HWND_TOPMOST o HWND_BOTTOM, sin SWP_NOZORDER
            Marshal.StructureToPtr(p, m.LParam, false);
        }
        if (m.Msg == 0x82 && !cerrando) // WM_NCDESTROY sin haberla cerrado: el explorador se reinició
        {
            cerrando = true;
            bandeja.Visible = false;
            Process.Start(Application.ExecutablePath, "--espera");
            base.WndProc(ref m);
            Environment.Exit(0);
        }
        base.WndProc(ref m);
        if (m.Msg == 0x84 && m.Result == new IntPtr(1)) // WM_NCHITTEST: los bordes cambian el tamaño
        {
            long l = m.LParam.ToInt64();
            var q = PointToClient(new Point((short)(l & 0xFFFF), (short)((l >> 16) & 0xFFFF)));
            bool iz = q.X < BORDE, de = q.X >= Width - BORDE, ar = q.Y < BORDE, ab = q.Y >= Height - BORDE;
            int r = ar ? (iz ? 13 : de ? 14 : 12) : ab ? (iz ? 16 : de ? 17 : 15) : iz ? 10 : de ? 11 : 1;
            m.Result = new IntPtr(r);
        }
    }
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        cerrando = true; bandeja.Visible = false; Guardar();
        base.OnFormClosing(e);
    }
}
