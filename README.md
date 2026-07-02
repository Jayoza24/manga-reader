# Manga Reader

Two complementary tools in one project:

- **Reader** — point it at a folder of page images on your computer and read
  them like a real book: two-page spread, page-flip animation, automatic
  detection of landscape double-page images, plus a continuous scroll mode.
- **Zipper** — paste a remote chapter page URL and download all its images as
  a single, page-sorted `chapter.zip` (which you can then open in the reader).

It has two parts:

- **server/** — a Node/Express app exposing both features under `/api`. (Browsers
  can't read an arbitrary local path like `/home/jay/Downloads/chapter`, nor
  cross-origin scrape a remote page, so the server does both for them.)
- **client/** — a React (Vite) app: the reader UI + the zipper download form.

### Server layout

```
server/src/
├── index.js                 entry — builds the app, listens on PORT
├── app.js                   express app factory (middleware + routes)
├── config.js                ports, image types, scraper tuning
├── routes/                  one router per feature, mounted under /api
│   ├── reader.routes.js     POST /api/open · GET /api/image · GET /api/health
│   └── archive.routes.js    GET /api/archive
├── services/                feature logic (no HTTP details)
│   ├── reader.service.js
│   └── archive.service.js
├── lib/                     shared helpers (axios+retry, http errors)
└── middleware/              central error handler
```

Add a feature by dropping a `*.service.js` + `*.routes.js` pair and one line
in `routes/index.js`.

### API

| Method | Endpoint            | Purpose                                            |
|--------|---------------------|----------------------------------------------------|
| POST   | `/api/open`         | Validate a local folder, return page metadata      |
| GET    | `/api/image`        | Serve one image from an opened folder              |
| GET    | `/api/archive?url=` | Scrape a chapter page, stream back `chapter.zip`   |
| GET    | `/api/health`       | Liveness check                                     |

---

## Prerequisites

- **Node.js 18+** (check with `node -v`). Get it from https://nodejs.org

## Setup (one time)

From the project root:

```bash
npm install            # installs the "concurrently" runner
npm run install:all    # installs server + client dependencies
```

(If `npm run install:all` errors on your shell, just run the three installs
by hand: `npm install`, then `cd server && npm install`, then
`cd ../client && npm install`.)

## Run it

```bash
npm run dev
```

That starts **both** the server (port 4000) and the client (port 5173)
together. Open the URL it prints — http://localhost:5173 — in your browser.

Prefer two terminals? Run `npm run server` in one and `npm run client` in
the other.

## Use it

1. In the app, paste a full folder path, e.g. `/home/jay/Downloads/chapter`
   (Windows: `C:\Users\jay\Downloads\chapter`). A leading `~` is expanded to
   your home folder.
2. Click **Open**. The pages render as a book.
3. Turn pages by clicking the left/right half of the book, the arrow keys,
   the spacebar, or by swiping on touch. The bottom bar scrubs through pages.
4. **Book / Scroll** toggle (top-right) switches between the bound-book view
   and a continuous vertical scroll.
5. **Open another** (top-left) goes back to load a different folder. Recently
   opened folders are remembered.

### Download a chapter (zipper)

On the open screen, under **"or grab a chapter"**, paste a chapter page URL
and click **Download ZIP**. The server fetches the page, finds the page
images (skipping logos/icons), sorts them numerically, and streams back a
`chapter.zip` with files named `001.jpg`, `002.jpg`, … Unzip it into a folder
and open that folder in the reader.

Tuning lives in `server/src/config.js` (`MAX_CONCURRENT_DOWNLOADS`,
`RETRY_COUNT`, `TIMEOUT`). Relative image URLs are resolved against the page
URL; individual images that fail to download are skipped rather than aborting
the whole zip.

## How spreads work

Each image's real dimensions are read on the server. Any image wider than
tall (a landscape double-page scan) is shown across the full two-page span on
its own turn, so its left and right halves stay aligned exactly as printed.
Portrait pages are paired left+right like an open book. No file naming or
tagging needed — it's automatic.

Supported types: jpg, jpeg, png, webp, gif, avif, bmp. Files are listed in
natural order, so `2.jpg` comes before `10.jpg`.

## Notes

- This is for **local use on your own machine**. The server will read any
  folder you point it at on the host it runs on, so don't deploy it to the
  public internet as-is.
- Change ports if 4000/5173 are taken: set `PORT` for the server, and edit
  `client/vite.config.js` (the `server.port` and the `/api` proxy target).

## Build a static client (optional)

```bash
npm run build      # outputs client/dist
```

You'd still need the server running for it to fetch images.
