export enum TimerState {
  Idle = "Idle",
  Working = "Working",
  ShortBreak = "ShortBreak",
  LongBreak = "LongBreak",
  Paused = "Paused"
}

export interface TimerConfig {
  workDurationMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
}

export interface TimerTick {
  state: TimerState;
  remainingMs: number;
  isRunning: boolean;
}

export interface TimerComplete {
  completedState: TimerState;
  nextState: TimerState;
}
