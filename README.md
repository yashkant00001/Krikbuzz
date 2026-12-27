# Krikbuzz Live

Live cricket match centre with a continuous demo simulator.

## Run locally

Install Node.js 22.12 or newer and npm, then run:

```sh
npm install
npm run dev
```

Open the Vite URL printed in the terminal, usually http://localhost:5173. The scoreboard shows the live connection status. The API listens on port 3001 by default. Keep the terminal running and use Control+C to stop it.

## Database setup

Install or start PostgreSQL and create a database named `krikbuzz`. Copy `.env.example` to `apps/api/.env` and update `DATABASE_URL` with your database connection details. Then run:

```sh
npm run db:generate
npm run db:migrate
npm run dev
```

The demo generates a delivery every three seconds. Without `DATABASE_URL`, deliveries are held in memory and reset when the API restarts. With PostgreSQL configured and migrated, deliveries persist across restarts. Each pair of simulated innings represents another T20 demo match.

The initial migration creates the match, ball, prediction and chat tables. Leaderboard points are calculated from persisted predictions and deliveries when requested.

### Persistence verification

The optional verification script requires an empty, dedicated PostgreSQL database named `krikbuzz_persistence_test` with migrations applied. Set `PERSISTENCE_TEST_DATABASE_URL` to its connection URL and run `node scripts/verify-persistence.mjs`. The script writes test records and restarts the API. It checks restored deliveries, chat, predictions and leaderboard points.

## Live feed

- `GET /api/health`
- `GET /api/matches`
- `GET /api/matches/demo` returns the scoreboard and latest sequence.
- `GET /api/matches/demo/balls?since=0` returns deliveries after the supplied sequence.
- Connect to `/ws?matchId=demo&since=0` for ordered replay followed by live `ball` messages. Reconnect with the last received sequence.

## Predictions

Fans can predict the next over using the three run buckets. Predictions lock when the over starts. Exact matches earn 10 points, adjacent buckets earn 3, and other picks earn 0. An over that never starts because the innings ends is void.

The demo can use account authentication backed by PostgreSQL. Predictions are held in memory unless PostgreSQL is configured. The initial migration includes the prediction table.

## Account authentication

Email/password authentication requires `DATABASE_URL`. After configuring it, run `npm run db:generate` and `npm run db:migrate` (or apply the migrations with Prisma) before starting the app. The account panel supports registration and login; sessions are stored as hashed tokens in PostgreSQL and delivered in an `HttpOnly`, `SameSite=Lax` cookie. Passwords are hashed with bcrypt. Authentication endpoints are under `/api/auth`.

For production, serve over HTTPS so the session cookie is marked `Secure`, and provide a persistent PostgreSQL database. Add CSRF protection and account-security features such as email verification, password reset and login throttling before exposing public registration.

## Fan chat

The match chat broadcasts messages over the existing WebSocket connection and shows the latest 50 messages. Each demo profile can submit up to five messages per ten seconds. Messages are kept in memory unless PostgreSQL is configured.

Local word filtering works without a key. To enable Gemini moderation, set `GEMINI_API_KEY` in `apps/api/.env` and optionally set `GEMINI_MODEL` to a model available to your account. The message and display name are sent to Gemini for moderation. If the provider is unavailable, the message is not published.

If using PostgreSQL, regenerate the client and run a Prisma migration after schema changes.

## Match assistant

Each delivery has a factual commentary line. When Gemini is configured, it selects from outcome-specific phrases asynchronously. Local commentary continues while the provider is busy or unavailable. Commentary choices are cached in memory and regenerated from delivery data after restart.

The Ask the Match panel answers questions from a snapshot of recorded deliveries. Supported topics include score, batting team, wickets, overs, run rate, innings totals and the latest ball. Player statistics and predictions are unavailable. Gemini can classify questions when configured, and the server formats answers from stored data. Without a key, a local classifier is used. Questions are sent to Gemini only when configured.

Run `npm test -w @krikbuzz/api` to check scoring, predictions, chat, match answers and WebSocket replay.

## Additional features

- Completed innings show three factual highlights. Gemini can rank the highlights when configured.
- Voice input is available in browsers with speech recognition support. Review the transcript before submitting.
- The production build includes a service worker and installable manifest. After the first online visit, the last saved scorecard can be viewed offline.
- Opt-in wicket notifications work while the match page is open. Background push delivery is not implemented.

## Multiple API instances

Configure the same `DATABASE_URL` and `REDIS_URL` on each instance. Run exactly one instance with `SIMULATOR_ENABLED=true` and set `SIMULATOR_ENABLED=false` on the others. Redis broadcasts deliveries, chat and prediction updates. Replicas periodically reconcile with PostgreSQL.

The optional `scripts/verify-cluster.mjs` checks cross-instance delivery with a dedicated, migrated, empty database named `krikbuzz_cluster_test`. Set `CLUSTER_TEST_DATABASE_URL` and `REDIS_URL` before running it.

## Workspace

- `apps/web` contains the React and TypeScript client.
- `apps/api` contains the Express server and Prisma schema.
- `npm run build` builds the client.

## Production hosting

Build with `npm ci`, `npm run db:generate` and `npm run build`, then start with `npm start`. The API serves the built client and WebSocket endpoint on the same port. Set `PORT` to the port provided by your host.

The included Dockerfile also builds and runs the app. Use a long-running web service that supports WebSockets. For durable data, configure `DATABASE_URL` on the host and run `npm run db:migrate` before starting the service. Optional Gemini settings are `GEMINI_API_KEY` and `GEMINI_MODEL`.

## Demo walkthrough

1. Watch the score and ball-by-ball feed update every three seconds.
2. Use the section links to open Ask the Match, Predictions or Fan chat.
3. Submit an over prediction and watch the leaderboard update as overs finish.
4. Open a second browser window to see chat messages appear in real time.
5. Ask for the current score or a player statistic to see how the assistant handles available and missing data.

## Evaluation status

| Area | Status |
| --- | --- |
| Accounts and roles | PostgreSQL-backed signup, login, hashed sessions, Bearer authentication, FAN and ADMIN roles implemented and locally tested. |
| Live feed and replay | Continuous three-second simulator, persistent sequenced deliveries and ordered WebSocket replay implemented and tested. |
| Realtime | Local 50-client WebSocket test passed with a maximum observed arrival spread of 3 ms. Redis fan-out verified across two local API instances. |
| Predictions | Authenticated submissions, over locking, duplicate prevention, scoring and leaderboard implemented and tested. |
| Fan chat | Authenticated realtime chat, rate limiting and abusive-message rejection implemented and locally tested. |
| AI features | Gemini integration, asynchronous commentary, grounded answers and moderation implemented. Live commentary updates observed; successful AI generation for every delivery is not yet verified. |
| Engineering | Production frontend build successful. All 10 automated tests passed. Authenticated API integration was tested manually. |
| Bonus | Innings highlights, offline scorecard, voice input and in-page wicket alerts implemented. Background push is not implemented. |
| Deployment | Hosted performance and persistence require separate verification. |

## API contract

Protected endpoints accept `Authorization: Bearer <token>`.

| Method | Endpoint | Request body |
| --- | --- | --- |
| GET | `/api/health` | — |
| POST | `/api/auth/signup` | `email`, `password`, `name` |
| POST | `/api/auth/login` | `email`, `password` |
| GET | `/api/matches` | — |
| GET | `/api/matches/:id/balls?since=0` | — |
| POST | `/api/matches/:id/predictions` | `innings`, `over`, `bucket` |
| GET | `/api/matches/:id/leaderboard` | — |
| POST | `/api/matches/:id/chat` | `text` |
| POST | `/api/matches/:id/ask` | `question` |
| POST | `/api/matches/:id/simulate` | ADMIN only |

Signup and login return a token and user object. Prediction buckets are `0-5`, `6-10` and `11+`.

WebSocket endpoint: `/ws?matchId=demo&since=0`.

## Automated tests

Run from the repository root:

```sh
npm test
```

Latest local verification:

- Tests: 10
- Passed: 10
- Failed: 0
- Production frontend build: Passed
- Concurrent WebSocket clients: 50/50
- Maximum observed local arrival spread: 3 ms
- Reconnect replay: Passed

The automated WebSocket tests use an isolated in-memory server. Database-backed authentication and API integration were verified manually. Local load-test results do not establish hosted end-to-end latency.