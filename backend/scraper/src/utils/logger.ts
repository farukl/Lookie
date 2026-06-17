/**
 * Minimal, dependency-free leveled logger.
 *
 * Single responsibility: structured, level-filtered console output so the
 * pipeline can report real-time progress without coupling to a logging lib.
 */

type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function resolveThreshold(): number {
  const raw = (process.env.LOG_LEVEL || "info").toLowerCase() as LogLevel;
  return LEVEL_WEIGHT[raw] ?? LEVEL_WEIGHT.info;
}

const threshold = resolveThreshold();

function timestamp(): string {
  return new Date().toISOString();
}

function emit(level: LogLevel, message: string, meta?: unknown): void {
  if (LEVEL_WEIGHT[level] < threshold) {
    return;
  }
  const prefix = `[${timestamp()}] [${level.toUpperCase()}]`;
  if (meta !== undefined) {
    // eslint-disable-next-line no-console
    console.log(`${prefix} ${message}`, meta);
  } else {
    // eslint-disable-next-line no-console
    console.log(`${prefix} ${message}`);
  }
}

export const logger = {
  debug: (message: string, meta?: unknown): void => emit("debug", message, meta),
  info: (message: string, meta?: unknown): void => emit("info", message, meta),
  warn: (message: string, meta?: unknown): void => emit("warn", message, meta),
  error: (message: string, meta?: unknown): void => emit("error", message, meta),

  /** Renders a single-line progress update for live tracking. */
  progress: (message: string): void => {
    // eslint-disable-next-line no-console
    console.log(`[${timestamp()}] [PROGRESS] ${message}`);
  },
};
