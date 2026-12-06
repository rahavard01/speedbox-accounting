$ErrorActionPreference='Stop'
function Check-Native($label){if($LASTEXITCODE -ne 0){throw "$label failed: $LASTEXITCODE"}}
$version=(Get-Content -Raw 'src-tauri/tauri.conf.json'|ConvertFrom-Json).version
if($version -notmatch '^\d+\.\d+\.\d+$'){throw 'Invalid native version'}
$pin='9413c778f916b0145380798521be6e02f26a1a549087754e18fb6e60904317de'
if(-not $env:MONEYBOX_ANDROID_KEYSTORE_B64 -or -not $env:MONEYBOX_ANDROID_KEYSTORE_PASSWORD){throw 'Migrate original Android signing secrets; never generate a replacement'}
$headers=@{Authorization="Bearer $env:GH_TOKEN";Accept='application/vnd.github+json';'X-GitHub-Api-Version'='2022-11-28'}
$releases=@(Invoke-RestMethod -Uri "$env:GITHUB_API_URL/repos/$env:GITHUB_REPOSITORY/releases?per_page=100" -Headers $headers)
foreach($r in $releases|Where-Object{-not $_.draft -and -not $_.prerelease -and $_.name -like 'MONEYBOX v*'}){
 if($r.body -notmatch 'Android certificate SHA256: ([a-fA-F0-9]{64})' -or $Matches[1].ToLowerInvariant() -ne $pin){throw 'Official Android certificate history mismatch'}
}
$root=Join-Path $env:RUNNER_TEMP ('moneybox-android-sign-'+[guid]::NewGuid())
$key=Join-Path $root 'release.p12'
$cert=Join-Path $root 'cert.der'
$keytool=Join-Path $env:JAVA_HOME 'bin/keytool.exe'
$tools=Join-Path $env:ANDROID_HOME 'build-tools/35.0.0'
$zipalign=Join-Path $tools 'zipalign.exe'
$apksigner=Join-Path $tools 'apksigner.bat'
$aapt=Join-Path $tools 'aapt.exe'
$out=(Resolve-Path 'android/app/build/outputs/apk/release').Path
$unsigned=Join-Path $out 'app-release-unsigned.apk'
$aligned=Join-Path $root 'aligned.apk'
$signed=Join-Path $out "MONEYBOX-Android-$version.apk"
try{
 New-Item -ItemType Directory -Path $root|Out-Null
 [IO.File]::WriteAllBytes($key,[Convert]::FromBase64String($env:MONEYBOX_ANDROID_KEYSTORE_B64.Trim()))
 $env:MONEYBOX_SIGNING_PASSWORD=$env:MONEYBOX_ANDROID_KEYSTORE_PASSWORD.Trim()
 Remove-Item Env:MONEYBOX_ANDROID_KEYSTORE_B64,Env:MONEYBOX_ANDROID_KEYSTORE_PASSWORD -ErrorAction SilentlyContinue
 & $keytool -exportcert -keystore $key -storetype PKCS12 -storepass:env MONEYBOX_SIGNING_PASSWORD -alias moneybox -file $cert
 Check-Native 'Read certificate'
 if((Get-FileHash $cert -Algorithm SHA256).Hash.ToLowerInvariant() -ne $pin){throw 'Original Android signing certificate required'}
 & $zipalign -P 16 -f 4 $unsigned $aligned
 Check-Native 'APK alignment'
 & $apksigner sign --ks $key --ks-type PKCS12 --ks-key-alias moneybox --ks-pass env:MONEYBOX_SIGNING_PASSWORD --key-pass env:MONEYBOX_SIGNING_PASSWORD --out $signed $aligned
 Check-Native 'APK signing'
 $verification=(& $apksigner verify --verbose --print-certs $signed|Out-String)
 Check-Native 'APK signature verification'
 if($verification -notmatch "Signer #1 certificate SHA-256 digest:\s*$pin"){throw 'Unexpected APK certificate'}
 $badging=(& $aapt dump badging $signed|Out-String)
 Check-Native 'APK manifest'
 if($badging -match 'application-debuggable' -or $badging -notmatch "package: name='ir\.speedbox\.accounting'" -or $badging -notmatch "versionName='$([regex]::Escape($version))'"){throw 'Unexpected APK manifest'}
 Set-Content -LiteralPath (Join-Path $out 'ANDROID-CERT-SHA256.txt') -Value $pin -Encoding ascii
 Write-Host "Release APK verified: $version"
}finally{
 Remove-Item Env:MONEYBOX_SIGNING_PASSWORD -ErrorAction SilentlyContinue
 Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}
exit 0
