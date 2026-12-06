param([Parameter(Mandatory=$true)][ValidateSet('Prepare','Sign')][string]$Mode)
$ErrorActionPreference = 'Stop'
$root = 'H:\actions-runner\_moneybox-native-signing'
$key = Join-Path $root 'updater.key'
$pub = "$key.pub"
$pass = Join-Path $root 'password.txt'
$pinFile = Join-Path $root 'public-key-sha256.txt'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent().User
$allowed = @($identity.Value,'S-1-5-18','S-1-5-32-544') | Select-Object -Unique
function Check-Acl($p,$directory) {
    $acl=Get-Acl -LiteralPath $p
    if ($directory -and -not $acl.AreAccessRulesProtected) { throw 'Native key directory inherits permissions' }
    if ($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -notin $allowed) { throw 'Unexpected native signing key owner' }
    foreach($rule in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])) {
        if ($rule.AccessControlType -eq [Security.AccessControl.AccessControlType]::Allow -and $rule.IdentityReference.Value -notin $allowed) { throw 'Unexpected native signing key access' }
    }
}
function Assert-Native { if ($LASTEXITCODE -ne 0) { throw 'Native signing command failed' } }
if ($Mode -eq 'Prepare') {
    if (-not $env:GH_TOKEN) { throw 'Missing release-read token' }
    $headers=@{Authorization="Bearer $env:GH_TOKEN";Accept='application/vnd.github+json';'X-GitHub-Api-Version'='2022-11-28'}
    $releases=@(Invoke-RestMethod -Uri "$env:GITHUB_API_URL/repos/$env:GITHUB_REPOSITORY/releases?per_page=100" -Headers $headers)
    $pins=@($releases | Where-Object {-not $_.draft -and -not $_.prerelease} | ForEach-Object {if($_.body -match 'Native updater key SHA256: ([a-f0-9]{64})'){$Matches[1]}} | Select-Object -Unique)
    if($pins.Count -gt 1){throw 'Conflicting native signing key fingerprints'}
    if(-not (Test-Path -LiteralPath $root)){
        if($pins.Count){throw 'Native signing key missing; restore original backup'}
        New-Item -ItemType Directory -Path $root -Force | Out-Null
        $grants=@($allowed | ForEach-Object {'*'+$_+':(OI)(CI)F'})
        & icacls.exe $root /grant:r @grants; Assert-Native
        & icacls.exe $root /inheritance:r; Assert-Native
    }
    Check-Acl $root $true
    foreach($p in @($key,$pub,$pass,$pinFile)){if(Test-Path -LiteralPath $p){Check-Acl $p $false}}
    if(-not (Test-Path -LiteralPath $key) -and -not (Test-Path -LiteralPath $pub) -and -not (Test-Path -LiteralPath $pass)){
        if($pins.Count -or (Test-Path -LiteralPath $pinFile)){throw 'Restore the original native signing key'}
        $random=New-Object byte[] 32
        $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
        try{$rng.GetBytes($random)}finally{$rng.Dispose()}
        $password=[Convert]::ToBase64String($random)
        Write-Host "::add-mask::$password"
        [IO.File]::WriteAllText($pass,$password,[Text.Encoding]::ASCII)
        & npx.cmd tauri signer generate --ci --write-keys $key --password $password
        Assert-Native
    }
    foreach($p in @($key,$pub,$pass)){if(-not(Test-Path -LiteralPath $p)){throw 'Incomplete native key; restore backup'};Check-Acl $p $false}
    $public=(Get-Content -Raw -LiteralPath $pub).Trim()
    if($public -notmatch '^[A-Za-z0-9+/]+={0,2}$'){throw 'Invalid public key'}
    $sha=[Security.Cryptography.SHA256]::Create()
    try{$pin=([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::ASCII.GetBytes($public)))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
    if($pins.Count -and $pins[0] -ne $pin){throw 'Native signing key differs from official releases'}
    if(Test-Path -LiteralPath $pinFile){if((Get-Content -Raw -LiteralPath $pinFile).Trim() -ne $pin){throw 'Native key pin mismatch'}}else{Set-Content -LiteralPath $pinFile -Value $pin -Encoding Ascii}
    "MONEYBOX_UPDATER_PUBLIC_KEY=$public" | Out-File -Append -Encoding utf8 -FilePath $env:GITHUB_ENV
    "MONEYBOX_NATIVE_KEY_PIN=$pin" | Out-File -Append -Encoding utf8 -FilePath $env:GITHUB_ENV
    "MONEYBOX_NATIVE_BUILD=$env:GITHUB_RUN_NUMBER.$env:GITHUB_RUN_ATTEMPT" | Out-File -Append -Encoding utf8 -FilePath $env:GITHUB_ENV
    Write-Host 'Native updater signing key ready.'
} else {
    Check-Acl $root $true
    foreach($p in @($key,$pub,$pass,$pinFile)){Check-Acl $p $false}
    if(-not $env:MONEYBOX_NATIVE_BUILD -or -not $env:MONEYBOX_NATIVE_KEY_PIN){throw 'Native signing was not prepared'}
    if((Get-Content -Raw -LiteralPath $pinFile).Trim() -ne $env:MONEYBOX_NATIVE_KEY_PIN){throw 'Key pin changed'}
    $version=(Get-Content -Raw 'src-tauri/tauri.conf.json' | ConvertFrom-Json).version
    $files=@(Get-ChildItem -Path 'src-tauri/target/release/bundle/nsis/*.exe' -File)
    if($files.Count -ne 1){throw 'Expected one Windows installer'}
    $env:TAURI_SIGNING_PRIVATE_KEY_PATH=$key
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD=(Get-Content -Raw -LiteralPath $pass).Trim()
    Write-Host "::add-mask::$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD"
    try{
        & npx.cmd tauri signer sign --app-version "$version+build.$env:MONEYBOX_NATIVE_BUILD" $files[0].FullName
        Assert-Native
        if(-not (Test-Path -LiteralPath ($files[0].FullName+'.sig'))){throw 'Missing installer signature'}
    } finally {
        Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY_PATH,Env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD -ErrorAction SilentlyContinue
    }
}
exit 0
