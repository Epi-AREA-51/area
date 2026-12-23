import { ArrowRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslations } from "use-intl";

import { Puck } from "@/components/chain";
import { PageShell } from "@/components/layout/page-shell";
import { PageTitle } from "@/components/layout/page-title";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const STEPS = [
  { key: "trigger", color: "bg-kind-trigger", shape: "rounded-full" },
  { key: "condition", color: "bg-kind-condition", shape: "rotate-45 rounded-[20%] scale-[0.8]" },
  { key: "reactions", color: "bg-kind-reaction", shape: "rounded-[28%]" },
] as const;

export function HomePage() {
  const t = useTranslations("home");

  return (
    <PageShell>
      <PageTitle />
      <div className="mx-auto w-full max-w-[1360px] px-4 pt-8 sm:px-8 md:pt-14">
        <section className="grid gap-x-12 gap-y-6 lg:grid-cols-[1fr_22rem] lg:items-end">
          <h1 className="type-display">{t("title")}</h1>
          <div className="flex flex-col items-start gap-6 lg:pb-2">
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">{t("description")}</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/register">
                  {t("register")}
                  <ArrowRightIcon aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link href="/workflows/example/builder">{t("example")}</Link>
              </Button>
            </div>
          </div>
        </section>

        <Board />

        <section aria-labelledby="how" className="mt-20 md:mt-28">
          <h2 id="how" className="type-h1">
            {t("steps.title")}
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map(({ key, color, shape }) => (
              <li
                key={key}
                className={cn(
                  "relative flex min-h-80 flex-col justify-end gap-3 overflow-hidden rounded-xl p-6 text-on-fun md:min-h-96 md:p-8",
                  color,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute -top-14 -right-12 size-48 bg-on-fun md:-top-16 md:size-64 dark:bg-panel-foreground",
                    shape,
                  )}
                />
                <h3 className="type-h2">{t(`steps.${key}.title`)}</h3>
                <p className="max-w-sm text-lg text-pretty">{t(`steps.${key}.text`)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-4 flex flex-col items-start gap-8 rounded-xl bg-fun-pink p-6 py-10 text-on-fun md:flex-row md:items-end md:justify-between md:p-12">
          <div className="space-y-4">
            <h2 className="max-w-2xl type-h1">{t("cta.title")}</h2>
            <p className="max-w-md text-lg text-balance">{t("cta.text")}</p>
          </div>
          <Button asChild size="lg" className="bg-on-fun text-panel-foreground hover:bg-on-fun/80">
            <Link href="/register">{t("register")}</Link>
          </Button>
        </section>

        <footer className="py-8 text-muted-foreground">{t("footer")}</footer>
      </div>
    </PageShell>
  );
}

/**
 * A real workflow, read as a sentence: when, if, then, otherwise. It runs across on large screens
 * and down on phones, so that the shapes stay big on both.
 */
function Board() {
  const t = useTranslations("home.board");
  const label = useTranslations("home.preview")("label");
  const wire = "shrink-0 bg-foreground";

  return (
    <figure className="mt-10 rounded-xl bg-card p-6 sm:p-8 md:mt-14 lg:px-12 lg:py-14">
      <figcaption className="sr-only">{label}</figcaption>
      <div aria-hidden="true" className="flex flex-col lg:flex-row lg:items-center">
        <Step word={t("when")} text={t("trigger")}>
          <Shape kind="trigger" service="github" />
        </Step>
        <span className={cn(wire, "ml-9 h-8 w-2 lg:ml-0 lg:h-3 lg:w-auto lg:flex-1")} />
        <Step word={t("if")} text={t("condition")}>
          <Shape kind="condition" service="logic" />
        </Step>
        <span className={cn(wire, "ml-9 h-8 w-2 lg:ml-0 lg:h-3 lg:w-auto lg:flex-1")} />
        <span className="hidden h-[196px] w-12 shrink-0 rounded-l-[2.5rem] border-12 border-r-0 border-foreground lg:block" />
        {/* On phones the wire forks down the side: the second branch must not look like a third step. */}
        <div className="ml-9 flex flex-col lg:ml-0 lg:gap-10">
          <div className="relative pt-6 pl-10 before:absolute before:top-0 before:left-0 before:h-full before:w-2 before:bg-foreground after:absolute after:top-0 after:left-0 after:h-[calc(50%+1rem)] after:w-10 after:rounded-bl-3xl after:border-b-8 after:border-l-8 after:border-foreground lg:p-0 lg:before:hidden lg:after:hidden">
            <Step row word={t("then")} text={t("email")}>
              <Shape kind="reaction" service="gmail" small />
            </Step>
          </div>
          <div className="relative pt-6 pl-10 before:absolute before:top-0 before:left-0 before:h-[calc(50%+1rem)] before:w-10 before:rounded-bl-3xl before:border-b-8 before:border-l-8 before:border-foreground lg:p-0 lg:before:hidden">
            <Step row word={t("otherwise")} text={t("message")}>
              <Shape kind="reaction" service="discord" small />
            </Step>
          </div>
        </div>
      </div>
    </figure>
  );
}

function Shape({
  small = false,
  ...step
}: Pick<Parameters<typeof Puck>[0], "kind" | "service"> & { small?: boolean }) {
  return (
    <>
      <Puck {...step} size={80} className="lg:hidden" />
      <Puck {...step} size={small ? 144 : 208} className="hidden lg:grid" />
    </>
  );
}

/** `row` keeps the words beside the shape on large screens too. */
function Step({
  word,
  text,
  row = false,
  children,
}: {
  word: string;
  text: string;
  row?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("relative flex items-center gap-5", !row && "lg:block")}>
      {children}
      <p
        className={cn(
          row
            ? "lg:w-40"
            : "lg:absolute lg:top-full lg:left-1/2 lg:mt-4 lg:w-56 lg:-translate-x-1/2 lg:text-center",
        )}
      >
        <span className="block type-h2">{word}</span>
        <span className="block text-lg leading-snug text-muted-foreground">{text}</span>
      </p>
    </div>
  );
}
