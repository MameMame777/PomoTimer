import * as vscode from "vscode";
import * as path from "path";
import { PomodoroTimer } from "./timer/PomodoroTimer";
import { TimerComplete, TimerConfig, TimerState } from "./timer/types";
import { StatusBarManager } from "./ui/StatusBarManager";
import { SoundPlayer } from "./audio/SoundPlayer";

const TOGGLE_COMMAND = "pomoTimer.toggle";
const SETTINGS_COMMAND = "pomoTimer.settings";
const TEST_SOUND_COMMAND = "pomoTimer.testSound";

export function activate(context: vscode.ExtensionContext): void {
  const config = readConfig();
  const timer = new PomodoroTimer(config);
  const statusBar = new StatusBarManager(timer);
  const soundPlayer = new SoundPlayer(context.globalStorageUri);

  statusBar.init(context, TOGGLE_COMMAND);

  context.subscriptions.push(
    vscode.commands.registerCommand("pomoTimer.start", () => timer.start()),
    vscode.commands.registerCommand("pomoTimer.pause", () => timer.pause()),
    vscode.commands.registerCommand("pomoTimer.reset", () => timer.reset()),
    vscode.commands.registerCommand("pomoTimer.skip", () => timer.skip()),
    vscode.commands.registerCommand(TOGGLE_COMMAND, () => {
      if (timer.isRunning()) {
        timer.pause();
      } else {
        timer.start();
      }
    }),
    vscode.commands.registerCommand(SETTINGS_COMMAND, async () => {
      await openSettingsQuickPick(context, soundPlayer);
    }),
    vscode.commands.registerCommand(TEST_SOUND_COMMAND, async () => {
      await testSound(context, soundPlayer);
    })
  );

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event: vscode.ConfigurationChangeEvent) => {
      if (event.affectsConfiguration("pomoTimer")) {
        timer.updateConfig(readConfig());
      }
    })
  );

  context.subscriptions.push(
    timer.onComplete(async (info: TimerComplete) => {
      await handleCompletion(context, info, timer, soundPlayer);
    })
  );
}

export function deactivate(): void {
  return undefined;
}

async function handleCompletion(
  context: vscode.ExtensionContext,
  info: TimerComplete,
  timer: PomodoroTimer,
  soundPlayer: SoundPlayer
): Promise<void> {
  const soundEnabled = vscode.workspace.getConfiguration("pomoTimer").get<boolean>("soundEnabled", true);
  const soundPath = vscode.workspace.getConfiguration("pomoTimer").get<string>("soundPath", "");

  if (soundEnabled) {
    const resolvedPath = await resolveSoundPath(soundPath);
    const result = await soundPlayer.play(resolvedPath);
    if (!result.ok) {
      vscode.window.showWarningMessage(
        `Sound playback failed (${result.used}). ${result.error ?? "Unknown error"}`
      );
    }
  }

  if (info.completedState === TimerState.Working) {
    // Break auto-started by timer
    vscode.window.showInformationMessage("Work session complete. Break started.");
    return;
  }

  if (info.completedState === TimerState.ShortBreak || info.completedState === TimerState.LongBreak) {
    const action = await vscode.window.showInformationMessage(
      "Break complete. Start work?",
      "Start Work",
      "Later"
    );

    if (action === "Start Work") {
      timer.start();
    }
  }
}

function readConfig(): TimerConfig {
  const config = vscode.workspace.getConfiguration("pomoTimer");

  return {
    workDurationMinutes: config.get<number>("workDuration", 25),
    shortBreakMinutes: config.get<number>("shortBreakDuration", 5),
    longBreakMinutes: config.get<number>("longBreakDuration", 15),
    sessionsBeforeLongBreak: config.get<number>("sessionsBeforeLongBreak", 4)
  };
}

async function resolveSoundPath(
  soundPath: string
): Promise<string | undefined> {
  const trimmed = soundPath.trim();
  if (!trimmed) {
    return undefined;
  }

  if (path.isAbsolute(trimmed)) return trimmed;

  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!workspaceRoot) return trimmed;

  return path.join(workspaceRoot, trimmed);
}

async function openSettingsQuickPick(
  context: vscode.ExtensionContext,
  soundPlayer: SoundPlayer
): Promise<void> {
  const options: vscode.QuickPickItem[] = [
    { label: "Work duration (minutes)", description: "workDuration" },
    { label: "Short break duration (minutes)", description: "shortBreakDuration" },
    { label: "Long break duration (minutes)", description: "longBreakDuration" },
    { label: "Sessions before long break", description: "sessionsBeforeLongBreak" },
    { label: "Toggle sound", description: "soundEnabled" },
    { label: "Set sound path", description: "soundPath" },
    { label: "Clear sound path", description: "soundPathClear" },
    { label: "Test sound", description: "testSound" }
  ];

  const selection = await vscode.window.showQuickPick(options, {
    placeHolder: "Select a setting to change"
  });

  if (!selection?.description) return;

  const config = vscode.workspace.getConfiguration("pomoTimer");

  if (selection.description === "soundEnabled") {
    const current = config.get<boolean>("soundEnabled", true);
    await config.update("soundEnabled", !current, vscode.ConfigurationTarget.Global);
    return;
  }

  if (selection.description === "soundPath") {
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      canSelectFiles: true,
      canSelectFolders: false,
      filters: {
        "Audio (wav)": ["wav"]
      },
      title: "Select a .wav file"
    });

    if (!picked || picked.length === 0) return;

    await config.update("soundPath", picked[0].fsPath, vscode.ConfigurationTarget.Global);
    return;
  }

  if (selection.description === "soundPathClear") {
    await config.update("soundPath", "", vscode.ConfigurationTarget.Global);
    return;
  }

  if (selection.description === "testSound") {
    await testSound(context, soundPlayer);
    return;
  }

  const currentValue = config.get<number>(selection.description, 1);
  const input = await vscode.window.showInputBox({
    prompt: selection.label,
    value: String(currentValue),
    validateInput: value => {
      const num = Number(value);
      if (!Number.isFinite(num) || num < 1) return "Enter a number >= 1";
      return null;
    }
  });

  if (!input) return;

  const numValue = Number(input);
  await config.update(selection.description, numValue, vscode.ConfigurationTarget.Global);
}

async function testSound(
  context: vscode.ExtensionContext,
  soundPlayer: SoundPlayer
): Promise<void> {
  const player = soundPlayer;
  const config = vscode.workspace.getConfiguration("pomoTimer");
  const soundEnabled = config.get<boolean>("soundEnabled", true);
  if (!soundEnabled) {
    vscode.window.showInformationMessage("Sound is disabled in settings.");
    return;
  }

  const soundPath = config.get<string>("soundPath", "");
  const resolvedPath = await resolveSoundPath(soundPath);
  const result = await player.play(resolvedPath);

  if (result.ok) {
    vscode.window.showInformationMessage(`Sound played (${result.used}).`);
  } else {
    vscode.window.showWarningMessage(
      `Sound playback failed (${result.used}). ${result.error ?? "Unknown error"}`
    );
  }
}
