# Run on the original Windows PC, while the repository is PRIVATE.
# Existing signing files are read, never printed or changed.
$ErrorActionPreference='Stop'
$repo='rahavard01/speedbox-accounting'
& gh auth status
if($LASTEXITCODE -ne 0){throw 'Run gh auth login first'}
$visibility=(& gh repo view $repo --json visibility --jq .visibility)
if($LASTEXITCODE -ne 0 -or $visibility.Trim() -ne 'PRIVATE'){throw 'Keep the repository private during migration'}
$a='H:\actions-runner\_moneybox-signing'
$w='H:\actions-runner\_moneybox-native-signing'
$files=@((Join-Path $a 'moneybox-release.p12'),(Join-Path $a 'password.txt'),(Join-Path $w 'updater.key'),(Join-Path $w 'password.txt'),(Join-Path $w 'updater.key.pub'))
foreach($file in $files){if(-not(Test-Path -LiteralPath $file -PathType Leaf)){throw "Original signing file not found: $file"}}
$pin=(Get-Content -Raw -LiteralPath (Join-Path $a 'certificate-sha256.txt')).Trim()
if($pin -ne '9413c778f916b0145380798521be6e02f26a1a549087754e18fb6e60904317de'){throw 'Android certificate pin differs; restore original key'}
function Set-RepoSecret($name,$value){
 if(-not $value){throw "Empty signing secret: $name"}
 $value | & gh secret set $name --repo $repo
 if($LASTEXITCODE -ne 0){throw "Secret upload failed: $name"}
}
Set-RepoSecret 'MONEYBOX_ANDROID_KEYSTORE_B64' ([Convert]::ToBase64String([IO.File]::ReadAllBytes($files[0])))
Set-RepoSecret 'MONEYBOX_ANDROID_KEYSTORE_PASSWORD' ((Get-Content -Raw -LiteralPath $files[1]).Trim())
Set-RepoSecret 'MONEYBOX_WINDOWS_PRIVATE_KEY' ((Get-Content -Raw -LiteralPath $files[2]).Trim())
Set-RepoSecret 'MONEYBOX_WINDOWS_KEY_PASSWORD' ((Get-Content -Raw -LiteralPath $files[3]).Trim())
Set-RepoSecret 'MONEYBOX_WINDOWS_PUBLIC_KEY' ((Get-Content -Raw -LiteralPath $files[4]).Trim())
& gh secret list --repo $repo
if($LASTEXITCODE -ne 0){throw 'Unable to list migrated secret names'}
Write-Host 'Migration complete. Retain encrypted offline backups; do not delete the original signing directories.'
