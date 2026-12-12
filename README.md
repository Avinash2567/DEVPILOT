# DevPilot

DevPilot is an AI-powered codebase assistant that connects to your GitHub repositories, indexes source code into PostgreSQL (`pgvector`), and streams citation-backed architectural answers via Google Gemini and Spring AI.

## Architecture

- **Database (`docker-compose.yml`, `docker/postgres/init-extensions.sql`)**: PostgreSQL 16 with `pgvector`, `hstore`, and `uuid-ossp` extensions on host port `5435` (`devpilot-postgres`).
- **Backend (`backend/backend/`)**: Java 21, Spring Boot `4.2.0`, Spring Security (GitHub OAuth2 + HTTP-only JWT cookie), JPA/Hibernate, and Spring AI `2.1.0` configured for Gemini's OpenAI-compatible API (`gemini-2.5-flash` chat + `gemini-embedding-001` embeddings) with SSE streaming (`citations`, `token`, `done`).
- **Frontend (`Client/`)**: Next.js `16.5.1` (App Router, TypeScript), Tailwind CSS v4, `shadcn/ui`, `@tanstack/react-query`, and `react-markdown` + `remark-gfm` for streaming Markdown responses and expandable file/line citations.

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
