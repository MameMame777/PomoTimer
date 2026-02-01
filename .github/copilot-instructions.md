# Pomo Timer - VS Code Extension

## Project Overview
A simple Pomodoro timer VS Code extension with status bar display, cat ASCII art, and sound notifications.

## Technology Stack
- **Language**: TypeScript (strict mode)
- **Platform**: VS Code Extension API
- **Build**: TypeScript Compiler (tsc)
- **Package**: vsce

## Project Structure
```
src/
├── extension.ts        # Extension entry point, command registration
├── timer/
│   ├── types.ts        # TimerState enum, TimerConfig interface
│   └── PomodoroTimer.ts # Timer state machine with EventEmitter
├── ui/
│   ├── StatusBarManager.ts # Status bar display
│   └── catAscii.ts     # Cat face strings per state
└── audio/
    └── SoundPlayer.ts  # Cross-platform sound playback
```

## Coding Standards
- Use `async/await` for asynchronous operations
- Prefer `const` over `let`
- Use strict TypeScript (`strict: true`)
- Dispose all VS Code resources in `deactivate()`
- Use EventEmitter pattern for state changes

## Commands
- `npm run compile` - Build TypeScript
- `npm run watch` - Watch mode
- `npx @vscode/vsce package` - Create .vsix

## Testing
- Press F5 in VS Code to launch Extension Development Host
- Use "Pomo Timer: Test Sound" command to verify audio

## Agent Skills
- `typescript-vscode-extension` - VS Code extension patterns

## typescript-vscode-extension
VS Code extension development patterns in TypeScript. Use when creating extensions, registering commands, implementing providers, building webviews, or testing VS Code extensions.