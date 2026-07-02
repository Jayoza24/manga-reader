// server/src/routes/reader.routes.js
// HTTP surface for the local reader.
//
//   POST /api/open   { path: "/home/jay/Downloads/chapter" }
//        -> { ok, dir, count, pages: [{ name, url, w, h, spread }] }
//   GET  /api/image?dir=...&name=...   -> the raw image bytes
//   GET  /api/health                   -> { ok: true }

const express = require("express");
const reader = require("../services/reader.service");

const router = express.Router();

router.post("/open", (req, res, next) => {
  try {
    const dir = reader.resolveDir(req.body && req.body.path);
    const pages = reader.buildPages(dir);
    res.json({ ok: true, dir, count: pages.length, pages });
  } catch (err) {
    next(err);
  }
});

router.get("/image", (req, res, next) => {
  try {
    const file = reader.resolveImageFile(req.query.dir, req.query.name);
    res.sendFile(file);
  } catch (err) {
    next(err);
  }
});

router.get("/health", (_req, res) => res.json({ ok: true }));

module.exports = router;
