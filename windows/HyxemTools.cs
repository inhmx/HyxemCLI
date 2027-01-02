using System;
using System.IO;
using System.Text;
using System.Drawing;
using System.Windows.Forms;
using System.Security.Cryptography;
using System.Text.RegularExpressions;

internal static class HyxemTools {
    static readonly string FileName = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"HyxemCLI","telegram-token.bin");
    static readonly byte[] Purpose = Encoding.UTF8.GetBytes("HyxemCLI personal bot v1");
    static string Read() {
        if (!File.Exists(FileName)) return "";
        byte[] plain = ProtectedData.Unprotect(File.ReadAllBytes(FileName), Purpose, DataProtectionScope.CurrentUser);
        try { return Encoding.ASCII.GetString(plain); } finally { Array.Clear(plain, 0, plain.Length); }
    }
    static void Save(string value) {
        Directory.CreateDirectory(Path.GetDirectoryName(FileName));
        byte[] plain=Encoding.ASCII.GetBytes(value);
        string temp=FileName+"."+Guid.NewGuid().ToString("N");
        try {
            File.WriteAllBytes(temp, ProtectedData.Protect(plain, Purpose, DataProtectionScope.CurrentUser));
            if (File.Exists(FileName)) File.Replace(temp,FileName,null);
            else File.Move(temp,FileName);
        } finally { Array.Clear(plain,0,plain.Length); if (File.Exists(temp)) File.Delete(temp); }
    }
    static void Ask() {
        using (var f=new Form()) {
            f.Text="HyxemCLI   ·   Личный бот Telegram";
            f.StartPosition=FormStartPosition.CenterScreen;
            f.FormBorderStyle=FormBorderStyle.FixedDialog;
            f.MaximizeBox=false; f.MinimizeBox=false;
            f.Font=new Font("Segoe UI",10f);
            f.ClientSize=new Size(508,222);
            f.AutoScaleMode=AutoScaleMode.Dpi;
            var caption=new Label {Text="Создайте отдельного бота через @BotFather.\nВставьте токен бота. Ключ HyxemAi сюда вводить нельзя.",Left=18,Top=15,Width=480,Height=50};
            var input=new TextBox {Left=20,Top=74,Width=465,UseSystemPasswordChar=true,MaxLength=150};
            var keep=new CheckBox {Left=20,Top=109,Width=467,Height=36,Text="Запомнить токен для этой учётной записи Windows"};
            var submit=new Button {Text="Подключить",Left=230,Top=164,Width=132,Height=36};
            var cancel=new Button {Text="Отмена",Left=373,Top=164,Width=112,Height=36,DialogResult=DialogResult.Cancel};
            f.AcceptButton=submit; f.CancelButton=cancel;
            f.Controls.AddRange(new Control[]{caption,input,keep,submit,cancel});
            submit.Click+=delegate {
                string v=input.Text.Trim();
                if(!Regex.IsMatch(v,@"^[0-9]{5,16}:[a-zA-Z0-9_-]{30,120}$")) {
                    MessageBox.Show(f,"Проверьте формат токена BotFather.","HyxemCLI");return;
                }
                try {if(keep.Checked) Save(v); else if(File.Exists(FileName)) File.Delete(FileName);}
                catch {MessageBox.Show(f,"Не удалось обновить хранилище Windows.","HyxemCLI");return;}
                Console.Out.Write(v);f.DialogResult=DialogResult.OK;
            };
            f.ShowDialog();
        }
    }
    [STAThread] static int Main(string[] args) {
        try {
            if(args.Length!=1) return 2;
            Application.EnableVisualStyles();
            if(args[0]=="notify" || args[0]=="failed") {
                using(var icon=new NotifyIcon()){
                    icon.Icon=SystemIcons.Application;icon.Visible=true;
                    icon.ShowBalloonTip(5000,"HyxemCLI",args[0]=="failed"?"Задаче требуется внимание.":"Ответ готов. Вернитесь в терминал.",ToolTipIcon.Info);
                    using(var timer=new Timer {Interval=6500}) {
                        timer.Tick+=delegate { Application.ExitThread(); };timer.Start();Application.Run();
                    }
                }
            } else if(args[0]=="forget") { File.Delete(FileName); }
            else if(args[0]=="connect" && Console.IsOutputRedirected) {
                if(!File.Exists(FileName)) Ask();
                else if(MessageBox.Show("Использовать сохранённый токен для подключения пульта в этом окне HyxemCLI? Если вы не открывали /telegram, откажитесь.",
                      "HyxemCLI · Telegram",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes) Console.Out.Write(Read());
            } else if(args[0]=="setup" && Console.IsOutputRedirected) { Ask(); }
            else return 2;
            return 0;
        } catch {return 1;}
    }
}
