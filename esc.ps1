Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Kb {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, IntPtr extra);
}
"@
# Esc down/up
[Kb]::keybd_event(0x1B, 0, 0, [IntPtr]::Zero)
Start-Sleep -Milliseconds 50
[Kb]::keybd_event(0x1B, 0, 2, [IntPtr]::Zero)
Write-Output "esc sent"
