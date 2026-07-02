// server/src/app.js
// Express app factory. Kept separate from index.js so the app can be built
// (and tested) without binding a port.

const express = require("express");
const cors = require("cors");
const routes = require("./routes");
const errorHandler = require("./middleware/error");

function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.use("/api", routes);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
