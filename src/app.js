'use strict';

const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { getNumberEnv } = require('./config/apps');
const proxyRoutes = require('./routes/proxy.routes');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { pathWithoutQuery, safeLogValue } = require('./utils/sanitize');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(helmet());
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));

app.use(
  rateLimit({
    windowMs: getNumberEnv('RATE_LIMIT_WINDOW_MS', 60000),
    limit: getNumberEnv('RATE_LIMIT_MAX', 300),
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      return res.status(429).json({
        code: 429,
        data: null,
        message: 'Too many requests'
      });
    }
  })
);

app.use((req, res, next) => {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1000000;
    const method = safeLogValue(req.method);
    const path = pathWithoutQuery(req);
    const status = safeLogValue(res.statusCode);
    const ip = safeLogValue(req.ip || req.socket.remoteAddress);

    console.log(`${method} ${path} ${status} ${durationMs.toFixed(1)}ms ${ip}`);
  });

  next();
});

app.use(proxyRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
