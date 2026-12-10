param([int]$X, [int]$Y, [long]$Hwnd = 0)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Mouse2 {
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, IntPtr e);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
}
"@
[Mouse2]::SetProcessDpiAwarenessContext([IntPtr](-4)) | Out-Null
if ($Hwnd -ne 0) {
  [Mouse2]::ShowWindow([IntPtr]$Hwnd, 5) | Out-Null
  [Mouse2]::SetForegroundWindow([IntPtr]$Hwnd) | Out-Null
  Start-Sleep -Milliseconds 300
}
[Mouse2]::SetCursorPos($X, $Y) | Out-Null
Start-Sleep -Milliseconds 250
# small move so the target window sees a WM_MOUSEMOVE at this position
[Mouse2]::mouse_event(0x0001, 0, 0, 0, [IntPtr]::Zero)
Start-Sleep -Milliseconds 120
[Mouse2]::mouse_event(0x0002, 0, 0, 0, [IntPtr]::Zero)
Start-Sleep -Milliseconds 150
[Mouse2]::mouse_event(0x0004, 0, 0, 0, [IntPtr]::Zero)
Write-Output "clicked $X,$Y"
