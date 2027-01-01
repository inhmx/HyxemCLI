using System;
using System.Runtime.InteropServices;
class HyxemKeepAwake {
    [DllImport("kernel32.dll")]
    static extern uint SetThreadExecutionState(uint flags);
    static int Main() {
        // ES_CONTINUOUS | ES_SYSTEM_REQUIRED. Display power policy stays unchanged.
        if (SetThreadExecutionState(0x80000001u) == 0) return 1;
        try {
            Console.WriteLine("ready");
            Console.Out.Flush();
            Console.OpenStandardInput().ReadByte();
        } finally { SetThreadExecutionState(0x80000000u); }
        return 0;
    }
}
