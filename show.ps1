param([string]$Hwnd)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class W4 {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
}
"@
$h = New-Object System.IntPtr ([Convert]::ToInt64($Hwnd))
[W4]::ShowWindow($h, 5) | Out-Null
[W4]::SetForegroundWindow($h) | Out-Null
Start-Sleep -Milliseconds 800
Write-Output ("visible=" + [W4]::IsWindowVisible($h))
