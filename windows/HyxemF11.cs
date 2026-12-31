using System;
using System.IO;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Text;
class Hotkey : NativeWindow {
 [DllImport("user32.dll",SetLastError=true)] static extern bool RegisterHotKey(IntPtr h,int id,uint mod,uint key);
 [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h,int id);
 delegate bool EnumProc(IntPtr h, IntPtr unused);
 [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb,IntPtr data);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h,int cmd);
 [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
 static string dir=AppDomain.CurrentDomain.BaseDirectory;
 
 static IntPtr Find(){
 IntPtr found=IntPtr.Zero;
 EnumWindows(delegate(IntPtr h,IntPtr x){
 if(!IsWindowVisible(h))return true; var cls=new StringBuilder(128);GetClassName(h,cls,128);if(cls.ToString()!="ConsoleWindowClass")return true;
 var t=new StringBuilder(512); GetWindowText(h,t,t.Capacity);
 if(t.ToString()=="HyxemCLI"||t.ToString().StartsWith("HyxemCLI - ",StringComparison.OrdinalIgnoreCase)){found=h;return false;}
 return true;},IntPtr.Zero);return found;
 }
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int index);
 [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rect r);
 [DllImport("user32.dll")] static extern int GetClassName(IntPtr h,StringBuilder name,int n);
 [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
 [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h,int msg,int key,uint data);
 [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
 struct Rect { public int l,t,r,b; }
 static bool Full(IntPtr h){
 Rect r;var b=Screen.FromHandle(h).Bounds;
 return !IsIconic(h) && GetWindowRect(h,out r) && (GetWindowLong(h,-16)&0xC00000)==0 && r.l<=b.Left+2 && r.t<=b.Top+2 && r.r>=b.Right-2 && r.b>=b.Bottom-2;
 }
 static Timer timer=new Timer(){Interval=100};
 static IntPtr target;
 static int ticks,sent; static bool leaveFull;
 static void Open(){
 if(timer.Enabled){if(target==IntPtr.Zero)return;timer.Stop();}
 target=Find();ticks=sent=0;leaveFull=target!=IntPtr.Zero && GetForegroundWindow()==target && Full(target);
 if(target==IntPtr.Zero){
 try{Process.Start(new ProcessStartInfo(Path.Combine(dir,"hyxemcli.cmd")){UseShellExecute=true,WorkingDirectory=Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),WindowStyle=ProcessWindowStyle.Normal});}
 catch(Exception e){MessageBox.Show(e.Message,"HyxemCLI");return;}
 }else{if(IsIconic(target))ShowWindowAsync(target,9);SetForegroundWindow(target);}
 timer.Start();
 }
 static void Step(object sender,EventArgs args){
 if(++ticks>200){timer.Stop();return;}
 if(target==IntPtr.Zero){target=Find();if(target==IntPtr.Zero)return;SetForegroundWindow(target);}
 if(!IsWindowVisible(target)||target!=Find()){timer.Stop();return;}
 if(IsIconic(target)){if(ticks<8)ShowWindowAsync(target,9);else timer.Stop();return;}
 if(sent>0){if(ticks-sent<12)return;if(!leaveFull && !Full(target)&&GetForegroundWindow()==target)ShowWindowAsync(target,3);timer.Stop();return;}
 if(GetForegroundWindow()!=target){if(ticks<10)SetForegroundWindow(target);else timer.Stop();return;}
 if(Full(target)!=leaveFull){timer.Stop();return;}
 if(ticks<3 || GetAsyncKeyState(122)<0 || GetAsyncKeyState(16)<0 || GetAsyncKeyState(17)<0 || GetAsyncKeyState(18)<0)return;
 if(target!=Find()||GetForegroundWindow()!=target){timer.Stop();return;}
 sent=ticks;
 // Send the fullscreen command only to this console, never to the global input queue.
 PostMessage(target,0x104,0x0D,0x201C0001);
 PostMessage(target,0x105,0x0D,0xE01C0001);
 }
 protected override void WndProc(ref Message m){
 if(m.Msg==0x312 && m.WParam.ToInt32()==11){Open();return;}
 base.WndProc(ref m);
 }
 [STAThread] static int Main(string[] args){
 SetProcessDPIAware();timer.Tick+=Step;var w=new Hotkey();w.CreateHandle(new CreateParams());
 if(!RegisterHotKey(w.Handle,11,0x4000,0x7A))return 2;
 try{if(args.Length>0)return Find()==IntPtr.Zero?3:0;Application.Run();return 0;}
 finally{UnregisterHotKey(w.Handle,11);w.DestroyHandle();}
 }
}




