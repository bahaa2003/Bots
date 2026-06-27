'use strict';

const SECRET_HEADER_NAMES = ['secretkey', 'secret-key', 'x-secret-key', 'api-token'];

function firstStringValue(value) {
  if (Array.isArray(value)) {
    return firstStringValue(value[0]);
  }

  if (value === undefined || value === null) {
    return undefined;
  }

  const stringValue = String(value).trim();
  return stringValue.length > 0 ? stringValue : undefined;
}

function extractSecretKey(req) {
  const querySecret = firstStringValue(req.query.secretKey);

  if (querySecret) {
    return querySecret;
  }

  for (const headerName of SECRET_HEADER_NAMES) {
    const headerSecret = firstStringValue(req.get(headerName));

    if (headerSecret) {
      return headerSecret;
    }
  }

  return undefined;
}

function getRequestParam(req, name) {
  const queryValue = firstStringValue(req.query[name]);

  if (queryValue) {
    return queryValue;
  }

  if (req.body && typeof req.body === 'object') {
    return firstStringValue(req.body[name]);
  }

  return undefined;
}

function isPositiveNumber(value) {
  const stringValue = firstStringValue(value);

  if (!stringValue) {
    return false;
  }

  const parsed = Number(stringValue);
  return Number.isFinite(parsed) && parsed > 0;
}

function safeLogValue(value) {
  return String(value || '-').replace(/[^\x20-\x7E]/g, '?');
}

function pathWithoutQuery(req) {
  return safeLogValue(req.path || '/');
}

module.exports = {
  extractSecretKey,
  firstStringValue,
  getRequestParam,
  isPositiveNumber,
  pathWithoutQuery,
  safeLogValue
};
