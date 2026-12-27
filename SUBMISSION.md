# Krikbuzz Live submission notes

## Run

From the repository root, run:

```sh
npm install
npm run dev
```

Open the Vite URL shown in the terminal. For PostgreSQL persistence, follow the database setup in README.md. Gemini is optional and requires an API key in `apps/api/.env`.

## Demonstration

1. Show the live scoreboard and ball-by-ball feed.
2. Open a second browser window and observe live chat.
3. Submit a prediction before the target over starts, then show the leaderboard after scoring.
4. Ask for the current score and for an unavailable player statistic.
5. Run `npm test -w @krikbuzz/api` and `npm run build`.

## Verification

- Automated tests cover scoring, prediction locking and scoring, chat delivery and limits, replay, and grounded answers.
- A local test connects 50 clients and checks delivery arrival spread.
- PostgreSQL persistence was verified with a temporary database across an API restart.
- Gemini calls require a live key and have not been verified against a live account.

## Current status

- The README documents account signup and sign in. Fan and admin roles and the admin-only simulate endpoint remain pending.
- Redis fan-out was previously verified with two local API instances. Hosted multi-instance deployment still needs verification.
- Innings summaries, an offline scorecard and voice input are implemented.
- Wicket alerts work while the page is open. Background push delivery remains pending.
- PostgreSQL persistence was previously verified with a temporary database. Verify the hosted deployment separately.
- Live Gemini commentary and moderation still need verification with a configured provider account. Local fallback behavior is available.
