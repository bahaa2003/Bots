'use strict';

const express = require('express');
const { getAppConfig } = require('../config/apps');
const {
  InvalidUpstreamResponseError,
  UpstreamConfigurationError,
  UpstreamRequestError,
  forwardToUpstream
} = require('../services/proxy.service');
const {
  extractSecretKey,
  getRequestParam,
  isPositiveNumber
} = require('../utils/sanitize');

const router = express.Router();

function jsonError(res, status, message) {
  return res.status(status).json({
    code: status,
    data: null,
    message
  });
}

function requireSecretKey(req, res) {
  const secretKey = extractSecretKey(req);

  if (!secretKey) {
    jsonError(res, 400, 'secretKey is required');
    return undefined;
  }

  return secretKey;
}

async function sendUpstreamResponse(res, request) {
  try {
    const upstreamResponse = await forwardToUpstream(request);
    return res.status(upstreamResponse.status).json(upstreamResponse.data);
  } catch (error) {
    if (error instanceof InvalidUpstreamResponseError) {
      return jsonError(res, 500, 'Invalid upstream response');
    }

    if (error instanceof UpstreamRequestError) {
      return jsonError(res, 500, 'Upstream request failed');
    }

    if (error instanceof UpstreamConfigurationError) {
      return jsonError(res, 500, 'Upstream is not configured');
    }

    throw error;
  }
}

router.param('app', (req, res, next, appName) => {
  const appConfig = getAppConfig(appName);

  if (!appConfig) {
    return jsonError(res, 404, 'Unsupported app');
  }

  req.appProxy = {
    appConfig
  };

  return next();
});

router.get('/:app/account', (req, res) => {
  const secretKey = requireSecretKey(req, res);

  if (!secretKey) {
    return;
  }

  return sendUpstreamResponse(res, {
    appConfig: req.appProxy.appConfig,
    operation: 'account',
    method: 'GET',
    params: {
      secretKey
    }
  });
});

router.get('/:app/user-info', (req, res) => {
  const secretKey = requireSecretKey(req, res);

  if (!secretKey) {
    return;
  }

  const userId = getRequestParam(req, 'userId');

  if (!userId) {
    return jsonError(res, 400, 'userId is required');
  }

  return sendUpstreamResponse(res, {
    appConfig: req.appProxy.appConfig,
    operation: 'userInfo',
    method: 'GET',
    params: {
      secretKey,
      userId
    }
  });
});

router.post('/:app/sale', (req, res) => {
  const secretKey = requireSecretKey(req, res);

  if (!secretKey) {
    return;
  }

  const toUserId = getRequestParam(req, 'toUserId');
  const coins = getRequestParam(req, 'coins');

  if (!toUserId) {
    return jsonError(res, 400, 'toUserId is required');
  }

  if (!isPositiveNumber(coins)) {
    return jsonError(res, 400, 'coins must be a positive number');
  }

  return sendUpstreamResponse(res, {
    appConfig: req.appProxy.appConfig,
    operation: 'sale',
    method: 'POST',
    params: {
      secretKey,
      toUserId,
      coins
    }
  });
});

router.get('/:app/list', (req, res) => {
  const secretKey = requireSecretKey(req, res);

  if (!secretKey) {
    return;
  }

  const page = getRequestParam(req, 'page') || '1';

  return sendUpstreamResponse(res, {
    appConfig: req.appProxy.appConfig,
    operation: 'list',
    method: 'GET',
    params: {
      secretKey,
      page
    }
  });
});

router.use('/:app', (_req, res) => {
  return jsonError(res, 404, 'Not found');
});

module.exports = router;
