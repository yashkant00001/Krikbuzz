
# Krikbuzz Live — Architecture

## 1. System Overview

Krikbuzz Live is a mobile-first, real-time cricket application built using a monorepo architecture.

## 2. Architecture Diagram

```mermaid
flowchart TD
    A[React and TypeScript Frontend] <-->|REST API and WebSocket| B[Node.js API Server]
    C[Match Simulator] --> B
    B <-->|Prisma ORM| D[(PostgreSQL)]
    B <-->|Pub/Sub| E[(Redis)]
    B <-->|AI Requests| F[Gemini AI]
```

## 3. Technology Stack

- Frontend: React, TypeScript and Vite
- Backend: Node.js
- Database: PostgreSQL and Prisma ORM
- Real-time communication: WebSockets
- Distributed messaging: Redis
- AI integration: Gemini AI
- Deployment: Docker and Render

## 4. Data Model

| Entity | Responsibility |
|---|---|
| User | Account details and FAN or ADMIN role |
| Session | Authentication sessions |
| Ball | Sequenced match deliveries |
| Prediction | Fan predictions and scoring |
| Chat Message | Match chat history |

## 5. Real-Time Data Flow

1. The simulator generates a delivery every three seconds while running.
2. The backend assigns a sequence number and updates match state.
3. Deliveries are persisted when PostgreSQL is configured.
4. WebSocket clients receive live match updates.
5. Reconnecting clients request missed deliveries using sequence numbers.
6. Redis supports cross-instance event distribution when configured.

## 6. Authentication and Security

- Password hashing using bcrypt.
- Bearer token and session-based authentication.
- Role-based access control.
- Admin-only manual simulation.
- Chat rate limiting and moderation.
- Environment variables for sensitive credentials.

## 7. AI Integration

Gemini AI supports ball commentary, match questions and chat moderation.
Match answers are grounded in recorded match information.
Commentary generation runs asynchronously to avoid blocking live deliveries.

## 8. Architectural Trade-offs

- WebSockets provide efficient real-time communication but require connection management.
- PostgreSQL provides persistence and consistency with additional infrastructure requirements.
- Redis enables distributed messaging but introduces another service dependency.
- External AI services introduce latency, cost and quota limitations.
- Free hosting reduces deployment cost but does not guarantee continuous availability.

## 9. Scalability

Future scaling would use multiple API instances behind a load balancer, shared PostgreSQL storage, Redis Pub/Sub and a single coordinated match simulator.

Further load testing is required before claiming support for 100,000 concurrent users.

## 10. Verification and Limitations

- 10 out of 10 automated tests passed locally.
- 50 simultaneous local WebSocket clients tested successfully.
- Production build passed.
- Hosted health and match APIs verified.
- Hosted database and AI configuration remain pending.
- Hosted authentication is currently unavailable.
- Continuous availability is limited by the free hosting plan.
