/**
 * Minimal structured logger (Phase 7).
 *
 * Emits single-line JSON so logs are machine-parseable in production while
 * staying dependency-free. Level is controlled via LOG_LEVEL (debug|info|warn|
 * error); defaults to "info".
 */

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[(process.env.LOG_LEVEL || "info").toLowerCase()] || LEVELS.info;

function emit(level, message, fields) {
  if (LEVELS[level] < threshold) return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: message,
    ...(fields && typeof fields === "object" ? fields : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

const logger = {
  debug: (msg, fields) => emit("debug", msg, fields),
  info: (msg, fields) => emit("info", msg, fields),
  warn: (msg, fields) => emit("warn", msg, fields),
  error: (msg, fields) => emit("error", msg, fields),
  /** Create a child logger that always includes the given fields. */
  child: (boundFields) => ({
    debug: (msg, fields) => emit("debug", msg, { ...boundFields, ...fields }),
    info: (msg, fields) => emit("info", msg, { ...boundFields, ...fields }),
    warn: (msg, fields) => emit("warn", msg, { ...boundFields, ...fields }),
    error: (msg, fields) => emit("error", msg, { ...boundFields, ...fields }),
  }),
};

module.exports = { logger };
