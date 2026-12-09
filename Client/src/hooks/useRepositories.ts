"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  fetchRepositories,
  syncRepositories,
  triggerRepositoryIndex,
  type Repository,
} from "@/lib/api";

export const REPOSITORIES_QUERY_KEY = ["repositories"] as const;

export function useRepositories() {
  const queryClient = useQueryClient();

  const repositoriesQuery = useQuery<Repository[]>({
    queryKey: REPOSITORIES_QUERY_KEY,
    queryFn: fetchRepositories,
    refetchInterval: (query) => {
      const repos = query.state.data;
      return repos?.some((repo) => repo.indexStatus === "INDEXING")
        ? 3000
        : false;
    },
  });

  const syncMutation = useMutation<Repository[], Error>({
    mutationFn: syncRepositories,
    onSuccess: (syncedRepos) => {
      queryClient.setQueryData(REPOSITORIES_QUERY_KEY, syncedRepos);
      queryClient.invalidateQueries({ queryKey: REPOSITORIES_QUERY_KEY });
    },
  });

  const indexMutation = useMutation<Repository, Error, string>({
    mutationFn: triggerRepositoryIndex,
    onSuccess: (updatedRepo) => {
      queryClient.setQueryData<Repository[]>(REPOSITORIES_QUERY_KEY, (old) =>
        old?.map((repo) => (repo.id === updatedRepo.id ? updatedRepo : repo))
      );
      queryClient.invalidateQueries({ queryKey: REPOSITORIES_QUERY_KEY });
    },
  });

  return {
    repositories: repositoriesQuery.data ?? [],
    isLoading: repositoriesQuery.isLoading,
    isError: repositoriesQuery.isError,
    error: repositoriesQuery.error,
    syncRepos: syncMutation.mutate,
    isSyncing: syncMutation.isPending,
    syncError: syncMutation.error,
    indexRepo: indexMutation.mutate,
    isIndexing: indexMutation.isPending,
    indexError: indexMutation.error,
  };
}
