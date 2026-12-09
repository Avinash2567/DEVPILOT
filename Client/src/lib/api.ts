export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

export const GITHUB_OAUTH_URL = `${API_BASE_URL}/oauth2/authorization/github`;

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

export interface User {
  id: string;
  githubId: number;
  githubUsername: string;
  displayname: string;
  avatarUrl: string | null;
  tokenScopes: string | null;
  createdAt: string;
}

export type IndexStatus = "NOT_INDEXED" | "INDEXING" | "INDEXED" | "FAILED";

export interface Repository {
  id: string;
  githubRepoId: number;
  name: string;
  fullName: string;
  description: string | null;
  htmlUrl: string | null;
  defaultBranch: string | null;
  language: string | null;
  isPrivate: boolean;
  stargazersCount: number | null;
  indexStatus: IndexStatus;
  lastSyncedAt: string | null;
  lastIndexedAt: string | null;
  createdAt: string;
}

export interface IndexStatusResponse {
  repositoryId: string;
  indexStatus: IndexStatus;
  lastIndexedAt: string | null;
  chunkCount: number;
}

export interface Citation {
  filePath: string;
  startLine: number;
  endLine: number;
  snippet: string;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  citationsJson: string | null;
  createdAt: string;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
  const headers = new Headers(options.headers);

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  let payload: ApiResponse<T> | null = null;
  const contentType = response.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    payload = (await response.json()) as ApiResponse<T>;
  }

  if (!response.ok || !payload?.success) {
    const message =
      payload?.message || `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status);
  }

  return payload.data;
}

export async function fetchRepositories(): Promise<Repository[]> {
  return apiFetch<Repository[]>("/api/repositories");
}

export async function syncRepositories(): Promise<Repository[]> {
  return apiFetch<Repository[]>("/api/repositories/sync", {
    method: "POST",
  });
}

export async function fetchRepositoryById(id: string): Promise<Repository> {
  return apiFetch<Repository>(`/api/repositories/${id}`);
}

export async function triggerRepositoryIndex(id: string): Promise<Repository> {
  return apiFetch<Repository>(`/api/repositories/${id}/index`, {
    method: "POST",
  });
}

export async function fetchIndexStatus(
  id: string
): Promise<IndexStatusResponse> {
  return apiFetch<IndexStatusResponse>(`/api/repositories/${id}/index/status`);
}

export async function fetchChatSessions(
  repoId: string
): Promise<ChatSession[]> {
  return apiFetch<ChatSession[]>(`/api/repositories/${repoId}/sessions`);
}

export async function createChatSession(repoId: string): Promise<ChatSession> {
  return apiFetch<ChatSession>(`/api/repositories/${repoId}/sessions`, {
    method: "POST",
  });
}

export async function fetchSessionMessages(
  sessionId: string
): Promise<ChatMessage[]> {
  return apiFetch<ChatMessage[]>(`/api/sessions/${sessionId}/messages`);
}

export async function deleteChatSession(sessionId: string): Promise<void> {
  return apiFetch<void>(`/api/sessions/${sessionId}`, {
    method: "DELETE",
  });
}
