# Comment handler service — Multi-Platform Comment System

> Built as a take-home exercise for a backend engineering role (company name replaced with "Org"). Auth, token storage and background retries are out of scope and are noted where they would go.

A comment retrieval + reply system for a social media scheduling API, supporting
multiple platforms (Twitter/X, Instagram, LinkedIn, Facebook) behind a single
consistent interface.

## Quick start

```bash
npm install
npm run build      # type-check + compile
npm test           # runs the test suite (no real DB or network needed)
npm run dev         # starts the API (requires DATABASE_URL env var pointing at Postgres)
```

Database schema: `db/schema.sql` (plain SQL, run against a Postgres instance).

## Requirements covered

- **Retrieve comments for a published post** — `GET /api/posts/:postId/comments`
- **Reply to a comment** — `POST /api/comments/:commentId/replies`
- **Support multiple social platforms** — `PlatformCommentProvider` adapter interface,
  one implementation per platform, selected by `PlatformAdapterFactory`
- **REST API** — Express, see `src/routes/comments.routes.ts`

## API responses

| Endpoint | Status | Meaning |
| --- | --- | --- |
| `GET /api/posts/:postId/comments` | 200 | Comments for the post (from the local cache, or re-synced with `?refresh=true`) |
| | 404 | Post not found |
| `POST /api/comments/:commentId/replies` | 201 | Reply posted to the platform and stored |
| | 202 | Reply accepted and stored as `pending_reply`; the platform was rate-limited or temporarily down, so it will be retried |
| | 400 | Missing or empty `body`, or longer than 2,000 characters |
| | 404 | Comment not found |
| | 409 | The parent comment hasn't synced to its platform yet, so there is nothing to reply to there |
| | 502 | The platform rejected the reply; stored as `failed` |

## Architecture

```
Route (comments.routes.ts)
   → CommentService (business logic, platform-agnostic)
       → CommentRepository (DB access — interface + Postgres implementation)
       → PlatformAdapterFactory → PlatformCommentProvider (per-platform API calls)
```

**Why an adapter/strategy pattern for platforms:** the prompt says the system
"is expected to support more [platforms] in the future." Every platform has a
different auth model, payload shape, and even a different notion of "reply"
(see the LinkedIn adapter's comment for one concrete example: LinkedIn replies
are posted against the _post_, not the _comment_, unlike Twitter/Instagram).
Isolating that per-platform variance behind one interface means adding
platform #5 is "write one new adapter class," not "touch the service, the
routes, and the DB layer."

**Why comments are mirrored into our own Postgres table rather than always
fetched live:** two reasons. First, latency and rate limits — every platform
API has aggressive rate limits, and a busy user could have hundreds of
comments across dozens of posts; hitting the live API on every page load
isn't viable. Second, we need somewhere to store _our own_ outgoing replies
with a status (`pending_reply` / `synced` / `failed`) so the UI can show
"reply sending..." and retry failures, which live platform data alone can't
represent. `GET .../comments` serves from this local cache by default and
takes an optional `?refresh=true` to force a live re-sync first.

**Why the reply flow writes a `pending_reply` row before calling the
platform:** if the process crashes or times out mid-call, we still have a
durable record that the user tried to send this reply, instead of silently
losing it. `CommentService.replyToComment` writes pending → calls the
platform → reconciles to `synced` or `failed` depending on the outcome.

**Why raw SQL via `pg` instead of an ORM:** the comment/reply model is small
and the queries (threaded lookups, upsert-on-conflict for sync) are simple
enough that an ORM's abstraction cost outweighs the benefit here, and it
keeps the take-home dependency-light. `CommentRepository` is an interface
specifically so this choice is swappable without touching `CommentService` —
see `tests/fakes/InMemoryCommentRepository.ts` for a second implementation
used purely for fast, DB-free unit tests.

**Threading:** `comments.parent_comment_id` self-references, modeling one
level of reply nesting. This matches what all four target platforms actually
expose through their public APIs (see the "Assumptions" section).

## Assumptions

Documented per the prompt's request, since real requirements were intentionally left open:

1. **Auth is out of scope.** Real implementation would have middleware attach
   an authenticated user to `req`, and both `getComments` and
   `replyToComment` would check that the post/comment actually belongs to
   that user before acting. I've left this out to keep focus on the comment
   system itself, and noted the omission directly in the route file.
2. **One level of reply threading**, not arbitrary nesting. Twitter, Instagram,
   LinkedIn, and Facebook's public comment APIs all effectively flatten
   deeper threads server-side; modeling deeper nesting than the platforms
   themselves support would add complexity with no real payoff.
3. **Live platform calls are stubbed**, not real HTTP requests — I don't have
   API credentials for four platforms for a take-home exercise. Each adapter
   documents exactly where a real call would go and what would change (an
   OAuth token from a `TokenStore`, real endpoint URLs, real payload
   parsing). The interface and calling code are written as if the calls were
   real, so swapping in real HTTP calls doesn't change any other file.
4. **Sync is on-demand (`?refresh=true`), not scheduled or webhook-driven.**
   A production system would likely add both — polling for platforms
   without webhook support, and webhook consumption for platforms that
   have it (e.g. Instagram) — but that's a separate background-job system
   outside this exercise's scope.
5. **Retry policy is simplified.** Non-retryable platform errors mark the
   reply `failed` immediately; retryable ones (rate limits, transient 5xx)
   are left as `pending_reply` for a background retry job to pick up, but
   that job itself isn't implemented here — just the state that would let it
   work.

## Testing

`tests/commentService.test.ts` covers the core business logic — the
not-found paths, the local-cache-by-default behavior, cross-platform
resolution, and both the success and failure paths of the reply flow —
against an in-memory fake repository (`tests/fakes/InMemoryCommentRepository.ts`),
so the suite runs in a couple seconds with no real database or network
required. All 7 tests pass; the project also type-checks and builds cleanly
(`npm run build`).

## How I used AI tools

I used Claude to help scaffold repetitive boilerplate — the Express
route/error-handling wiring, the in-memory fake repository, and some of the
test cases — and to sanity-check the API's REST conventions and error-status
choices against common practice. The architecture itself (adapter pattern
for platforms, the sync/cache strategy, the pending→synced/failed reply
state machine, the schema) reflects decisions from my own backend/event-driven
systems experience (e.g. building event-driven trading/exchange-integration
workflows at Coindex). I reviewed, ran, and adjusted all generated code
myself — every file here compiles and the full test suite passes locally.
