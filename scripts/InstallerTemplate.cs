using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Sỉ Thời Trang 6.0 Setup")]
[assembly: AssemblyDescription("Trình cài đặt phần mềm quản lý bán sỉ quần áo Sỉ Thời Trang 6.0")]
[assembly: AssemblyCompany("Sỉ Thời Trang 6.0")]
[assembly: AssemblyProduct("Sỉ Thời Trang 6.0")]
[assembly: AssemblyVersion("6.5.0.0")]
[assembly: AssemblyFileVersion("6.5.0.0")]

namespace SiThoiTrang60Setup
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool silent = false;
            foreach (string a in args)
            {
                if (string.Equals(a, "/S", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(a, "--silent", StringComparison.OrdinalIgnoreCase))
                {
                    silent = true;
                }
            }

            if (silent)
            {
                string defaultDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "SiThoiTrang60");
                try
                {
                    InstallerEngine.Install(defaultDir, true, true, false, null);
                }
                catch
                {
                    Environment.Exit(1);
                }
                return;
            }

            Application.Run(new SetupForm());
        }
    }

    static class InstallerEngine
    {
        public static void Install(
            string installDir,
            bool createDesktopShortcut,
            bool createStartMenuShortcut,
            bool launchAfter,
            Action<int, string> onProgress)
        {
            Action<int, string> report = (pct, msg) =>
            {
                if (onProgress != null) onProgress(pct, msg);
            };

            string fullRoot = Path.GetFullPath(installDir);
            if (!fullRoot.EndsWith("\\")) fullRoot += "\\";

            report(10, "Đang kiểm tra và đóng phiên bản cũ (nếu đang chạy)...");
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:3868/api/shutdown");
                req.Method = "POST";
                req.Timeout = 1500;
                req.ContentLength = 0;
                using (WebResponse resp = req.GetResponse()) { }
                Thread.Sleep(700);
            }
            catch { }

            report(22, "Đang chuẩn bị thư mục cài đặt...");
            Directory.CreateDirectory(installDir);
            Directory.CreateDirectory(Path.Combine(installDir, "data"));

            report(35, "Đang giải nén ứng dụng Sỉ Thời Trang 6.0 (giữ nguyên dữ liệu cũ)...");
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream resStream = asm.GetManifestResourceStream("SiThoiTrang60.payload.zip"))
            {
                if (resStream == null)
                    throw new InvalidOperationException("Không tìm thấy gói dữ liệu cài đặt bên trong tệp EXE.");

                using (ZipArchive archive = new ZipArchive(resStream, ZipArchiveMode.Read))
                {
                    int total = Math.Max(1, archive.Entries.Count);
                    int done = 0;
                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        string rel = entry.FullName.Replace('/', '\\');
                        if (string.IsNullOrEmpty(rel)) continue;

                        string destPath = Path.GetFullPath(Path.Combine(installDir, rel));
                        if (!destPath.StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase))
                            continue;

                        if (rel.EndsWith("\\"))
                        {
                            Directory.CreateDirectory(destPath);
                        }
                        else
                        {
                            string parent = Path.GetDirectoryName(destPath);
                            if (!string.IsNullOrEmpty(parent)) Directory.CreateDirectory(parent);
                            entry.ExtractToFile(destPath, true);
                        }

                        done++;
                        int pct = 35 + (int)(done * 40.0 / total);
                        report(Math.Min(75, pct), "Đang cài đặt: " + rel);
                    }
                }
            }

            string icoPath = Path.Combine(installDir, "assets\\siquanao60.ico");
            if (!File.Exists(icoPath)) icoPath = "shell32.dll,21";
            string fastLauncher = Path.Combine(installDir, "SiThoiTrang60.exe");
            string vbsPath = Path.Combine(installDir, "MoPhanMemBanSi_AnCuaSo.vbs");
            string vbsArg = "\"" + vbsPath + "\"";
            bool hasFast = File.Exists(fastLauncher);
            string scTarget = hasFast ? fastLauncher : "wscript.exe";
            string scArgs = hasFast ? "" : vbsArg;

            string appVersion = "6.4.0";
            try
            {
                string verFile = Path.Combine(installDir, "version.json");
                if (File.Exists(verFile))
                {
                    string vTxt = File.ReadAllText(verFile);
                    int idx = vTxt.IndexOf("\"version\"");
                    if (idx >= 0)
                    {
                        int c1 = vTxt.IndexOf(':', idx);
                        int q1 = vTxt.IndexOf('"', c1 + 1);
                        int q2 = vTxt.IndexOf('"', q1 + 1);
                        if (q1 >= 0 && q2 > q1) appVersion = vTxt.Substring(q1 + 1, q2 - q1 - 1);
                    }
                }
            }
            catch { }

            report(82, "Đang tạo biểu tượng (Shortcut)...");
            if (createDesktopShortcut)
            {
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                CreateShortcut(
                    Path.Combine(desktop, "Si Thoi Trang 6.0.lnk"),
                    scTarget,
                    scArgs,
                    installDir,
                    icoPath,
                    "Phần mềm quản lý bán sỉ quần áo & công nợ Sỉ Thời Trang 6.0");
            }

            if (createStartMenuShortcut)
            {
                string smDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                    "Si Thoi Trang 6.0");
                Directory.CreateDirectory(smDir);

                CreateShortcut(
                    Path.Combine(smDir, "Si Thoi Trang 6.0.lnk"),
                    scTarget,
                    scArgs,
                    installDir,
                    icoPath,
                    "Phần mềm quản lý bán sỉ quần áo & công nợ Sỉ Thời Trang 6.0");

                CreateShortcut(
                    Path.Combine(smDir, "Go cai dat Si Thoi Trang 6.0.lnk"),
                    Path.Combine(installDir, "GoCaiDatPhanMem.bat"),
                    "",
                    installDir,
                    "shell32.dll,31",
                    "Gỡ cài đặt phần mềm Sỉ Thời Trang 6.0");
            }

            report(92, "Đang đăng ký ứng dụng trong Windows Installed Apps...");
            using (RegistryKey key = Registry.CurrentUser.CreateSubKey(
                @"Software\Microsoft\Windows\CurrentVersion\Uninstall\SiThoiTrang60"))
            {
                if (key != null)
                {
                    key.SetValue("DisplayName", "Si Thoi Trang 6.0 - Quan Ly Ban Si Quan Ao", RegistryValueKind.String);
                    key.SetValue("DisplayVersion", appVersion, RegistryValueKind.String);
                    key.SetValue("Publisher", "Si Thoi Trang 6.0", RegistryValueKind.String);
                    key.SetValue("InstallLocation", installDir, RegistryValueKind.String);
                    key.SetValue("DisplayIcon", icoPath, RegistryValueKind.String);
                    key.SetValue("UninstallString", "\"" + Path.Combine(installDir, "GoCaiDatPhanMem.bat") + "\"", RegistryValueKind.String);
                    key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                    key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                }
            }

            report(100, "Cài đặt hoàn tất thành công!");

            if (launchAfter)
            {
                if (hasFast)
                {
                    Process.Start(new ProcessStartInfo(fastLauncher) { WorkingDirectory = installDir, UseShellExecute = true });
                }
                else if (File.Exists(vbsPath))
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = "wscript.exe";
                    psi.Arguments = vbsArg;
                    psi.WorkingDirectory = installDir;
                    psi.UseShellExecute = true;
                    Process.Start(psi);
                }
            }
        }

        private static void CreateShortcut(
            string lnkPath,
            string targetPath,
            string arguments,
            string workingDir,
            string iconLocation,
            string description)
        {
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            object shell = Activator.CreateInstance(shellType);
            object sc = shellType.InvokeMember(
                "CreateShortcut",
                BindingFlags.InvokeMethod,
                null,
                shell,
                new object[] { lnkPath });

            Type scType = sc.GetType();
            scType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, sc, new object[] { targetPath });
            if (!string.IsNullOrEmpty(arguments))
                scType.InvokeMember("Arguments", BindingFlags.SetProperty, null, sc, new object[] { arguments });
            scType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, sc, new object[] { workingDir });
            if (!string.IsNullOrEmpty(iconLocation))
                scType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, sc, new object[] { iconLocation });
            if (!string.IsNullOrEmpty(description))
                scType.InvokeMember("Description", BindingFlags.SetProperty, null, sc, new object[] { description });
            scType.InvokeMember("Save", BindingFlags.InvokeMethod, null, sc, null);
        }
    }

    class SetupForm : Form
    {
        private TextBox txtPath;
        private Button btnBrowse;
        private CheckBox chkDesktop;
        private CheckBox chkStartMenu;
        private CheckBox chkLaunch;
        private ProgressBar progressBar;
        private Label lblStatus;
        private Button btnInstall;
        private Button btnClose;
        private bool isInstalling = false;
        private bool isCompleted = false;

        public SetupForm()
        {
            this.Text = "Cài đặt Sỉ Thời Trang 6.0";
            this.ClientSize = new Size(540, 392);
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.BackColor = Color.FromArgb(14, 12, 26);
            this.ForeColor = Color.FromArgb(245, 240, 255);
            this.Font = new Font("Segoe UI", 9.5f);

            try
            {
                Icon appIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                if (appIcon != null) this.Icon = appIcon;
            }
            catch { }

            // Header Banner (Rose -> Violet 6.0)
            Panel header = new Panel();
            header.Location = new Point(0, 0);
            header.Size = new Size(540, 96);
            header.Paint += (s, e) =>
            {
                using (LinearGradientBrush br = new LinearGradientBrush(
                    header.ClientRectangle,
                    Color.FromArgb(236, 72, 153),
                    Color.FromArgb(109, 40, 217),
                    20f))
                {
                    e.Graphics.FillRectangle(br, header.ClientRectangle);
                }
            };
            this.Controls.Add(header);

            Label lblTitle = new Label();
            lblTitle.Text = "SỈ THỜI TRANG 6.0";
            lblTitle.Font = new Font("Segoe UI", 16f, FontStyle.Bold);
            lblTitle.ForeColor = Color.White;
            lblTitle.BackColor = Color.Transparent;
            lblTitle.AutoSize = true;
            lblTitle.Location = new Point(24, 18);
            header.Controls.Add(lblTitle);

            Label lblSub = new Label();
            lblSub.Text = "Phần mềm Quản Lý Bán Sỉ Quần Áo • Lookbook • Chiết Khấu & Công Nợ";
            lblSub.Font = new Font("Segoe UI", 9.5f);
            lblSub.ForeColor = Color.FromArgb(255, 232, 246);
            lblSub.BackColor = Color.Transparent;
            lblSub.AutoSize = true;
            lblSub.Location = new Point(25, 54);
            header.Controls.Add(lblSub);

            // Install path
            Label lblDir = new Label();
            lblDir.Text = "Thư mục cài đặt ứng dụng:";
            lblDir.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            lblDir.AutoSize = true;
            lblDir.Location = new Point(24, 114);
            this.Controls.Add(lblDir);

            txtPath = new TextBox();
            txtPath.Text = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "SiThoiTrang60");
            txtPath.Location = new Point(24, 138);
            txtPath.Size = new Size(392, 26);
            txtPath.BackColor = Color.FromArgb(25, 22, 44);
            txtPath.ForeColor = Color.White;
            txtPath.BorderStyle = BorderStyle.FixedSingle;
            this.Controls.Add(txtPath);

            btnBrowse = new Button();
            btnBrowse.Text = "Chọn...";
            btnBrowse.Location = new Point(424, 137);
            btnBrowse.Size = new Size(92, 28);
            btnBrowse.FlatStyle = FlatStyle.Flat;
            btnBrowse.BackColor = Color.FromArgb(35, 31, 60);
            btnBrowse.ForeColor = Color.White;
            btnBrowse.FlatAppearance.BorderColor = Color.FromArgb(139, 92, 246);
            btnBrowse.Click += (s, e) =>
            {
                using (FolderBrowserDialog fbd = new FolderBrowserDialog())
                {
                    fbd.Description = "Chọn thư mục cài đặt Sỉ Thời Trang 6.0";
                    fbd.SelectedPath = txtPath.Text;
                    if (fbd.ShowDialog(this) == DialogResult.OK)
                    {
                        txtPath.Text = fbd.SelectedPath;
                    }
                }
            };
            this.Controls.Add(btnBrowse);

            Label lblNote = new Label();
            lblNote.Text = "• Dữ liệu bán hàng (thư mục data) luôn được giữ nguyên an toàn khi cài đè bản mới.\r\n• Hoạt động 100% offline, không yêu cầu quyền Quản trị viên (Admin).";
            lblNote.ForeColor = Color.FromArgb(182, 174, 212);
            lblNote.Font = new Font("Segoe UI", 8.5f);
            lblNote.Location = new Point(24, 172);
            lblNote.Size = new Size(492, 34);
            this.Controls.Add(lblNote);

            // Checkboxes
            chkDesktop = new CheckBox();
            chkDesktop.Text = "Tạo biểu tượng \"Si Thoi Trang 6.0\" ngoài màn hình Desktop";
            chkDesktop.Checked = true;
            chkDesktop.AutoSize = true;
            chkDesktop.Location = new Point(24, 216);
            this.Controls.Add(chkDesktop);

            chkStartMenu = new CheckBox();
            chkStartMenu.Text = "Thêm vào Windows Start Menu và danh sách ứng dụng đã cài";
            chkStartMenu.Checked = true;
            chkStartMenu.AutoSize = true;
            chkStartMenu.Location = new Point(24, 242);
            this.Controls.Add(chkStartMenu);

            chkLaunch = new CheckBox();
            chkLaunch.Text = "Mở phần mềm Sỉ Thời Trang 6.0 ngay sau khi cài đặt xong";
            chkLaunch.Checked = true;
            chkLaunch.AutoSize = true;
            chkLaunch.Location = new Point(24, 268);
            this.Controls.Add(chkLaunch);

            // Progress
            lblStatus = new Label();
            lblStatus.Text = "Sẵn sàng cài đặt phiên bản 6.0.0";
            lblStatus.ForeColor = Color.FromArgb(244, 114, 182);
            lblStatus.Location = new Point(24, 302);
            lblStatus.Size = new Size(492, 20);
            this.Controls.Add(lblStatus);

            progressBar = new ProgressBar();
            progressBar.Location = new Point(24, 324);
            progressBar.Size = new Size(492, 12);
            progressBar.Minimum = 0;
            progressBar.Maximum = 100;
            this.Controls.Add(progressBar);

            // Action Buttons
            btnClose = new Button();
            btnClose.Text = "Đóng";
            btnClose.Location = new Point(284, 348);
            btnClose.Size = new Size(96, 32);
            btnClose.FlatStyle = FlatStyle.Flat;
            btnClose.BackColor = Color.FromArgb(30, 26, 52);
            btnClose.ForeColor = Color.White;
            btnClose.FlatAppearance.BorderColor = Color.FromArgb(90, 80, 130);
            btnClose.Click += (s, e) =>
            {
                if (!isInstalling) this.Close();
            };
            this.Controls.Add(btnClose);

            btnInstall = new Button();
            btnInstall.Text = "Cài đặt ngay";
            btnInstall.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            btnInstall.Location = new Point(388, 348);
            btnInstall.Size = new Size(128, 32);
            btnInstall.FlatStyle = FlatStyle.Flat;
            btnInstall.BackColor = Color.FromArgb(236, 72, 153);
            btnInstall.ForeColor = Color.White;
            btnInstall.FlatAppearance.BorderSize = 0;
            btnInstall.Click += OnInstallClick;
            this.Controls.Add(btnInstall);
        }

        private void OnInstallClick(object sender, EventArgs e)
        {
            if (isCompleted)
            {
                this.Close();
                return;
            }
            if (isInstalling) return;

            string targetDir = txtPath.Text.Trim();
            if (string.IsNullOrEmpty(targetDir))
            {
                MessageBox.Show(this, "Vui lòng chọn thư mục cài đặt hợp lệ.", "Thông báo", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            isInstalling = true;
            btnInstall.Enabled = false;
            btnClose.Enabled = false;
            btnBrowse.Enabled = false;
            txtPath.Enabled = false;
            chkDesktop.Enabled = false;
            chkStartMenu.Enabled = false;
            chkLaunch.Enabled = false;

            bool mkDesk = chkDesktop.Checked;
            bool mkStart = chkStartMenu.Checked;
            bool doLaunch = chkLaunch.Checked;

            Thread worker = new Thread(() =>
            {
                try
                {
                    InstallerEngine.Install(targetDir, mkDesk, mkStart, doLaunch, (pct, msg) =>
                    {
                        this.BeginInvoke((Action)(() =>
                        {
                            progressBar.Value = Math.Max(0, Math.Min(100, pct));
                            lblStatus.Text = msg;
                        }));
                    });

                    this.BeginInvoke((Action)(() =>
                    {
                        isInstalling = false;
                        isCompleted = true;
                        lblStatus.ForeColor = Color.FromArgb(52, 211, 153);
                        lblStatus.Text = "Cài đặt Sỉ Thời Trang 6.0 thành công!";
                        btnInstall.Text = "Hoàn tất";
                        btnInstall.BackColor = Color.FromArgb(16, 185, 129);
                        btnInstall.Enabled = true;
                        btnClose.Enabled = true;
                    }));
                }
                catch (Exception ex)
                {
                    this.BeginInvoke((Action)(() =>
                    {
                        isInstalling = false;
                        lblStatus.ForeColor = Color.FromArgb(248, 113, 113);
                        lblStatus.Text = "Lỗi cài đặt: " + ex.Message;
                        btnInstall.Enabled = true;
                        btnClose.Enabled = true;
                        btnBrowse.Enabled = true;
                        txtPath.Enabled = true;
                        chkDesktop.Enabled = true;
                        chkStartMenu.Enabled = true;
                        chkLaunch.Enabled = true;
                        MessageBox.Show(this, "Không thể hoàn tất cài đặt:\n" + ex.Message, "Lỗi cài đặt", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    }));
                }
            });
            worker.IsBackground = true;
            worker.Start();
        }
    }
}
