"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Clock,
  ExternalLink,
  GitBranch,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Star,
} from "lucide-react";

import {
  triggerRepositoryIndex,
  type IndexStatus,
  type Repository,
} from "@/lib/api";
import { REPOSITORIES_QUERY_KEY } from "@/hooks/useRepositories";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface RepositoryCardProps {
  repository: Repository;
  onIndexRepository?: (repoId: string) => void;
}

const INDEX_STATUS_META: Record<
  IndexStatus,
  { label: string; className: string }
> = {
  NOT_INDEXED: {
    label: "Not Indexed",
    className: "border-border/70 bg-muted/60 text-muted-foreground",
  },
  INDEXING: {
    label: "Indexing...",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  },
  INDEXED: {
    label: "Indexed",
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
  },
  FAILED: {
    label: "Failed",
    className: "border-destructive/40 bg-destructive/10 text-destructive",
  },
};

const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: "bg-blue-400",
  JavaScript: "bg-yellow-400",
  Java: "bg-orange-400",
  Python: "bg-emerald-400",
  Go: "bg-cyan-400",
  Rust: "bg-amber-500",
  "C#": "bg-violet-400",
  "C++": "bg-pink-400",
  HTML: "bg-rose-400",
  CSS: "bg-indigo-400",
};

function formatRelativeTime(isoDate: string | null): string {
  if (!isoDate) return "Never synced";

  const timestamp = new Date(isoDate).getTime();
  if (Number.isNaN(timestamp)) return "Recently synced";

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));

  if (diffSeconds < 60) return "Synced just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `Synced ${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Synced ${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `Synced ${diffDays}d ago`;

  return `Synced ${new Date(isoDate).toLocaleDateString()}`;
}

export function RepositoryCard({
  repository,
  onIndexRepository,
}: RepositoryCardProps) {
  const queryClient = useQueryClient();

  const indexMutation = useMutation({
    mutationFn: () => triggerRepositoryIndex(repository.id),
    onSuccess: (updatedRepo) => {
      queryClient.setQueryData<Repository[]>(REPOSITORIES_QUERY_KEY, (old) =>
        old?.map((repo) => (repo.id === updatedRepo.id ? updatedRepo : repo))
      );
      queryClient.invalidateQueries({ queryKey: REPOSITORIES_QUERY_KEY });
      onIndexRepository?.(repository.id);
    },
  });

  const statusMeta =
    INDEX_STATUS_META[repository.indexStatus] ?? INDEX_STATUS_META.NOT_INDEXED;
  const languageDotClass =
    (repository.language && LANGUAGE_COLORS[repository.language]) ||
    "bg-primary";
  const isIndexing =
    repository.indexStatus === "INDEXING" || indexMutation.isPending;

  return (
    <Card className="flex h-full flex-col justify-between border border-border/70 bg-card/80 transition-colors hover:border-primary/40">
      <div>
        <CardHeader className="space-y-3 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5">
                <CardTitle className="truncate text-base font-semibold text-foreground">
                  {repository.name}
                </CardTitle>
                {repository.htmlUrl && (
                  <a
                    href={repository.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${repository.fullName} on GitHub`}
                    className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                )}
              </div>
              <p className="truncate font-mono text-xs text-muted-foreground">
                {repository.fullName}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="gap-1 border-border/70 bg-background/60 text-xs font-normal text-muted-foreground"
            >
              {repository.isPrivate && <Lock className="size-3" />}
              <span>{repository.isPrivate ? "Private" : "Public"}</span>
            </Badge>
            <Badge variant="outline" className={`text-xs ${statusMeta.className}`}>
              {statusMeta.label}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pb-4">
          <p className="line-clamp-2 min-h-[2.5rem] text-sm leading-relaxed text-muted-foreground">
            {repository.description || "No description provided"}
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
            {repository.language && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`size-2 rounded-full ${languageDotClass}`}
                  aria-hidden="true"
                />
                <span className="text-foreground/90">{repository.language}</span>
              </span>
            )}

            <span className="inline-flex items-center gap-1">
              <Star className="size-3.5 text-amber-400" />
              <span>{repository.stargazersCount ?? 0}</span>
            </span>

            {repository.defaultBranch && (
              <span className="inline-flex items-center gap-1 font-mono">
                <GitBranch className="size-3" />
                <span>{repository.defaultBranch}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs text-muted-foreground/80">
            <Clock className="size-3" />
            <span>{formatRelativeTime(repository.lastSyncedAt)}</span>
          </div>
        </CardContent>
      </div>

      <CardFooter className="flex-col items-stretch gap-2 border-t border-border/50 pt-4">
        {indexMutation.isError && (
          <p className="text-xs text-destructive">
            {indexMutation.error instanceof Error
              ? indexMutation.error.message
              : "Failed to start indexing."}
          </p>
        )}

        {isIndexing ? (
          <Button disabled variant="secondary" size="sm" className="w-full gap-2">
            <Loader2 className="size-4 animate-spin" />
            <span>Indexing...</span>
          </Button>
        ) : repository.indexStatus === "INDEXED" ? (
          <div className="flex w-full items-center gap-2">
            <Link
              href={`/dashboard/chat/${repository.id}`}
              className="inline-flex h-8 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <MessageSquare className="size-4" />
              <span>Open Chat</span>
            </Link>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8 shrink-0 border-border/70 text-muted-foreground hover:border-primary/50 hover:text-primary"
              onClick={() => indexMutation.mutate()}
              aria-label={`Re-index ${repository.name}`}
              title="Re-index repository"
            >
              <RefreshCw className="size-3.5" />
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full gap-2 border-primary/30 hover:border-primary/60 hover:bg-primary/10 hover:text-primary"
            onClick={() => indexMutation.mutate()}
            title="Index repository source files into pgvector"
          >
            {repository.indexStatus === "FAILED" ? (
              <>
                <RefreshCw className="size-4 text-primary" />
                <span>Re-index</span>
              </>
            ) : (
              <>
                <Sparkles className="size-4 text-primary" />
                <span>Index Repository</span>
              </>
            )}
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
