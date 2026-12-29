export const TERMINAL_OPTIONS = {
  cursorBlink: true,
  convertEol: true,
  fontFamily: 'ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace',
  fontSize: 13,
  lineHeight: 1.35,
  scrollback: 5000,
  theme: {
    background: "#121418",
    foreground: "#d7dae0",
    cursor: "#6ea8fe",
    selectionBackground: "#2f3b52",
    red: "#e5646e",
    green: "#a5d68a",
    blue: "#6ea8fe",
  },
} as const;

export const TERMINAL_MESSAGES = {
  waiting: "\x1b[90mWaiting for workspace to start...\x1b[0m",
  connected: "\x1b[32mTerminal connected.\x1b[0m\r\n",
  reconnecting: "\r\n\x1b[33mConnection lost. Reconnecting...\x1b[0m",
} as const;
