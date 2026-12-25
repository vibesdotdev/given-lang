# Puts the `given` program in a folder of yours, and that folder in your PATH. For Windows, in PowerShell:
#
#   irm https://given.vibes.dev/install.ps1 | iex
#
# It is one file. To run what an app needs, it uses the shell "sh", which Git for Windows brings. $env:GIVEN_VERSION = '0.0.1' picks
# a version, and $env:GIVEN_TO another folder. What arrives is held to the checksum it was released with, and nothing is put in
# place if they differ.
& {
  $ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072
  $repo = 'https://github.com/vibesdotdev/given-lang'; $file = 'given-windows-x64.tar.gz'
  $to = if ($env:GIVEN_TO) { $env:GIVEN_TO } else { Join-Path $env:LOCALAPPDATA 'Programs\given' }
  if (-not [Environment]::Is64BitOperatingSystem) { throw 'There is no given for a Windows of 32 bits.' }
  $from = if ($env:GIVEN_VERSION) { "$repo/releases/download/v$($env:GIVEN_VERSION.TrimStart('v'))" } else { "$repo/releases/latest/download" }
  if ($env:GIVEN_FROM) { $from = $env:GIVEN_FROM } # for trying this script out
  $at = Join-Path ([IO.Path]::GetTempPath()) "given-$([guid]::NewGuid())"
  New-Item -ItemType Directory $at | Out-Null
  try {
    foreach ($f in 'SHA256SUMS', $file) {
      try { Invoke-WebRequest -UseBasicParsing "$from/$f" -OutFile "$at\$f" } catch { throw "I could not download $from/$f. $repo says how to build it." }
    }
    $sum = (Get-FileHash -Algorithm SHA256 "$at\$file").Hash
    if (-not (Select-String -Quiet -Path "$at\SHA256SUMS" -Pattern "^$sum  $([regex]::Escape($file))$")) { throw "$file is not what was released: its checksum differs, so I put nothing in place." }
    & "$env:SystemRoot\System32\tar.exe" -xzf "$at\$file" -C $at given.exe
    $said = & "$at\given.exe" --version
    if ($LASTEXITCODE -ne 0) { throw 'It does not run here, so I put nothing in place.' }
    New-Item -ItemType Directory -Force $to | Out-Null
    # Windows doesn't let go of a program that runs, but it can have another name.
    Remove-Item "$to\given.old.*" -Force -ErrorAction SilentlyContinue
    if (Test-Path "$to\given.exe") { Move-Item "$to\given.exe" "$to\given.old.$PID" -Force }
    Move-Item "$at\given.exe" "$to\given.exe" -Force
  } finally { Remove-Item -Recurse -Force $at }
  Write-Output "$said is in $to\given.exe"
  # The PATH as it is written down, because in it can be other names that Windows fills in.
  $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
  $path = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
  if (($path -split ';') -notcontains $to) {
    $key.SetValue('Path', (@($path.TrimEnd(';'), $to) | Where-Object { $_ }) -join ';', 'ExpandString')
    [Environment]::SetEnvironmentVariable('GIVEN_NOTHING_AT_ALL', $null, 'User') # so that new windows hear of it
    Write-Output 'It is in your PATH now, for every window that you open from here on.'
  }
  if (($env:Path -split ';') -notcontains $to) { $env:Path += ";$to" }
  $git = Get-Command git -ErrorAction SilentlyContinue
  if (-not (Get-Command sh -ErrorAction SilentlyContinue) -and -not ($git -and (Test-Path (Join-Path (Split-Path $git.Source) '..\bin\sh.exe')))) {
    Write-Output 'To build an app it also needs Git for Windows, for the shell that comes with it: https://gitforwindows.org'
  }
}
