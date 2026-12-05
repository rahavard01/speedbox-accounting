$ErrorActionPreference = 'Stop'
function Check-Native($label) { if ($LASTEXITCODE -ne 0) { throw "$label failed: $LASTEXITCODE" } }
$version = (Get-Content -Raw 'src-tauri/tauri.conf.json' | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid native version' }
$root = 'H:\actions-runner\_moneybox-signing'
$key = Join-Path $root 'moneybox-release.p12'
$passwordFile = Join-Path $root 'password.txt'
$pinFile = Join-Path $root 'certificate-sha256.txt'
$keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe'
$tools = Join-Path $env:ANDROID_HOME 'build-tools\35.0.0'
$zipalign = Join-Path $tools 'zipalign.exe'
$apksigner = Join-Path $tools 'apksigner.bat'
$aapt = Join-Path $tools 'aapt.exe'
$out = (Resolve-Path 'android/app/build/outputs/apk/release').Path
$unsigned = Join-Path $out 'app-release-unsigned.apk'
$aligned = Join-Path $out 'app-release-aligned.apk'
$signed = Join-Path $out "MONEYBOX-Android-$version.apk"
if (-not (Test-Path -LiteralPath $unsigned)) { throw 'Unsigned release APK not found' }
if (-not $env:GH_TOKEN) { throw 'Missing read-only GitHub token' }
$headers = @{ Authorization="Bearer $env:GH_TOKEN"; Accept='application/vnd.github+json'; 'X-GitHub-Api-Version'='2022-11-28' }
$releases = @(Invoke-RestMethod -Uri "$env:GITHUB_API_URL/repos/$env:GITHUB_REPOSITORY/releases?per_page=100" -Headers $headers)
$official = @($releases | Where-Object { -not $_.draft -and -not $_.prerelease -and $_.name -like 'MONEYBOX v*' })
$knownPins = @()
foreach ($release in $official) {
    if ($release.body -notmatch 'Android certificate SHA256: ([a-fA-F0-9]{64})') { throw 'Official release has no recorded signing certificate; review manually' }
    $knownPins += $Matches[1].ToLowerInvariant()
}
$knownPins = @($knownPins | Select-Object -Unique)
if ($knownPins.Count -gt 1) { throw 'Existing releases have inconsistent signing certificates' }
# Existing protected directory: validate rather than rewriting its security descriptor.
# Set-Acl can require SeSecurityPrivilege when the runner reapplies an ACL.
$identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
$allowed = @($identity.Value,'S-1-5-18','S-1-5-32-544') | Select-Object -Unique
function Assert-SigningAcl([string]$path,[bool]$directory) {
    $acl = Get-Acl -LiteralPath $path
    if ($directory -and -not $acl.AreAccessRulesProtected) { throw 'Signing directory must have inheritance disabled' }
    $rules = @($acl.GetAccessRules($true,$true,[System.Security.Principal.SecurityIdentifier]))
    foreach ($rule in $rules) {
        if ($rule.AccessControlType -eq [System.Security.AccessControl.AccessControlType]::Allow -and $rule.IdentityReference.Value -notin $allowed) {
            throw 'Unexpected account has access to signing material; review permissions manually'
        }
    }
    $owner = $acl.GetOwner([System.Security.Principal.SecurityIdentifier]).Value
    if ($owner -notin $allowed) { throw 'Unexpected owner of signing material' }
}
if (-not (Test-Path -LiteralPath $root)) {
    if ($knownPins.Count) { throw 'Signing directory missing; restore original key from backup' }
    New-Item -ItemType Directory -Path $root -Force | Out-Null
    # Modify only the DACL using icacls; never request audit/security privilege.
    $grants = @($allowed | ForEach-Object { '*'+$_+':(OI)(CI)F' })
    & icacls.exe $root /grant:r @grants
    Check-Native 'Grant signing directory access'
    & icacls.exe $root /inheritance:r
    Check-Native 'Protect signing directory'
}
Assert-SigningAcl $root $true
foreach ($file in @($key,$passwordFile,$pinFile)) {
    if (Test-Path -LiteralPath $file) { Assert-SigningAcl $file $false }
}
try {
    $keyExists = Test-Path -LiteralPath $key
    $passExists = Test-Path -LiteralPath $passwordFile
    if (-not $keyExists -and -not $passExists) {
        if ($knownPins.Count -or (Test-Path -LiteralPath $pinFile)) { throw 'Release signing key missing; restore original key and password from backup' }
        $bytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
        $env:MONEYBOX_SIGNING_PASSWORD = [Convert]::ToBase64String($bytes)
        [IO.File]::WriteAllText($passwordFile,$env:MONEYBOX_SIGNING_PASSWORD,[Text.Encoding]::ASCII)
        & $keytool -genkeypair -keystore $key -storetype PKCS12 -storepass:env MONEYBOX_SIGNING_PASSWORD -keypass:env MONEYBOX_SIGNING_PASSWORD -alias moneybox -keyalg RSA -keysize 3072 -validity 12000 -dname 'CN=MONEYBOX Release,O=MONEYBOX' -noprompt
        Check-Native 'Create permanent signing key'
    } elseif ($keyExists -and $passExists) {
        $env:MONEYBOX_SIGNING_PASSWORD = [IO.File]::ReadAllText($passwordFile).Trim()
        if (-not $env:MONEYBOX_SIGNING_PASSWORD) { throw 'Signing password missing' }
    } else { throw 'Incomplete signing material; restore original files, do not generate a replacement' }
    $certFile = Join-Path $out 'release-cert.der'
    & $keytool -exportcert -keystore $key -storetype PKCS12 -storepass:env MONEYBOX_SIGNING_PASSWORD -alias moneybox -file $certFile
    Check-Native 'Read signing certificate'
    $pin = (Get-FileHash -LiteralPath $certFile -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($knownPins.Count -and $knownPins[0] -ne $pin) { throw 'Signing key differs from previous official release' }
    if (Test-Path -LiteralPath $pinFile) {
        if ((Get-Content -Raw -LiteralPath $pinFile).Trim() -ne $pin) { throw 'Signing key differs from local certificate pin' }
    } else { Set-Content -LiteralPath $pinFile -Value $pin -Encoding Ascii }
    & $zipalign -P 16 -f 4 $unsigned $aligned
    Check-Native 'APK alignment'
    & $apksigner sign --ks $key --ks-type PKCS12 --ks-key-alias moneybox --ks-pass env:MONEYBOX_SIGNING_PASSWORD --key-pass env:MONEYBOX_SIGNING_PASSWORD --out $signed $aligned
    Check-Native 'APK signing'
    $verification = (& $apksigner verify --verbose --print-certs $signed | Out-String)
    Check-Native 'APK signature verification'
    if ($verification -notmatch "Signer #1 certificate SHA-256 digest:\s*$pin") { throw 'Unexpected APK signing certificate' }
    $badging = (& $aapt dump badging $signed | Out-String)
    Check-Native 'APK manifest inspection'
    if ($badging -match 'application-debuggable' -or $badging -notmatch "package: name='ir\.speedbox\.accounting'" -or $badging -notmatch "versionName='$([regex]::Escape($version))'") { throw 'Unexpected release APK manifest' }
    Set-Content -LiteralPath (Join-Path $out 'ANDROID-CERT-SHA256.txt') -Value $pin -Encoding Ascii
    Write-Host "Release APK verified: $version; certificate SHA256: $pin"
} finally {
    Remove-Item Env:\MONEYBOX_SIGNING_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $aligned,(Join-Path $out 'release-cert.der') -Force -ErrorAction SilentlyContinue
}
exit 0
