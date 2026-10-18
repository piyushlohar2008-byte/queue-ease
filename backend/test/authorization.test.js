import test from "node:test";
import assert from "node:assert/strict";
import { authorizeRoles } from "../src/middleware/auth.middleware.js";

function responseHarness() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test("visitor-only token role gate rejects authenticated staff and admin roles", () => {
  for (const role of ["STAFF", "ORGANIZATION_ADMIN", "PLATFORM_ADMIN"]) {
    const response = responseHarness();
    let continued = false;
    authorizeRoles("VISITOR")({ user: { role } }, response, () => { continued = true; });
    assert.equal(response.statusCode, 403, `${role} must be forbidden`);
    assert.equal(continued, false);
  }
});

test("visitor-only token role gate permits visitors", () => {
  const response = responseHarness();
  let continued = false;
  authorizeRoles("VISITOR")({ user: { role: "VISITOR" } }, response, () => { continued = true; });
  assert.equal(continued, true);
  assert.equal(response.statusCode, null);
});
