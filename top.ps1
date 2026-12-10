param([string]$Hwnd,[int]$Top=1)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class W8 {
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
}
"@
$h = New-Object System.IntPtr ([Convert]::ToInt64($Hwnd))
$after = if ($Top -eq 1) { [IntPtr](-1) } else { [IntPtr](-2) }
[W8]::SetWindowPos($h, $after, 0, 0, 0, 0, 0x0003) | Out-Null
Write-Output "top=$Top"
