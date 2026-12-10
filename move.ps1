param([string]$Hwnd,[int]$X,[int]$Y,[int]$W,[int]$H)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class W6 {
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
}
"@
$h = New-Object System.IntPtr ([Convert]::ToInt64($Hwnd))
[W6]::ShowWindow($h, 9) | Out-Null
[W6]::SetWindowPos($h, [IntPtr]::Zero, $X, $Y, $W, $H, 0x0040) | Out-Null
[W6]::SetForegroundWindow($h) | Out-Null
Start-Sleep -Milliseconds 500
Write-Output "moved"
