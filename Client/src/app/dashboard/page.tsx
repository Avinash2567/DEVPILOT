"use client";

import { useMemo, useState } from "react";
import { FolderGit2, RefreshCw, Search } from "lucide-react";

import { useAuth } from "@/hooks/useAuth";
import { useRepositories } from "@/hooks/useRepositories";
import { RepositoryCard } from "@/components/RepositoryCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardPage() {
  const { user } = useAuth();
  const {
    repositories,
    isLoading,
    isError,
    error,
    syncRepos,
    isSyncing,
    syncError,
  } = useRepositories();
  const [searchQuery, setSearchQuery] = useState("");

  const filteredRepositories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return repositories;

    return repositories.filter((repo) => {
      const nameMatch = repo.name.toLowerCase().includes(query);
      const fullNameMatch = repo.fullName.toLowerCase().includes(query);
      const descMatch = repo.description?.toLowerCase().includes(query) ?? false;
      const langMatch = repo.language?.toLowerCase().includes(query) ?? false;
      return nameMatch || fullNameMatch || descMatch || langMatch;
    });
  }, [repositories, searchQuery]);

  const activeError = syncError ?? (isError ? error : null);

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Your Repositories
            </h1>
            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/10 font-mono text-primary"
            >
              {repositories.length}
            </Badge>
            {user?.githubUsername && (
              <Badge
                variant="secondary"
                className="font-mono text-xs text-muted-foreground"
              >
                @{user.githubUsername}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Sync your GitHub repositories, inspect metadata, and prepare codebases
            for pgvector indexing and AI chat.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by name, desc, or language..."
              className="pl-9"
              aria-label="Filter repositories"
            />
          </div>

          <Button
            type="button"
            onClick={() => syncRepos()}
            disabled={isSyncing}
            className="gap-2 self-start sm:self-auto"
          >
            <RefreshCw
              className={`size-4 ${isSyncing ? "animate-spin" : ""}`}
            />
            <span>{isSyncing ? "Syncing..." : "Sync Repositories"}</span>
          </Button>
        </div>
      </div>

      <Separator className="bg-border/60" />

      {activeError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {activeError.message || "Failed to load or sync repositories."}
        </div>
      )}

      {/* Loading Skeletons */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Card
              key={index}
              className="flex h-60 flex-col justify-between border border-border/60 bg-card/60"
            >
              <CardHeader className="space-y-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-5 w-24 rounded-full" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-8 w-full rounded-lg" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : repositories.length === 0 ? (
        /* Empty State: No Synced Repositories Yet */
        <Card className="border border-dashed border-border/80 bg-card/50 ring-0">
          <CardHeader className="items-center pt-10 text-center">
            <div className="mb-3 flex size-14 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
              <FolderGit2 className="size-7" />
            </div>
            <CardTitle className="text-xl font-semibold text-foreground">
              No repositories synced yet
            </CardTitle>
            <CardDescription className="max-w-md text-sm leading-relaxed">
              Click <span className="font-medium text-foreground">Sync Repositories</span>{" "}
              to import your GitHub repositories and get started with RAG indexing
              and citation-backed AI chat.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center pb-10">
            <Button
              type="button"
              onClick={() => syncRepos()}
              disabled={isSyncing}
              className="gap-2"
            >
              <RefreshCw
                className={`size-4 ${isSyncing ? "animate-spin" : ""}`}
              />
              <span>{isSyncing ? "Syncing..." : "Sync Repositories"}</span>
            </Button>
          </CardContent>
        </Card>
      ) : filteredRepositories.length === 0 ? (
        /* Empty Filter State */
        <Card className="border border-dashed border-border/80 bg-card/40 ring-0">
          <CardHeader className="items-center py-10 text-center">
            <CardTitle className="text-lg font-semibold text-foreground">
              No matching repositories
            </CardTitle>
            <CardDescription className="text-sm">
              No repositories matched &ldquo;{searchQuery}&rdquo;. Try another
              name, description keyword, or language.
            </CardDescription>
            <div className="pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </Button>
            </div>
          </CardHeader>
        </Card>
      ) : (
        /* Responsive Repository Grid */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredRepositories.map((repo) => (
            <RepositoryCard key={repo.id} repository={repo} />
          ))}
        </div>
      )}
    </div>
  );
}
