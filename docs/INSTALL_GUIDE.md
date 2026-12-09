# COMPANION — Beta Installation Guide (Windows 10 / 11)

---

## 1. Installing COMPANION (`0.4.0` Beta)

1. Download **`COMPANION-Setup-0.4.0-win-x64.exe`**.
2. Double-click the installer to launch setup.
   - *Unsigned Beta Notice:* If Windows Defender SmartScreen displays **"Windows protected your PC"**, click **More info** → **Run anyway**. This notice is expected during private beta prior to commercial Authenticode signing.
3. Choose an installation folder (defaults to per-user `%LOCALAPPDATA%\Programs\COMPANION`; **no administrator privileges required**).
4. Launch **COMPANION** from the Start Menu or Desktop shortcut.

---

## 2. Completing First-Run Onboarding

On your very first launch, COMPANION opens a guided onboarding modal covering:
1. How local Windows foreground & idle monitoring works (and how to pause it anytime).
2. Where data is stored locally (`%APPDATA%\companion\companion.db`).
3. Optional Chrome extension tracking (explicitly separate from desktop tracking).
4. Optional opt-in diagnostics (`crashReportingOptIn`) and AI settings.

Basic desktop tracking starts cleanly whether or not you install the Chrome extension.

---

## 3. Installing the Chrome Extension (Beta Unpacked Load)

Until COMPANION is published on the Chrome Web Store, load the bundled Manifest V3 extension manually:

1. In COMPANION, go to **Settings → Browser Extension** and click **Open Extension Folder** (or browse to `<InstallDir>\resources\extension`).
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `extension` folder.
5. Note the generated Chrome Extension ID (e.g., `abcdefghijklmnop...`) and confirm COMPANION shows **Connected** in **Settings → Browser Extension** once an active tab is focused.
   - *Note:* The beta zip archive for Chrome Web Store submission is also included under `<InstallDir>\resources\extension-package\companion-chrome-extension-0.4.0-beta.zip`.
