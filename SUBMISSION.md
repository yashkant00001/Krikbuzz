# Krikbuzz Live — Submission Notes

## Project overview

Krikbuzz Live is a mobile-first live cricket match centre featuring continuous match simulation, real-time score updates, fan predictions, leaderboards, chat and an AI-powered match assistant.

## Run locally

```bash
npm install
npm run db:generate
npm run db:migrate
npm run dev
```

Configure PostgreSQL and environment variables as described in README.md.

## Verification results

| Test | Result |
| --- | --- |
| Automated tests | 10/10 passed |
| Production frontend build | Passed |
| Concurrent WebSocket clients | 50/50 |
| Maximum local arrival spread | 3 ms |
| Missed-ball replay | Passed |
| Signup and Bearer authentication | Passed |
| Admin-only simulation | Passed |
| Prediction submission | Passed |
| Abusive chat rejection | HTTP 422 |
| Unsupported player statistics rejection | Passed |
| Redis multi-instance delivery | Locally verified |

## Demonstration walkthrough

1. Watch the live scoreboard and ball-by-ball commentary.
2. Create an account and sign in.
3. Submit a prediction and observe the leaderboard.
4. Open another browser window to demonstrate real-time chat.
5. Disconnect and reconnect to demonstrate missed-ball replay.
6. Ask for the current score and unavailable player statistics.
7. Demonstrate the admin-only simulation endpoint.

## Engineering

- React, TypeScript and Vite frontend.
- Node.js and Express backend.
- PostgreSQL with Prisma ORM.
- WebSocket communication and Redis pub/sub.
- Gemini-powered commentary, moderation and question classification.
- Docker-based deployment configuration.

## Test commands

```bash
npm test
npm run build
```

## Known limitations

- Hosted performance and persistence require separate verification.
- Successful Gemini commentary generation for every delivery depends on provider availability and rate limits.
- Authenticated API integration was tested manually; automated tests use an isolated in-memory server.
- Background push notifications are not implemented.

## Scaling approach

For larger audiences, use multiple WebSocket server instances behind a load balancer, Redis pub/sub for event distribution, PostgreSQL for durable storage, and a single active match simulator. Further capacity testing and infrastructure optimization are required before supporting 100,000 concurrent users.