using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace TajirProDesktop
{
    internal static class NativeMethods
    {
        public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll")]
        public static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        public static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool BringWindowToTop(IntPtr hWnd);

        public const int SW_RESTORE = 9;
        public const int SW_SHOW = 5;
    }

    internal sealed class TajirProTrayContext : ApplicationContext
    {
        private readonly string _baseDir;
        private readonly string _logPath;
        private readonly int _preferredPort;
        private int _port;
        private string _appUrl;
        private readonly bool _isWin7Edition;
        private readonly bool _isNuxtEdition;
        private readonly EventWaitHandle _wakeEvent;
        private readonly NotifyIcon _trayIcon;
        private readonly System.Windows.Forms.Timer _healthWatchTimer;

        private Process _serverProcess;
        private bool _ownedServer = false;
        private bool _shuttingDown = false;
        private bool _bootInProgress = false;
        private DateTime _lastWindowLaunchUtc = DateTime.MinValue;
        private SplashForm _splash;
        private Thread _wakeListenerThread;
        private StreamWriter _logWriter;
        private readonly object _logLock = new object();
        private readonly List<string> _recentLines = new List<string>();
        private string _lastFailureReason = "";

        public TajirProTrayContext(string baseDir, int port, bool isWin7Edition, EventWaitHandle wakeEvent)
        {
            _baseDir = baseDir;
            _logPath = Path.Combine(baseDir, "data\\tajirpro-server.log");
            _preferredPort = port;
            _port = port;
            _appUrl = "http://127.0.0.1:" + port.ToString();
            _isWin7Edition = isWin7Edition;
            _isNuxtEdition = File.Exists(Path.Combine(baseDir, "nuxt.config.ts"));
            _wakeEvent = wakeEvent;

            InitializeLogFile();
            WriteLogLine("[TajirPro.exe] Started at " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));
            WriteLogLine("[TajirPro.exe] BaseDir: " + _baseDir);
            WriteLogLine("[TajirPro.exe] PreferredPort: " + _preferredPort.ToString() + ", Win7Edition=" + _isWin7Edition.ToString() + ", NuxtEdition=" + _isNuxtEdition.ToString());

            Icon appIcon = LoadAppIcon(baseDir);

            ContextMenu menu = new ContextMenu();
            MenuItem openItem = new MenuItem("فتح نافذة تاجر برو");
            openItem.DefaultItem = true;
            openItem.Click += delegate { OpenOrFocusAppWindow(); };

            MenuItem browserItem = new MenuItem("فتح في المتصفح الافتراضي");
            browserItem.Click += delegate { OpenInDefaultBrowser(); };

            MenuItem logItem = new MenuItem("فتح ملف سجل التشغيل");
            logItem.Click += delegate { OpenLogFileInNotepad(); };

            MenuItem restartItem = new MenuItem("إعادة تشغيل الخادم");
            restartItem.Click += delegate { RestartServer(); };

            MenuItem exitItem = new MenuItem("إغلاق البرنامج وإيقاف الخادم");
            exitItem.Click += delegate { ExitAndStopAll(); };

            menu.MenuItems.Add(openItem);
            menu.MenuItems.Add(browserItem);
            menu.MenuItems.Add(logItem);
            menu.MenuItems.Add(new MenuItem("-"));
            menu.MenuItems.Add(restartItem);
            menu.MenuItems.Add(exitItem);

            _trayIcon = new NotifyIcon();
            _trayIcon.Icon = appIcon;
            _trayIcon.Text = "تاجر برو (TajirPro) - خادم واحد";
            _trayIcon.ContextMenu = menu;
            _trayIcon.Visible = true;
            _trayIcon.DoubleClick += delegate { OpenOrFocusAppWindow(); };

            _healthWatchTimer = new System.Windows.Forms.Timer();
            _healthWatchTimer.Interval = 4000;
            _healthWatchTimer.Tick += OnHealthWatchTick;
            _healthWatchTimer.Start();

            StartWakeListener();
            EnsureServerAndOpen();
        }

        private void InitializeLogFile()
        {
            lock (_logLock)
            {
                try
                {
                    if (_logWriter != null)
                    {
                        try { _logWriter.Dispose(); } catch { }
                        _logWriter = null;
                    }
                    string dataDir = Path.GetDirectoryName(_logPath);
                    if (!string.IsNullOrEmpty(dataDir) && !Directory.Exists(dataDir))
                    {
                        Directory.CreateDirectory(dataDir);
                    }
                    FileStream fs = new FileStream(_logPath, FileMode.Create, FileAccess.Write, FileShare.ReadWrite);
                    _logWriter = new StreamWriter(fs, new UTF8Encoding(false));
                    _logWriter.AutoFlush = true;
                }
                catch (Exception ex)
                {
                    _lastFailureReason = "تعذر إنشاء ملف السجل: " + ex.Message;
                }
            }
        }

        private void OnHealthWatchTick(object sender, EventArgs e)
        {
            if (_shuttingDown || _bootInProgress) return;
            try
            {
                if (_ownedServer && _serverProcess != null && _serverProcess.HasExited)
                {
                    _ownedServer = false;
                    int exitCode = _serverProcess.ExitCode;
                    _serverProcess = null;
                    WriteLogLine("[TajirPro.exe] Owned server exited unexpectedly with code " + exitCode.ToString() + ". Log: " + _logPath);
                    _trayIcon.ShowBalloonTip(
                        5000,
                        "تاجر برو - توقف الخادم",
                        "توقف خادم تاجر برو بشكل غير متوقع (رمز: " + exitCode.ToString() + "). راجع السجل أو أعد التشغيل.",
                        ToolTipIcon.Warning
                    );
                }
            }
            catch { }
        }

        private static Icon LoadAppIcon(string baseDir)
        {
            try
            {
                string icoPath = Path.Combine(baseDir, "TajirPro.ico");
                if (File.Exists(icoPath))
                {
                    return new Icon(icoPath);
                }
            }
            catch { }
            try
            {
                return Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            }
            catch
            {
                return SystemIcons.Application;
            }
        }

        private void StartWakeListener()
        {
            _wakeListenerThread = new Thread(delegate()
            {
                while (!_shuttingDown)
                {
                    try
                    {
                        if (_wakeEvent.WaitOne(1000))
                        {
                            if (_shuttingDown) break;
                            if (_splash != null && !_splash.IsDisposed && _splash.IsHandleCreated)
                            {
                                _splash.BeginInvoke((MethodInvoker)delegate
                                {
                                    string healthDetail;
                                    if (IsTajirProHealthy(_appUrl, out healthDetail))
                                    {
                                        OpenOrFocusAppWindow();
                                    }
                                    else
                                    {
                                        _splash.Activate();
                                    }
                                });
                            }
                            else
                            {
                                OpenOrFocusAppWindow();
                            }
                        }
                    }
                    catch
                    {
                        Thread.Sleep(500);
                    }
                }
            });
            _wakeListenerThread.IsBackground = true;
            _wakeListenerThread.Start();
        }

        private void UpdatePort(int port)
        {
            _port = port;
            _appUrl = "http://127.0.0.1:" + port.ToString();
        }

        private void EnsureServerAndOpen()
        {
            int runningPort = FindAlreadyRunningTajirProPort();
            if (runningPort > 0)
            {
                UpdatePort(runningPort);
                _ownedServer = false;
                WriteLogLine("[TajirPro.exe] Found existing healthy server at " + _appUrl);
                OpenOrFocusAppWindow();
                return;
            }

            _bootInProgress = true;
            _lastFailureReason = "";
            _splash = new SplashForm(LoadAppIcon(_baseDir));
            _splash.Show();
            Application.DoEvents();

            Thread bootThread = new Thread(delegate()
            {
                bool started = false;
                try
                {
                    started = BootServerProcessIfNeeded();
                }
                catch (Exception ex)
                {
                    _lastFailureReason = ex.Message;
                    WriteLogLine("[TajirPro.exe] Boot exception: " + ex.ToString());
                    started = false;
                }

                if (!started)
                {
                    _bootInProgress = false;
                    string summaryTail = BuildLogTailSummary();
                    InvokeOnSplashOrMain(delegate
                    {
                        CloseSplash();
                        ShowFailureDialog(
                            "تعذر تشغيل خادم تاجر برو.",
                            summaryTail,
                            MessageBoxIcon.Error
                        );
                        ExitAndStopAll();
                    });
                    return;
                }

                int maxWaitSec = _isNuxtEdition ? 210 : 160;
                DateTime deadline = DateTime.UtcNow.AddSeconds(maxWaitSec);
                bool ready = false;
                bool uiNotified = false;
                string lastHealthErr = "";
                string lastHtmlErr = "";
                int pollCount = 0;

                while (!_shuttingDown && DateTime.UtcNow < deadline)
                {
                    pollCount++;
                    string healthErr;
                    bool healthy = IsTajirProHealthy(_appUrl, out healthErr);
                    if (!string.IsNullOrEmpty(healthErr)) lastHealthErr = healthErr;

                    if (healthy)
                    {
                        if (!uiNotified)
                        {
                            uiNotified = true;
                            WriteLogLine("[TajirPro.exe] API /api/health is UP at " + _appUrl + ". Waiting for UI root HTML...");
                            InvokeOnSplashOrMain(delegate
                            {
                                if (_splash != null && !_splash.IsDisposed)
                                {
                                    _splash.SetStatusText("جاري تجهيز واجهة البرنامج للفتح...");
                                }
                            });
                        }

                        string htmlErr;
                        if (IsRootHtmlReady(_appUrl, out htmlErr))
                        {
                            ready = true;
                            WriteLogLine("[TajirPro.exe] Root HTML ready at " + _appUrl + ". Opening desktop window.");
                            break;
                        }
                        if (!string.IsNullOrEmpty(htmlErr))
                        {
                            lastHtmlErr = htmlErr;
                            if (pollCount % 5 == 0)
                            {
                                WriteLogLine("[TajirPro.exe] Waiting for root HTML: " + htmlErr);
                            }
                        }
                    }
                    else if (pollCount % 12 == 0 && !string.IsNullOrEmpty(healthErr))
                    {
                        WriteLogLine("[TajirPro.exe] Health check pending: " + healthErr);
                    }

                    if (_ownedServer && _serverProcess != null && _serverProcess.HasExited)
                    {
                        try
                        {
                            _serverProcess.WaitForExit(1000);
                            _lastFailureReason = "توقف الخادم مبكراً برمز خروج: " + _serverProcess.ExitCode.ToString();
                            WriteLogLine("[TajirPro.exe] Server process exited prematurely with code " + _serverProcess.ExitCode.ToString());
                        }
                        catch { }
                        break;
                    }

                    Thread.Sleep(500);
                }

                if (!ready && string.IsNullOrEmpty(_lastFailureReason))
                {
                    if (!string.IsNullOrEmpty(lastHtmlErr))
                    {
                        _lastFailureReason = "فشل تحميل الواجهة: " + lastHtmlErr;
                    }
                    else if (!string.IsNullOrEmpty(lastHealthErr))
                    {
                        _lastFailureReason = "لم يستجب الخادم على المنفذ " + _port.ToString() + ": " + lastHealthErr;
                    }
                    else
                    {
                        _lastFailureReason = "انتهت مهلة الانتظار (" + maxWaitSec.ToString() + " ثانية).";
                    }
                    WriteLogLine("[TajirPro.exe] Startup failed: " + _lastFailureReason);
                }

                _bootInProgress = false;
                string tailOnFail = ready ? "" : BuildLogTailSummary();
                InvokeOnSplashOrMain(delegate
                {
                    CloseSplash();
                    if (ready)
                    {
                        OpenOrFocusAppWindow();
                    }
                    else
                    {
                        ShowFailureDialog(
                            "تأخر بدء خادم تاجر برو أو توقف قبل الاستجابة على المنفذ " + _port.ToString() + ".",
                            tailOnFail,
                            MessageBoxIcon.Warning
                        );
                        ExitAndStopAll();
                    }
                });
            });
            bootThread.IsBackground = true;
            bootThread.Start();
        }

        private void ShowFailureDialog(string headline, string logTail, MessageBoxIcon icon)
        {
            StringBuilder msg = new StringBuilder();
            msg.AppendLine(headline);
            if (!string.IsNullOrEmpty(_lastFailureReason))
            {
                msg.AppendLine();
                msg.AppendLine("السبب: " + _lastFailureReason);
            }
            if (!string.IsNullOrEmpty(logTail))
            {
                msg.AppendLine();
                msg.AppendLine("آخر سطور السجل:");
                msg.AppendLine(logTail);
            }
            msg.AppendLine();
            msg.AppendLine("ملف السجل: " + _logPath);
            msg.Append("هل تريد فتح ملف السجل الآن لمراجعته؟");

            DialogResult choice = MessageBox.Show(
                msg.ToString(),
                "تاجر برو - تنبيه التشغيل",
                MessageBoxButtons.YesNo,
                icon,
                MessageBoxDefaultButton.Button2,
                MessageBoxOptions.RtlReading | MessageBoxOptions.RightAlign
            );
            if (choice == DialogResult.Yes)
            {
                OpenLogFileInNotepad();
            }
        }

        private string BuildLogTailSummary()
        {
            lock (_logLock)
            {
                try
                {
                    if (_logWriter != null) _logWriter.Flush();
                }
                catch { }

                List<string> lines = new List<string>();
                for (int i = 0; i < _recentLines.Count; i++)
                {
                    string t = (_recentLines[i] ?? "").Trim();
                    if (t.Length > 0) lines.Add(t);
                }
                int start = Math.Max(0, lines.Count - 8);
                StringBuilder sb = new StringBuilder();
                for (int i = start; i < lines.Count; i++)
                {
                    string item = lines[i];
                    if (item.Length > 140) item = item.Substring(0, 140) + "...";
                    sb.AppendLine(item);
                }
                return sb.ToString().Trim();
            }
        }

        private void OpenLogFileInNotepad()
        {
            try
            {
                if (File.Exists(_logPath))
                {
                    ProcessStartInfo psi = new ProcessStartInfo("notepad.exe", "\"" + _logPath + "\"");
                    psi.UseShellExecute = true;
                    Process.Start(psi);
                }
            }
            catch { }
        }

        private void InvokeOnSplashOrMain(MethodInvoker action)
        {
            try
            {
                if (_splash != null && !_splash.IsDisposed && _splash.IsHandleCreated)
                {
                    _splash.BeginInvoke(action);
                }
                else
                {
                    action();
                }
            }
            catch { }
        }

        private void CloseSplash()
        {
            try
            {
                if (_splash != null && !_splash.IsDisposed)
                {
                    _splash.Close();
                    _splash.Dispose();
                    _splash = null;
                }
            }
            catch { }
        }

        private int FindAlreadyRunningTajirProPort()
        {
            string dummy;
            int lockedPort = ReadServerLockPort(_baseDir);
            if (lockedPort > 0 && IsTajirProHealthy("http://127.0.0.1:" + lockedPort.ToString(), out dummy))
            {
                return lockedPort;
            }
            if (IsTajirProHealthy("http://127.0.0.1:" + _preferredPort.ToString(), out dummy))
            {
                return _preferredPort;
            }
            return 0;
        }

        private static int ReadServerLockPort(string baseDir)
        {
            try
            {
                string lockFile = Path.Combine(baseDir, "data\\.tajirpro-server.lock");
                if (!File.Exists(lockFile)) return 0;
                string raw = File.ReadAllText(lockFile, Encoding.UTF8);
                int idx = raw.IndexOf("\"port\":", StringComparison.OrdinalIgnoreCase);
                if (idx < 0) return 0;
                idx += 7;
                StringBuilder digits = new StringBuilder();
                while (idx < raw.Length)
                {
                    char c = raw[idx];
                    if (char.IsDigit(c)) digits.Append(c);
                    else if (digits.Length > 0) break;
                    idx++;
                }
                int p;
                if (digits.Length > 0 && int.TryParse(digits.ToString(), out p) && p > 0 && p < 65536)
                {
                    return p;
                }
            }
            catch { }
            return 0;
        }

        private static bool IsPortAvailableForBind(int port)
        {
            TcpListener listener = null;
            try
            {
                listener = new TcpListener(IPAddress.Loopback, port);
                listener.Start();
                return true;
            }
            catch
            {
                return false;
            }
            finally
            {
                if (listener != null)
                {
                    try { listener.Stop(); } catch { }
                }
            }
        }

        private int SelectAvailablePort()
        {
            int running = FindAlreadyRunningTajirProPort();
            if (running > 0) return running;

            if (IsPortAvailableForBind(_preferredPort)) return _preferredPort;

            string dummy;
            for (int candidate = _preferredPort + 1; candidate <= _preferredPort + 40; candidate++)
            {
                if (IsTajirProHealthy("http://127.0.0.1:" + candidate.ToString(), out dummy))
                {
                    return candidate;
                }
                if (IsPortAvailableForBind(candidate))
                {
                    return candidate;
                }
            }
            return _preferredPort;
        }

        private bool BootServerProcessIfNeeded()
        {
            int existingPort = FindAlreadyRunningTajirProPort();
            if (existingPort > 0)
            {
                UpdatePort(existingPort);
                _ownedServer = false;
                return true;
            }

            UpdatePort(SelectAvailablePort());
            WriteLogLine("[TajirPro.exe] Selected port: " + _port.ToString());

            existingPort = FindAlreadyRunningTajirProPort();
            if (existingPort > 0)
            {
                UpdatePort(existingPort);
                _ownedServer = false;
                return true;
            }

            string scriptRel = _isWin7Edition ? "scripts\\auto-start.cjs" : "scripts\\auto-start.mjs";
            string scriptFull = Path.Combine(_baseDir, scriptRel);
            if (!File.Exists(scriptFull))
            {
                _lastFailureReason = "ملف التشغيل المفقود: " + scriptRel;
                WriteLogLine("[TajirPro.exe] Missing script: " + scriptFull);
                return false;
            }

            int minNodeMajor = _isWin7Edition ? 12 : 20;
            string nodeExe = FindSuitableNodeExecutable(minNodeMajor);
            bool needsInstall = !HasNodeModulesInstalled();
            WriteLogLine("[TajirPro.exe] Detected Node: " + (string.IsNullOrEmpty(nodeExe) ? "(not found)" : nodeExe) + ", needsInstall=" + needsInstall.ToString());

            if (string.IsNullOrEmpty(nodeExe) || needsInstall)
            {
                InvokeOnSplashOrMain(delegate
                {
                    if (_splash != null && !_splash.IsDisposed)
                    {
                        _splash.SetStatusText("جاري إكمال التجهيز الأولي للمكتبات (مرة واحدة فقط)...");
                    }
                });

                if (!RunFirstTimeSetupConsole(nodeExe, scriptRel))
                {
                    if (string.IsNullOrEmpty(_lastFailureReason))
                    {
                        _lastFailureReason = "فشل التجهيز الأولي للمكتبات أو بيئة Node.js.";
                    }
                    WriteLogLine("[TajirPro.exe] First-time setup failed.");
                    return false;
                }
                nodeExe = FindSuitableNodeExecutable(minNodeMajor);
                WriteLogLine("[TajirPro.exe] Post-setup Node: " + (string.IsNullOrEmpty(nodeExe) ? "(not found)" : nodeExe));
            }

            string healthErr;
            if (IsTajirProHealthy(_appUrl, out healthErr))
            {
                _ownedServer = false;
                return true;
            }

            if (string.IsNullOrEmpty(nodeExe))
            {
                _lastFailureReason = "لم يتم العثور على Node.js الإصدار المطلوب (" + minNodeMajor.ToString() + "+). يرجى تشغيل START-WINDOWS.bat مرة واحدة.";
                WriteLogLine("[TajirPro.exe] Suitable Node.js executable not found (min major " + minNodeMajor.ToString() + ").");
                return false;
            }

            try
            {
                string staleLock = Path.Combine(_baseDir, "data\\.tajirpro-launcher.lock");
                if (File.Exists(staleLock)) File.Delete(staleLock);
            }
            catch { }

            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = nodeExe;
            psi.Arguments = "\"" + scriptFull + "\" --server-only";
            psi.WorkingDirectory = _baseDir;
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.WindowStyle = ProcessWindowStyle.Hidden;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            psi.StandardOutputEncoding = Encoding.UTF8;
            psi.StandardErrorEncoding = Encoding.UTF8;
            psi.EnvironmentVariables["PORT"] = _port.ToString();
            psi.EnvironmentVariables["TAJIRPRO_NO_BROWSER"] = "1";
            psi.EnvironmentVariables["TAJIRPRO_SKIP_LOCK_WAIT"] = "1";
            psi.EnvironmentVariables["NODE_DISABLE_COLORS"] = "1";

            string runtimeBin = Path.GetDirectoryName(nodeExe);
            if (!string.IsNullOrEmpty(runtimeBin))
            {
                string existingPath = psi.EnvironmentVariables.ContainsKey("PATH")
                    ? psi.EnvironmentVariables["PATH"]
                    : Environment.GetEnvironmentVariable("PATH");
                psi.EnvironmentVariables["PATH"] = runtimeBin + ";" + (existingPath ?? "");
            }

            WriteLogLine("[TajirPro.exe] Spawning server: \"" + psi.FileName + "\" " + psi.Arguments);

            _serverProcess = new Process();
            _serverProcess.StartInfo = psi;
            _serverProcess.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e)
            {
                if (e.Data != null) WriteLogLine(e.Data);
            };
            _serverProcess.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e)
            {
                if (e.Data != null) WriteLogLine("[stderr] " + e.Data);
            };

            if (!_serverProcess.Start())
            {
                _lastFailureReason = "تعذر بدء عملية Node.js.";
                WriteLogLine("[TajirPro.exe] Process.Start returned false.");
                return false;
            }

            _ownedServer = true;
            _serverProcess.BeginOutputReadLine();
            _serverProcess.BeginErrorReadLine();
            return true;
        }

        private void WriteLogLine(string line)
        {
            if (line == null) return;
            lock (_logLock)
            {
                try
                {
                    if (_recentLines.Count >= 60) _recentLines.RemoveAt(0);
                    _recentLines.Add(line);
                    if (_logWriter != null)
                    {
                        _logWriter.WriteLine(line);
                    }
                }
                catch { }
            }
        }

        private bool HasNodeModulesInstalled()
        {
            string nm = Path.Combine(_baseDir, "node_modules");
            if (!Directory.Exists(nm)) return false;
            if (_isNuxtEdition)
            {
                bool hasOutput = File.Exists(Path.Combine(_baseDir, ".output\\server\\index.mjs"));
                return Directory.Exists(Path.Combine(nm, "@prisma\\client")) &&
                       (File.Exists(Path.Combine(nm, ".bin\\nuxt.cmd")) || hasOutput);
            }
            if (!Directory.Exists(Path.Combine(nm, "express"))) return false;
            bool hasDist = File.Exists(Path.Combine(_baseDir, "dist\\index.html"));
            if (_isWin7Edition)
            {
                return Directory.Exists(Path.Combine(nm, "sql.js")) &&
                       (File.Exists(Path.Combine(nm, ".bin\\vite.cmd")) || hasDist);
            }
            bool hasTsx = File.Exists(Path.Combine(nm, "tsx\\dist\\cli.mjs")) ||
                          File.Exists(Path.Combine(nm, ".bin\\tsx.cmd"));
            bool hasSqlite = Directory.Exists(Path.Combine(nm, "better-sqlite3"));
            bool hasVite = hasDist || Directory.Exists(Path.Combine(nm, "vite"));
            return hasTsx && hasSqlite && hasVite;
        }

        private bool RunFirstTimeSetupConsole(string nodeExe, string scriptRel)
        {
            try
            {
                if (!string.IsNullOrEmpty(nodeExe) && File.Exists(nodeExe))
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = nodeExe;
                    psi.Arguments = "\"" + Path.Combine(_baseDir, scriptRel) + "\" --setup-only";
                    psi.WorkingDirectory = _baseDir;
                    psi.UseShellExecute = false;
                    psi.CreateNoWindow = true;
                    psi.WindowStyle = ProcessWindowStyle.Hidden;
                    psi.RedirectStandardOutput = true;
                    psi.RedirectStandardError = true;
                    psi.StandardOutputEncoding = Encoding.UTF8;
                    psi.StandardErrorEncoding = Encoding.UTF8;
                    psi.EnvironmentVariables["TAJIRPRO_SETUP_ONLY"] = "1";
                    psi.EnvironmentVariables["NODE_DISABLE_COLORS"] = "1";

                    string runtimeBin = Path.GetDirectoryName(nodeExe);
                    if (!string.IsNullOrEmpty(runtimeBin))
                    {
                        string existingPath = psi.EnvironmentVariables.ContainsKey("PATH")
                            ? psi.EnvironmentVariables["PATH"]
                            : Environment.GetEnvironmentVariable("PATH");
                        psi.EnvironmentVariables["PATH"] = runtimeBin + ";" + (existingPath ?? "");
                    }

                    WriteLogLine("[TajirPro.exe] Running headless setup: \"" + psi.FileName + "\" " + psi.Arguments);
                    Process setupProc = new Process();
                    setupProc.StartInfo = psi;
                    setupProc.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e)
                    {
                        if (e.Data != null) WriteLogLine("[setup] " + e.Data);
                    };
                    setupProc.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e)
                    {
                        if (e.Data != null) WriteLogLine("[setup-err] " + e.Data);
                    };
                    if (!setupProc.Start()) return false;
                    setupProc.BeginOutputReadLine();
                    setupProc.BeginErrorReadLine();
                    setupProc.WaitForExit();
                    WriteLogLine("[TajirPro.exe] Headless setup exited with code " + setupProc.ExitCode.ToString());
                    return setupProc.ExitCode == 0;
                }

                string batPath = _isWin7Edition
                    ? Path.Combine(_baseDir, "START-WINDOWS-7.bat")
                    : Path.Combine(_baseDir, "START-WINDOWS.bat");

                if (!File.Exists(batPath))
                {
                    _lastFailureReason = "ملف التشغيل غير موجود: " + Path.GetFileName(batPath);
                    WriteLogLine("[TajirPro.exe] Missing batch file: " + batPath);
                    return false;
                }

                WriteLogLine("[TajirPro.exe] Launching interactive batch setup: " + batPath);
                ProcessStartInfo batPsi = new ProcessStartInfo();
                batPsi.FileName = "cmd.exe";
                batPsi.Arguments = "/c \"set TAJIRPRO_SETUP_ONLY=1&& call \"" + batPath + "\"\"";
                batPsi.WorkingDirectory = _baseDir;
                batPsi.UseShellExecute = true;
                batPsi.WindowStyle = ProcessWindowStyle.Normal;

                Process batProc = Process.Start(batPsi);
                if (batProc == null) return false;
                batProc.WaitForExit();
                WriteLogLine("[TajirPro.exe] Interactive batch setup exited with code " + batProc.ExitCode.ToString());
                return batProc.ExitCode == 0;
            }
            catch (Exception ex)
            {
                _lastFailureReason = "خطأ أثناء التجهيز الأولي: " + ex.Message;
                WriteLogLine("[TajirPro.exe] Setup exception: " + ex.Message);
                return false;
            }
        }

        private string FindSuitableNodeExecutable(int minMajor)
        {
            List<string> candidates = new List<string>();

            candidates.Add(Path.Combine(_baseDir, ".runtime\\node\\node.exe"));

            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            string[] pathDirs = pathEnv.Split(';');
            for (int i = 0; i < pathDirs.Length; i++)
            {
                string d = pathDirs[i].Trim().Trim('"');
                if (d.Length > 0) candidates.Add(Path.Combine(d, "node.exe"));
            }

            string pf = Environment.GetEnvironmentVariable("ProgramFiles") ?? "";
            string pfW64 = Environment.GetEnvironmentVariable("ProgramW6432") ?? "C:\\Program Files";
            string pf86 = Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? "C:\\Program Files (x86)";
            string localApp = Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? "";
            string userProf = Environment.GetEnvironmentVariable("USERPROFILE") ?? "";
            string nvmSymlink = Environment.GetEnvironmentVariable("NVM_SYMLINK") ?? "";

            if (!string.IsNullOrEmpty(pfW64)) candidates.Add(Path.Combine(pfW64, "nodejs\\node.exe"));
            if (!string.IsNullOrEmpty(pf)) candidates.Add(Path.Combine(pf, "nodejs\\node.exe"));
            if (!string.IsNullOrEmpty(pf86)) candidates.Add(Path.Combine(pf86, "nodejs\\node.exe"));
            if (!string.IsNullOrEmpty(localApp))
            {
                candidates.Add(Path.Combine(localApp, "Programs\\nodejs\\node.exe"));
                candidates.Add(Path.Combine(localApp, "Volta\\bin\\node.exe"));
                candidates.Add(Path.Combine(localApp, "fnm_multishells\\node.exe"));
            }
            if (!string.IsNullOrEmpty(nvmSymlink)) candidates.Add(Path.Combine(nvmSymlink, "node.exe"));
            if (!string.IsNullOrEmpty(userProf)) candidates.Add(Path.Combine(userProf, "scoop\\apps\\nodejs\\current\\node.exe"));

            List<string> seen = new List<string>();
            for (int i = 0; i < candidates.Count; i++)
            {
                string cand = (candidates[i] ?? "").Trim();
                if (cand.Length == 0) continue;
                string lower = cand.ToLowerInvariant();
                if (seen.Contains(lower)) continue;
                seen.Add(lower);

                if (File.Exists(cand) && GetNodeMajorVersion(cand) >= minMajor)
                {
                    return cand;
                }
            }

            return null;
        }

        private static int GetNodeMajorVersion(string nodeExe)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo(nodeExe, "-v");
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.RedirectStandardOutput = true;
                Process p = Process.Start(psi);
                if (p == null) return 0;
                string outStr = p.StandardOutput.ReadToEnd().Trim();
                p.WaitForExit(3000);
                if (outStr.StartsWith("v") || outStr.StartsWith("V")) outStr = outStr.Substring(1);
                string[] parts = outStr.Split('.');
                int major;
                if (parts.Length > 0 && int.TryParse(parts[0], out major)) return major;
            }
            catch { }
            return 0;
        }

        public static bool IsTajirProHealthy(string appUrl, out string errorDetail)
        {
            errorDetail = "";
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(appUrl + "/api/health");
                req.Method = "GET";
                req.Timeout = 2500;
                req.ReadWriteTimeout = 2500;
                req.Proxy = null;
                using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
                {
                    int status = (int)res.StatusCode;
                    if (status != 200)
                    {
                        errorDetail = "HTTP " + status.ToString();
                        return false;
                    }
                    using (Stream stream = res.GetResponseStream())
                    {
                        if (stream == null)
                        {
                            errorDetail = "استجابة فارغة من /api/health";
                            return false;
                        }
                        using (StreamReader reader = new StreamReader(stream, Encoding.UTF8))
                        {
                            string body = reader.ReadToEnd();
                            bool isTajir =
                                body.IndexOf("\"healthy\"", StringComparison.OrdinalIgnoreCase) >= 0 &&
                                body.IndexOf("\"storeName\"", StringComparison.OrdinalIgnoreCase) >= 0;
                            if (!isTajir)
                            {
                                errorDetail = "خدمة أخرى تعمل على نفس المنفذ: " + (body.Length > 80 ? body.Substring(0, 80) : body);
                            }
                            return isTajir;
                        }
                    }
                }
            }
            catch (WebException wex)
            {
                errorDetail = wex.Message;
                return false;
            }
            catch (Exception ex)
            {
                errorDetail = ex.Message;
                return false;
            }
        }

        public static bool IsRootHtmlReady(string appUrl, out string errorDetail)
        {
            errorDetail = "";
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(appUrl + "/");
                req.Method = "GET";
                req.Timeout = 20000;
                req.ReadWriteTimeout = 20000;
                req.Proxy = null;
                using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
                {
                    int code = (int)res.StatusCode;
                    if (code != 200) errorDetail = "GET / -> HTTP " + code.ToString();
                    return code == 200;
                }
            }
            catch (WebException wex)
            {
                try
                {
                    HttpWebResponse errRes = wex.Response as HttpWebResponse;
                    if (errRes != null)
                    {
                        errorDetail = "GET / -> HTTP " + ((int)errRes.StatusCode).ToString();
                        return false;
                    }
                }
                catch { }
                errorDetail = wex.Message;
                return false;
            }
            catch (Exception ex)
            {
                errorDetail = ex.Message;
                return false;
            }
        }

        private void OpenOrFocusAppWindow()
        {
            if (FocusExistingAppWindow())
            {
                return;
            }

            if ((DateTime.UtcNow - _lastWindowLaunchUtc).TotalSeconds < 2.5)
            {
                return;
            }
            _lastWindowLaunchUtc = DateTime.UtcNow;

            string browser = FindDesktopBrowser();
            if (!string.IsNullOrEmpty(browser))
            {
                try
                {
                    string profileDir = Path.Combine(_baseDir, ".runtime\\app-profile");
                    if (!Directory.Exists(profileDir)) Directory.CreateDirectory(profileDir);

                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = browser;
                    psi.Arguments =
                        "--app=\"" + _appUrl + "\" " +
                        "--user-data-dir=\"" + profileDir + "\" " +
                        "--window-size=1366,840 " +
                        "--no-first-run " +
                        "--no-default-browser-check";
                    psi.UseShellExecute = false;
                    Process proc = Process.Start(psi);
                    if (proc != null)
                    {
                        return;
                    }
                }
                catch { }
            }

            OpenInDefaultBrowser();
        }

        private void OpenInDefaultBrowser()
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo(_appUrl);
                psi.UseShellExecute = true;
                Process.Start(psi);
            }
            catch { }
        }

        public static bool FocusExistingAppWindow()
        {
            IntPtr matched = IntPtr.Zero;
            NativeMethods.EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
            {
                if (!NativeMethods.IsWindowVisible(hWnd)) return true;
                int len = NativeMethods.GetWindowTextLength(hWnd);
                if (len <= 0 || len > 512) return true;
                StringBuilder sb = new StringBuilder(len + 1);
                NativeMethods.GetWindowText(hWnd, sb, sb.Capacity);
                string title = sb.ToString();
                if (title.IndexOf("تاجر برو", StringComparison.OrdinalIgnoreCase) < 0 &&
                    title.IndexOf("TajirPro", StringComparison.OrdinalIgnoreCase) < 0)
                {
                    return true;
                }

                uint pid;
                NativeMethods.GetWindowThreadProcessId(hWnd, out pid);
                try
                {
                    Process proc = Process.GetProcessById((int)pid);
                    string pname = proc.ProcessName.ToLowerInvariant();
                    if (pname == "msedge" || pname == "chrome" || pname == "brave" || pname == "firefox" || pname == "opera")
                    {
                        matched = hWnd;
                        return false;
                    }
                }
                catch { }
                return true;
            }, IntPtr.Zero);

            if (matched != IntPtr.Zero)
            {
                if (NativeMethods.IsIconic(matched))
                {
                    NativeMethods.ShowWindow(matched, NativeMethods.SW_RESTORE);
                }
                else
                {
                    NativeMethods.ShowWindow(matched, NativeMethods.SW_SHOW);
                }
                NativeMethods.BringWindowToTop(matched);
                NativeMethods.SetForegroundWindow(matched);
                return true;
            }
            return false;
        }

        private static string FindDesktopBrowser()
        {
            string pfW64 = Environment.GetEnvironmentVariable("ProgramW6432") ?? "C:\\Program Files";
            string pf = Environment.GetEnvironmentVariable("ProgramFiles") ?? "C:\\Program Files";
            string pf86 = Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? "C:\\Program Files (x86)";
            string localApp = Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? "";

            List<string> candidates = new List<string>();
            candidates.Add(Path.Combine(pf86, "Microsoft\\Edge\\Application\\msedge.exe"));
            candidates.Add(Path.Combine(pfW64, "Microsoft\\Edge\\Application\\msedge.exe"));
            candidates.Add(Path.Combine(pf, "Microsoft\\Edge\\Application\\msedge.exe"));
            candidates.Add(Path.Combine(pfW64, "Google\\Chrome\\Application\\chrome.exe"));
            candidates.Add(Path.Combine(pf, "Google\\Chrome\\Application\\chrome.exe"));
            candidates.Add(Path.Combine(pf86, "Google\\Chrome\\Application\\chrome.exe"));
            if (!string.IsNullOrEmpty(localApp))
            {
                candidates.Add(Path.Combine(localApp, "Google\\Chrome\\Application\\chrome.exe"));
                candidates.Add(Path.Combine(localApp, "BraveSoftware\\Brave-Browser\\Application\\brave.exe"));
            }
            candidates.Add(Path.Combine(pfW64, "BraveSoftware\\Brave-Browser\\Application\\brave.exe"));
            candidates.Add(Path.Combine(pf, "BraveSoftware\\Brave-Browser\\Application\\brave.exe"));

            for (int i = 0; i < candidates.Count; i++)
            {
                if (File.Exists(candidates[i])) return candidates[i];
            }
            return null;
        }

        private void RestartServer()
        {
            StopOwnedServer();
            InitializeLogFile();
            Thread.Sleep(500);
            EnsureServerAndOpen();
        }

        private void StopOwnedServer()
        {
            try
            {
                if (_ownedServer && _serverProcess != null && !_serverProcess.HasExited)
                {
                    ProcessStartInfo killPsi = new ProcessStartInfo("taskkill", "/PID " + _serverProcess.Id.ToString() + " /T /F");
                    killPsi.UseShellExecute = false;
                    killPsi.CreateNoWindow = true;
                    Process k = Process.Start(killPsi);
                    if (k != null) k.WaitForExit(3000);
                }
            }
            catch { }

            lock (_logLock)
            {
                try
                {
                    if (_logWriter != null)
                    {
                        _logWriter.Flush();
                        _logWriter.Dispose();
                        _logWriter = null;
                    }
                }
                catch { }
            }

            _ownedServer = false;
            _serverProcess = null;
        }

        public void ExitAndStopAll()
        {
            if (_shuttingDown) return;
            _shuttingDown = true;
            try { _healthWatchTimer.Stop(); } catch { }
            CloseSplash();
            StopOwnedServer();
            try
            {
                _trayIcon.Visible = false;
                _trayIcon.Dispose();
            }
            catch { }
            ExitThread();
        }
    }

    internal sealed class SplashForm : Form
    {
        private readonly Label _statusLabel;

        public SplashForm(Icon icon)
        {
            Text = "TajirPro Launcher";
            Icon = icon;
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(430, 160);
            BackColor = Color.White;
            RightToLeft = RightToLeft.Yes;
            RightToLeftLayout = true;
            TopMost = true;

            Panel border = new Panel();
            border.Dock = DockStyle.Fill;
            border.BorderStyle = BorderStyle.FixedSingle;
            border.Padding = new Padding(18);
            Controls.Add(border);

            Panel accent = new Panel();
            accent.Dock = DockStyle.Top;
            accent.Height = 5;
            accent.BackColor = Color.FromArgb(5, 150, 105);
            Controls.Add(accent);

            Label title = new Label();
            title.Text = "تاجر برو — برنامج إدارة المحلات ونقاط البيع";
            title.Font = new Font("Tahoma", 11F, FontStyle.Bold);
            title.ForeColor = Color.FromArgb(15, 23, 42);
            title.AutoSize = false;
            title.Dock = DockStyle.Top;
            title.Height = 34;
            title.TextAlign = ContentAlignment.MiddleRight;
            border.Controls.Add(title);

            _statusLabel = new Label();
            _statusLabel.Text = "جاري تشغيل خادم تاجر برو وفتح نافذة البرنامج...";
            _statusLabel.Font = new Font("Tahoma", 9.5F, FontStyle.Regular);
            _statusLabel.ForeColor = Color.FromArgb(71, 85, 105);
            _statusLabel.AutoSize = false;
            _statusLabel.Dock = DockStyle.Top;
            _statusLabel.Height = 32;
            _statusLabel.TextAlign = ContentAlignment.MiddleRight;
            border.Controls.Add(_statusLabel);
            border.Controls.SetChildIndex(title, 1);
            border.Controls.SetChildIndex(_statusLabel, 0);

            ProgressBar bar = new ProgressBar();
            bar.Style = ProgressBarStyle.Marquee;
            bar.MarqueeAnimationSpeed = 28;
            bar.Dock = DockStyle.Bottom;
            bar.Height = 16;
            border.Controls.Add(bar);
        }

        public void SetStatusText(string text)
        {
            if (IsDisposed) return;
            _statusLabel.Text = text;
        }
    }

    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            int port = ReadPortFromEnv(baseDir);
            bool isWin7Edition = File.Exists(Path.Combine(baseDir, "scripts\\auto-start.cjs"));
            string pathHash = ComputeShortHash(baseDir.ToLowerInvariant());

            string mutexName = "Local\\TajirProSingleton_" + pathHash;
            string wakeName = "Local\\TajirProWake_" + pathHash;

            bool createdNew;
            Mutex mutex = new Mutex(true, mutexName, out createdNew);
            try
            {
                EventWaitHandle wakeEvent = new EventWaitHandle(false, EventResetMode.AutoReset, wakeName);
                if (!createdNew)
                {
                    try { wakeEvent.Set(); } catch { }
                    TajirProTrayContext.FocusExistingAppWindow();
                    return;
                }

                TajirProTrayContext context = new TajirProTrayContext(baseDir, port, isWin7Edition, wakeEvent);
                Microsoft.Win32.SystemEvents.SessionEnding += delegate { context.ExitAndStopAll(); };
                Application.Run(context);
            }
            finally
            {
                try
                {
                    if (createdNew) mutex.ReleaseMutex();
                }
                catch { }
                mutex.Close();
            }
        }

        private static int ReadPortFromEnv(string baseDir)
        {
            try
            {
                string envPath = Path.Combine(baseDir, ".env");
                if (!File.Exists(envPath)) return 3000;
                string[] lines = File.ReadAllLines(envPath);
                for (int i = 0; i < lines.Length; i++)
                {
                    string t = lines[i].Trim();
                    if (t.StartsWith("#") || !t.StartsWith("PORT=")) continue;
                    string raw = t.Substring(5).Trim().Trim('"', '\'');
                    int p;
                    if (int.TryParse(raw, out p) && p > 0 && p < 65536) return p;
                }
            }
            catch { }
            return 3000;
        }

        private static string ComputeShortHash(string input)
        {
            using (SHA1 sha = SHA1.Create())
            {
                byte[] bytes = sha.ComputeHash(Encoding.UTF8.GetBytes(input));
                StringBuilder sb = new StringBuilder(16);
                for (int i = 0; i < 8 && i < bytes.Length; i++)
                {
                    sb.Append(bytes[i].ToString("x2"));
                }
                return sb.ToString();
            }
        }
    }
}
