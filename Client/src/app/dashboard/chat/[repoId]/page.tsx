"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  FileCode2,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  API_BASE_URL,
  createChatSession,
  deleteChatSession,
  fetchChatSessions,
  fetchRepositoryById,
  fetchSessionMessages,
  type ChatMessage,
  type ChatSession,
  type Citation,
  type Repository,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

interface StreamingExchange {
  sessionId: string;
  userContent: string;
  assistantContent: string;
  citations: Citation[];
}

function parseCitations(citationsJson: string | null): Citation[] {
  if (!citationsJson) return [];
  try {
    const parsed = JSON.parse(citationsJson);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Citation =>
        Boolean(item) &&
        typeof item.filePath === "string" &&
        typeof item.startLine === "number" &&
        typeof item.endLine === "number" &&
        typeof item.snippet === "string"
    );
  } catch {
    return [];
  }
}

function formatSessionTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function MarkdownContent({ content }: { content: string }) {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-foreground">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-4 text-lg font-semibold tracking-tight text-foreground first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-4 text-base font-semibold tracking-tight text-foreground first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3 text-sm font-semibold text-foreground first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="leading-relaxed text-foreground/95">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc space-y-1.5 pl-5 text-foreground/95">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1.5 pl-5 text-foreground/95">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              {children}
            </a>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-primary/50 pl-3 text-muted-foreground italic">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-lg border border-border/70">
              <table className="w-full border-collapse text-left text-xs">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-b border-border/70 bg-muted/60 px-3 py-2 font-semibold text-foreground">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-border/40 px-3 py-2 text-foreground/90">
              {children}
            </td>
          ),
          pre: ({ children }) => (
            <pre className="my-3 overflow-x-auto rounded-lg border border-border/70 bg-background/95 p-3.5 font-mono text-xs leading-relaxed text-foreground [&>code]:border-0 [&>code]:bg-transparent [&>code]:p-0 [&>code]:text-inherit">
              {children}
            </pre>
          ),
          code: ({ className, children, ...props }) => (
            <code
              className={`rounded border border-border/60 bg-muted/70 px-1.5 py-0.5 font-mono text-xs text-primary ${className ?? ""}`}
              {...props}
            >
              {children}
            </code>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function CitationList({
  citations,
  messageKey,
}: {
  citations: Citation[];
  messageKey: string;
}) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  if (citations.length === 0) return null;

  const activeCitation =
    expandedIndex !== null ? citations[expandedIndex] ?? null : null;

  return (
    <div className="mt-3 border-t border-border/50 pt-3">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <FileCode2 className="size-3.5 text-primary" />
        <span>Source Citations ({citations.length})</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {citations.map((citation, index) => {
          const isExpanded = expandedIndex === index;
          return (
            <button
              key={`${messageKey}-citation-${index}-${citation.filePath}:${citation.startLine}`}
              type="button"
              onClick={() =>
                setExpandedIndex((prev) => (prev === index ? null : index))
              }
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                isExpanded
                  ? "border-primary/60 bg-primary/15 text-primary"
                  : "border-border/70 bg-background/70 text-muted-foreground hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {isExpanded ? (
                <ChevronDown className="size-3 shrink-0" />
              ) : (
                <ChevronRight className="size-3 shrink-0" />
              )}
              <span className="max-w-[260px] truncate">
                {citation.filePath}:{citation.startLine}-{citation.endLine}
              </span>
            </button>
          );
        })}
      </div>

      {activeCitation && (
        <div className="mt-2.5 overflow-hidden rounded-lg border border-border/70 bg-background/95">
          <div className="flex items-center justify-between border-b border-border/60 bg-muted/40 px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
            <span className="truncate text-foreground/90">
              {activeCitation.filePath}
            </span>
            <span className="shrink-0">
              Lines {activeCitation.startLine}–{activeCitation.endLine}
            </span>
          </div>
          <pre className="max-h-64 overflow-auto p-3 font-mono text-xs leading-relaxed text-foreground/90">
            <code>{activeCitation.snippet}</code>
          </pre>
        </div>
      )}
    </div>
  );
}

export default function RepositoryChatPage() {
  const params = useParams<{ repoId: string }>();
  const repoId = typeof params?.repoId === "string" ? params.repoId : "";
  const queryClient = useQueryClient();

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null
  );
  const [promptInput, setPromptInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [streamingExchange, setStreamingExchange] =
    useState<StreamingExchange | null>(null);

  const autoCreatedRepoRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const repositoryQuery = useQuery<Repository>({
    queryKey: ["repository", repoId],
    queryFn: () => fetchRepositoryById(repoId),
    enabled: Boolean(repoId),
    refetchInterval: (query) =>
      query.state.data?.indexStatus === "INDEXING" ? 3000 : false,
  });

  const sessionsQuery = useQuery<ChatSession[]>({
    queryKey: ["sessions", repoId],
    queryFn: () => fetchChatSessions(repoId),
    enabled: Boolean(repoId),
  });

  const createSessionMutation = useMutation({
    mutationFn: () => createChatSession(repoId),
    onSuccess: (newSession) => {
      queryClient.setQueryData<ChatSession[]>(["sessions", repoId], (old) =>
        old ? [newSession, ...old] : [newSession]
      );
      setSelectedSessionId(newSession.id);
      setStreamError(null);
    },
  });

  const deleteSessionMutation = useMutation({
    mutationFn: (sessionId: string) => deleteChatSession(sessionId),
    onSuccess: (_data, deletedId) => {
      queryClient.setQueryData<ChatSession[]>(["sessions", repoId], (old) =>
        old ? old.filter((session) => session.id !== deletedId) : []
      );
      queryClient.removeQueries({ queryKey: ["messages", deletedId] });
      setSelectedSessionId((current) => {
        if (current !== deletedId) return current;
        const remaining =
          queryClient
            .getQueryData<ChatSession[]>(["sessions", repoId])
            ?.filter((session) => session.id !== deletedId) ?? [];
        return remaining[0]?.id ?? null;
      });
    },
  });

  const sessions = useMemo(
    () => sessionsQuery.data ?? [],
    [sessionsQuery.data]
  );

  useEffect(() => {
    if (!repoId || !sessionsQuery.isSuccess) return;

    if (sessions.length > 0) {
      const stillExists = sessions.some((s) => s.id === selectedSessionId);
      if (!selectedSessionId || !stillExists) {
        setSelectedSessionId(sessions[0].id);
      }
      return;
    }

    if (
      autoCreatedRepoRef.current !== repoId &&
      !createSessionMutation.isPending
    ) {
      autoCreatedRepoRef.current = repoId;
      createSessionMutation.mutate();
    }
  }, [
    repoId,
    sessionsQuery.isSuccess,
    sessions,
    selectedSessionId,
    createSessionMutation,
  ]);

  const activeSessionId = selectedSessionId;

  const messagesQuery = useQuery<ChatMessage[]>({
    queryKey: ["messages", activeSessionId],
    queryFn: () => fetchSessionMessages(activeSessionId!),
    enabled: Boolean(activeSessionId),
  });

  const messages = useMemo(
    () => messagesQuery.data ?? [],
    [messagesQuery.data]
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [
    messages.length,
    streamingExchange?.assistantContent,
    streamingExchange?.citations.length,
  ]);

  const repo = repositoryQuery.data;
  const isRepoIndexed = repo?.indexStatus === "INDEXED";

  async function handleSendMessage() {
    const trimmed = promptInput.trim();
    if (!trimmed || !activeSessionId || isStreaming || !isRepoIndexed) {
      return;
    }

    setStreamError(null);
    setPromptInput("");
    setIsStreaming(true);
    setStreamingExchange({
      sessionId: activeSessionId,
      userContent: trimmed,
      assistantContent: "",
      citations: [],
    });

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const targetSessionId = activeSessionId;

    const processEventBlock = (block: string) => {
      const normalized = block.replace(/\r\n/g, "\n").trim();
      if (!normalized) return;

      let eventType = "message";
      const dataLines: string[] = [];

      for (const line of normalized.split("\n")) {
        if (line.startsWith("event:")) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }

      if (dataLines.length === 0) return;
      const rawData = dataLines.join("\n");

      if (eventType === "citations") {
        try {
          const parsed = JSON.parse(rawData) as Citation[];
          if (Array.isArray(parsed)) {
            setStreamingExchange((prev) =>
              prev && prev.sessionId === targetSessionId
                ? { ...prev, citations: parsed }
                : prev
            );
          }
        } catch {
          // Ignore malformed citation frame
        }
      } else if (eventType === "token") {
        try {
          const parsed = JSON.parse(rawData) as { text?: string };
          const tokenText = parsed.text ?? "";
          if (tokenText) {
            setStreamingExchange((prev) =>
              prev && prev.sessionId === targetSessionId
                ? {
                    ...prev,
                    assistantContent: prev.assistantContent + tokenText,
                  }
                : prev
            );
          }
        } catch {
          setStreamingExchange((prev) =>
            prev && prev.sessionId === targetSessionId
              ? { ...prev, assistantContent: prev.assistantContent + rawData }
              : prev
          );
        }
      } else if (eventType === "error") {
        let errorMessage = "Failed to stream assistant response.";
        try {
          const parsed = JSON.parse(rawData) as { message?: string };
          if (parsed?.message) errorMessage = parsed.message;
        } catch {
          if (rawData) errorMessage = rawData;
        }
        throw new Error(errorMessage);
      } else if (eventType === "done") {
        setIsStreaming(false);
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: ["sessions", repoId] }),
          queryClient.refetchQueries({
            queryKey: ["messages", targetSessionId],
          }),
        ]).finally(() => {
          setStreamingExchange((prev) =>
            prev?.sessionId === targetSessionId ? null : prev
          );
        });
      }
    };

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/sessions/${targetSessionId}/chat`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          body: JSON.stringify({ message: trimmed }),
          signal: controller.signal,
        }
      );

      if (!response.ok || !response.body) {
        let errorMessage = `Chat request failed with status ${response.status}`;
        try {
          const errorJson = (await response.json()) as { message?: string };
          if (errorJson?.message) errorMessage = errorJson.message;
        } catch {
          // Fallback to default message
        }
        throw new Error(errorMessage);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, "\n");

        let boundaryIndex = buffer.indexOf("\n\n");
        while (boundaryIndex !== -1) {
          const eventBlock = buffer.slice(0, boundaryIndex);
          buffer = buffer.slice(boundaryIndex + 2);
          processEventBlock(eventBlock);
          boundaryIndex = buffer.indexOf("\n\n");
        }
      }

      if (buffer.trim()) {
        processEventBlock(buffer);
      }

      setIsStreaming(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["sessions", repoId] }),
        queryClient.refetchQueries({ queryKey: ["messages", targetSessionId] }),
      ]);
      setStreamingExchange((prev) =>
        prev?.sessionId === targetSessionId ? null : prev
      );
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      setStreamError(
        error instanceof Error
          ? error.message
          : "Failed to stream assistant response."
      );
      setIsStreaming(false);
      setStreamingExchange((prev) =>
        prev?.sessionId === targetSessionId ? null : prev
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }

  function handlePromptKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSendMessage();
    }
  }

  const activeStreaming =
    streamingExchange && streamingExchange.sessionId === activeSessionId
      ? streamingExchange
      : null;

  return (
    <div className="mx-auto flex h-[calc(100vh-4.5rem)] w-full max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 md:flex-row">
      {/* Left Sidebar: Sessions */}
      <aside className="flex w-full shrink-0 flex-col rounded-xl border border-border/70 bg-card/70 md:w-72 lg:w-80">
        <div className="space-y-3 p-4">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to Repositories</span>
          </Link>

          {repositoryQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-24" />
            </div>
          ) : repo ? (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h1 className="truncate text-base font-semibold text-foreground">
                    {repo.name}
                  </h1>
                  <p className="truncate font-mono text-[11px] text-muted-foreground">
                    {repo.fullName}
                  </p>
                </div>
                {repo.indexStatus === "INDEXED" ? (
                  <Badge
                    variant="outline"
                    className="shrink-0 gap-1 border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-400"
                  >
                    <CheckCircle2 className="size-3" />
                    <span>INDEXED</span>
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="shrink-0 border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-400"
                  >
                    {repo.indexStatus}
                  </Badge>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-destructive">Repository not found.</p>
          )}

          <Button
            type="button"
            size="sm"
            className="w-full gap-2"
            onClick={() => createSessionMutation.mutate()}
            disabled={createSessionMutation.isPending || isStreaming}
          >
            {createSessionMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            <span>New Chat</span>
          </Button>
        </div>

        <Separator className="bg-border/60" />

        <div className="flex-1 overflow-y-auto p-2">
          {sessionsQuery.isLoading ? (
            <div className="space-y-2 p-2">
              <Skeleton className="h-12 w-full rounded-lg" />
              <Skeleton className="h-12 w-full rounded-lg" />
              <Skeleton className="h-12 w-full rounded-lg" />
            </div>
          ) : sessions.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-muted-foreground">
              No chat sessions yet. Click &ldquo;New Chat&rdquo; to start.
            </div>
          ) : (
            <ul className="space-y-1">
              {sessions.map((session) => {
                const isSelected = session.id === activeSessionId;
                return (
                  <li key={session.id}>
                    <div
                      className={`group flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                        isSelected
                          ? "border-primary/40 bg-primary/10 text-foreground"
                          : "border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isStreaming}
                        onClick={() => {
                          setSelectedSessionId(session.id);
                          setStreamError(null);
                        }}
                        className="flex min-w-0 flex-1 items-start gap-2 text-left disabled:opacity-60"
                      >
                        <MessageSquare
                          className={`mt-0.5 size-3.5 shrink-0 ${
                            isSelected ? "text-primary" : "text-muted-foreground"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium">
                            {session.title || "New Chat"}
                          </p>
                          <p className="truncate text-[10px] text-muted-foreground">
                            {formatSessionTime(session.updatedAt)}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-label={`Delete session ${session.title}`}
                        title="Delete chat session"
                        disabled={
                          isStreaming || deleteSessionMutation.isPending
                        }
                        onClick={() => deleteSessionMutation.mutate(session.id)}
                        className="shrink-0 rounded p-1 text-muted-foreground opacity-70 transition-opacity hover:bg-destructive/15 hover:text-destructive group-hover:opacity-100 disabled:pointer-events-none disabled:opacity-30"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border/70 bg-card/60">
        {/* Top bar */}
        <header className="flex items-center justify-between border-b border-border/60 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Code2 className="size-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-foreground">
                {sessions.find((s) => s.id === activeSessionId)?.title ||
                  "Codebase Assistant"}
              </h2>
              <p className="truncate text-xs text-muted-foreground">
                Ask architectural questions, trace flows, or inspect files with
                verified citations.
              </p>
            </div>
          </div>
        </header>

        {/* Warning banner if repository is not INDEXED */}
        {repo && !isRepoIndexed && (
          <div className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300 sm:px-6">
            <AlertCircle className="size-4 shrink-0" />
            <span>
              This repository is currently{" "}
              <strong className="font-semibold">{repo.indexStatus}</strong>.
              Chat is enabled once indexing finishes with{" "}
              <strong className="font-semibold">INDEXED</strong> status.
            </span>
          </div>
        )}

        {/* Scrollable Message Feed */}
        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {!activeSessionId ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <Sparkles className="size-8 text-primary/70" />
              <p className="text-sm text-muted-foreground">
                Select or create a chat session to start exploring this
                codebase.
              </p>
            </div>
          ) : messagesQuery.isLoading ? (
            <div className="space-y-4">
              <Skeleton className="ml-auto h-14 w-2/3 rounded-xl" />
              <Skeleton className="h-32 w-4/5 rounded-xl" />
              <Skeleton className="ml-auto h-12 w-1/2 rounded-xl" />
            </div>
          ) : messages.length === 0 && !activeStreaming ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <div className="flex size-12 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
                <Bot className="size-6" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h3 className="text-sm font-semibold text-foreground">
                  Ready to explore {repo?.name ?? "this repository"}
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Ask how authentication works, where API routes are defined, or
                  how database models connect. Answers include file and line
                  citations.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((msg) => {
                if (msg.role === "USER") {
                  return (
                    <div key={msg.id} className="flex justify-end gap-3">
                      <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-primary/30 bg-primary/15 px-4 py-2.5 text-sm leading-relaxed text-foreground sm:max-w-[75%]">
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>
                      <div className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted text-muted-foreground">
                        <UserIcon className="size-3.5" />
                      </div>
                    </div>
                  );
                }

                const citations = parseCitations(msg.citationsJson);
                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-primary/15 text-primary">
                      <Bot className="size-3.5" />
                    </div>
                    <div className="min-w-0 max-w-[90%] flex-1 rounded-2xl rounded-tl-sm border border-border/70 bg-muted/35 px-4 py-3 sm:max-w-[85%]">
                      <MarkdownContent content={msg.content} />
                      <CitationList citations={citations} messageKey={msg.id} />
                    </div>
                  </div>
                );
              })}

              {activeStreaming && (
                <>
                  <div className="flex justify-end gap-3">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-primary/30 bg-primary/15 px-4 py-2.5 text-sm leading-relaxed text-foreground sm:max-w-[75%]">
                      <p className="whitespace-pre-wrap">
                        {activeStreaming.userContent}
                      </p>
                    </div>
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted text-muted-foreground">
                      <UserIcon className="size-3.5" />
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-primary/15 text-primary">
                      <Bot className="size-3.5" />
                    </div>
                    <div className="min-w-0 max-w-[90%] flex-1 rounded-2xl rounded-tl-sm border border-border/70 bg-muted/35 px-4 py-3 sm:max-w-[85%]">
                      {activeStreaming.assistantContent ? (
                        <MarkdownContent
                          content={activeStreaming.assistantContent}
                        />
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Loader2 className="size-3.5 animate-spin text-primary" />
                          <span>Searching code chunks and generating answer...</span>
                        </div>
                      )}
                      <CitationList
                        citations={activeStreaming.citations}
                        messageKey="streaming"
                      />
                    </div>
                  </div>
                </>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Bottom Prompt Input */}
        <div className="border-t border-border/60 bg-background/40 p-3 sm:px-6 sm:py-4">
          {streamError && (
            <div className="mb-2.5 flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{streamError}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="flex items-end gap-2"
          >
            <textarea
              rows={2}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              onKeyDown={handlePromptKeyDown}
              disabled={!activeSessionId || isStreaming || !isRepoIndexed}
              placeholder={
                !isRepoIndexed
                  ? "Index this repository first to chat with its codebase..."
                  : "Ask a question about this repository... (Enter to send, Shift+Enter for newline)"
              }
              className="max-h-40 min-h-[44px] flex-1 resize-none rounded-lg border border-border/70 bg-background/80 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:ring-1 focus:ring-primary/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
            <Button
              type="submit"
              size="icon"
              disabled={
                !promptInput.trim() ||
                !activeSessionId ||
                isStreaming ||
                !isRepoIndexed
              }
              aria-label="Send message"
              className="size-11 shrink-0"
            >
              {isStreaming ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}
