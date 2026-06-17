const rateLimit = require("express-rate-limit");
const { rateLimit: cfg } = require("../config/env");
const { errorResponse } = require("../utils/apiResponse");

function makeLimiter({ windowMs, max }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res
        .status(429)
        .json(errorResponse("Too many requests. Please slow down and try again later."));
    },
  });
}

// Global limiter (generous), plus stricter limiters for sensitive routes.
const globalLimiter = makeLimiter({ windowMs: cfg.windowMs, max: cfg.max });
const authLimiter = makeLimiter({ windowMs: cfg.windowMs, max: cfg.authMax });
const searchLimiter = makeLimiter({ windowMs: cfg.windowMs, max: cfg.searchMax });

module.exports = { globalLimiter, authLimiter, searchLimiter };
