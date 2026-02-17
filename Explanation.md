# Explanation

## 1. What was the bug?

In `src/httpClient.ts`, the `request()` method's token-refresh condition failed to handle the case where `oauth2Token` is a plain object (i.e. `Record<string, unknown>`) rather than an `OAuth2Token` instance.

The original condition was:

```typescript
if (
  !this.oauth2Token ||
  (this.oauth2Token instanceof OAuth2Token && this.oauth2Token.expired)
)
```

When `oauth2Token` is a plain object like `{ accessToken: "stale", expiresAt: 0 }`:

- `!this.oauth2Token` evaluates to `false` (plain objects are truthy).
- `this.oauth2Token instanceof OAuth2Token` evaluates to `false`.

So the entire condition is `false`, `refreshOAuth2()` is never called, and no `Authorization` header is set.

## 2. Why did it happen?

The `TokenState` type is defined as `OAuth2Token | Record<string, unknown> | null`. The condition only handled two of the three variants (`null` and `OAuth2Token`), but not the plain-object case. The `instanceof` guard combined with the truthiness check created a logical gap: a truthy value that isn't an `OAuth2Token` instance silently skips the refresh.

## 3. Why does your fix actually solve it?

The fix changes the condition to:

```typescript
if (
  !this.oauth2Token ||
  !(this.oauth2Token instanceof OAuth2Token) ||
  this.oauth2Token.expired
)
```

This correctly refreshes in all three cases:

- `null` → `!this.oauth2Token` is `true` → refreshes.
- Plain object → `!(this.oauth2Token instanceof OAuth2Token)` is `true` → refreshes.
- Expired `OAuth2Token` → `this.oauth2Token.expired` is `true` → refreshes.
- Valid `OAuth2Token` → all three checks are `false` → uses the existing token.

## 4. What's one realistic case / edge case your tests still don't cover?

The tests don't cover a race condition where a token expires between the expiry check and the `asHeader()` call. In a real system with short-lived tokens and concurrent requests, the token could pass the `expired` check but become expired by the time it's used, leading to a request with a stale `Authorization` header.
