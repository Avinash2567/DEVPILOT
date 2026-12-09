"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutDashboard, LogOut, Terminal } from "lucide-react";

import { useAuth } from "@/hooks/useAuth";
import { GITHUB_OAUTH_URL } from "@/lib/api";
import { cn } from "@/lib/utils";
import { GitHubIcon } from "@/components/GitHubIcon";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { Skeleton } from "@/components/ui/skeleton";

function getInitials(name: string, username: string) {
  const source = name?.trim() || username?.trim() || "DP";
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function Navbar() {
  const router = useRouter();
  const { user, isLoading, isAuthenticated, logout } = useAuth();

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-foreground transition-opacity hover:opacity-90"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm shadow-primary/25 transition-transform group-hover:scale-105">
            <Terminal className="size-4" />
          </span>
          <span className="font-heading text-lg font-semibold tracking-tight">
            DevPilot
          </span>
          <Badge
            variant="secondary"
            className="hidden border border-primary/20 bg-primary/10 text-primary sm:inline-flex"
          >
            RAG
          </Badge>
        </Link>

        <div className="flex items-center gap-2.5">
          <ModeToggle />

          {isLoading ? (
            <Skeleton className="h-9 w-36 rounded-full" />
          ) : isAuthenticated && user ? (
            <>
              <Link
                href="/dashboard"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "gap-1.5"
                )}
              >
                <LayoutDashboard className="size-3.5" />
                <span>Dashboard</span>
              </Link>

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <button
                      type="button"
                      aria-label="Account menu"
                      className="rounded-full outline-none ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    />
                  }
                >
                  <Avatar className="size-9 border border-border/80 transition hover:border-primary/60">
                    <AvatarImage
                      src={user.avatarUrl ?? undefined}
                      alt={user.displayname || user.githubUsername}
                    />
                    <AvatarFallback className="bg-primary/15 text-xs font-medium text-primary">
                      {getInitials(user.displayname, user.githubUsername)}
                    </AvatarFallback>
                  </Avatar>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
                      <span className="truncate text-sm font-medium text-foreground">
                        {user.displayname || user.githubUsername}
                      </span>
                      <span className="truncate font-mono text-xs text-muted-foreground">
                        @{user.githubUsername}
                      </span>
                    </DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => router.push("/dashboard")}>
                    <LayoutDashboard className="size-4" />
                    <span>Dashboard</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => {
                      void logout();
                    }}
                  >
                    <LogOut className="size-4" />
                    <span>Logout</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <a
              href={GITHUB_OAUTH_URL}
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "gap-2 shadow-sm shadow-primary/20"
              )}
            >
              <GitHubIcon className="size-4" />
              <span>Sign in with GitHub</span>
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
