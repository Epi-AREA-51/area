import type { LucideIcon } from "lucide-react";
import { useTranslations } from "use-intl";

import { KIND_BORDER, KIND_DOT, SERVICE_ICONS } from "@/features/builder/lib/service-icons";
import type { NodeKind } from "@/features/builder/lib/catalog";
import { cn } from "@/lib/utils";

type Tone = "default" | "sidebar";

function Step({
  icon: Icon,
  kind,
  kindLabel,
  label,
  tone,
}: {
  icon: LucideIcon;
  kind: NodeKind;
  kindLabel: string;
  label: string;
  tone: Tone;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-md border border-l-4 px-3 py-2.5 shadow-xs",
        KIND_BORDER[kind],
        tone === "sidebar"
          ? "border-sidebar-border bg-sidebar-accent text-sidebar-accent-foreground"
          : "bg-card text-card-foreground",
      )}
    >
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-md",
          tone === "sidebar"
            ? "bg-sidebar text-sidebar-primary"
            : "bg-accent text-accent-foreground",
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span
          className={cn(
            "flex items-center gap-1.5 text-xs",
            tone === "sidebar" ? "text-sidebar-foreground/75" : "text-muted-foreground",
          )}
        >
          <span className={cn("size-1.5 rounded-full", KIND_DOT[kind])} />
          {kindLabel}
        </span>
        <span className="truncate text-sm font-medium">{label}</span>
      </span>
    </div>
  );
}

/**
 * A small, static picture of a real workflow: a pull request opened on GitHub, a condition, and one
 * reaction per branch. Shown on the home page and next to the sign-in form.
 */
export function WorkflowPreview({ tone = "default" }: { tone?: Tone }) {
  const t = useTranslations("builder");
  const p = useTranslations("home.preview");
  const line = tone === "sidebar" ? "bg-sidebar-border" : "bg-border";
  const branchLabel = cn(
    "text-xs font-medium",
    tone === "sidebar" ? "text-sidebar-foreground/75" : "text-muted-foreground",
  );

  return (
    <figure className="flex w-full max-w-md flex-col">
      <div aria-hidden="true" className="flex flex-col">
        <Step
          tone={tone}
          icon={SERVICE_ICONS.github}
          kind="trigger"
          kindLabel={t("kinds.trigger")}
          label={t("nodeTypes.github.pr_opened.label")}
        />
        <span className={cn("ml-7 h-5 w-px", line)} />
        <Step
          tone={tone}
          icon={SERVICE_ICONS.logic}
          kind="condition"
          kindLabel={t("kinds.condition")}
          label={p("condition")}
        />
        <div className="ml-7 grid grid-cols-[1px_1fr] gap-x-4">
          <span className={cn("row-span-2", line)} />
          <div className="flex flex-col gap-1.5 pt-3">
            <span className={branchLabel}>{t("branches.true")}</span>
            <Step
              tone={tone}
              icon={SERVICE_ICONS.gmail}
              kind="reaction"
              kindLabel={t("kinds.reaction")}
              label={t("nodeTypes.gmail.send_email.label")}
            />
          </div>
          <div className="flex flex-col gap-1.5 pt-3">
            <span className={branchLabel}>{t("branches.false")}</span>
            <Step
              tone={tone}
              icon={SERVICE_ICONS.discord}
              kind="reaction"
              kindLabel={t("kinds.reaction")}
              label={t("nodeTypes.discord.send_message.label")}
            />
          </div>
        </div>
      </div>
      <figcaption className="sr-only">{p("label")}</figcaption>
    </figure>
  );
}
