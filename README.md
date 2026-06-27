# app-proxy

Standalone backend-only Node.js proxy for Karak and Bulala/Ibulala charging APIs.

This service is intentionally separate from the Coins website, backend, wallet, users database, order flow, provider adapters, and Client Compatibility API. It does not require MongoDB, JWT auth, wallet logic, or any Coins backend process to be running.

## Public Routes

Karak:

```text
GET  /karak/account
GET  /karak/user-info
POST /karak/sale
GET  /karak/list
```

Bulala:

```text
GET  /bulala/account
GET  /bulala/user-info
POST /bulala/sale
GET  /bulala/list
```

Ibulala alias:

```text
GET  /ibulala/account
GET  /ibulala/user-info
POST /ibulala/sale
GET  /ibulala/list
```

No public route contains the upstream internal route segment.

## Internal Upstream Mapping

The clean public routes are mapped internally to the app provider endpoints:

```text
GET  /karak/account     -> GET  {KARAK_UPSTREAM_BASE_URL}/dealer/account
GET  /karak/user-info   -> GET  {KARAK_UPSTREAM_BASE_URL}/dealer/user-info
POST /karak/sale        -> POST {KARAK_UPSTREAM_BASE_URL}/dealer/sale
GET  /karak/list        -> GET  {KARAK_UPSTREAM_BASE_URL}/dealer/list

GET  /bulala/account    -> GET  {BULALA_UPSTREAM_BASE_URL}/dealer/account
GET  /bulala/user-info  -> GET  {BULALA_UPSTREAM_BASE_URL}/dealer/user-info
POST /bulala/sale       -> POST {BULALA_UPSTREAM_BASE_URL}/dealer/sale
GET  /bulala/list       -> GET  {BULALA_UPSTREAM_BASE_URL}/dealer/list
```

`/ibulala/*` uses the same upstream base URL as `/bulala/*`.

## secretKey Handling

The proxy accepts the customer-provided `secretKey` from:

1. Query string: `?secretKey=xxx`
2. Headers: `secretKey`, `secret-key`, `x-secret-key`, `api-token`

Priority is query string first, then headers. The proxy forwards the value only to the upstream app as a query parameter:

```text
secretKey=xxx
```

The proxy does not store, replace, print, or intentionally log `secretKey`.

## Request Behavior

`GET /:app/account`

Required input:

```text
secretKey
```

Forwards:

```text
GET /dealer/account?secretKey=...
```

`GET /:app/user-info`

Required input:

```text
secretKey
userId
```

If `userId` is missing:

```json
{
  "code": 400,
  "data": null,
  "message": "userId is required"
}
```

Forwards:

```text
GET /dealer/user-info?secretKey=...&userId=...
```

`POST /:app/sale`

Required input:

```text
secretKey
toUserId
coins
```

`toUserId` and `coins` can come from query parameters, JSON body, or `application/x-www-form-urlencoded` body. Query parameters take priority over body fields.

If `toUserId` is missing:

```json
{
  "code": 400,
  "data": null,
  "message": "toUserId is required"
}
```

If `coins` is missing or not positive:

```json
{
  "code": 400,
  "data": null,
  "message": "coins must be a positive number"
}
```

Forwards:

```text
POST /dealer/sale?secretKey=...&toUserId=...&coins=...
```

`GET /:app/list`

Required input:

```text
secretKey
```

Optional input:

```text
page, default 1
```

Forwards:

```text
GET /dealer/list?secretKey=...&page=...
```

Unknown apps return:

```json
{
  "code": 404,
  "data": null,
  "message": "Unsupported app"
}
```

## Response Handling

- Upstream JSON responses are returned as JSON with the upstream HTTP status code.
- Non-JSON upstream responses return:

```json
{
  "code": 500,
  "data": null,
  "message": "Invalid upstream response"
}
```

- Timeout or network failure returns:

```json
{
  "code": 500,
  "data": null,
  "message": "Upstream request failed"
}
```

## Security And Logging

- Uses `helmet`.
- Uses `express-rate-limit`.
- Default upstream timeout is `180000` ms.
- Only known apps are accepted: `karak`, `bulala`, `ibulala`.
- Only known routes are implemented.
- Request-provided upstream URLs are never accepted.
- Upstream base URLs only come from environment variables.
- Access logs include only method, path without query string, status code, duration, and client IP.
- Query string, request body, and secret-bearing headers are not logged.
- Stack traces and full upstream URLs are not returned to clients.

## Environment

Copy `.env.example` to `.env` and adjust if needed:

```env
PORT=5055
NODE_ENV=production
REQUEST_TIMEOUT_MS=180000

KARAK_UPSTREAM_BASE_URL=https://api.karakchat.com
BULALA_UPSTREAM_BASE_URL=https://api.ibulala.com

RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=300
```

## Install And Run

```bash
npm install
npm run start
```

Development:

```bash
npm run dev
```

Syntax check:

```bash
npm run check
```

Tests:

```bash
npm test
```

## PM2 Deployment

`ecosystem.config.js`:

```js
module.exports = {
  apps: [
    {
      name: 'app-proxy',
      script: 'src/server.js',
      cwd: '/root/app-proxy',
      env: {
        NODE_ENV: 'production'
      }
    }
  ]
};
```

Commands:

```bash
npm install
npm run start
pm2 start ecosystem.config.js
pm2 save
```

For PM2-only production start:

```bash
pm2 start ecosystem.config.js
pm2 save
```

## Nginx Snippet

Place these locations before any React or frontend fallback location:

```nginx
location ^~ /karak/ {
    proxy_pass http://127.0.0.1:5055;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location ^~ /bulala/ {
    proxy_pass http://127.0.0.1:5055;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location ^~ /ibulala/ {
    proxy_pass http://127.0.0.1:5055;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Recommended sanitized access log format:

```nginx
log_format app_proxy_sanitized '$remote_addr - $remote_user [$time_local] '
                               '"$request_method $uri $server_protocol" '
                               '$status $body_bytes_sent "$http_referer" '
                               '"$http_user_agent"';

access_log /var/log/nginx/app-proxy-access.log app_proxy_sanitized;
```

Using `$uri` avoids logging the query string where `secretKey` may appear.

## Manual Tests

Account:

```bash
curl "http://localhost:5055/karak/account?secretKey=test"
```

User info:

```bash
curl "http://localhost:5055/karak/user-info?secretKey=test&userId=123"
```

Sale with query parameters:

```bash
curl -X POST "http://localhost:5055/karak/sale?secretKey=test&toUserId=123&coins=100"
```

Sale with JSON body:

```bash
curl -X POST "http://localhost:5055/karak/sale" \
  -H "content-type: application/json" \
  -H "x-secret-key: test" \
  -d '{"toUserId":"123","coins":100}'
```

Sale with form-urlencoded body:

```bash
curl -X POST "http://localhost:5055/karak/sale" \
  -H "content-type: application/x-www-form-urlencoded" \
  -H "secret-key: test" \
  -d "toUserId=123&coins=100"
```

List:

```bash
curl "http://localhost:5055/karak/list?secretKey=test&page=1"
```

Repeat the same paths with:

```text
/bulala
/ibulala
```

## Limitations

- The proxy validates only required presence and positive numeric `coins`; upstream business validation remains with the upstream app.
- The proxy intentionally does not authenticate customers beyond forwarding their own `secretKey`.
- The proxy does not store request history or customer credentials.
- Non-JSON upstream responses are treated as invalid because the public API is JSON-oriented.
