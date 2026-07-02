// server/src/middleware/error.js
// Central error handler — turns thrown errors into a consistent JSON shape.
// If a response has already begun streaming (e.g. a zip), we can only end it.

module.exports = function errorHandler(err, _req, res, _next) {
  if (res.headersSent) return res.end();
  const status = err.status || 500;
  res.status(status).json({ ok: false, error: err.message || "Server error" });
};
