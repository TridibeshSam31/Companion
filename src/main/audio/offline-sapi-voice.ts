import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import type { CatSpeechLifecycleEvent } from '@shared/types';

interface PendingSpeechRequest {
  speechId: string;
  resolve: (ok: boolean) => void;
  onEvent?: (event: CatSpeechLifecycleEvent) => void;
  timer: NodeJS.Timeout;
}

const RESIDENT_SAPI_SCRIPT = `
$csharpSource = @"
using System;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Speech.Synthesis;
using System.Text;
using System.Windows.Forms;

public class CompanionSapiHost : IDisposable {
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

  private readonly SpeechSynthesizer _synth = new SpeechSynthesizer();
  private readonly object _lock = new object();
  private volatile string _currentSpeechId = null;

  public CompanionSapiHost() {
    SelectFriendlyVoice();
    _synth.Rate = 1;
    _synth.SpeakStarted += (s, e) => {
      string sid = _currentSpeechId;
      if (!string.IsNullOrEmpty(sid)) {
        EmitJson("{\\"event\\":\\"start\\",\\"speechId\\":\\"" + Escape(sid) + "\\"}");
      }
    };
    _synth.SpeakProgress += (s, e) => {
      string sid = _currentSpeechId;
      if (!string.IsNullOrEmpty(sid)) {
        EmitJson("{\\"event\\":\\"boundary\\",\\"speechId\\":\\"" + Escape(sid) + "\\",\\"charIndex\\":" + e.CharacterPosition + ",\\"charLength\\":" + e.CharacterCount + "}");
      }
    };
    _synth.SpeakCompleted += (s, e) => {
      string sid = _currentSpeechId;
      if (!string.IsNullOrEmpty(sid)) {
        if (!e.Cancelled) {
          string ev = e.Error != null ? "error" : "end";
          EmitJson("{\\"event\\":\\"" + ev + "\\",\\"speechId\\":\\"" + Escape(sid) + "\\"}");
        }
        _currentSpeechId = null;
      }
    };
  }

  private void SelectFriendlyVoice() {
    string[] preferred = new[] { "Jenny", "Aria", "Zira", "Hazel", "Libby", "Natural" };
    var voices = _synth.GetInstalledVoices();
    foreach (string name in preferred) {
      foreach (var v in voices) {
        if (v.Enabled && v.VoiceInfo.Culture.Name.StartsWith("en", StringComparison.OrdinalIgnoreCase) &&
            v.VoiceInfo.Name.IndexOf(name, StringComparison.OrdinalIgnoreCase) >= 0) {
          _synth.SelectVoice(v.VoiceInfo.Name);
          return;
        }
      }
    }
    foreach (var v in voices) {
      if (v.Enabled && v.VoiceInfo.Culture.Name.StartsWith("en", StringComparison.OrdinalIgnoreCase) &&
          v.VoiceInfo.Gender == VoiceGender.Female) {
        _synth.SelectVoice(v.VoiceInfo.Name);
        return;
      }
    }
    foreach (var v in voices) {
      if (v.Enabled && v.VoiceInfo.Culture.Name.StartsWith("en", StringComparison.OrdinalIgnoreCase)) {
        _synth.SelectVoice(v.VoiceInfo.Name);
        return;
      }
    }
  }

  private void EmitJson(string json) {
    lock (_lock) {
      Console.Out.WriteLine(json);
      Console.Out.Flush();
    }
  }

  private static string Escape(string s) {
    var sb = new StringBuilder(s.Length + 8);
    foreach (char ch in s) {
      if (ch == '\\\\') sb.Append("\\\\\\\\");
      else if (ch == '"') sb.Append("\\\\\\"");
      else if (ch == '\\n') sb.Append("\\\\n");
      else if (ch == '\\r') sb.Append("\\\\r");
      else sb.Append(ch);
    }
    return sb.ToString();
  }

  public string CurrentVoiceName {
    get { return _synth.Voice != null ? _synth.Voice.Name : "default"; }
  }

  public void Speak(string speechId, string text, int volume) {
    Stop();
    _currentSpeechId = speechId;
    _synth.Volume = Math.Max(0, Math.Min(100, volume));
    _synth.SpeakAsync(text);
  }

  public void Stop() {
    _currentSpeechId = null;
    _synth.SpeakAsyncCancelAll();
  }

  public bool IsOtherAppFullscreen(int selfPid) {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return false;
    uint pid = 0;
    GetWindowThreadProcessId(h, out pid);
    if (pid == (uint)selfPid) return false;
    RECT r;
    if (!GetWindowRect(h, out r)) return false;
    var bounds = Screen.FromHandle(h).Bounds;
    return r.Left <= bounds.Left && r.Top <= bounds.Top && r.Right >= bounds.Right && r.Bottom >= bounds.Bottom;
  }

  public void EmitReady() {
    EmitJson("{\\"event\\":\\"ready\\",\\"voice\\":\\"" + Escape(CurrentVoiceName) + "\\"}");
  }

  public void EmitFullscreen(string reqId, int selfPid) {
    bool isFs = IsOtherAppFullscreen(selfPid);
    EmitJson("{\\"event\\":\\"fullscreen\\",\\"reqId\\":\\"" + Escape(reqId) + "\\",\\"fullscreen\\":" + (isFs ? "true" : "false") + "}");
  }

  public void EmitError(string speechId) {
    if (!string.IsNullOrEmpty(speechId)) {
      EmitJson("{\\"event\\":\\"error\\",\\"speechId\\":\\"" + Escape(speechId) + "\\"}");
    }
  }

  public void Dispose() {
    Stop();
    _synth.Dispose();
  }
}
"@

Add-Type -TypeDefinition $csharpSource -ReferencedAssemblies @("System.Speech", "System.Windows.Forms", "System.Drawing")
$hostObj = New-Object CompanionSapiHost
$hostObj.EmitReady()

try {
  while ($null -ne ($line = [Console]::In.ReadLine())) {
    if (-not $line.Trim()) { continue }
    $sid = $null
    try {
      $cmdObj = $line | ConvertFrom-Json
      switch ($cmdObj.cmd) {
        'speak' {
          $sid = [string]$cmdObj.speechId
          $hostObj.Speak($sid, [string]$cmdObj.text, [int]$cmdObj.volume)
        }
        'stop' {
          $hostObj.Stop()
        }
        'check_fullscreen' {
          $hostObj.EmitFullscreen([string]$cmdObj.reqId, [int]$cmdObj.selfPid)
        }
        'quit' {
          $hostObj.Stop()
          break
        }
      }
    } catch {
      $hostObj.EmitError($sid)
    }
  }
} finally {
  $hostObj.Dispose()
}
`;

/**
 * Persistent pre-warmed Windows SAPI5 speech engine (`System.Speech.Synthesis.SpeechSynthesizer`).
 * Emits authentic SpeakStarted, SpeakProgress (word boundary), and SpeakCompleted events so
 * Cat mouth animations stay tightly synced with real Windows speaker output.
 */
export class OfflineWindowsSapiVoice {
  private worker: ChildProcessWithoutNullStreams | null = null;
  private isReady = false;
  private warmupPromise: Promise<boolean> | null = null;
  private stdoutBuffer = '';
  private speechSeq = 0;
  private fullscreenSeq = 0;
  private activeSpeech: PendingSpeechRequest | null = null;
  private readonly fullscreenResolvers = new Map<
    string,
    { resolve: (fs: boolean) => void; timer: NodeJS.Timeout }
  >();
  private externalListener: ((event: CatSpeechLifecycleEvent) => void) | null = null;
  private lastKnownExternalFullscreen = false;
  private disposed = false;
  private readonly silent: boolean;

  constructor(options: { silent?: boolean } = {}) {
    this.silent = Boolean(options.silent);
  }

  public setEventListener(
    listener: ((event: CatSpeechLifecycleEvent) => void) | null
  ): void {
    this.externalListener = listener;
  }

  public getLastKnownFullscreen(): boolean {
    return this.lastKnownExternalFullscreen;
  }

  public warmUp(): Promise<boolean> {
    if (this.disposed || process.platform !== 'win32') {
      return Promise.resolve(false);
    }
    if (this.isReady && this.worker && !this.worker.killed) {
      return Promise.resolve(true);
    }
    if (this.warmupPromise) {
      return this.warmupPromise;
    }

    this.warmupPromise = new Promise<boolean>((resolve) => {
      let settled = false;
      const finishWarmup = (ok: boolean) => {
        if (settled) return;
        settled = true;
        this.warmupPromise = null;
        resolve(ok);
      };

      // The first System.Speech JIT/Add-Type invocation can be slow while Windows
      // is under load (for example alongside Kokoro warmup); do not misclassify it
      // as an unavailable voice engine after only twelve seconds.
      const guard = setTimeout(() => finishWarmup(false), 20_000);
      guard.unref?.();

      try {
        const encoded = Buffer.from(RESIDENT_SAPI_SCRIPT, 'utf16le').toString('base64');
        const child = spawn(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-WindowStyle',
            'Hidden',
            '-EncodedCommand',
            encoded,
          ],
          {
            stdio: ['pipe', 'pipe', 'pipe'],
            windowsHide: true,
          }
        );

        this.worker = child;
        this.isReady = false;
        this.stdoutBuffer = '';

        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (chunk: string) => {
          this.stdoutBuffer += chunk;
          let newlineIdx = this.stdoutBuffer.indexOf('\n');
          while (newlineIdx !== -1) {
            const line = this.stdoutBuffer.slice(0, newlineIdx).trim();
            this.stdoutBuffer = this.stdoutBuffer.slice(newlineIdx + 1);
            if (line) {
              this.handleWorkerLine(line, () => {
                clearTimeout(guard);
                finishWarmup(true);
              });
            }
            newlineIdx = this.stdoutBuffer.indexOf('\n');
          }
        });

        // Surface worker startup failures in development diagnostics instead of
        // turning a missing SAPI capability into a silent fallback loop.
        child.stderr.setEncoding('utf8');
        child.stderr.on('data', (chunk: string) => {
          const detail = chunk.trim();
          if (detail) {
            console.warn(`[OfflineWindowsSapiVoice] ${detail}`);
          }
        });

        child.once('error', () => {
          clearTimeout(guard);
          this.cleanupWorker();
          finishWarmup(false);
        });

        child.once('close', () => {
          clearTimeout(guard);
          this.cleanupWorker();
          finishWarmup(false);
        });
      } catch {
        clearTimeout(guard);
        finishWarmup(false);
      }
    });

    return this.warmupPromise;
  }

  private handleWorkerLine(line: string, onReady: () => void): void {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return;
    }

    const evt = parsed.event;
    if (evt === 'ready') {
      this.isReady = true;
      onReady();
      return;
    }

    if (evt === 'fullscreen' && typeof parsed.reqId === 'string') {
      const pending = this.fullscreenResolvers.get(parsed.reqId);
      if (pending) {
        clearTimeout(pending.timer);
        this.fullscreenResolvers.delete(parsed.reqId);
        const fs = Boolean(parsed.fullscreen);
        this.lastKnownExternalFullscreen = fs;
        pending.resolve(fs);
      }
      return;
    }

    const speechId =
      typeof parsed.speechId === 'string' ? parsed.speechId : undefined;
    if (!speechId || !this.activeSpeech || this.activeSpeech.speechId !== speechId) {
      return;
    }

    if (evt === 'start' || evt === 'boundary' || evt === 'end' || evt === 'error') {
      const lifecycleEvent: CatSpeechLifecycleEvent = {
        phase: evt,
        speechId,
        charIndex:
          typeof parsed.charIndex === 'number' ? parsed.charIndex : undefined,
        charLength:
          typeof parsed.charLength === 'number' ? parsed.charLength : undefined,
      };
      this.activeSpeech.onEvent?.(lifecycleEvent);
      this.externalListener?.(lifecycleEvent);

      if (evt === 'end' || evt === 'error') {
        const req = this.activeSpeech;
        this.activeSpeech = null;
        clearTimeout(req.timer);
        req.resolve(evt === 'end');
      }
    }
  }

  private cleanupWorker(): void {
    this.isReady = false;
    this.worker = null;
    if (this.activeSpeech) {
      const req = this.activeSpeech;
      this.activeSpeech = null;
      clearTimeout(req.timer);
      const errEvent: CatSpeechLifecycleEvent = {
        phase: 'error',
        speechId: req.speechId,
      };
      req.onEvent?.(errEvent);
      this.externalListener?.(errEvent);
      req.resolve(false);
    }
    for (const [id, entry] of this.fullscreenResolvers.entries()) {
      clearTimeout(entry.timer);
      entry.resolve(false);
      this.fullscreenResolvers.delete(id);
    }
  }

  public async isExternalForegroundFullscreen(selfPid = process.pid): Promise<boolean> {
    if (this.disposed || process.platform !== 'win32') {
      return false;
    }
    if (!this.isReady || !this.worker || this.worker.killed) {
      const ready = await this.warmUp();
      if (!ready || !this.worker || this.worker.killed) {
        return false;
      }
    }

    this.fullscreenSeq += 1;
    const reqId = `fs-${this.fullscreenSeq}`;
    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        this.fullscreenResolvers.delete(reqId);
        resolve(false);
      }, 250);
      timer.unref?.();

      this.fullscreenResolvers.set(reqId, { resolve, timer });
      try {
        this.worker?.stdin.write(
          `${JSON.stringify({ cmd: 'check_fullscreen', reqId, selfPid })}\n`
        );
      } catch {
        clearTimeout(timer);
        this.fullscreenResolvers.delete(reqId);
        resolve(false);
      }
    });
  }

  public stop(): void {
    if (this.activeSpeech) {
      const prev = this.activeSpeech;
      this.activeSpeech = null;
      clearTimeout(prev.timer);
      const endEvent: CatSpeechLifecycleEvent = {
        phase: 'end',
        speechId: prev.speechId,
      };
      prev.onEvent?.(endEvent);
      this.externalListener?.(endEvent);
      prev.resolve(false);
    }

    if (this.worker && !this.worker.killed && this.isReady) {
      try {
        this.worker.stdin.write(`${JSON.stringify({ cmd: 'stop' })}\n`);
      } catch {
        // Ignore write failure on closing pipe
      }
    }
  }

  public async speak(
    text: string,
    volumeZeroToOne: number,
    callbacks?: {
      onEvent?: (event: CatSpeechLifecycleEvent) => void;
    }
  ): Promise<boolean> {
    if (this.disposed || process.platform !== 'win32') {
      return false;
    }

    const cleanText = text.trim().slice(0, 400);
    if (!cleanText) {
      return false;
    }

    const clampedVol = this.silent
      ? 0
      : Math.max(0, Math.min(100, Math.round(volumeZeroToOne * 100)));
    if (clampedVol === 0 && !this.silent) {
      return false;
    }

    this.stop();

    const ready = await this.warmUp();
    if (!ready || !this.worker || this.worker.killed) {
      return false;
    }

    this.speechSeq += 1;
    const speechId = `sapi-${Date.now()}-${this.speechSeq}`;

    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        if (this.activeSpeech?.speechId === speechId) {
          const timeoutEvent: CatSpeechLifecycleEvent = { phase: 'error', speechId };
          this.activeSpeech.onEvent?.(timeoutEvent);
          this.externalListener?.(timeoutEvent);
          this.activeSpeech = null;
        }
        resolve(false);
      }, 20_000);
      timer.unref?.();

      this.activeSpeech = {
        speechId,
        resolve,
        onEvent: callbacks?.onEvent,
        timer,
      };

      try {
        this.worker?.stdin.write(
          `${JSON.stringify({
            cmd: 'speak',
            speechId,
            text: cleanText,
            volume: clampedVol,
          })}\n`
        );
      } catch {
        clearTimeout(timer);
        if (this.activeSpeech?.speechId === speechId) {
          this.activeSpeech = null;
        }
        resolve(false);
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.stop();
    if (this.worker && !this.worker.killed) {
      try {
        this.worker.stdin.write(`${JSON.stringify({ cmd: 'quit' })}\n`);
      } catch {
        // Ignore
      }
      setTimeout(() => {
        if (this.worker && !this.worker.killed) {
          try {
            this.worker.kill();
          } catch {
            // Ignore
          }
        }
      }, 150).unref?.();
    }
    this.cleanupWorker();
  }
}
