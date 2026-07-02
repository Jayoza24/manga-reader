// server/src/config.js
// Central configuration for the whole server. Tweak runtime behaviour here
// instead of hunting through feature modules.

module.exports = {
  // HTTP
  PORT: process.env.PORT || 4000,

  // Reader — image files we are willing to list / serve
  IMAGE_EXTS: new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".bmp"]),

  // Zipper (archive) — scraping + download tuning
  archive: {
    MAX_CONCURRENT_DOWNLOADS: 5,
    RETRY_COUNT: 3,
    TIMEOUT: 15000, // ms, per request
  },
};
