// server/src/routes/index.js
// Mounts every feature router. Each feature owns its own paths; add a new
// feature by dropping in a router file and one require() line below.

const express = require("express");

const router = express.Router();

router.use(require("./reader.routes"));
router.use(require("./archive.routes"));

module.exports = router;
