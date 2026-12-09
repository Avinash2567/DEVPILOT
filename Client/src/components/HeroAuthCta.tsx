"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { useAuth } from "@/hooks/useAuth";
import { GITHUB_OAUTH_URL } from "@/lib/api";
import { cn } from "@/lib/utils";
import { GitHubIcon } from "@/components/GitHubIcon";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function HeroAuthCta() {
  const { isLoading, isAuthenticated } = useAuth();

  if (isLoading) {
    return <Skeleton className="h-11 w-52 rounded-full" />;
  }

  if (isAuthenticated) {
    return (
      <Link
        href="/dashboard"
        className={cn(
          buttonVariants({ variant: "default", size: "lg" }),
          "h-11 gap-2 px-6 text-sm font-semibold shadow-lg shadow-primary/25"
        )}
      >
        <span>Go to Dashboard</span>
        <ArrowRight className="size-4" />
      </Link>
    );
  }

  return (
    <a
      href={GITHUB_OAUTH_URL}
      className={cn(
        buttonVariants({ variant: "default", size: "lg" }),
        "h-11 gap-2.5 px-6 text-sm font-semibold shadow-lg shadow-primary/25"
      )}
    >
      <GitHubIcon className="size-4" />
      <span>Continue with GitHub</span>
      <ArrowRight className="size-4" />
    </a>
  );
}
