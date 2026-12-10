Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class WinEnum {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
}
"@
$out = New-Object System.Collections.ArrayList
$cb = [WinEnum+EnumProc]{
  param($h, $l)
  if ([WinEnum]::IsWindowVisible($h)) {
    $sb = New-Object System.Text.StringBuilder 512
    [WinEnum]::GetWindowText($h, $sb, 512) | Out-Null
    $t = $sb.ToString()
    if ($t -ne '') {
      $pid2 = 0
      [WinEnum]::GetWindowThreadProcessId($h, [ref]$pid2) | Out-Null
      $pn = (Get-Process -Id $pid2 -ErrorAction SilentlyContinue).ProcessName
      [void]$out.Add("$h`t$pid2`t$pn`t$t")
    }
  }
  return $true
}
[WinEnum]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
$out | Where-Object { $_ -match 'wechat|devtools|wxgame' } | ForEach-Object { Write-Output $_ }
