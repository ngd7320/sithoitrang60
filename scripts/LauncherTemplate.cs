using System;
using System.Diagnostics;
using System.IO;
using System.Net.Sockets;
using System.Threading;
using Microsoft.Win32;

[assembly: System.Reflection.AssemblyTitle("Si Thoi Trang 6.0")]
[assembly: System.Reflection.AssemblyProduct("Si Thoi Trang 6.0")]
[assembly: System.Reflection.AssemblyDescription("Trinh khoi dong nhanh phan mem Si Thoi Trang 6.0")]

namespace SiThoiTrangLauncher
{
    static class Program
    {
        private const int Port = 3868;
        private const string AppUrl = "http://127.0.0.1:3868";

        [STAThread]
        static void Main()
        {
            string appDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');

            // 1. Kiem tra cong 3868 ngay lap tuc bang TCP (< 10ms neu dang chay)
            if (!IsPortListening("127.0.0.1", Port, 80))
            {
                bool serverStarted = TryStartLocalServer(appDir);
                if (serverStarted)
                {
                    WaitForPort("127.0.0.1", Port, 7500);
                }
            }

            if (IsPortListening("127.0.0.1", Port, 120))
            {
                OpenAppWindow(AppUrl);
            }
            else
            {
                // Du phong: mo truc tiep giao dien offline (IndexedDB)
                string fallbackHtml = Path.Combine(appDir, "web", "index.html");
                if (File.Exists(fallbackHtml))
                {
                    Process.Start(new ProcessStartInfo(fallbackHtml) { UseShellExecute = true });
                }
            }
        }

        private static bool IsPortListening(string host, int port, int timeoutMs)
        {
            try
            {
                using (TcpClient client = new TcpClient())
                {
                    IAsyncResult res = client.BeginConnect(host, port, null, null);
                    bool ok = res.AsyncWaitHandle.WaitOne(timeoutMs);
                    if (!ok) return false;
                    client.EndConnect(res);
                    return true;
                }
            }
            catch
            {
                return false;
            }
        }

        private static void WaitForPort(string host, int port, int maxWaitMs)
        {
            Stopwatch sw = Stopwatch.StartNew();
            while (sw.ElapsedMilliseconds < maxWaitMs)
            {
                if (IsPortListening(host, port, 70)) return;
                Thread.Sleep(35);
            }
        }

        private static string FindExecutableOnPath(string exeName)
        {
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (string rawDir in pathEnv.Split(';'))
            {
                string dir = rawDir.Trim().Trim('"');
                if (string.IsNullOrEmpty(dir)) continue;
                try
                {
                    string candidate = Path.Combine(dir, exeName);
                    if (File.Exists(candidate)) return candidate;
                }
                catch { }
            }
            return null;
        }

        private static bool TryStartLocalServer(string appDir)
        {
            string nodeServer = Path.Combine(appDir, "server", "server.js");
            string nodeExe = FindExecutableOnPath("node.exe");
            if (string.IsNullOrEmpty(nodeExe))
            {
                string[] nodeCandidates = new[]
                {
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "nodejs", "node.exe"),
                };
                foreach (string c in nodeCandidates)
                {
                    if (File.Exists(c)) { nodeExe = c; break; }
                }
            }

            if (!string.IsNullOrEmpty(nodeExe) && File.Exists(nodeServer))
            {
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = nodeExe;
                    psi.Arguments = "\"" + nodeServer + "\"";
                    psi.WorkingDirectory = appDir;
                    psi.UseShellExecute = false;
                    psi.CreateNoWindow = true;
                    psi.WindowStyle = ProcessWindowStyle.Hidden;
                    Process.Start(psi);
                    return true;
                }
                catch { }
            }

            string psServer = Path.Combine(appDir, "server", "app-server.ps1");
            if (File.Exists(psServer))
            {
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = "powershell.exe";
                    psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" + psServer + "\" -Port " + Port;
                    psi.WorkingDirectory = appDir;
                    psi.UseShellExecute = false;
                    psi.CreateNoWindow = true;
                    psi.WindowStyle = ProcessWindowStyle.Hidden;
                    Process.Start(psi);
                    return true;
                }
                catch { }
            }

            return false;
        }

        private static string FindBrowserExe()
        {
            string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string pf64 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

            string[] candidates = new[]
            {
                Path.Combine(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(pf64, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(pf64, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(pf86, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(localApp, "Google", "Chrome", "Application", "chrome.exe"),
            };

            foreach (string c in candidates)
            {
                if (!string.IsNullOrEmpty(c) && File.Exists(c)) return c;
            }

            foreach (string regSub in new[] {
                @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe",
                @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" })
            {
                try
                {
                    using (RegistryKey k = Registry.LocalMachine.OpenSubKey(regSub))
                    {
                        if (k != null)
                        {
                            string v = k.GetValue("") as string;
                            if (!string.IsNullOrEmpty(v) && File.Exists(v)) return v;
                        }
                    }
                }
                catch { }
            }
            return null;
        }

        private static void OpenAppWindow(string url)
        {
            string browser = FindBrowserExe();
            if (!string.IsNullOrEmpty(browser))
            {
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = browser;
                    psi.Arguments = "--app=" + url + " --window-size=1380,860";
                    psi.UseShellExecute = true;
                    Process.Start(psi);
                    return;
                }
                catch { }
            }
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
    }
}
