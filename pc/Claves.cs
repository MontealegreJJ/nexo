// Las contraseñas de los PDF de los extractos. Las escribe Juan en esta ventana y se quedan en este PC, cifradas por Windows
// con su usuario (DPAPI): en otro PC o con otro usuario el archivo no sirve. Solo se las lleva la pagina de Aria de este programa,
// por un mensaje aparte de las ordenes (Control.cs): ninguna orden de la nube puede pedirlas.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

static class Claves
{
    public static string Archivo = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "extractos.clave");
    static readonly byte[] SAL = Encoding.UTF8.GetBytes("Aria extractos");
    public static Action Cambio = delegate { };

    public static string[] Leer()
    {
        if (!File.Exists(Archivo)) return new string[0];
        try { return new JavaScriptSerializer().Deserialize<string[]>(Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(Archivo), SAL, DataProtectionScope.CurrentUser))) ?? new string[0]; }
        catch (CryptographicException) { return new string[0]; } // de otro usuario o dañado: se vuelven a escribir
    }
    static void Guardar(string[] cs) { File.WriteAllBytes(Archivo, ProtectedData.Protect(Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(cs)), SAL, DataProtectionScope.CurrentUser)); }
    public static bool Agregar(string c)
    {
        c = (c ?? "").Trim();
        var l = new List<string>(Leer());
        if (c == "" || l.Contains(c)) return false;
        l.Insert(0, c); if (l.Count > 12) l.RemoveRange(12, l.Count - 12);
        Guardar(l.ToArray()); Cambio(); return true;
    }
    public static void Borrar() { if (File.Exists(Archivo)) File.Delete(Archivo); }

    static Form abierta;
    public static void Ventana(Icon icono)
    {
        if (abierta != null) { abierta.Activate(); return; }
        var f = new Form { Text = "Aria · contraseñas de los extractos", ClientSize = new Size(440, 236), FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false, StartPosition = FormStartPosition.CenterScreen, TopMost = true, Icon = icono, Font = new Font("Segoe UI", 10) };
        var texto = new Label { Text = "Escribe la contraseña con la que abres el PDF del banco (casi siempre es tu cédula). Si un banco usa otra, agrégala también.\n\nSe guarda solo en este PC, cifrada por Windows.", Location = new Point(18, 14), Size = new Size(404, 100) };
        var caja = new TextBox { Location = new Point(18, 120), Width = 290, UseSystemPasswordChar = true };
        var agregar = new Button { Text = "Guardar", Location = new Point(318, 118), Size = new Size(104, 30) };
        var cuantas = new Label { Location = new Point(18, 158), Size = new Size(404, 24) };
        var borrar = new Button { Text = "Borrar todas", Location = new Point(18, 192), Size = new Size(120, 30) };
        var listo = new Button { Text = "Cerrar", Location = new Point(318, 192), Size = new Size(104, 30) };
        Action contar = delegate { int n = Leer().Length; cuantas.Text = n == 0 ? "Todavía no hay ninguna guardada." : n == 1 ? "Hay 1 contraseña guardada." : "Hay " + n + " contraseñas guardadas."; borrar.Enabled = n > 0; };
        agregar.Click += delegate { bool nueva = Agregar(caja.Text); caja.Clear(); caja.Focus(); contar(); if (!nueva) cuantas.Text = "Esa ya estaba, o está vacía."; };
        borrar.Click += delegate { if (MessageBox.Show(f, "¿Borro las contraseñas guardadas en este PC?", "Aria", MessageBoxButtons.YesNo) == DialogResult.Yes) { Borrar(); contar(); } };
        listo.Click += delegate { f.Close(); };
        f.AcceptButton = agregar;
        f.Controls.AddRange(new System.Windows.Forms.Control[] { texto, caja, agregar, cuantas, borrar, listo });
        f.FormClosed += delegate { abierta = null; f.Dispose(); };
        contar(); abierta = f; f.Show(); f.Activate(); caja.Focus();
    }
}
