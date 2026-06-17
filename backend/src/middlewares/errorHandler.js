const { errorResponse } = require("../utils/apiResponse");

function notFoundHandler(req, res) {
  res.status(404).json(errorResponse("Route not found"));
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.statusCode || 500;
  const message = err.message || "Internal server error";
  const details =
    process.env.NODE_ENV === "development"
      ? {
          stack: err.stack,
          cause: err.cause || null,
        }
      : null;

  res.status(statusCode).json(errorResponse(message, details));
}

module.exports = { notFoundHandler, errorHandler };
