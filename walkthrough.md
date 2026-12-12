# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| HTTP Security Headers | `server.ts` | 384 | Express middleware only set `Cross-Origin-Opener-Policy`, omitting `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`. | Medium | Fixed | Added iframe-safe security headers (`nosniff`, `strict-origin-when-cross-origin`, scoped `Permissions-Policy` preserving voice/screen-share). |
| Unbounded In-Memory Stores | `server.ts` | 114 | `rateLimitStore` and `emailVerificationOtpStore` never pruned expired keys, creating unbounded memory growth risk under sustained traffic. | Medium | Fixed | Added bounded caps (`5000` entries) and periodic expired-entry cleanup via `pruneTransientStores` (`setInterval(...).unref()`). |
| Email Header/Control Hygiene | `server.ts` | 652 | `/api/smtp/welcome` forwarded raw `displayName` and `username` request body strings into email template builders without server-side route clamping. | Low | Fixed | Clamped and stripped control characters (`stripHeaderControls(..., 32 / 24)`) before calling `buildWelcomeEmailContent`. |
| Unauthenticated Deep-Link Loss & Route Mismatch | `src/App.tsx`, `server.ts` | 27, 1147 | Deep links (`/davet/:code`, `/kullanici/:username`, `/sunucu/:id`) returned HTTP 404 and failed to survive authentication/onboarding transitions. | Medium | Fixed | Unified SPA and production server routing on `parseOrbitAppRoute`, storing pending targets in `sessionStorage` and consuming once authenticated. |
| Stale Firestore Rule Fallthrough on Profile Save | `src/components/OrbitProfileEditor.tsx`, `src/lib/orbitFirestore.ts` | 524, 412 | Unconditional `updateUserEconomyOrCosmetic({ showBadges })` bypassed `updateOrbitProfile` legacy fallback and threw uncaught `permission-denied` errors. | High | Fixed | Routed conditional `showBadges` inside `updateOrbitProfile` fallback chain, added token refresh retry on `permission-denied`, and added `translateOrbitFirestoreError`. |
| Live Firestore Rules Deployment | `firestore.rules` | 1 | Local `firestore.rules` updates (e.g., `showBadges` and latest schema rules) have not yet been deployed to live Firebase project `orbit-sohbet-d08fe` due to insufficient caller IAM permission (`DeployRules`). | High | Needs Follow-Up | Project owner must deploy `firestore.rules` manually via Firebase Console or `firebase deploy --only firestore:rules`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `.env.example` | `KLIPY_API_KEY`, `SMTP_PASS`, `OTP_HMAC_SECRET`, and `GEMINI_API_KEY` remain exclusively server-side via `process.env`; never prefixed with `VITE_`. |
| Server-Side Auth Verification | `server.ts` | Protected `/api/auth/*`, `/api/smtp/*`, and `/api/gifs/*` endpoints verify Firebase ID Tokens (`getAuth(adminApp).verifyIdToken`) before processing requests. |
| Email OTP Hashing & Rate Limiting | `server.ts` | 6-digit OTP codes are HMAC-SHA256 hashed (`computeEmailOtpHash`), compared via `crypto.timingSafeEqual`, limited to 5 attempts, and invalidated on single use. |
| HTML & URL Sanitization | `src/lib/orbitSmtpTemplates.ts`, `src/lib/orbitValidation.ts` | User-supplied email text is HTML-escaped (`escapeHtml`), header newlines stripped (`stripHeaderControls`), and chat/media URLs restricted to `https:` or safe `data:image/`/`data:audio/` types. |
| Firestore Access Rules | `firestore.rules` | Static analysis passes with zero rule errors; user profiles, DMs, channels, roles, and invites enforce owner/member/permission checks server-side. |

## PoC Verification

### Unbounded In-Memory OTP & Rate-Limit Stores
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unbounded Memory Growth in Rate-Limit and OTP Maps |
| Impact | Medium |
| Affected File | `server.ts:114-155, 440-455` |
| Test Scenario | Burst requests from >5,000 distinct bucket keys or unverified UIDs before entries naturally expire. |

#### How It Was Fixed
Added `pruneTransientStores` to evict expired rate-limit timestamps and expired OTP entries every 5 minutes (`.unref()` so process shutdown is unblocked) plus hard 5,000-entry eviction bounds on `checkRateLimit` and `/api/auth/send-verification-code`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | A burst of requests arrives at `checkRateLimit` or `emailVerificationOtpStore.set`. | Guard checks `size >= 5000` |
| 2 | `pruneTransientStores(now)` deletes all expired entries; if still at cap, oldest FIFO key is evicted at `server.ts:141-143` / `server.ts:443-445`. | Map size remains strictly bounded |
| 3 | Background timer sweeps expired OTP and rate-limit records every 5 minutes. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Neither transient Map in `server.ts` can grow without bound under prolonged or burst traffic.

### Welcome Email Control-Character & Length Sanitization
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Route-Level Input Clamping Before Email Rendering |
| Impact | Low |
| Affected File | `server.ts:650-660` |
| Test Scenario | `POST /api/smtp/welcome` with `{"displayName": "Test\r\nBcc: evil@example.com", "username": "long_user_name_exceeding_24_chars"}` |

#### How It Was Fixed
Applied `stripHeaderControls(..., 32)` to `displayName` and `stripHeaderControls(..., 24)` to `username` directly inside the `/api/smtp/welcome` handler before invoking `buildWelcomeEmailContent`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Authenticated request arrives at `POST /api/smtp/welcome` (`server.ts:624`). | Bearer ID token verified |
| 2 | `stripHeaderControls` strips `\r`, `\n`, control bytes, and clamps length at `server.ts:652-658`. | Header injection & oversized strings blocked |
| 3 | `buildWelcomeEmailContent` HTML-escapes values before passing to Nodemailer. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Control characters and oversized identifiers are stripped at the route boundary and HTML-escaped prior to transport.

### Profile Save Rule-Drift Fallthrough (`permission-denied`)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unhandled Firestore Permission Error Bypassing Legacy Schema Fallback |
| Impact | High |
| Affected File | `src/components/OrbitProfileEditor.tsx:510-560`, `src/lib/orbitFirestore.ts` |
| Test Scenario | Saving profile changes in `OrbitProfileEditor` against live Firestore rules where `showBadges` is not yet deployed. |

#### How It Was Fixed
Removed the separate unconditional `updateUserEconomyOrCosmetic(profile.uid, { showBadges })` write from `saveMainProfile` and passed `showBadges` conditionally through `updateOrbitProfile`'s progressive fallback ladder, backed by `getIdToken(true)` retry and `translateOrbitFirestoreError` UI feedback.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User clicks save in `OrbitProfileEditor.saveMainProfile`. | `updateOrbitProfile` executes primary write |
| 2 | If live Firestore rules deny newer optional fields (`showBadges`), `updateOrbitProfile` catches `permission-denied`, refreshes ID token, and retries `buildLegacyExtendedFallback` / `buildCoreFallback`. | Profile updates succeed cleanly |
| 3 | If write still fails (e.g., offline or blocked), `translateOrbitFirestoreError` surfaces a clear Turkish error message in UI and logs via `console.error`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Saving the user profile no longer crashes silently or fails solely due to un-deployed `showBadges` rules.
