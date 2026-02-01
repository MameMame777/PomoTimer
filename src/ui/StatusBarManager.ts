import * as vscode from "vscode";
import { PomodoroTimer } from "../timer/PomodoroTimer";
import { TimerState, TimerTick } from "../timer/types";
import { getCatFace } from "./catAscii";

export class StatusBarManager {
  private readonly timer: PomodoroTimer;
  private statusBarItem: vscode.StatusBarItem | undefined;

  constructor(timer: PomodoroTimer) {
    this.timer = timer;
  }

  public init(context: vscode.ExtensionContext, toggleCommandId: string): void {
    this.statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.statusBarItem.command = toggleCommandId;
    this.statusBarItem.show();
    context.subscriptions.push(this.statusBarItem);

    context.subscriptions.push(
      this.timer.onTick((snapshot: TimerTick) =>
        this.update(snapshot.state, snapshot.remainingMs, snapshot.isRunning)
      ),
      this.timer.onStateChange((state: TimerState) =>
        this.update(state, this.timer.getSnapshot().remainingMs, this.timer.isRunning())
      )
    );

    const snapshot = this.timer.getSnapshot();
    this.update(snapshot.state, snapshot.remainingMs, snapshot.isRunning);
  }

  private update(state: TimerState, remainingMs: number, isRunning: boolean): void {
    if (!this.statusBarItem) return;

    const timeText = formatTime(remainingMs);
    const catFace = getCatFace(state);
    const stateLabel = getStateLabel(state);

    this.statusBarItem.text = `$(clock) ${timeText} ${catFace}`;
    this.statusBarItem.tooltip = new vscode.MarkdownString(`Pomo Timer: ${stateLabel}${isRunning ? " (running)" : ""}`);

    if (state === TimerState.ShortBreak || state === TimerState.LongBreak) {
      this.statusBarItem.backgroundColor = new vscode.ThemeColor("statusBarItem.warningBackground");
    } else {
      this.statusBarItem.backgroundColor = undefined;
    }
  }
}

function formatTime(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

function getStateLabel(state: TimerState): string {
  switch (state) {
    case TimerState.Working:
      return "Work";
    case TimerState.ShortBreak:
      return "Short Break";
    case TimerState.LongBreak:
      return "Long Break";
    case TimerState.Paused:
      return "Paused";
    case TimerState.Idle:
    default:
      return "Idle";
  }
}
