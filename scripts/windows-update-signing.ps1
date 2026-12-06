param([Parameter(Mandatory=$true)][ValidateSet('Prepare','Sign')][string]$Mode)
$ErrorActionPreference='Stop'
if($Mode -eq 'Prepare'){
 if(-not $env:MONEYBOX_WINDOWS_PUBLIC_KEY){throw 'Original Windows update public key required'}
 $public=$env:MONEYBOX_WINDOWS_PUBLIC_KEY.Trim()
 if($public -notmatch '^[A-Za-z0-9+/]+={0,2}$'){throw 'Invalid Windows update public key'}
 $pin=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::ASCII.GetBytes($public))).ToLowerInvariant()
 $headers=@{Authorization="Bearer $env:GH_TOKEN";Accept='application/vnd.github+json';'X-GitHub-Api-Version'='2022-11-28'}
 $releases=@(Invoke-RestMethod -Uri "$env:GITHUB_API_URL/repos/$env:GITHUB_REPOSITORY/releases?per_page=100" -Headers $headers)
 foreach($release in $releases|Where-Object{-not $_.draft -and -not $_.prerelease}){
  if($release.body -match 'Native updater key SHA256: ([a-f0-9]{64})' -and $Matches[1] -ne $pin){throw 'Windows signing key continuity failure'}
 }
 "MONEYBOX_UPDATER_PUBLIC_KEY=$public" >> $env:GITHUB_ENV
 "MONEYBOX_NATIVE_KEY_PIN=$pin" >> $env:GITHUB_ENV
 "MONEYBOX_NATIVE_BUILD=$env:GITHUB_RUN_NUMBER.$env:GITHUB_RUN_ATTEMPT" >> $env:GITHUB_ENV
}else{
 if(-not $env:MONEYBOX_WINDOWS_PRIVATE_KEY -or -not $env:MONEYBOX_WINDOWS_KEY_PASSWORD -or -not $env:MONEYBOX_NATIVE_BUILD){throw 'Original Windows updater signing secrets missing'}
 $version=(Get-Content -Raw 'src-tauri/tauri.conf.json'|ConvertFrom-Json).version
 $files=@(Get-ChildItem 'src-tauri/target/release/bundle/nsis/*.exe' -File)
 if($files.Count -ne 1){throw 'Expected one Windows installer'}
 $exe=(Resolve-Path 'src-tauri/target/release/speedbox-accounting.exe').Path
 $env:TAURI_SIGNING_PRIVATE_KEY=$env:MONEYBOX_WINDOWS_PRIVATE_KEY.Trim()
 $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD=$env:MONEYBOX_WINDOWS_KEY_PASSWORD.Trim()
 Remove-Item Env:MONEYBOX_WINDOWS_PRIVATE_KEY,Env:MONEYBOX_WINDOWS_KEY_PASSWORD
 try{
  & npx.cmd tauri signer sign --app-version "$version+build.$env:MONEYBOX_NATIVE_BUILD" $files[0].FullName
  if($LASTEXITCODE -ne 0){throw 'Windows installer signing failed'}
  & npx.cmd tauri signer sign --app-version "$version+build.$env:MONEYBOX_NATIVE_BUILD" $exe
  if($LASTEXITCODE -ne 0){throw 'Windows launcher application signing failed'}
 }finally{
  Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY,Env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD -ErrorAction SilentlyContinue
 }
 foreach($artifact in @($files[0].FullName,$exe)){
  $arguments='--moneybox-update-verify "{0}" "{1}"' -f $artifact,($artifact+'.sig')
  $p=Start-Process -FilePath $exe -ArgumentList $arguments -PassThru
  if(-not $p.WaitForExit(30000)){Stop-Process -Id $p.Id -Force;throw 'Signature verification timed out'}
  if($p.ExitCode -ne 0){throw "Embedded public key or version mismatch: $($p.ExitCode)"}
 }
 Write-Host 'Native installer and launcher application signatures and embedded versions verified.'
}
exit 0
