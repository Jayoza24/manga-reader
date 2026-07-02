// server/src/lib/http.js
// A shared axios instance + retry helper used by any feature that needs to
// fetch remote resources (currently the zipper).

const axios = require("axios");
const { archive } = require("../config");

const client = axios.create({
  headers: { "User-Agent": "Mozilla/5.0" },
});

// Retry a request a few times before giving up. `options` is passed straight
// through to axios; any per-call headers are merged with the client defaults.
async function fetchWithRetry(url, options = {}, retries = archive.RETRY_COUNT) {
  try {
    return await client(url, options);
  } catch (err) {
    if (retries <= 0) throw err;
    return fetchWithRetry(url, options, retries - 1);
  }
}

module.exports = { client, fetchWithRetry };
