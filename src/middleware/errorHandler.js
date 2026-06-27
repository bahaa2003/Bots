'use strict';

const { pathWithoutQuery, safeLogValue } = require('../utils/sanitize');

function notFoundHandler(_req, res) {
  return res.status(404).json({
    code: 404,
    data: null,
    message: 'Not found'
  });
}

function errorHandler(error, req, res, _next) {
  const status = Number.isInteger(error.statusCode) ? error.statusCode : 500;

  console.error(
    `[error] ${safeLogValue(req.method)} ${pathWithoutQuery(req)} -> ${status}`
  );

  if (res.headersSent) {
    return;
  }

  return res.status(status).json({
    code: status,
    data: null,
    message: status >= 500 ? 'Internal server error' : 'Request failed'
  });
}

module.exports = {
  errorHandler,
  notFoundHandler
};
