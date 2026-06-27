'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const test = require('node:test');

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function createHarness(handler) {
  const upstreamRequests = [];
  const upstream = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    upstreamRequests.push({
      method: req.method,
      pathname: url.pathname,
      searchParams: Object.fromEntries(url.searchParams.entries())
    });

    if (handler) {
      handler(req, res);
      return;
    }

    res.statusCode = 201;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ code: 200, data: { ok: true }, message: 'ok' }));
  });

  await listen(upstream);
  const upstreamBaseUrl = `http://127.0.0.1:${upstream.address().port}`;
  process.env.KARAK_UPSTREAM_BASE_URL = upstreamBaseUrl;
  process.env.BULALA_UPSTREAM_BASE_URL = upstreamBaseUrl;
  process.env.RATE_LIMIT_MAX = '300';

  const app = require('../src/app');
  const proxy = http.createServer(app);

  await listen(proxy);
  const proxyBaseUrl = `http://127.0.0.1:${proxy.address().port}`;

  return {
    proxyBaseUrl,
    upstreamRequests,
    async close() {
      await close(proxy);
      await close(upstream);
    }
  };
}

test('maps clean account route to upstream account endpoint and prioritizes query secretKey', async () => {
  const harness = await createHarness();

  try {
    const response = await fetch(`${harness.proxyBaseUrl}/karak/account?secretKey=query-secret`, {
      headers: {
        'secret-key': 'header-secret'
      }
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.deepEqual(body, { code: 200, data: { ok: true }, message: 'ok' });
    assert.equal(harness.upstreamRequests[0].method, 'GET');
    assert.equal(harness.upstreamRequests[0].pathname, '/dealer/account');
    assert.equal(harness.upstreamRequests[0].searchParams.secretKey, 'query-secret');
  } finally {
    await harness.close();
  }
});

test('validates userId for user-info', async () => {
  const harness = await createHarness();

  try {
    const response = await fetch(`${harness.proxyBaseUrl}/karak/user-info?secretKey=test`);
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.deepEqual(body, {
      code: 400,
      data: null,
      message: 'userId is required'
    });
    assert.equal(harness.upstreamRequests.length, 0);
  } finally {
    await harness.close();
  }
});

test('supports sale params from JSON body', async () => {
  const harness = await createHarness();

  try {
    const response = await fetch(`${harness.proxyBaseUrl}/bulala/sale`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-secret-key': 'sale-secret'
      },
      body: JSON.stringify({
        toUserId: '123',
        coins: 100
      })
    });

    assert.equal(response.status, 201);
    assert.equal(harness.upstreamRequests[0].method, 'POST');
    assert.equal(harness.upstreamRequests[0].pathname, '/dealer/sale');
    assert.deepEqual(harness.upstreamRequests[0].searchParams, {
      secretKey: 'sale-secret',
      toUserId: '123',
      coins: '100'
    });
  } finally {
    await harness.close();
  }
});

test('accepts secretKey header when query secretKey is absent', async () => {
  const harness = await createHarness();

  try {
    const response = await fetch(`${harness.proxyBaseUrl}/karak/account`, {
      headers: {
        secretKey: 'header-secret'
      }
    });

    assert.equal(response.status, 201);
    assert.equal(harness.upstreamRequests[0].pathname, '/dealer/account');
    assert.equal(harness.upstreamRequests[0].searchParams.secretKey, 'header-secret');
  } finally {
    await harness.close();
  }
});

test('uses ibulala as a bulala alias and defaults list page to 1', async () => {
  const harness = await createHarness();

  try {
    const response = await fetch(`${harness.proxyBaseUrl}/ibulala/list`, {
      headers: {
        'api-token': 'alias-secret'
      }
    });

    assert.equal(response.status, 201);
    assert.equal(harness.upstreamRequests[0].method, 'GET');
    assert.equal(harness.upstreamRequests[0].pathname, '/dealer/list');
    assert.deepEqual(harness.upstreamRequests[0].searchParams, {
      secretKey: 'alias-secret',
      page: '1'
    });
  } finally {
    await harness.close();
  }
});

test('supports sale params from form-urlencoded body', async () => {
  const harness = await createHarness();

  try {
    const response = await fetch(`${harness.proxyBaseUrl}/ibulala/sale`, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        'api-token': 'form-secret'
      },
      body: new URLSearchParams({
        toUserId: '456',
        coins: '25'
      })
    });

    assert.equal(response.status, 201);
    assert.equal(harness.upstreamRequests[0].method, 'POST');
    assert.equal(harness.upstreamRequests[0].pathname, '/dealer/sale');
    assert.deepEqual(harness.upstreamRequests[0].searchParams, {
      secretKey: 'form-secret',
      toUserId: '456',
      coins: '25'
    });
  } finally {
    await harness.close();
  }
});

test('does not expose dealer as a public app route', async () => {
  const harness = await createHarness();

  try {
    const response = await fetch(`${harness.proxyBaseUrl}/dealer/account?secretKey=test`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.deepEqual(body, {
      code: 404,
      data: null,
      message: 'Unsupported app'
    });
    assert.equal(harness.upstreamRequests.length, 0);
  } finally {
    await harness.close();
  }
});

test('returns unsupported app for unknown app names', async () => {
  const harness = await createHarness();

  try {
    const response = await fetch(`${harness.proxyBaseUrl}/unknown/account?secretKey=test`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.deepEqual(body, {
      code: 404,
      data: null,
      message: 'Unsupported app'
    });
    assert.equal(harness.upstreamRequests.length, 0);
  } finally {
    await harness.close();
  }
});
