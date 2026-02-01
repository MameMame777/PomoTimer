import { execFile } from "child_process";
import * as vscode from "vscode";

export class SoundPlayer {
  private readonly storageUri: vscode.Uri;

  constructor(storageUri: vscode.Uri) {
    this.storageUri = storageUri;
  }

  public async play(soundPath?: string): Promise<SoundResult> {
    if (soundPath && soundPath.trim().length > 0) {
      try {
        await this.playFile(soundPath.trim());
        return { ok: true, used: "file" };
      } catch (error) {
        return { ok: false, used: "file", error: toErrorMessage(error) };
      }
    }

    try {
      const defaultPath = await this.ensureDefaultSoundFile();
      await this.playFile(defaultPath);
      return { ok: true, used: "bundled" };
    } catch (error) {
      try {
        await this.playBeep();
        return { ok: true, used: "beep" };
      } catch (beepError) {
        return { ok: false, used: "beep", error: `${toErrorMessage(error)} | ${toErrorMessage(beepError)}` };
      }
    }
  }

  private async ensureDefaultSoundFile(): Promise<string> {
    const soundUri = vscode.Uri.joinPath(this.storageUri, "pomo-bell.wav");

    try {
      await vscode.workspace.fs.stat(soundUri);
      return soundUri.fsPath;
    } catch {
      await vscode.workspace.fs.createDirectory(this.storageUri);
      const wavData = createSineWaveWav(880, 0.2);
      await vscode.workspace.fs.writeFile(soundUri, wavData);
      return soundUri.fsPath;
    }
  }

  private async playFile(soundPath: string): Promise<void> {
    switch (process.platform) {
      case "win32":
        await this.execCommand("powershell", [
          "-NoProfile",
          "-Command",
          `(New-Object Media.SoundPlayer '${escapePowerShellPath(soundPath)}').PlaySync()`
        ]);
        break;
      case "darwin":
        await this.execCommand("afplay", [soundPath]);
        break;
      case "linux":
        try {
          await this.execCommand("paplay", [soundPath]);
        } catch {
          await this.execCommand("aplay", [soundPath]);
        }
        break;
      default:
        vscode.window.showWarningMessage("Sound playback is not supported on this platform.");
        break;
    }
  }

  private async playBeep(): Promise<void> {
    switch (process.platform) {
      case "win32":
        await this.execCommand("powershell", [
          "-NoProfile",
          "-Command",
          "[console]::beep(1000,300)"
        ]);
        break;
      case "darwin":
        await this.execCommand("osascript", ["-e", "beep"]);
        break;
      case "linux":
        await this.execCommand("sh", ["-c", "printf '\\a'"]);
        break;
      default:
        break;
    }
  }

  private execCommand(command: string, args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const child = execFile(command, args, (error: Error | null) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });

      child.unref();
    });
  }
}

function escapePowerShellPath(value: string): string {
  return value.replace(/'/g, "''");
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export interface SoundResult {
  ok: boolean;
  used: "file" | "bundled" | "beep";
  error?: string;
}

function createSineWaveWav(frequencyHz: number, durationSeconds: number): Uint8Array {
  const sampleRate = 44100;
  const numSamples = Math.max(1, Math.floor(sampleRate * durationSeconds));
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  const amplitude = 0.3;
  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const sample = Math.sin(2 * Math.PI * frequencyHz * t) * amplitude;
    buffer.writeInt16LE(Math.floor(sample * 32767), 44 + i * 2);
  }

  return buffer;
}
