using System;
using System.IO;
using System.Text;
using System.Reflection;
using System.IO.Compression;
using System.Diagnostics;
using System.Windows.Forms;
using System.Collections.Generic;
using Microsoft.Win32;

class Setup {
 const string Title="HyxemCLI  ·  Установка";
 static void Shortcut(string link,string target,string cwd){
  Type type=Type.GetTypeFromProgID("WScript.Shell");
  dynamic shell=Activator.CreateInstance(type);
  dynamic sc=shell.CreateShortcut(link);
  sc.TargetPath=target; sc.WorkingDirectory=cwd; sc.Description="HyxemCLI"; sc.Save();
 }
 static void CheckFolders(string path){
  for(DirectoryInfo dir=new DirectoryInfo(path);dir!=null;dir=dir.Parent){
   if(dir.Exists && (dir.Attributes & FileAttributes.ReparsePoint)!=0)
    throw new IOException("Проверьте ссылку в пути установки.\n"+dir.FullName);
  }
 }
 static string FolderFor(string dest,string entry){
  if(String.IsNullOrEmpty(entry)||Path.IsPathRooted(entry)||entry.Contains(":"))
   throw new IOException("Некорректное имя файла в установщике.");
  foreach(string part in entry.Split('/','\\')){
   if(String.IsNullOrEmpty(part)||part.EndsWith(".")||part.EndsWith(" "))
    throw new IOException("Некорректный путь в установщике.");
  }
  string output=Path.GetFullPath(Path.Combine(dest,entry));
  if(!output.StartsWith(dest+"\\",StringComparison.OrdinalIgnoreCase))
   throw new IOException("Выход за пределы каталога установки.");
  return output;
 }
 static void Install(string dest,string agent,bool test){
  CheckFolders(agent);
  CheckFolders(Path.GetDirectoryName(dest));
  if(Directory.Exists(dest))throw new IOException("Каталог сборки уже существует. Повторите запуск.");
  using(Form form=new Form()){
   form.Text=Title;form.Width=480;form.Height=155;form.StartPosition=FormStartPosition.CenterScreen;
   form.ControlBox=false;form.FormBorderStyle=FormBorderStyle.FixedDialog;
   Label label=new Label(){Text="HyxemCLI   ·   Проверка свободного места…",Left=22,Top=17,Width=420};
   var bar=new ProgressBar(){Left=22,Top=48,Width=420,Height=14};
   var note=new Label(){Left=22,Top=75,Width=420,Text="Подготовка новой сборки"};
   form.Controls.Add(label);form.Controls.Add(bar);form.Controls.Add(note);
   if(!test){form.Show();Application.DoEvents();}
   using(Stream s=Assembly.GetExecutingAssembly().GetManifestResourceStream("Payload"))
   using(ZipArchive zip=new ZipArchive(s,ZipArchiveMode.Read)){
    long need=128L*1024*1024;
    foreach(var item in zip.Entries)need+=item.Length+4096;
    if(new DriveInfo(Path.GetPathRoot(dest)).AvailableFreeSpace<need)
     throw new IOException("Недостаточно места. Требуется около "+(need/1048576+1)+" МБ.");
    Directory.CreateDirectory(dest);
    CheckFolders(dest);
    var created=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    bar.Maximum=zip.Entries.Count;
    int i=0;
    label.Text="HyxemCLI   ·   Распаковка компонентов";
    foreach(var e in zip.Entries){
     if(e.FullName.EndsWith("/")&&e.Length==0){
      Directory.CreateDirectory(FolderFor(dest,e.FullName.TrimEnd('/')));
      ++i;continue;
     }
     string output=FolderFor(dest,e.FullName);
     string folder=Path.GetDirectoryName(output);
     if(created.Add(folder))Directory.CreateDirectory(folder);
     e.ExtractToFile(output);
     if(++i%100==0&&!test){
      bar.Value=i;note.Text=String.Format("{0:N0} из {1:N0} файлов   ·   {2}%",i,bar.Maximum,i*100/bar.Maximum);
      Application.DoEvents();
     }
    }
   }
   label.Text="HyxemCLI   ·   Настройка профиля…";bar.Value=bar.Maximum;
   note.Text="Ключи и выбранная модель сохраняются.";
   if(!test)Application.DoEvents();
   ProcessStartInfo info=new ProcessStartInfo(Path.Combine(dest,"node.exe"),"setup.cjs \""+agent+"\" - install");
   info.UseShellExecute=false;info.WorkingDirectory=dest;info.CreateNoWindow=true;
   info.EnvironmentVariables.Remove("NODE_OPTIONS");
   info.EnvironmentVariables.Remove("NODE_PATH");
   info.RedirectStandardError=true;info.StandardErrorEncoding=Encoding.UTF8;
   using(Process pr=Process.Start(info)){
    var pending=pr.StandardError.ReadToEndAsync();
    while(!pr.WaitForExit(100)){if(!test)Application.DoEvents();}
    string err=pending.GetAwaiter().GetResult();
    if(pr.ExitCode!=0)throw new IOException(String.IsNullOrWhiteSpace(err)?"Не удалось настроить профиль.":err.Trim());
   }
  }
 }
 static void ConfigurePath(string bin){
  using(var key=Registry.CurrentUser.CreateSubKey("Environment")){
   string userPath=Convert.ToString(key.GetValue("Path","",RegistryValueOptions.DoNotExpandEnvironmentNames));
   foreach(string item in userPath.Split(';')){
    string existing=Environment.ExpandEnvironmentVariables(item.Trim().Trim('"')).TrimEnd('\\');
    if(String.Equals(existing,bin,StringComparison.OrdinalIgnoreCase))return;
   }
   Environment.SetEnvironmentVariable("Path",bin+";"+userPath,EnvironmentVariableTarget.User);
  }
 }
 static void Integrate(string home,string agent){
  string bin=Path.Combine(agent,"bin"),cmd=Path.Combine(bin,"hyxemcli.cmd");
  var warnings=new List<string>();
  try{Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),"HyxemCLI.lnk"),cmd,home);}
  catch(Exception e){warnings.Add("Ярлык «Пуск». "+e.Message);}
  try{ConfigurePath(bin);}catch(Exception e){warnings.Add("Путь к команде. "+e.Message);}
  string startup=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup),"HyxemCLI F11.lnk");
  if(!File.Exists(startup)&&MessageBox.Show("Запускать HyxemCLI по F11 при входе в Windows?\nГорячая клавиша будет занята во всех приложениях.",Title,MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes){
   try{
    string hot=Path.Combine(bin,"HyxemF11.exe");
    Shortcut(startup,hot,home);
    using(var pr=Process.Start(new ProcessStartInfo(hot){WorkingDirectory=bin,UseShellExecute=false,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden})){
     if(pr.WaitForExit(350)&&pr.ExitCode!=0)warnings.Add("F11 уже используется. Проверьте запуск горячей клавиши.");
    }
   }catch(Exception e){warnings.Add("Горячая клавиша. "+e.Message);}
  }
  string done="HyxemCLI установлен. Откройте новый терминал и введите hyxemcli или используйте ярлык в меню «Пуск».";
  if(warnings.Count>0)done="Программа установлена. Для запуска откройте\n"+cmd+"\n\n"+String.Join("\n",warnings);
  if(MessageBox.Show(done+"\n\nЗапустить сейчас?",Title,MessageBoxButtons.YesNo,
     warnings.Count>0?MessageBoxIcon.Warning:MessageBoxIcon.Information)==DialogResult.Yes){
   try{Process.Start(new ProcessStartInfo(cmd){WorkingDirectory=home,UseShellExecute=true});}
   catch(Exception e){MessageBox.Show("Программа установлена. Запустите вручную\n"+cmd+"\n"+e.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Warning);}
  }
 }
 [STAThread] static int Main(string[] args){
  bool test=args.Length==2&&args[0]=="--test-install";
  try{
   Application.EnableVisualStyles();
   string home=Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
   string agent=test?Path.GetFullPath(args[1]).TrimEnd('\\'):Path.Combine(home,".pi","agent");
   if(Path.GetPathRoot(agent)==agent||String.IsNullOrEmpty(agent))throw new IOException("Некорректный каталог профиля.");
   bool update=File.Exists(Path.Combine(agent,"hyxem-release.json"));
   string prompt=update?"Обновить HyxemCLI? Предыдущую сборку можно вернуть командой hyxem-rollback.":"Установить HyxemCLI для текущего пользователя?";
   if(!test&&MessageBox.Show(prompt+"\n\nВ комплекте Node.js, модули и навыки. Ключи и выбранная модель сохранятся. Будет создан ярлык в меню «Пуск», а каталог bin добавлен в PATH пользователя.\n\nПрофиль\n"+agent+"\n\nЗакройте HyxemCLI перед продолжением.",Title,MessageBoxButtons.OKCancel,MessageBoxIcon.Information)!=DialogResult.OK)return 0;
   string dest=Path.Combine(agent,"install","hx",Guid.NewGuid().ToString("N").Substring(0,10));
   Install(dest,agent,test);
   if(!test)Integrate(home,agent);
   return 0;
  }catch(Exception e){
   if(test){try{File.WriteAllText(Path.GetFullPath(args[1])+".error",e.ToString());}catch{}}
   else MessageBox.Show(e.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Error);
   return 1;
  }
 }
}
