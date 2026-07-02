// server/src/lib/errors.js
// Small helper so services can throw an error carrying an HTTP status,
// which the central error middleware turns into a JSON response.

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

module.exports = { httpError };
