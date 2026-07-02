// server/src/routes/archive.routes.js
// HTTP surface for the zipper.
//
//   GET /api/archive?url=<chapter page url>
//        -> streams chapter.zip (attachment)

const express = require("express");
const archive = require("../services/archive.service");
const { httpError } = require("../lib/errors");

const router = express.Router();

router.get("/archive", async (req, res, next) => {
  const pageUrl = req.query.url ? String(req.query.url) : "";
  if (!pageUrl) return next(httpError(400, "url required"));

  try {
    await archive.streamChapterZip(pageUrl, res);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
