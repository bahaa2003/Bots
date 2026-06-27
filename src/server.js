'use strict';

require('dotenv').config();

const app = require('./app');
const { getNumberEnv } = require('./config/apps');

const port = getNumberEnv('PORT', 5055);

const server = app.listen(port, () => {
  console.log(`app-proxy listening on port ${port}`);
});

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
