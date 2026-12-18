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
- **Execution:** GitHub Actions
- **Latest verified commit:** `c1b1894`
- **Run date:** December 16, 2026

### 2.2. Test Results

| Metric | Result |
|---|---:|
| Test suites passed | 6/6 |
| Tests passed | 96/96 |
| Tests failed | 0 |
| Statements coverage | 80.96% |
| Branches coverage | 74.59% |
| Functions coverage | 88.07% |
| Lines coverage | 81.64% |

**Test suites:**

| Test file | Tests |
|---|---:|
| account-and-pages.test.js | 23 |
| components.test.js | 6 |
| custom-foods.test.js | 7 |
| integration.test.js | 20 |
| nutrition.unit.test.js | 18 |
| personal-plan.test.js | 22 |
| **Total** | **96** |

**Conclusion:**

All 96 automated backend tests passed across 6 test suites. The backend achieved 81.64% line coverage and 80.96% statement coverage.

### 2.3. CI Verification

- **Platform:** GitHub Actions
- **Workflow run:** [Backend and Frontend CI](https://github.com/Zeref52/diet-control-system-KTPMUD-173820/actions/runs/49707550130)
- **Backend job:** Success
- **Frontend job:** Success

The CI workflow completed successfully for the verified commit.

## 3. Security Testing

### 3.1. JWT Authentication

| Test case | Expected result | Actual result | Status |
|---|---|---|---|
| Request without token | 401 UNAUTHORIZED | UNAUTHORIZED | PASS |
| Request with invalid token | 401 INVALID_TOKEN | INVALID_TOKEN | PASS |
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
- All 96 automated backend tests passed.
- Backend line coverage reached 81.64%.
- GitHub Actions CI completed successfully.
- Tested JWT authentication and authorization scenarios passed.
- Demo account was prepared for application demonstration.

**Overall result:** PASS for the verified automated test run and the security scenarios listed in this report.

**Verification note:** Automated test and coverage figures correspond to the GitHub Actions run on December 16, 2026. They should not be interpreted as results from a new test execution on the report editing date.
