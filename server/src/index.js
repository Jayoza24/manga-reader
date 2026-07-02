// server/src/index.js
// Entry point: build the app and start listening.

const createApp = require("./app");
const { PORT } = require("./config");

const app = createApp();

app.listen(PORT, () => {
  console.log(`\n  Manga server running:  http://localhost:${PORT}`);
  console.log(`  Reader:  POST /api/open · GET /api/image`);
  console.log(`  Zipper:  GET  /api/archive?url=<chapter page url>\n`);
});

module.exports = app;
