'use strict';

const APP_CONFIG = {
  karak: {
    id: 'karak',
    upstreamBaseUrlEnv: 'KARAK_UPSTREAM_BASE_URL'
  },
  bulala: {
    id: 'bulala',
    upstreamBaseUrlEnv: 'BULALA_UPSTREAM_BASE_URL'
  },
  ibulala: {
    id: 'bulala',
    alias: 'ibulala',
    upstreamBaseUrlEnv: 'BULALA_UPSTREAM_BASE_URL'
  }
};

function getAppConfig(appName) {
  const key = String(appName || '').toLowerCase();
  const config = APP_CONFIG[key];

  if (!config) {
    return null;
  }

  return {
    ...config,
    publicName: key,
    upstreamBaseUrl: process.env[config.upstreamBaseUrlEnv]
  };
}

function getNumberEnv(name, fallback) {
  const rawValue = process.env[name];

  if (!rawValue) {
    return fallback;
  }

  const parsed = Number(rawValue);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

module.exports = {
  getAppConfig,
  getNumberEnv
};
