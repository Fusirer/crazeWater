Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class W5 {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L,T,R,B; }
}
"@
$out = New-Object System.Collections.ArrayList
$cb = [W5+EnumProc]{
  param($h, $l)
  $pid2 = 0
  [W5]::GetWindowThreadProcessId($h, [ref]$pid2) | Out-Null
  $pn = (Get-Process -Id $pid2 -ErrorAction SilentlyContinue).ProcessName
  if ($pn -match 'wechatdevtools') {
    $t = New-Object System.Text.StringBuilder 512; [W5]::GetWindowText($h, $t, 512) | Out-Null
    $c = New-Object System.Text.StringBuilder 512; [W5]::GetClassName($h, $c, 512) | Out-Null
    $r = New-Object W5+RECT; [W5]::GetWindowRect($h, [ref]$r) | Out-Null
    [void]$out.Add("$h|$pid2|$([W5]::IsWindowVisible($h))|$($r.L),$($r.T),$($r.R-$r.L)x$($r.B-$r.T)|$($c.ToString())|$($t.ToString())")
  }
  return $true
}
[W5]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
$out | ForEach-Object { Write-Output $_ }
