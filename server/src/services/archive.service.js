// server/src/services/archive.service.js
// Zipper: given a chapter page URL, scrape its image links, download them with
// controlled concurrency, and stream them back as a single .zip.

const cheerio = require("cheerio");
const { ZipArchive } = require("archiver");
const pLimit = require("p-limit").default;
const { fetchWithRetry } = require("../lib/http");
const { archive: cfg } = require("../config");
const { httpError } = require("../lib/errors");

// Pull likely page images out of HTML: prefer lazy-load attrs, skip chrome
// (logos/icons), keep only real image extensions, resolve relative URLs against
// the page, then natural-sort by number.
function extractImages(html, baseUrl) {
  const $ = cheerio.load(html);
  const images = [];

  $("img").each((_, el) => {
    let src =
      $(el).attr("data-src") ||
      $(el).attr("data-lazy-src") ||
      $(el).attr("src");

    if (
      src &&
      !src.includes("logo") &&
      !src.includes("icon") &&
      /\.(jpg|jpeg|png|webp)$/i.test(src)
    ) {
      // Resolve relative URLs (./10.jpg, /img/10.jpg) to absolute; absolute
      // URLs are returned unchanged. Skip anything that won't parse.
      try {
        src = baseUrl ? new URL(src, baseUrl).href : src;
        images.push(src);
      } catch (_) {
        /* unparseable src — ignore */
      }
    }
  });

  const unique = [...new Set(images)];
  return unique.sort((a, b) => {
    const num = (s) => parseInt(s.match(/(\d+)(?=\.\w+$)/)?.[0] || 0, 10);
    return num(a) - num(b);
  });
}

// Fetch the page, build the zip, and pipe it into `res`. Caller is responsible
// for forwarding thrown errors (before streaming starts) to the error handler.
async function streamChapterZip(pageUrl, res) {
  // 1) Fetch + parse the chapter page
  const { data: html } = await fetchWithRetry(pageUrl, { timeout: cfg.TIMEOUT });
  const imageUrls = extractImages(html, pageUrl);
  if (!imageUrls.length) throw httpError(404, "No images found");

  // 2) Start streaming the zip
  res.attachment("chapter.zip");
  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on("error", () => {
    if (!res.headersSent) res.status(500);
    res.end();
  });
  archive.pipe(res);

  // 3) Download with bounded concurrency; skip individual failures
  const limit = pLimit(cfg.MAX_CONCURRENT_DOWNLOADS);
  await Promise.all(
    imageUrls.map((url, index) =>
      limit(async () => {
        try {
          const response = await fetchWithRetry(url, {
            responseType: "stream",
            headers: { Referer: pageUrl },
            timeout: cfg.TIMEOUT,
          });
          archive.append(response.data, {
            name: `${String(index + 1).padStart(3, "0")}.jpg`,
          });
        } catch (_) {
          /* skip pages that fail to download */
        }
      })
    )
  );

  // 4) Finalise
  await archive.finalize();
}

module.exports = { extractImages, streamChapterZip };
