// Hidden, synthetic test surface. It has no accessible desktop content.
using System;
using System.Drawing;
using System.Reflection;
using System.Windows.Forms;
class Fixture : Form {
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override void OnPaint(PaintEventArgs e) {
        e.Graphics.Clear(Color.Navy);
        e.Graphics.FillRectangle(Brushes.White,60,35,180,120);
    }
    protected override void WndProc(ref Message m) {
        if ((m.Msg==0x317 || m.Msg==0x318) && m.WParam!=IntPtr.Zero) {
            using(var g=Graphics.FromHdc(m.WParam)){
                g.Clear(Color.Navy);
                g.FillRectangle(Brushes.White,60,35,180,120);
            }
            m.Result=new IntPtr(1);
            return;
        }
        base.WndProc(ref m);
    }
    [STAThread] static int Main(string[] args) {
        var t=Assembly.LoadFrom(args[0]).GetType("HyxemDesktop",true);
        var capture=t.GetMethod("Capture",BindingFlags.Static|BindingFlags.NonPublic);
        var rectType=capture.GetParameters()[1].ParameterType;
        object rect=Activator.CreateInstance(rectType);
        rectType.GetField("Right").SetValue(rect,400);
        rectType.GetField("Bottom").SetValue(rect,200);
        using(var form=new Fixture()){
            form.ShowInTaskbar=false;
            form.StartPosition=FormStartPosition.Manual;
            form.Location=new Point(-27000,-27000);
            form.FormBorderStyle=FormBorderStyle.None;
            form.Opacity=0;
            form.ClientSize=new Size(400,200);
            form.Show();
            Application.DoEvents();
            form.Refresh();
            System.Threading.Thread.Sleep(120);
            Application.DoEvents();
            try { using(var bmp=(Bitmap)capture.Invoke(null,new object[]{form.Handle,rect})){
                Console.WriteLine("{0}x{1} opacity {2} {3} {4}",bmp.Width,bmp.Height,form.Opacity,bmp.GetPixel(125,75),bmp.GetPixel(10,10));
                if (form.Opacity!=0||bmp.Width!=400||bmp.Height!=200||bmp.GetPixel(125,75).R<225||bmp.GetPixel(10,10).R>10) return 1;
                Console.WriteLine("OK 400x200 synthetic pixels verified, hidden window");
            }} catch(TargetInvocationException ex){Console.WriteLine(ex.InnerException.Message);return 2;}
        }
        return 0;
    }
}
