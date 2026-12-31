$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
function Invoke-Checked {
    param([string]$Tool, [string[]]$Params)
    & $Tool @Params
    if ($LASTEXITCODE -ne 0) { throw "$Tool failed ($LASTEXITCODE)" }
}
$node = (Get-Command node.exe).Source
$compiler = "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if ((& $node -p "process.arch") -ne 'x64') { throw 'Use Windows x64 Node.js' }
New-Item -ItemType Directory -Force out,build | Out-Null
Invoke-Checked $node @('scripts/build.mjs')
Invoke-Checked $node @('scripts/defaults.cjs')
Invoke-Checked $node @('scripts/addons.mjs')
Invoke-Checked $compiler @('/nologo','/target:winexe','/platform:x64','/codepage:65001','/r:System.Windows.Forms.dll','/out:build\HyxemF11.exe','windows\HyxemF11.cs')
Invoke-Checked 'python.exe' @('scripts/package.py',$node)
Invoke-Checked $compiler @('/nologo','/target:winexe','/platform:x64','/codepage:65001','/r:System.Windows.Forms.dll','/r:Microsoft.CSharp.dll','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/resource:build\release.zip,Payload','/out:out\HyxemCLI-Setup.exe','windows\Installer.cs')
Get-FileHash out\HyxemCLI-Setup.exe
