param([Parameter(Mandatory=$true)][ValidateSet('Windows','Android')][string]$Target)
$ErrorActionPreference = 'Stop'
$root = $env:MONEYBOX_TOOLS
if (-not $root -or -not $root.StartsWith('H:\actions-runner\_work\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Unexpected tools location' }
New-Item -ItemType Directory -Path $root -Force | Out-Null
function Require-NativeSuccess($label) { if ($LASTEXITCODE -ne 0) { throw "$label failed: $LASTEXITCODE" } }
function Download-Checked($url,$path,$sha) {
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $path
    if ((Get-FileHash -Algorithm SHA256 $path).Hash -ne $sha) { Remove-Item -LiteralPath $path -Force; throw 'Download hash mismatch' }
}
if ($Target -eq 'Windows') {
    $vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
    if (-not (Test-Path $vswhere)) { throw 'Install Visual Studio C++ Build Tools and Windows SDK using the Windows administrator account, then retry.' }
    $vc = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if (-not $vc) { throw 'Visual Studio C++ x64 compiler is missing. Install Desktop development with C++ including Windows SDK.' }
    Write-Host 'Existing Visual C++ build tools found.'
    $rustup = Join-Path $env:CARGO_HOME 'bin\rustup.exe'
    if (-not (Test-Path $rustup)) {
        New-Item -ItemType Directory -Force -Path $env:CARGO_HOME,$env:RUSTUP_HOME | Out-Null
        $exe = Join-Path $root 'rustup-init.exe'
        $url = 'https://static.rust-lang.org/rustup/dist/x86_64-pc-windows-msvc/rustup-init.exe'
        $shaFile = Join-Path $root 'rustup-init.sha256'
        Invoke-WebRequest -UseBasicParsing -Uri "$url.sha256" -OutFile $shaFile
        $sha = ((Get-Content -LiteralPath $shaFile -Raw).Trim() -split '\s+')[0]
        Remove-Item -LiteralPath $shaFile -Force
        if ($sha -notmatch '^[a-fA-F0-9]{64}$') { throw 'Invalid official rustup checksum' }
        Download-Checked $url $exe $sha
        & $exe -y --no-modify-path --profile minimal --default-host x86_64-pc-windows-msvc --default-toolchain stable
        Require-NativeSuccess 'Rustup installation'
        Remove-Item -LiteralPath $exe -Force
    }
    & $rustup run stable-x86_64-pc-windows-msvc rustc --version
    if ($LASTEXITCODE -ne 0) {
        & $rustup toolchain install stable-x86_64-pc-windows-msvc --profile minimal
        Require-NativeSuccess 'Rust toolchain'
    }
    & $rustup default stable-x86_64-pc-windows-msvc
    Require-NativeSuccess 'Rust default'
    $bin = Join-Path $env:CARGO_HOME 'bin'
    $bin | Out-File -Encoding utf8 -Append -FilePath $env:GITHUB_PATH
    & (Join-Path $bin 'rustc.exe') --version
    Require-NativeSuccess 'Rust version'
    exit 0
}
# Reuse a complete existing SDK; otherwise keep the new SDK on H.
$sdk = @($env:ANDROID_HOME,$env:ANDROID_SDK_ROOT,(Join-Path $root 'android-sdk'),'H:\Android\Sdk','C:\Android\Sdk',(Join-Path $env:LOCALAPPDATA 'Android\Sdk')) |
    Where-Object { $_ -and (Test-Path (Join-Path $_ 'platforms\android-35\android.jar')) -and (Test-Path (Join-Path $_ 'build-tools\35.0.0\aapt2.exe')) -and (Test-Path (Join-Path $_ 'build-tools\34.0.0\aapt2.exe')) -and (Test-Path (Join-Path $_ 'platform-tools\adb.exe')) -and (Test-Path (Join-Path $_ 'licenses\android-sdk-license')) } |
    Select-Object -First 1
if (-not $sdk) {
    $sdk = Join-Path $root 'android-sdk'
    $manager = Join-Path $sdk 'cmdline-tools\latest\bin\sdkmanager.bat'
    if (-not (Test-Path $manager)) {
        $zip = Join-Path $root 'android-commandline-tools.zip'
        $stage = Join-Path $root 'android-commandline-stage'
        Download-Checked 'https://dl.google.com/android/repository/commandlinetools-win-15859902_latest.zip' $zip '90ae805d20434428bffcb699c290860f19bb5f66a67e6b330067e3de801fb04a'
        New-Item -ItemType Directory -Path $stage -Force | Out-Null
        Expand-Archive -LiteralPath $zip -DestinationPath $stage -Force
        $latest = Join-Path $sdk 'cmdline-tools\latest'
        New-Item -ItemType Directory -Path $latest -Force | Out-Null
        Get-ChildItem -LiteralPath (Join-Path $stage 'cmdline-tools') | Copy-Item -Destination $latest -Recurse -Force
        Remove-Item -LiteralPath $zip -Force
    }
    $env:ANDROID_HOME = $sdk
    $env:ANDROID_SDK_ROOT = $sdk
    # cmd.exe file redirection preserves stdin for the SDK batch launcher.
    $answers = Join-Path $root 'sdk-license-answers.txt'
    (1..100 | ForEach-Object {'y'}) | Set-Content -Encoding Ascii -LiteralPath $answers
    try {
        $command = '""{0}" "--sdk_root={1}" --licenses < "{2}""' -f $manager,$sdk,$answers
        & cmd.exe /d /s /c $command
        Require-NativeSuccess 'Android SDK licenses'
        if (-not (Test-Path (Join-Path $sdk 'licenses\android-sdk-license'))) { throw 'Android SDK license was not accepted' }
        $command = '""{0}" "--sdk_root={1}" "platform-tools" "platforms;android-35" "build-tools;34.0.0" "build-tools;35.0.0" < "{2}""' -f $manager,$sdk,$answers
        & cmd.exe /d /s /c $command
        Require-NativeSuccess 'Android SDK packages'
    } finally { Remove-Item -LiteralPath $answers -Force -ErrorAction SilentlyContinue }
}
foreach ($file in @('platforms\android-35\android.jar','build-tools\34.0.0\aapt2.exe','build-tools\35.0.0\aapt2.exe','platform-tools\adb.exe','licenses\android-sdk-license')) {
    if (-not (Test-Path (Join-Path $sdk $file))) { throw "Android SDK incomplete: $file" }
}
"ANDROID_HOME=$sdk" | Out-File -Encoding utf8 -Append -FilePath $env:GITHUB_ENV
"ANDROID_SDK_ROOT=$sdk" | Out-File -Encoding utf8 -Append -FilePath $env:GITHUB_ENV
Write-Host "Android SDK ready: $sdk"
exit 0
