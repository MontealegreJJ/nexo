using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

// La copia de los datos de Aria en este PC: un archivo por dia, los ultimos 30. Se cargan en Aria > Ajustes > Respaldo.
static class Copias
{
    public const int CUANTAS = 30;
    static readonly Regex MIA = new Regex(@"^aria-\d{4}-\d{2}-\d{2}\.json$");
    // En el disco mecanico (D:), que es otro disco: si se dana el de Windows, las copias siguen
    public static string Carpeta()
    {
        try { var d = new DriveInfo("D"); if (d.IsReady && d.DriveType == DriveType.Fixed) return @"D:\Copias de Aria"; } catch { }
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Copias de Aria");
    }
    static IEnumerable<string> Todas(string carpeta)
    {
        if (!Directory.Exists(carpeta)) return new string[0];
        return Directory.GetFiles(carpeta).Where(f => MIA.IsMatch(Path.GetFileName(f))).OrderBy(f => Path.GetFileName(f), StringComparer.Ordinal);
    }
    public static DateTime? Ultima(string carpeta) { var u = Todas(carpeta).LastOrDefault(); return u == null ? (DateTime?)null : File.GetLastWriteTime(u); }

    public static void Guardar(string texto, DateTime dia, string carpeta)
    {
        var j = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 }.DeserializeObject(texto) as Dictionary<string, object>;
        object datos = null;
        if (j != null) j.TryGetValue("datos", out datos);
        var d = datos as Dictionary<string, object>;
        if (d == null || !(d.ContainsKey("movimientos") && d["movimientos"] is object[])) throw new InvalidDataException("La copia llego sin datos: no la guardo.");
        Directory.CreateDirectory(carpeta);
        string final = Path.Combine(carpeta, "aria-" + dia.ToString("yyyy-MM-dd") + ".json"), tmp = final + ".tmp";
        using (var f = new FileStream(tmp, FileMode.Create, FileAccess.Write))
        {
            var b = new UTF8Encoding(false).GetBytes(texto);
            f.Write(b, 0, b.Length);
            f.Flush(true); // de verdad en el disco, antes de reemplazar la de hoy
        }
        if (File.Exists(final)) File.Replace(tmp, final, null); else File.Move(tmp, final);
        var xs = Todas(carpeta).ToArray();
        for (int i = 0; i < xs.Length - CUANTAS; i++) File.Delete(xs[i]);
    }
}
