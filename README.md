# DevPilot

DevPilot is an AI-powered codebase assistant that connects to your GitHub repositories, indexes source code into PostgreSQL (`pgvector`), and streams citation-backed architectural answers via Google Gemini and Spring AI.

## Architecture

- **Database (`docker-compose.yml`, `docker/postgres/init-extensions.sql`)**: PostgreSQL 16 with `pgvector`, `hstore`, and `uuid-ossp` extensions on host port `5435` (`devpilot-postgres`).
- **Backend (`backend/backend/`)**: Java 21, Spring Boot `4.2.0`, Spring Security (GitHub OAuth2 + HTTP-only JWT cookie), JPA/Hibernate, and Spring AI `2.1.0` configured for Gemini's OpenAI-compatible API (`gemini-3.5-flash-lite` chat + `gemini-embedding-001` embeddings) with direct `RestClient` SSE streaming (`citations`, `token`, `done`).
- **Frontend (`Client/`)**: Next.js `16.5.1` (App Router, TypeScript), Tailwind CSS v4, `shadcn/ui`, `@tanstack/react-query`, and `react-markdown` + `remark-gfm` for streaming Markdown responses and expandable file/line citations.

### System Flow

```mermaid
flowchart LR
    Browser["Browser<br/>Next.js 16 / React 19<br/>Client on port 3000"]
    GitHub["GitHub App<br/>OAuth2 and repository API"]
    Backend["Spring Boot 4.2 backend<br/>backend/backend on port 8080<br/>SecurityConfig ASYNC + ERROR dispatchers"]
    Embeddings["EmbeddingConfig"]
    Indexing["IndexingService"]
    Chat["ChatService<br/>direct RestClient SSE"]
    Postgres["PostgreSQL 16 + pgvector<br/>host port 5435"]
    Gemini["Google Gemini<br/>gemini-embedding-001<br/>gemini-3.5-flash-lite"]

    Browser -->|"OAuth, REST, SSE"| Backend
    Backend -->|"GitHub OAuth/API"| GitHub
    Backend --> Security["Spring Security<br/>JWT cookie + OAuth2"]
    Backend --> Embeddings
    Embeddings -->|"embed source/query"| Gemini
    Embeddings --> Postgres
    Backend --> Indexing
    Indexing -->|"fetch and chunk code"| GitHub
    Indexing -->|"store vectors"| Postgres
    Backend --> Chat
    Chat -->|"top-k retrieval"| Postgres
    Chat -->|"chat completions SSE"| Gemini
    Browser <-->|"HTTP/SSE"| Chat
```

## Required Keys & Configuration

1. **GitHub OAuth App**
   - Authorization callback URL: `http://localhost:8080/login/oauth2/code/github`
   - Required credentials: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
2. **Google Gemini API Key**
   - Required credential: `GEMINI_API_KEY`
3. **Environment Files**
   - Backend template: [`backend/backend/.env.example`](backend/backend/.env.example) -> populate [`backend/backend/.env`](backend/backend/.env) (gitignored) with your real `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GEMINI_API_KEY`.
   - Frontend: [`Client/.env.local`](Client/.env.local) (gitignored) with:
     ```env
     NEXT_PUBLIC_API_URL=http://localhost:8080
     ```

## Startup (3 Terminals)

### Terminal 1 — PostgreSQL + pgvector
```powershell
docker compose up -d
```

### Terminal 2 — Spring Boot Backend (`http://localhost:8080`)
```powershell
cd backend\backend
Get-Content .env | ForEach-Object {
  if ($_ -match '^\s*([^#=]+)=(.*)$') {
    [Environment]::SetEnvironmentVariable($matches[1].Trim(), $matches[2].Trim(), 'Process')
  }
}
.\mvnw.cmd spring-boot:run
```

### Terminal 3 — Next.js Frontend (`http://localhost:3000`)
```powershell
cd Client
npm run dev
```
