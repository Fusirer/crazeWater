Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class W3 {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
}
"@
$out = New-Object System.Collections.ArrayList
$cb = [W3+EnumProc]{
  param($h, $l)
  $sb = New-Object System.Text.StringBuilder 512
  [W3]::GetWindowText($h, $sb, 512) | Out-Null
  $t = $sb.ToString()
  $pid2 = 0
  [W3]::GetWindowThreadProcessId($h, [ref]$pid2) | Out-Null
  $pn = (Get-Process -Id $pid2 -ErrorAction SilentlyContinue).ProcessName
  if ($pn -match 'wechatdevtools') { [void]$out.Add("$h|$pid2|$pn|$([W3]::IsWindowVisible($h))|$t") }
  return $true
}
[W3]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
$out | ForEach-Object { Write-Output $_ }
