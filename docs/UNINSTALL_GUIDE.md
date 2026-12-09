# COMPANION — Uninstallation & Data Removal Guide

---

## 1. Standard Uninstallation

1. Right-click the **COMPANION** tray icon and click **Quit** so monitoring stops cleanly.
2. Open **Windows Settings → Apps → Installed apps** (or run `Uninstall COMPANION.exe` inside your installation folder).
3. Select **COMPANION** and click **Uninstall**.

### What the Uninstaller Removes Automatically
- `COMPANION.exe`, Electron resources (`resources/bin/`, `resources/extension/`), and bundled sidecar executables.
- Start Menu and Desktop shortcuts.
- The Windows user-level Chrome Native Messaging registry entry:
  `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.companion.native_host`

---

## 2. Preserving vs Deleting Your Activity History

By default (`deleteAppDataOnUninstall: false`), uninstalling COMPANION **preserves** your local data so upgrading or reinstalling never wipes your history:

- **Database & Settings:** `%APPDATA%\companion\companion.db`
- **Diagnostics Logs:** `%APPDATA%\companion\logs\`
- **Pre-Update Backups:** `%APPDATA%\companion\backups\`
- **Local Voice Model Cache:** `%APPDATA%\companion\models\`

If you want to completely erase all local data after uninstalling, manually delete the `%APPDATA%\companion` folder (and `%APPDATA%\COMPANION` if present from earlier dev builds), plus remove the extension from `chrome://extensions`.
