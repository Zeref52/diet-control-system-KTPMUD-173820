# TEST REPORT – DIET CONTROL SYSTEM

## 1. API Performance Benchmark

### 1.1. Health Check Endpoint

- **Tool:** Autocannon 9.0.0
- **Endpoint:** GET /health
- **Environment:** GitHub Codespaces (local development)

**Benchmark configuration:**
- Connections: 5
- Duration: 5 seconds
- Pipelining: 1

**Results:**

| Metric | Result |
|---|---:|
| Average latency | 0.46 ms |
| p99 latency | 3 ms |
| Maximum latency | 22 ms |
| Average throughput | 5,114.2 requests/second |
| Total requests | Approximately 26,000 |
| Non-2xx responses | 0 |

**Conclusion:**

The health check endpoint responded successfully during the benchmark. No non-2xx responses were observed.

The global rate limiter was excluded from `/health` to support monitoring. Rate limiting remains enabled for business APIs.

**Note:** This is a short local benchmark. Results do not represent production capacity or a formal stress test.
## 2. Security Testing

### 2.1. JWT Authentication

| Test case | Expected result | Actual result | Status |
|---|---|---|---|
| Request without token | 401 UNAUTHORIZED | UNAUTHORIZED | PASS |
| Request with invalid token | 401 INVALID_TOKEN | INVALID_TOKEN | PASS |
| Request with valid token | 200 OK | 200 OK | PASS |

### 2.2. Authorization and Database Access

- Authenticated request to `GET /api/goals` succeeded.
- JWT user identity was accepted by the API.
- PostgreSQL returned the corresponding user's goal data.

**Conclusion:** The tested JWT authentication scenarios passed successfully.