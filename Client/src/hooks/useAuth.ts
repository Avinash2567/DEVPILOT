"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, type User } from "@/lib/api";

export const AUTH_ME_QUERY_KEY = ["auth", "me"] as const;

export function useAuth() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    data: user,
    isLoading,
    isFetching,
    error,
  } = useQuery<User | null>({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: () => apiFetch<User>("/api/auth/me"),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const logout = useCallback(async () => {
    try {
      await apiFetch<void>("/api/auth/logout", {
        method: "POST",
      });
    } finally {
      queryClient.clear();
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, null);
      router.push("/");
      router.refresh();
    }
  }, [queryClient, router]);

  return {
    user: user ?? null,
    isLoading,
    isFetching,
    isAuthenticated: Boolean(user),
    error,
    logout,
  };
}
