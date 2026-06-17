const { verifyToken } = require("../utils/jwt");

function extractToken(req) {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return null;
}

/** Requires a valid JWT; rejects with 401 otherwise. */
function authenticate(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    const error = new Error("Authentication required.");
    error.statusCode = 401;
    return next(error);
  }
  try {
    const decoded = verifyToken(token);
    req.user = { id: decoded.sub, email: decoded.email, role: decoded.role };
    return next();
  } catch {
    const error = new Error("Invalid or expired token.");
    error.statusCode = 401;
    return next(error);
  }
}

/** Attaches req.user when a valid token is present; never blocks otherwise. */
function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const decoded = verifyToken(token);
    req.user = { id: decoded.sub, email: decoded.email, role: decoded.role };
  } catch {
    // ignore invalid token for optional auth
  }
  return next();
}

/** Requires an authenticated admin user. */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    const error = new Error("Admin access required.");
    error.statusCode = 403;
    return next(error);
  }
  return next();
}

module.exports = { authenticate, optionalAuth, requireAdmin };
