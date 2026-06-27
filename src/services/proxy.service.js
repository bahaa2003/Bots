'use strict';

const { getNumberEnv } = require('../config/apps');

const UPSTREAM_PATHS = {
  account: '/dealer/account',
  userInfo: '/dealer/user-info',
  sale: '/dealer/sale',
  list: '/dealer/list'
};

class UpstreamRequestError extends Error {
  constructor() {
    super('Upstream request failed');
    this.name = 'UpstreamRequestError';
  }
}

class InvalidUpstreamResponseError extends Error {
  constructor() {
    super('Invalid upstream response');
    this.name = 'InvalidUpstreamResponseError';
  }
}

class UpstreamConfigurationError extends Error {
  constructor() {
    super('Upstream is not configured');
    this.name = 'UpstreamConfigurationError';
  }
}

function buildUpstreamUrl(baseUrl, operation, params) {
  if (!baseUrl) {
    throw new UpstreamConfigurationError();
  }

  const path = UPSTREAM_PATHS[operation];

  if (!path) {
    throw new UpstreamConfigurationError();
  }

  const normalizedBaseUrl = String(baseUrl).replace(/\/+$/, '');
  const url = new URL(`${normalizedBaseUrl}${path}`);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  }

  return url;
}

async function forwardToUpstream({ appConfig, operation, method, params }) {
  const timeoutMs = getNumberEnv('REQUEST_TIMEOUT_MS', 180000);
  const url = buildUpstreamUrl(appConfig.upstreamBaseUrl, operation, params);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'app-proxy/1.0'
      },
      signal: controller.signal
    });
    const responseText = await response.text();
    let data;

    try {
      data = JSON.parse(responseText);
    } catch (_error) {
      throw new InvalidUpstreamResponseError();
    }

    return {
      status: response.status,
      data
    };
  } catch (error) {
    if (error instanceof InvalidUpstreamResponseError || error instanceof UpstreamConfigurationError) {
      throw error;
    }

    throw new UpstreamRequestError();
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  InvalidUpstreamResponseError,
  UpstreamConfigurationError,
  UpstreamRequestError,
  forwardToUpstream
};
