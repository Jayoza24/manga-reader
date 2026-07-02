// server/src/services/reader.service.js
// Local-folder reader: resolve a directory the user pointed us at, list its
// image files (natural-sorted), and expose page metadata + safe file access.
//
// Security note: this is meant for LOCAL use on your own machine. It will read
// any folder you point it at. Don't expose it to the public internet as-is.

const fs = require("fs");
const os = require("os");
const path = require("path");
const imageSize = require("image-size");
const { IMAGE_EXTS } = require("../config");
const { httpError } = require("../lib/errors");

// Natural sort so 2.jpg < 10.jpg
const natural = (a, b) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

// Validate + normalise a user-supplied folder path (expands a leading ~).
function resolveDir(input) {
  let dir = String(input || "").trim();
  if (!dir) throw httpError(400, "No path provided.");

  if (dir.startsWith("~")) dir = path.join(os.homedir(), dir.slice(1));
  dir = path.resolve(dir);

  if (!fs.existsSync(dir)) throw httpError(404, "Folder not found: " + dir);
  if (!fs.statSync(dir).isDirectory()) throw httpError(400, "Not a folder: " + dir);
  return dir;
}

function listImages(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && IMAGE_EXTS.has(path.extname(e.name).toLowerCase()))
    .map((e) => e.name)
    .sort(natural);
}

// Build the page list (with dimensions + spread flag) for a resolved dir.
function buildPages(dir) {
  const names = listImages(dir);
  if (!names.length) throw httpError(404, "No image files in that folder.");

  return names.map((name) => {
    let w = 0, h = 0, spread = false;
    try {
      const d = imageSize(path.join(dir, name));
      w = d.width || 0;
      h = d.height || 0;
      spread = w > h * 1.25; // landscape ⇒ two-page spread
    } catch (_) {
      /* unreadable dims — treat as single */
    }
    return {
      name,
      url: `/api/image?dir=${encodeURIComponent(dir)}&name=${encodeURIComponent(name)}`,
      w, h, spread,
    };
  });
}

// Resolve a single image file, guarded so `name` can't escape `dir`.
function resolveImageFile(dirInput, nameInput) {
  const dir = path.resolve(String(dirInput || ""));
  const name = path.basename(String(nameInput || "")); // strip any path parts
  const file = path.join(dir, name);

  if (!file.startsWith(dir + path.sep) && file !== path.join(dir, name)) {
    throw httpError(400, "Bad path");
  }
  if (!IMAGE_EXTS.has(path.extname(name).toLowerCase())) {
    throw httpError(400, "Not an image");
  }
  if (!fs.existsSync(file)) throw httpError(404, "Not found");
  return file;
}

module.exports = { resolveDir, buildPages, resolveImageFile };
