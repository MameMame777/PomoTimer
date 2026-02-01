import * as vscode from "vscode";
import { TimerComplete, TimerConfig, TimerState, TimerTick } from "./types";

export class PomodoroTimer {
  private config: TimerConfig;
  private state: TimerState = TimerState.Idle;
  private pausedFrom: TimerState | undefined;
  private remainingMs: number;
  private endTimeMs: number | undefined;
  private timerHandle: NodeJS.Timeout | undefined;
  private completedWorkSessions = 0;

  private readonly onTickEmitter = new vscode.EventEmitter<TimerTick>();
  public readonly onTick = this.onTickEmitter.event;

  private readonly onStateChangeEmitter = new vscode.EventEmitter<TimerState>();
  public readonly onStateChange = this.onStateChangeEmitter.event;

  private readonly onCompleteEmitter = new vscode.EventEmitter<TimerComplete>();
  public readonly onComplete = this.onCompleteEmitter.event;

  constructor(config: TimerConfig) {
    this.config = config;
    this.remainingMs = this.getDurationMsForState(TimerState.Working);
  }

  public getSnapshot(): TimerTick {
    return {
      state: this.state,
      remainingMs: this.remainingMs,
      isRunning: this.isRunning()
    };
  }

  public isRunning(): boolean {
    return Boolean(this.timerHandle);
  }

  public start(): void {
    if (this.isRunning()) return;

    if (this.state === TimerState.Paused && this.pausedFrom) {
      this.state = this.pausedFrom;
      this.pausedFrom = undefined;
    }

    if (this.state === TimerState.Idle) {
      this.state = TimerState.Working;
      this.remainingMs = this.getDurationMsForState(this.state);
    }

    if (this.remainingMs <= 0) {
      this.remainingMs = this.getDurationMsForState(this.state);
    }

    this.startTimer(this.remainingMs);
    this.emitState();
  }

  public pause(): void {
    if (!this.isRunning()) return;
    this.stopTimer();
    this.remainingMs = Math.max(0, (this.endTimeMs ?? Date.now()) - Date.now());
    this.pausedFrom = this.state;
    this.state = TimerState.Paused;
    this.emitState();
  }

  public reset(): void {
    this.stopTimer();
    this.state = TimerState.Idle;
    this.pausedFrom = undefined;
    this.completedWorkSessions = 0;
    this.remainingMs = this.getDurationMsForState(TimerState.Working);
    this.emitState();
  }

  public skip(): void {
    this.stopTimer();
    const fromState = this.state === TimerState.Paused && this.pausedFrom
      ? this.pausedFrom
      : this.state;

    this.pausedFrom = undefined;

    if (fromState === TimerState.Working) {
      this.advanceToBreak(false);
      return;
    }

    if (fromState === TimerState.ShortBreak || fromState === TimerState.LongBreak) {
      this.advanceToWork(false);
      return;
    }

    this.state = TimerState.Idle;
    this.remainingMs = this.getDurationMsForState(TimerState.Working);
    this.emitState();
  }

  public updateConfig(config: TimerConfig): void {
    this.config = config;
    const durationForState = this.getDurationMsForState(this.getEffectiveState());
    this.remainingMs = Math.min(this.remainingMs, durationForState);

    if (this.state === TimerState.Idle) {
      this.remainingMs = this.getDurationMsForState(TimerState.Working);
    }

    if (this.isRunning() && this.endTimeMs) {
      this.endTimeMs = Date.now() + this.remainingMs;
    }

    this.emitTick();
  }

  private startTimer(durationMs: number): void {
    this.endTimeMs = Date.now() + durationMs;
    this.timerHandle = setInterval(() => this.tick(), 1000);
    this.tick();
  }

  private stopTimer(): void {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = undefined;
    }
    this.endTimeMs = undefined;
  }

  private tick(): void {
    if (!this.endTimeMs) return;

    const remaining = this.endTimeMs - Date.now();
    if (remaining <= 0) {
      this.remainingMs = 0;
      this.stopTimer();
      this.emitTick();
      this.handleComplete();
      return;
    }

    this.remainingMs = remaining;
    this.emitTick();
  }

  private handleComplete(): void {
    const completedState = this.state;

    if (completedState === TimerState.Working) {
      this.advanceToBreak(true);
    } else if (completedState === TimerState.ShortBreak || completedState === TimerState.LongBreak) {
      this.advanceToWork(false);
    } else {
      this.state = TimerState.Idle;
      this.remainingMs = this.getDurationMsForState(TimerState.Working);
      this.emitState();
      return;
    }

    this.onCompleteEmitter.fire({
      completedState,
      nextState: this.state
    });
  }

  private advanceToBreak(autoStart: boolean): void {
    this.completedWorkSessions += 1;

    if (this.completedWorkSessions >= this.config.sessionsBeforeLongBreak) {
      this.completedWorkSessions = 0;
      this.state = TimerState.LongBreak;
    } else {
      this.state = TimerState.ShortBreak;
    }

    this.remainingMs = this.getDurationMsForState(this.state);
    this.emitState();

    if (autoStart) {
      this.startTimer(this.remainingMs);
    }
  }

  private advanceToWork(autoStart: boolean): void {
    this.state = TimerState.Working;
    this.remainingMs = this.getDurationMsForState(this.state);
    this.emitState();

    if (autoStart) {
      this.startTimer(this.remainingMs);
    }
  }

  private getDurationMsForState(state: TimerState): number {
    switch (state) {
      case TimerState.Working:
        return this.config.workDurationMinutes * 60_000;
      case TimerState.ShortBreak:
        return this.config.shortBreakMinutes * 60_000;
      case TimerState.LongBreak:
        return this.config.longBreakMinutes * 60_000;
      case TimerState.Paused:
      case TimerState.Idle:
      default:
        return this.config.workDurationMinutes * 60_000;
    }
  }

  private getEffectiveState(): TimerState {
    if (this.state === TimerState.Paused && this.pausedFrom) return this.pausedFrom;
    return this.state;
  }

  private emitTick(): void {
    this.onTickEmitter.fire({
      state: this.state,
      remainingMs: this.remainingMs,
      isRunning: this.isRunning()
    });
  }

  private emitState(): void {
    this.onStateChangeEmitter.fire(this.state);
    this.emitTick();
  }
}
