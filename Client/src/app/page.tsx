import {
  Database,
  GitBranch,
  MessageSquareQuote,
  Sparkles,
} from "lucide-react";

import { HeroAuthCta } from "@/components/HeroAuthCta";
import { Navbar } from "@/components/Navbar";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

const FEATURES = [
  {
    step: "01",
    title: "GitHub Repository Sync",
    description:
      "Authenticate securely with GitHub OAuth2, list your public and private repositories, and sync source trees into your workspace.",
    icon: GitBranch,
    meta: "OAuth2 + REST Sync",
  },
  {
    step: "02",
    title: "pgvector Code Indexing",
    description:
      "Split files into syntax-aware chunks, generate Gemini embeddings, and persist searchable vectors inside PostgreSQL + pgvector.",
    icon: Database,
    meta: "Gemini Embeddings + pgvector",
  },
  {
    step: "03",
    title: "Citation-Backed AI Chat",
    description:
      "Ask deep architecture or debugging questions and stream real-time answers grounded with exact file paths and code citations.",
    icon: MessageSquareQuote,
    meta: "SSE Streaming + Citations",
  },
] as const;

export default function HomePage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background">
      {/* Subtle developer radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 flex justify-center overflow-hidden blur-3xl"
      >
        <div className="h-80 w-[44rem] rounded-full bg-gradient-to-tr from-primary/25 via-rose-500/15 to-transparent opacity-70 dark:opacity-50" />
      </div>

      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto flex max-w-6xl flex-col items-center px-4 pt-20 pb-16 text-center sm:px-6 sm:pt-28 sm:pb-24">
          <Badge
            variant="outline"
            className="mb-6 gap-1.5 border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary"
          >
            <Sparkles className="size-3.5" />
            <span>AI-Powered GitHub Repository Q&amp;A</span>
          </Badge>

          <h1 className="max-w-3xl font-heading text-4xl font-bold tracking-tight text-foreground sm:text-5xl md:text-6xl">
            Understand any codebase with{" "}
            <span className="bg-gradient-to-r from-primary via-rose-400 to-pink-500 bg-clip-text text-transparent">
              citation-backed AI
            </span>
          </h1>

          <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            DevPilot connects to your GitHub repositories, indexes source code
            into PostgreSQL with{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground sm:text-sm">
              pgvector
            </code>
            , and answers questions with retrieval-augmented generation and
            verifiable file references.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <HeroAuthCta />
            <a
              href="#pipeline"
              className="inline-flex h-11 items-center justify-center rounded-full border border-border/80 bg-card/60 px-6 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              Explore Pipeline
            </a>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Separator className="bg-border/60" />
        </div>

        {/* 3 Feature Cards */}
        <section
          id="pipeline"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24"
        >
          <div className="mb-10 flex flex-col gap-2 text-center sm:mb-12">
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
              RAG Architecture
            </span>
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              From GitHub repo to grounded answers
            </h2>
            <p className="mx-auto max-w-xl text-sm text-muted-foreground sm:text-base">
              Built on Spring Boot, Spring AI, pgvector, and Next.js for fast,
              traceable developer intelligence.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <Card
                  key={feature.step}
                  className="group relative border border-border/60 bg-card/70 ring-0 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5"
                >
                  <CardHeader>
                    <div className="mb-3 flex items-center justify-between">
                      <span className="flex size-10 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                        <Icon className="size-5" />
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {feature.step}
                      </span>
                    </div>
                    <CardTitle className="text-lg font-semibold text-foreground">
                      {feature.title}
                    </CardTitle>
                    <CardDescription className="pt-1 text-sm leading-relaxed">
                      {feature.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <Badge
                      variant="secondary"
                      className="font-mono text-[11px] font-normal text-muted-foreground"
                    >
                      {feature.meta}
                    </Badge>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60 py-6 text-center text-xs text-muted-foreground">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          DevPilot &middot; AI Codebase Intelligence with Spring AI &amp;
          pgvector
        </div>
      </footer>
    </div>
  );
}
