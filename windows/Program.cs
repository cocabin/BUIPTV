// LightIPTV for Windows: the shared page (../app) in WebView2, over an mpv video window.
// Same bridge as the Android build (MainActivity.java): window.AndroidPlayer in, window.__nv(type, data) out.
// Never log URLs: Xtream URLs contain the user's credentials.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Pipes;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace LightIPTV
{
    static class Program
    {
        [STAThread]
        static void Main()
        {
            ApplicationConfiguration.Initialize();
            Application.Run(new MainForm());
        }
    }

    sealed class MainForm : Form
    {
        const int PageWidth = 1920; // the page is laid out for a 1920-wide TV screen
        readonly Panel videoPanel = new Panel { Dock = DockStyle.Fill, BackColor = Color.Black };
        readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.Transparent };
        Mpv mpv;

        string prefLang = "tr", aspect = "auto";
        bool prefSubs, loaded, paused = true, textOn;
        double t;
        double? dur;
        long lastTick;
        readonly List<long> audioIds = new List<long>(), textIds = new List<long>();
        int textDefault = -1, subReq;
        long curAid = -1, curSid = -1; // what mpv plays now (-1: none)
        double vol = 100; // mpv's start volume; wheel adjusts it
        string url;

        // subtitle look, in the LG service values the page sends (same tables as MainActivity)
        int fontSize = 2, lgColor = 2, position = 2, bgOpacity;
        static readonly uint[] Colors = { 0xFFFFE04A, 0xFFFF5A5A, 0xFFFFFFFF, 0xFF5FD35F, 0xFF5AA9FF, 0xFFC8C8C8 };
        static readonly double[] Sizes = { 0.040, 0.047, 0.055, 0.066, 0.080 };
        static readonly double[] SubBottom = { 0.02, 0.05, 0.08, 0.12, 0.17, 0.23, 0.30 };

        public MainForm()
        {
            Text = "Bu IPTV";
            BackColor = Color.Black;
            FormBorderStyle = FormBorderStyle.None;
            WindowState = FormWindowState.Maximized;
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { /* default icon */ }
            Controls.Add(web);        // first added = in front
            Controls.Add(videoPanel);
            Load += async (s, e) => await Init();
            Resize += (s, e) => FitZoom();
            FormClosed += (s, e) => mpv?.Dispose();
        }

        // Windows 11 title bar in the app's colours (--bg #090b12, --text #eef1f7) instead of the white default.
        // Windows 10 ignores the colour attributes and only takes dark mode.
        [System.Runtime.InteropServices.DllImport("dwmapi.dll")]
        static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            int on = 1, caption = 0x00120B09, text = 0x00F7F1EE, border = 0x0036241C; // COLORREF is 0x00BBGGRR
            DwmSetWindowAttribute(Handle, 20, ref on, 4);       // DWMWA_USE_IMMERSIVE_DARK_MODE
            DwmSetWindowAttribute(Handle, 35, ref caption, 4);  // DWMWA_CAPTION_COLOR
            DwmSetWindowAttribute(Handle, 36, ref text, 4);     // DWMWA_TEXT_COLOR
            DwmSetWindowAttribute(Handle, 34, ref border, 4);   // DWMWA_BORDER_COLOR (--panel2)
        }

        async Task Init()
        {
            string root = AppContext.BaseDirectory;
            string data = Environment.GetEnvironmentVariable("LIGHTIPTV_DATA") // for testing without touching real profiles
                ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LightIPTV");
            string exe = Path.Combine(root, "mpv", "mpv.exe");
            if (!File.Exists(exe)) { MessageBox.Show("mpv\\mpv.exe is missing.", "Bu IPTV"); Close(); return; }

            // The page calls the user's provider (plain http, other origin) like it does on the TV.
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(data, "WebView2"),
                new CoreWebView2EnvironmentOptions("--disable-web-security --allow-running-insecure-content --autoplay-policy=no-user-gesture-required"));
            await web.EnsureCoreWebView2Async(env);
            var cw = web.CoreWebView2;
            bool debug = Environment.GetEnvironmentVariable("LIGHTIPTV_DEBUG") == "1";
            cw.Settings.AreDevToolsEnabled = debug;
            cw.Settings.AreDefaultContextMenusEnabled = debug;
            cw.Settings.AreBrowserAcceleratorKeysEnabled = debug;
            cw.Settings.IsStatusBarEnabled = false;
            cw.Settings.IsZoomControlEnabled = false;
            cw.SetVirtualHostNameToFolderMapping("app.lightiptv", Path.Combine(root, "www"), CoreWebView2HostResourceAccessKind.Allow);
            await cw.AddScriptToExecuteOnDocumentCreatedAsync(File.ReadAllText(Path.Combine(root, "bridge.js")));
            cw.WebMessageReceived += (s, e) => { try { OnPage(e.TryGetWebMessageAsString()); } catch (Exception x) { Debug.WriteLine("page message: " + x.Message); } };

            try { log = new StreamWriter(Path.Combine(data, "log.txt"), false) { AutoFlush = true }; } catch (IOException) { /* no log */ }
            mpv = new Mpv(exe, videoPanel.Handle);
            mpv.Message += m => BeginInvoke(new Action(() => OnMpv(m)));
            mpv.Start();
            foreach (var p in new[] { "time-pos", "duration", "pause", "paused-for-cache", "track-list", "sub-text" }) mpv.Observe(p);
            mpv.Command("request_log_messages", "warn");
            ApplyStyle();

            cw.Navigate("http://app.lightiptv/index.html");
            FitZoom();
            web.Focus();
        }

        void FitZoom()
        {
            if (web.CoreWebView2 == null || web.ClientSize.Width == 0) return;
            web.ZoomFactor = web.ClientSize.Width * 96.0 / DeviceDpi / PageWidth;
        }

        void ToggleFullscreen()
        {
            if (FormBorderStyle == FormBorderStyle.None)
            {
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.Sizable;
                var a = Screen.FromControl(this).WorkingArea;
                Bounds = new Rectangle(a.X + a.Width / 8, a.Y + a.Height / 8, a.Width * 3 / 4, a.Height * 3 / 4);
            }
            else
            {
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Maximized;
            }
            web.Focus();
        }

        // ------------------------------------------------------------ page -> player
        // log.txt next to the WebView2 data: what the page asked and what mpv said, this run only, to find playback
        // problems at a real provider. Addresses and logins are masked before anything is written.
        StreamWriter log;
        static readonly System.Text.RegularExpressions.Regex Secret = new System.Text.RegularExpressions.Regex(
            @"\w+://[^\s""'<>\\]+|(username|password)=[^&\s""\\]+|/(movie|series|live)/[^/\s""\\]+/[^/\s""\\]+/",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        void Log(string s)
        {
            if (log == null) return;
            s = Secret.Replace(s, m => m.Value.Contains("://") ? "<url>" : m.Groups[1].Success ? m.Groups[1].Value + "=<x>" : "/" + m.Groups[2].Value + "/<u>/<p>/");
            try { log.WriteLine(DateTime.Now.ToString("HH:mm:ss.fff") + " " + s); } catch (IOException) { /* disk full */ }
        }

        void OnPage(string json)
        {
            Log("page " + json);
            var o = JsonNode.Parse(json).AsObject();
            var a = o["a"].AsArray();
            switch ((string)o["m"])
            {
                case "load": Play((string)a[0]); break;
                case "prefs": prefLang = (string)a[0] ?? "tr"; prefSubs = (bool)a[1]; break;
                case "play": mpv.Set("pause", false); break;
                case "pause": mpv.Set("pause", true); break;
                case "seek": mpv.Command("seek", Math.Max(0, (double)a[0]) / 1000.0, "absolute"); break;
                case "stop": loaded = false; reopen = null; mpv.Command("stop"); break;
                case "selectAudio": { int i = (int)a[0]; if (i >= 0 && i < audioIds.Count) Switch(audioIds[i], Keep); break; }
                case "media": Media((string)a[0], JsonNode.Parse((string)a[1] ?? "{}").AsObject()); break;
                case "aspect": aspect = (string)a[0]; ApplyAspect(); break;
                case "volume": vol = Math.Max(0, Math.Min(100, vol + (double)a[0])); mpv.Set("volume", vol); break; // the page draws the bar
                case "fullscreen": ToggleFullscreen(); break;
                case "exit": Close(); break;
            }
        }

        void Play(string url)
        {
            // Choose audio and subtitles before loading, as on Android: preferred dub else English, subtitles in that language.
            string langs = Langs(prefLang);
            mpv.Set("alang", langs + ",en,eng");
            mpv.Set("slang", langs);
            mpv.Set("subs-fallback", "no");
            mpv.Set("aid", "auto");
            mpv.Set("sid", prefSubs ? "auto" : "no");
            textOn = prefSubs;
            loaded = false; t = 0; dur = null; this.url = url; subReq++; reopen = null;
            tracksKnown = false; pendAid = pendSid = Keep;
            mpv.Set("pause", false);
            mpv.Command("loadfile", url, "replace");
        }

        // Another audio or subtitle track while playing: mpv would fetch its data over a second connection
        // (a "refresh seek"), which providers allowing one connection refuse, so the track stayed blank for minutes.
        // Instead the file is reopened at the same second with the tracks chosen up front: one connection at a time.
        // Panels may count the closed connection for a few seconds and refuse the reopen ("max connections"):
        // then it is tried again, 1.5 s apart.
        string reopen; // loadfile options of the reopen in progress, null when none
        int reopenTries;
        const long Keep = long.MinValue; // Switch: leave this track type as it is
        bool tracksKnown; // mpv reported which tracks it plays (that list comes just after file-loaded)
        long pendAid = Keep, pendSid = Keep; // a switch asked for before that
        void Switch(long aid, long sid)
        {
            if (loaded && !tracksKnown) // the page's own choice often equals mpv's: decide once it is known
            {
                if (aid != Keep) pendAid = aid;
                if (sid != Keep) pendSid = sid;
                return;
            }
            if (aid == Keep) aid = curAid;
            if (sid == Keep) sid = curSid;
            Log("switch aid " + curAid + "->" + aid + " sid " + curSid + "->" + sid + " loaded=" + loaded);
            if (aid == curAid && sid == curSid) return;
            if (!loaded || url == null) { mpv.Set("aid", aid > 0 ? (object)aid : "auto"); mpv.Set("sid", sid > 0 ? (object)sid : "no"); return; }
            tracksKnown = false;
            loaded = false; // the page keeps its state; events resume with file-loaded
            if (!paused) Emit("waiting", null); // spinner until file-loaded sends "playing"
            string at = t.ToString("0.###", System.Globalization.CultureInfo.InvariantCulture);
            reopen = "start=" + at + ",aid=" + (aid > 0 ? aid.ToString() : "auto") + ",sid=" + (sid > 0 ? sid.ToString() : "no");
            reopenTries = 0;
            mpv.Command("stop"); // end-file then opens it again (OnMpv)
        }

        // Track languages are often ISO 639-2 ("tur"), the page sends ISO 639-1 ("tr").
        static readonly Dictionary<string, string> Iso2 = new Dictionary<string, string> {
            ["tr"] = "tur", ["en"] = "eng", ["de"] = "ger,deu", ["fr"] = "fre,fra", ["es"] = "spa", ["it"] = "ita",
            ["ar"] = "ara", ["ru"] = "rus", ["nl"] = "dut,nld", ["pt"] = "por", ["pl"] = "pol",
        };
        static string Langs(string two) => Iso2.TryGetValue(two, out var three) ? two + "," + three : two;

        /** The webOS com.webos.media subtitle calls the page already makes, done with mpv. */
        void Media(string method, JsonObject p)
        {
            switch (method)
            {
                case "setSubtitleEnable":
                {
                    int my = ++subReq;
                    textOn = p["enable"] != null && (bool)p["enable"];
                    if (!textOn) { mpv.Set("sid", "no"); break; } // switching off needs no data: no reopen
                    if (curSid > 0) break; // one is already showing
                    // The page usually names a track 400 ms later (selectTrack): wait for it, so the file reopens once.
                    Task.Delay(700).ContinueWith(_ => BeginInvoke(new Action(() => {
                        if (my == subReq && textOn && curSid <= 0 && textIds.Count > 0) Switch(Keep, textIds[textDefault >= 0 ? textDefault : 0]);
                    })));
                    break;
                }
                case "selectTrack":
                    if ((string)p["type"] == "text")
                    {
                        int i = p["index"] == null ? 0 : (int)p["index"];
                        if (i >= 0 && i < textIds.Count) { subReq++; textOn = true; Switch(Keep, textIds[i]); }
                    }
                    break;
                case "setSubtitleFontSize": fontSize = Int(p, "fontSize", 2); ApplyStyle(); break;
                case "setSubtitleColor": lgColor = Int(p, "color", 2); ApplyStyle(); break;
                case "setSubtitlePosition": position = Int(p, "position", 2); ApplyStyle(); break;
                case "setSubtitleBackgroundOpacity": bgOpacity = Int(p, "bgOpacity", 0); ApplyStyle(); break;
                case "setSubtitleSync": mpv.Set("sub-delay", Int(p, "sync", 0) / 1000.0); break;
            }
        }

        static int Int(JsonObject p, string k, int def) => p[k] == null ? def : (int)p[k];
        static int Clamp(int v, int lo, int hi) => Math.Max(lo, Math.Min(hi, v));

        void ApplyStyle()
        {
            int alpha = bgOpacity >= 255 ? 255 : bgOpacity >= 128 ? 115 : 158; // as on Android
            mpv.Set("sub-border-style", "background-box");
            mpv.Set("sub-back-color", "#" + alpha.ToString("X2") + "000000");
            mpv.Set("sub-color", "#" + Colors[Clamp(lgColor, 0, 5)].ToString("X8"));
            mpv.Set("sub-font-size", Sizes[Clamp(fontSize, 0, 4)] * 720); // mpv sizes are in 720-line units
            mpv.Set("sub-margin-y", (int)Math.Round(SubBottom[Clamp(position, 0, 6)] * 720));
        }

        void ApplyAspect()
        {
            mpv.Set("panscan", aspect == "fill" ? 1.0 : 0.0);
            mpv.Set("video-aspect-override", aspect == "169" ? "16:9" : aspect == "43" ? "4:3" : "no");
        }

        // ------------------------------------------------------------ player -> page
        void OnMpv(JsonObject m)
        {
            string ev = (string)m["event"], prop = (string)m["name"];
            if (ev == "log-message") Log("mpv " + m["prefix"] + ": " + ((string)m["text"] ?? "").TrimEnd());
            else if (prop == "track-list" && m["data"] is JsonArray tl) // short: "sub#2 eng 'English' *" (* = playing)
            {
                var sb = new StringBuilder("tracks");
                foreach (var n in tl) { var o = n.AsObject(); sb.Append(" | " + o["type"] + "#" + o["id"] + " " + o["lang"] + " '" + o["title"] + "' " + o["codec"] + (Bool(o, "selected") ? " *" : "")); }
                Log(sb.ToString());
            }
            else if (ev != "property-change" || prop == "paused-for-cache") Log("mpv " + m.ToJsonString());
            switch (ev)
            {
                case "property-change": Property(prop, m["data"]); break;
                case "file-loaded":
                    loaded = true; reopen = null;
                    var d = Time(); d["mediaId"] = "mpv";
                    Emit("loadedmetadata", d);
                    if (!paused) Emit("playing", Time());
                    break;
                case "end-file":
                {
                    string why = (string)m["reason"];
                    // reopen: the old file has stopped; let its connection close before opening the new one
                    // (overlapping, the panel cut the new one short and mpv lost the file's seek index)
                    if (!loaded && reopen != null && (why == "stop" || why == "error" && ++reopenTries <= 5))
                    {
                        string again = reopen, from = url;
                        Task.Delay(why == "stop" ? 500 : 1500).ContinueWith(_ => BeginInvoke(new Action(() => {
                            if (reopen == again && url == from) mpv.Command("loadfile", url, "replace", -1, reopen);
                        })));
                        break;
                    }
                }
                    if (!loaded) { reopen = null; if ((string)m["reason"] == "error") Emit("error", null); break; }
                    loaded = false;
                    string reason = (string)m["reason"];
                    if (reason == "eof") Emit("ended", Time());
                    else if (reason == "error") Emit("error", null);
                    break;
            }
        }

        void Property(string name, JsonNode data)
        {
            switch (name)
            {
                case "time-pos":
                    if (data == null) break;
                    t = (double)data;
                    if (loaded && Environment.TickCount64 - lastTick >= 250) { lastTick = Environment.TickCount64; Emit("timeupdate", Time()); }
                    break;
                case "duration": dur = data == null ? (double?)null : (double)data; break;
                case "pause":
                    paused = data != null && (bool)data;
                    if (loaded) { var d = Time(); d["paused"] = paused; Emit(paused ? "pause" : "playing", d); }
                    break;
                case "paused-for-cache":
                    if (loaded) Emit(data != null && (bool)data ? "waiting" : (paused ? "pause" : "playing"), Time());
                    break;
                case "track-list": if (data is JsonArray list) Tracks(list); break;
                case "sub-text": // log only: shows whether a subtitle track yields lines, and when
                    var line = data == null ? "" : ((string)data).Replace('\n', ' ');
                    if (line.Length > 0) Log("subtitle at " + t.ToString("0.0") + "s sid " + curSid + ": " + (line.Length > 60 ? line.Substring(0, 60) : line));
                    break;
            }
        }

        void Tracks(JsonArray list)
        {
            audioIds.Clear(); textIds.Clear(); textDefault = -1; curAid = curSid = -1;
            var audio = new JsonArray(); var text = new JsonArray();
            foreach (var n in list)
            {
                var tr = n.AsObject();
                string type = (string)tr["type"];
                if (type == "audio")
                {
                    audioIds.Add((long)tr["id"]);
                    if (Bool(tr, "selected")) curAid = (long)tr["id"];
                    audio.Add(new JsonObject { ["language"] = Str(tr, "lang"), ["label"] = Str(tr, "title"), ["enabled"] = Bool(tr, "selected") });
                }
                else if (type == "sub" && !Bool(tr, "external")) // file order = the index selectTrack uses
                {
                    if (textDefault < 0 && Bool(tr, "default")) textDefault = textIds.Count;
                    textIds.Add((long)tr["id"]);
                    if (Bool(tr, "selected")) curSid = (long)tr["id"];
                    text.Add(new JsonObject { ["language"] = Str(tr, "lang"), ["label"] = Str(tr, "title"), ["forced"] = Bool(tr, "forced"), ["selected"] = Bool(tr, "selected") });
                }
            }
            Emit("tracks", new JsonObject { ["audio"] = audio, ["text"] = text });
            bool known = curAid > 0 || curSid > 0 || list.Any(n => (string)n["type"] == "video" && Bool(n.AsObject(), "selected"));
            bool apply = known && !tracksKnown && (pendAid != Keep || pendSid != Keep);
            tracksKnown = known;
            if (apply) // a reopen inside Switch sets tracksKnown back to false
            {
                long a = pendAid, s2 = pendSid; pendAid = pendSid = Keep;
                Switch(a, s2);
            }
        }

        static string Str(JsonObject o, string k) => o[k] == null ? "" : (string)o[k];
        static bool Bool(JsonObject o, string k) => o[k] != null && (bool)o[k];

        JsonObject Time() => new JsonObject { ["t"] = Math.Max(0, t), ["d"] = dur };

        void Emit(string type, JsonObject data)
        {
            web.CoreWebView2?.ExecuteScriptAsync("window.__nv&&__nv('" + type + "'," + (data == null ? "null" : data.ToJsonString()) + ")");
        }
    }

    /** mpv.exe drawing into our window, driven over its JSON IPC pipe. */
    sealed class Mpv : IDisposable
    {
        readonly string exe, pipeName = "lightiptv-" + Environment.ProcessId;
        readonly IntPtr wid;
        Process proc;
        NamedPipeClientStream pipe;
        StreamWriter writer;
        readonly object gate = new object();
        int observed;
        public event Action<JsonObject> Message;

        public Mpv(string exe, IntPtr wid) { this.exe = exe; this.wid = wid; }

        public void Start()
        {
            var si = new ProcessStartInfo(exe) { UseShellExecute = false, CreateNoWindow = true };
            foreach (var a in new[] {
                "--wid=" + wid.ToInt64(), "--input-ipc-server=\\\\.\\pipe\\" + pipeName, "--idle=yes", "--force-window=yes",
                "--no-config", "--osc=no", "--osd-level=0", "--input-default-bindings=no", "--input-vo-keyboard=no",
                "--input-cursor=no", "--cursor-autohide=always", "--keep-open=no", "--hwdec=auto-safe", "--sid=no",
                "--background-color=#000000", "--msg-level=all=warn", "--audio-channels=stereo", // downmix 5.1/Dolby to stereo, else some live channels are silent
                // after a seek, also show MKV subtitle lines that began just before the target, even without an index
                "--demuxer-mkv-subtitle-preroll=yes", "--demuxer-mkv-subtitle-preroll-secs=5" }) si.ArgumentList.Add(a);
            proc = Process.Start(si);
            pipe = new NamedPipeClientStream(".", pipeName, PipeDirection.InOut, PipeOptions.Asynchronous);
            pipe.Connect(10000); // waits for mpv to open the pipe
            writer = new StreamWriter(pipe, new UTF8Encoding(false)) { AutoFlush = true, NewLine = "\n" };
            new Thread(Read) { IsBackground = true, Name = "mpv-ipc" }.Start();
        }

        void Read()
        {
            try
            {
                using var r = new StreamReader(pipe, new UTF8Encoding(false));
                string line;
                while ((line = r.ReadLine()) != null)
                {
                    JsonObject o;
                    try { o = JsonNode.Parse(line) as JsonObject; } catch (JsonException) { continue; }
                    if (o != null && o["event"] != null) Message?.Invoke(o);
                }
            }
            catch (IOException) { /* mpv quit */ }
            catch (ObjectDisposedException) { /* closing */ }
        }

        public void Command(params object[] args)
        {
            var msg = new JsonObject { ["command"] = JsonSerializer.SerializeToNode(args) }.ToJsonString();
            lock (gate) { try { writer?.WriteLine(msg); } catch (IOException) { /* mpv gone */ } }
        }

        public void Set(string name, object value) => Command("set_property", name, value);
        public void Observe(string name) => Command("observe_property", Interlocked.Increment(ref observed), name);

        public void Dispose()
        {
            Command("quit");
            try { if (proc != null && !proc.WaitForExit(1500)) proc.Kill(); } catch (Exception) { /* already gone */ }
            pipe?.Dispose();
        }
    }
}
