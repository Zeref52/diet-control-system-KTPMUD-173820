# TEST REPORT – DIET CONTROL SYSTEM

## 1. API Performance Benchmark

### 1.1. Health Check Endpoint

- **Tool:** Autocannon 9.0.0
- **Endpoint:** `GET /health`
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

## 2. Automated Backend Testing

### 2.1. Test Environment

- **Framework:** Jest
- **HTTP testing:** Supertest
- **Database:** PostgreSQL
- **Execution:** `npm test` (Node.js 22, PostgreSQL 16, TZ Asia/Ho_Chi_Minh)
- **Run date:** December 29, 2026

### 2.2. Test Results

| Metric | Result |
|---|---:|
| Test suites passed | 7/7 |
| Tests passed | 105/105 |
| Tests failed | 0 |
| Statements coverage | 82.19% |
| Branches coverage | 76.27% |
| Functions coverage | 89.40% |
| Lines coverage | 82.88% |

**Test suites:**

| Test file | Tests |
|---|---:|
| account-and-pages.test.js | 25 |
| components.test.js | 6 |
| custom-foods.test.js | 7 |
| data-isolation.test.js | 6 |
| integration.test.js | 21 |
| nutrition.unit.test.js | 18 |
| personal-plan.test.js | 22 |
| **Total** | **105** |

**Conclusion:**

All 105 automated backend tests passed across 7 test suites. The backend achieved 82.88% line coverage and 82.19% statement coverage.

### 2.3. CI Verification

- **Platform:** GitHub Actions
- **Workflow runs:** https://github.com/Zeref52/diet-control-system-KTPMUD-173820/actions
- **Backend job:** Success
- **Frontend job:** Success

The same tests run on every Pull Request with PostgreSQL 16.

## 3. Security Testing

### 3.1. JWT Authentication

| Test case | Expected result | Actual result | Status |
|---|---|---|---|
| Request without token | 401 UNAUTHORIZED | UNAUTHORIZED | PASS |
| Request with invalid token | 401 INVALID_TOKEN | INVALID_TOKEN | PASS |
| Request with a revoked token (password changed) | 401 SESSION_REVOKED | SESSION_REVOKED | PASS |
| Request with valid token | 200 OK | 200 OK | PASS |

### 3.2. Authorization and Database Access

- Authenticated request to `GET /api/goals` succeeded.
- JWT user identity was accepted by the API.
- PostgreSQL returned the corresponding user's goal data.

**Conclusion:** The tested JWT authentication and authorization scenarios passed successfully.

## 4. Demo Account Testing

- A demo account was created on the deployed website.
- The demo account was prepared for demonstrating the application's main features.

**Note:** The demo account and its seven-day diary data were prepared separately. This report does not include the account's email address or password.

## 5. Overall Assessment

- API health check benchmark completed successfully.
- All 105 automated backend tests passed.
- Backend line coverage reached 82.88%.
- GitHub Actions CI completed successfully.
- Tested JWT authentication and authorization scenarios passed.
- Demo account was prepared for application demonstration.

**Overall result:** PASS for the verified automated test run and the security scenarios listed in this report.

**Verification note:** Automated test and coverage figures come from the run on December 29, 2026. The previous version of this report recorded 96 tests on December 16, 2026.
