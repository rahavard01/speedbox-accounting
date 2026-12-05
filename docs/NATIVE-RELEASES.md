# Native releases
Native version comes from src-tauri/tauri.conf.json. UI/OTA version is separate. Bump the native version for native updates. Builds use a unique version/build tag and publish as Latest after build and tests. Windows is not Authenticode-signed.

The first release creates a permanent Android release key at H:\actions-runner\_moneybox-signing on MONEYBOX-PC. Back up the entire directory securely, encrypted and separately from the PC. The PKCS12 key and password must never be uploaded or logged. Restore original files if lost, never generate a replacement. The certificate SHA256 is checked against previous official releases.

Debug APKs may have a different signing certificate. Export an encrypted backup and verify recovery before migration. Never uninstall an app with real data before confirming recovery. Future APKs use the same key. Existing debug releases are preserved.
