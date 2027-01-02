// Out-of-process, short-lived, unelevated interactive Windows helper.
// One request via stdin, one response via stdout. There is no unattended mode.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using System.Windows.Forms;

internal static class HyxemDesktop {
    public sealed class Request {
        public string action { get; set; }
        public string target { get; set; }
        public string model { get; set; }
        public string digest { get; set; }
        public string text { get; set; }
        public string key { get; set; }
        public int x { get; set; }
        public int y { get; set; }
        public int ticks { get; set; }
    }
    sealed class Denied : Exception { public Denied(string message) : base(message) {} }
    delegate bool EachWindow(IntPtr hwnd, IntPtr param);
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left, Top, Right, Bottom; }
    // Win64 INPUT union: MOUSEINPUT and KEYBDINPUT.
    [StructLayout(LayoutKind.Explicit, Size=40)] struct Input {
        [FieldOffset(0)] public uint type;
        [FieldOffset(8)] public ushort virtualKey;
        [FieldOffset(12)] public uint keyFlags;
        [FieldOffset(16)] public int mouseData;
        [FieldOffset(20)] public uint mouseFlags;
    }
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("user32.dll")] static extern bool EnumWindows(EachWindow callback, IntPtr param);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out int pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, StringBuilder title, int size);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr hwnd, IntPtr dc, int flags);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr hwnd, out Rect rect);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr hwnd, ref Point point);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd, uint flag);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern uint SendInput(uint count, Input[] events, int size);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr hwnd, int command);

    static readonly Regex unsafeText = new Regex(@"[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]");
    static readonly Regex blocked = new Regex(@"^(cmd|powershell(_ise)?|pwsh|conhost|openconsole|windowsterminal|hyxem.*|wezterm.*|mintty|alacritty|keepass.*|1password.*|bitwarden.*|credentialuibroker|consent|logonui|taskmgr|regedit)$", RegexOptions.IgnoreCase);
    static readonly Dictionary<string,ushort> keys = new Dictionary<string,ushort> {
        {"Enter",13},{"Tab",9},{"Escape",27},{"PageUp",33},{"PageDown",34},{"End",35},
        {"Home",36},{"Left",37},{"Up",38},{"Right",39},{"Down",40}
    };
    static void Require(bool valid, string message) { if (!valid) throw new Denied(message); }
    static string Identity(IntPtr h, out string app, out string title) {
        Require(IsWindowVisible(h) && IsWindowEnabled(h) && !IsIconic(h) && GetAncestor(h,2)==h, "Окно недоступно.");
        int pid;
        GetWindowThreadProcessId(h,out pid);
        var buffer = new StringBuilder(240);
        Require(GetWindowText(h,buffer,240)>0, "Окно без заголовка.");
        title = unsafeText.Replace(buffer.ToString(),"");
        using (var proc = Process.GetProcessById(pid)) {
            app = proc.ProcessName;
            Require(!blocked.IsMatch(app) && !unsafeText.IsMatch(app), "Приложение недоступно.");
            return h.ToInt64() + ":" + pid + ":" + proc.StartTime.ToUniversalTime().Ticks;
        }
    }
    static object ListWindows() {
        var list = new List<object>();
        EnumWindows(delegate(IntPtr h, IntPtr param) {
            try {
                string app,title;
                var target = Identity(h,out app,out title);
                list.Add(new { app, title, target });
            } catch (Exception) { /* System and inaccessible processes are intentionally omitted. */ }
            return true;
        },IntPtr.Zero);
        return new {ok=true,windows=list};
    }
    static string Verify(IntPtr h, Request request) {
        string app,title;
        Require(Identity(h,out app,out title)==request.target,"Окно изменилось. Выберите его заново.");
        var root = AutomationElement.FromHandle(h);
        Require(root != null && root.FindFirst(TreeScope.Subtree,
            new PropertyCondition(AutomationElement.IsPasswordProperty,true))==null,
            "Окно с защищённым полем недоступно.");
        return app + "  ·  " + title;
    }
    static Rect SizeOf(IntPtr h) {
        Rect rect;
        Require(GetClientRect(h,out rect) && rect.Right>0 && rect.Bottom>0 &&
            rect.Right<=8192 && rect.Bottom<=8192 && (long)rect.Right*rect.Bottom<=16000000,
            "Не удалось определить допустимый размер окна.");
        return rect;
    }
    static Bitmap Capture(IntPtr h, Rect size) {
        // Never fall back to copying the desktop or overlapping windows.
        using (var source = new Bitmap(size.Right,size.Bottom,PixelFormat.Format24bppRgb)) {
            using (var graphics = Graphics.FromImage(source)) {
                IntPtr dc = graphics.GetHdc();
                try { Require(PrintWindow(h,dc,3),"Приложение не поддерживает снимки."); }
                finally { graphics.ReleaseHdc(dc); }
            }
            // Some GPU-backed windows return success with an empty bitmap.
            int first = source.GetPixel(0,0).ToArgb();
            bool varied = false;
            for (int y=0;y<size.Bottom && !varied;y+=Math.Max(1,size.Bottom/64))
                for (int x=0;x<size.Right;x+=Math.Max(1,size.Right/64))
                    if (source.GetPixel(x,y).ToArgb()!=first) { varied=true; break; }
            Require(varied,"Приложение вернуло пустой снимок. Попробуйте другое окно.");
            double scale = Math.Min(1.0,1280.0/Math.Max(size.Right,size.Bottom));
            return new Bitmap(source,Math.Max(1,(int)(size.Right*scale)),Math.Max(1,(int)(size.Bottom*scale)));
        }
    }
    static byte[] Encode(Bitmap picture) {
        using (var bytes = new MemoryStream()) {
            picture.Save(bytes,ImageFormat.Png);
            return bytes.ToArray();
        }
    }
    static string Digest(byte[] bytes, Rect size) {
        using (var sha=SHA256.Create())
            return size.Right+"x"+size.Bottom+":"+Convert.ToBase64String(sha.ComputeHash(bytes));
    }
    static string Description(Request p, Bitmap image) {
        if (p.action=="snapshot") {
            Require(!String.IsNullOrEmpty(p.model) && p.model.Length<=261 && !unsafeText.IsMatch(p.model),"Модель недоступна.");
            return "Отправить этот снимок в чат модели "+p.model+"? Он сохранится в истории чата. Проверьте, нет ли секретов.";
        }
        if (p.action=="click" || p.action=="scroll") {
            Require(p.x>=0 && p.y>=0 && p.x<image.Width && p.y<image.Height,"Точка вне окна.");
            using (var g=Graphics.FromImage(image)) {
                using (var pen=new Pen(Color.OrangeRed,3)) g.DrawEllipse(pen,p.x-10,p.y-10,20,20);
                g.FillEllipse(Brushes.Red,p.x-2,p.y-2,4,4);
            }
            if (p.action=="click") return "Один щелчок в отмеченной точке ("+p.x+", "+p.y+").";
            Require(p.ticks>=-5 && p.ticks<=5 && p.ticks!=0,"Некорректная прокрутка.");
            return "Прокрутить в отмеченной точке "+(p.ticks>0?"вверх":"вниз")+" на "+Math.Abs(p.ticks)+" дел.";
        }
        if (p.action=="type") {
            Require(!String.IsNullOrEmpty(p.text) && p.text.Length<=200 && !unsafeText.IsMatch(p.text),"Недопустимый ввод.");
            return "Заменить содержимое активного текстового поля следующей строкой?\r\n«"+p.text+"»";
        }
        if (p.action=="key" && p.key!=null && keys.ContainsKey(p.key)) return "Нажать клавишу "+p.key+" в этом окне?";
        if (p.action=="maximize") return "Развернуть это окно?";
        if (p.action=="restore") return "Восстановить обычный размер окна?";
        throw new Denied("Действие недоступно.");
    }
    static void Confirm(string name, string message, Bitmap image, bool snapshot) {
        using (var dialog=new Form()) {
            var area=Screen.PrimaryScreen.WorkingArea;
            dialog.Text="HyxemAi  ·  "+name;
            dialog.StartPosition=FormStartPosition.CenterScreen;
            dialog.ClientSize=new Size(Math.Min(1000,area.Width-60),Math.Min(780,area.Height-80));
            dialog.Font=new Font("Segoe UI",10);
            dialog.TopMost=true;
            dialog.BackColor=Color.FromArgb(25,28,34);
            var prompt=new TextBox { Multiline=true,ReadOnly=true,ScrollBars=ScrollBars.Vertical,
                Text=message,ForeColor=Color.White,BackColor=dialog.BackColor,
                BorderStyle=BorderStyle.None,Height=96,Dock=DockStyle.Top };
            var ok=new Button { Text=snapshot?"Отправить снимок":"Разрешить один раз", Width=195,Height=38, DialogResult=DialogResult.OK };
            var cancel=new Button { Text="Отмена  ·  Esc", Width=155,Height=38, DialogResult=DialogResult.Cancel };
            ok.BackColor=Color.FromArgb(110,222,210);
            cancel.BackColor=Color.FromArgb(60,68,82);
            cancel.ForeColor=Color.White;
            var row=new FlowLayoutPanel { Dock=DockStyle.Bottom,Height=48,FlowDirection=FlowDirection.RightToLeft };
            row.Controls.Add(cancel);
            row.Controls.Add(ok);
            dialog.Padding=new Padding(16);
            dialog.Controls.Add(new PictureBox { Image=image, Dock=DockStyle.Fill, SizeMode=PictureBoxSizeMode.Zoom });
            dialog.Controls.Add(prompt);
            dialog.Controls.Add(row);
            dialog.CancelButton=cancel;
            dialog.ActiveControl=cancel;
            Require(dialog.ShowDialog()==DialogResult.OK,"Пользователь отменил запрос.");
        }
    }
    static void Focus(IntPtr h) {
        Require(GetForegroundWindow()==h,"Фокус изменился. Действие отменено.");
        foreach (var key in new[]{1,2,4,16,17,18,91,92})
            Require(GetAsyncKeyState(key)>=0,"Отпустите кнопки мыши и модификаторы.");
    }
    static void Send(IntPtr h, params Input[] events) {
        Focus(h);
        Require(SendInput((uint)events.Length,events,40)==events.Length,"Windows отклонила ввод.");
    }
    static bool InWindow(AutomationElement element, IntPtr h) {
        var root=AutomationElement.FromHandle(h);
        for (int i=0;element!=null && i<96;i++) {
            if (Automation.Compare(element,root)) return true;
            element=TreeWalker.RawViewWalker.GetParent(element);
        }
        return false;
    }
    static void Apply(IntPtr h, Request p, Rect size, Bitmap image) {
        Require(SetForegroundWindow(h),"Windows не разрешила активировать окно.");
        Thread.Sleep(100);
        Verify(h,p);
        Focus(h);
        Rect actual=SizeOf(h);
        Require(actual.Right==size.Right && actual.Bottom==size.Bottom,"Размер окна изменился.");
        if (p.action=="maximize" || p.action=="restore") {
            Require(ShowWindowAsync(h,p.action=="maximize"?3:9),"Windows отклонила изменение размера.");
            return;
        }
        if (p.action=="click" || p.action=="scroll") {
            var point=new Point((int)((p.x+0.5)*size.Right/image.Width),(int)((p.y+0.5)*size.Bottom/image.Height));
            Require(ClientToScreen(h,ref point) && GetAncestor(WindowFromPoint(point),2)==h &&
                SetCursorPos(point.X,point.Y) && Cursor.Position==point && GetAncestor(WindowFromPoint(point),2)==h,
                "Точка скрыта другим окном или недоступна.");
            var at=AutomationElement.FromPoint(new System.Windows.Point(point.X,point.Y));
            Require(at!=null && !at.Current.IsPassword && InWindow(at,h) && Cursor.Position==point &&
                GetAncestor(WindowFromPoint(point),2)==h,"Элемент недоступен, изменился или защищён.");
            if (p.action=="scroll") Send(h,new Input { mouseData=p.ticks*120,mouseFlags=0x800 });
            else Send(h,new Input { mouseFlags=2 },new Input { mouseFlags=4 });
            return;
        }
        var el=AutomationElement.FocusedElement;
        int pid;
        GetWindowThreadProcessId(h,out pid);
        Require(el!=null && el.Current.ProcessId==pid && el.Current.IsEnabled && !el.Current.IsPassword && InWindow(el,h),
            "Активное поле недоступно или защищено.");
        if (p.action=="type") {
            Require(el.Current.ControlType==ControlType.Edit,"Выберите обычное поле ввода.");
            var pattern=el.GetCurrentPattern(ValuePattern.Pattern) as ValuePattern;
            Require(pattern!=null && !pattern.Current.IsReadOnly && el.Current.HasKeyboardFocus,"Поле не поддерживает замену текста.");
            Focus(h);
            pattern.SetValue(p.text);
        } else {
            var code=keys[p.key];
            Send(h,new Input{type=1,virtualKey=code},new Input{type=1,virtualKey=code,keyFlags=2});
        }
    }
    static object Run(Request p) {
        if (p.action=="list") return ListWindows();
        long value;
        Require(Int64.TryParse((p.target??"").Split(':')[0],out value) && value>0,"Не выбрано окно.");
        var h=new IntPtr(value);
        string name=Verify(h,p);
        Rect size=SizeOf(h);
        const string changed="Окно изменилось. Сделайте новый снимок.";
        using (var image=Capture(h,size)) {
            byte[] data=Encode(image);
            string digest=Digest(data,size);
            bool snapshot=p.action=="snapshot";
            Require(snapshot || digest==p.digest,changed);
            Confirm(name,Description(p,image),image,snapshot);
            Require(Verify(h,p)==name,changed);
            if (snapshot) return new {ok=true,width=image.Width,height=image.Height,digest,data=Convert.ToBase64String(data)};
            Rect latest=SizeOf(h);
            using (var check=Capture(h,latest)) Require(Digest(Encode(check),latest)==digest,changed);
            Apply(h,p,size,image);
            return new {ok=true};
        }
    }
    [STAThread] static void Main() {
        var json=new JavaScriptSerializer {MaxJsonLength=16*1024*1024};
        object result;
        try {
            SetProcessDpiAwarenessContext(new IntPtr(-4));
            Application.EnableVisualStyles();
            using (var reader=new StreamReader(Console.OpenStandardInput(),Encoding.UTF8))
                result=Run(json.Deserialize<Request>(reader.ReadToEnd()));
        } catch (Denied ex) { result=new {ok=false,error=ex.Message}; }
        catch (Exception) { result=new {ok=false,error="Windows не предоставила доступ к окну или элементу."}; }
        using (var writer=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)))
            writer.Write(json.Serialize(result));
    }
}

