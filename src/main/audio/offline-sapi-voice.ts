import { spawn, type ChildProcess } from 'node:child_process';

/**
 * Offline Windows SAPI5 speech synthesis fallback (`System.Speech.Synthesis.SpeechSynthesizer`).
 * Strictly local-only: never contacts any cloud service and cancels active playback before starting new speech.
 */
export class OfflineWindowsSapiVoice {
  private activeChild: ChildProcess | null = null;
  private activeToken = 0;

  public stop(): void {
    this.activeToken += 1;
    if (this.activeChild && !this.activeChild.killed) {
      try {
        this.activeChild.kill();
      } catch {
        // Ignore already-exited SAPI host process
      }
    }
    this.activeChild = null;
  }

  public speak(
    text: string,
    volumeZeroToOne: number,
    callbacks?: {
      onTalkingChange?: (talking: boolean) => void;
    }
  ): Promise<boolean> {
    if (process.platform !== 'win32') {
      return Promise.resolve(false);
    }

    const cleanText = text.trim().slice(0, 400);
    if (!cleanText) {
      return Promise.resolve(false);
    }

    this.stop();
    const myToken = this.activeToken;
    const clampedVol = Math.max(0, Math.min(100, Math.round(volumeZeroToOne * 100)));
    if (clampedVol === 0) {
      return Promise.resolve(false);
    }

    // Pass speech text safely via environment variable to avoid PowerShell command injection.
    const psScript = `
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $zira = $synth.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Gender -eq 'Female' } | Select-Object -First 1
  if ($zira) { $synth.SelectVoice($zira.VoiceInfo.Name) }
  $synth.Volume = ${clampedVol}
  $synth.Rate = 1
  $synth.Speak($env:COMPANION_TTS_TEXT)
} finally {
  $synth.Dispose()
}
`;

    return new Promise<boolean>((resolve) => {
      try {
        const child = spawn(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', psScript],
          {
            env: {
              ...process.env,
              COMPANION_TTS_TEXT: cleanText,
            },
            stdio: 'ignore',
            windowsHide: true,
          }
        );

        this.activeChild = child;
        callbacks?.onTalkingChange?.(true);

        child.once('error', () => {
          if (this.activeToken === myToken) {
            this.activeChild = null;
            callbacks?.onTalkingChange?.(false);
          }
          resolve(false);
        });

        child.once('close', (code) => {
          if (this.activeToken === myToken) {
            this.activeChild = null;
            callbacks?.onTalkingChange?.(false);
          }
          resolve(code === 0);
        });
      } catch {
        callbacks?.onTalkingChange?.(false);
        resolve(false);
      }
    });
  }
}
