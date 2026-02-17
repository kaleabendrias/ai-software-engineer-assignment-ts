import { HttpClient } from "../src/httpClient";
import { OAuth2Token } from "../src/tokens";
import { describe, test, expect } from "vitest";

describe("HttpClient OAuth2 behavior", () => {
  // --- Core bug reproduction tests ---

  test("api=true sets Authorization header when token is valid", () => {
    const c = new HttpClient();
    c.oauth2Token = new OAuth2Token("ok", Math.floor(Date.now() / 1000) + 3600);

    const resp = c.request("GET", "/me", { api: true });

    expect(resp.headers.Authorization).toBe("Bearer ok");
  });

  test("api=true refreshes when token is missing (null)", () => {
    const c = new HttpClient();
    c.oauth2Token = null;

    const resp = c.request("GET", "/me", { api: true });

    expect(resp.headers.Authorization).toBe("Bearer fresh-token");
  });

  test("api=true refreshes when token is a plain object", () => {
    // KEY BUG CASE: a plain object is truthy but not an OAuth2Token instance,
    // so the original condition skipped the refresh entirely.
    const c = new HttpClient();
    c.oauth2Token = { accessToken: "stale", expiresAt: 0 };

    const resp = c.request("GET", "/me", { api: true });

    expect(resp.headers.Authorization).toBe("Bearer fresh-token");
  });

  test("api=true refreshes when token is an expired OAuth2Token", () => {
    const c = new HttpClient();
    c.oauth2Token = new OAuth2Token("expired-tok", 0); // expiresAt=0 → expired

    const resp = c.request("GET", "/me", { api: true });

    expect(resp.headers.Authorization).toBe("Bearer fresh-token");
  });

  // --- Plain object edge cases (all must trigger refresh) ---

  test("api=true refreshes when token is an empty plain object", () => {
    const c = new HttpClient();
    c.oauth2Token = {};

    const resp = c.request("GET", "/me", { api: true });

    expect(resp.headers.Authorization).toBe("Bearer fresh-token");
  });

  test("api=true refreshes plain object even with far-future expiresAt", () => {
    // Plain objects should always be replaced, regardless of their fields.
    const c = new HttpClient();
    c.oauth2Token = { accessToken: "stale", expiresAt: 999999999999 };

    const resp = c.request("GET", "/me", { api: true });

    expect(resp.headers.Authorization).toBe("Bearer fresh-token");
  });

  // --- Non-API requests must never attach Authorization ---

  test("api=false does not attach Authorization header", () => {
    const c = new HttpClient();
    c.oauth2Token = new OAuth2Token("ok", Math.floor(Date.now() / 1000) + 3600);

    const resp = c.request("GET", "/public", { api: false });

    expect(resp.headers.Authorization).toBeUndefined();
  });

  test("no opts does not attach Authorization header", () => {
    const c = new HttpClient();
    c.oauth2Token = new OAuth2Token("ok", Math.floor(Date.now() / 1000) + 3600);

    const resp = c.request("GET", "/public");

    expect(resp.headers.Authorization).toBeUndefined();
  });

  // --- Behavioral integrity: method, path, and custom headers preserved ---

  test("returns correct method and path", () => {
    const c = new HttpClient();
    const resp = c.request("POST", "/data");

    expect(resp.method).toBe("POST");
    expect(resp.path).toBe("/data");
  });

  test("preserves custom headers alongside Authorization", () => {
    const c = new HttpClient();
    c.oauth2Token = new OAuth2Token("ok", Math.floor(Date.now() / 1000) + 3600);

    const resp = c.request("GET", "/me", {
      api: true,
      headers: { "X-Custom": "value" },
    });

    expect(resp.headers.Authorization).toBe("Bearer ok");
    expect(resp.headers["X-Custom"]).toBe("value");
  });
});