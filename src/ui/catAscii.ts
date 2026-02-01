import { TimerState } from "../timer/types";

export function getCatFace(state: TimerState): string {
  switch (state) {
    case TimerState.Working:
      return "=(^.^)=";
    case TimerState.ShortBreak:
    case TimerState.LongBreak:
      return "=(-.-)= zzZ";
    case TimerState.Paused:
      return "=(o.o)= ||";
    case TimerState.Idle:
    default:
      return "=(o_o)=";
  }
}
