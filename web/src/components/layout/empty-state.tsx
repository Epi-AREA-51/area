import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  actions?: ReactNode;
};

/** What a page shows before it has content: what goes here, and how to start. */
export function EmptyState({ icon: Icon, title, description, actions }: EmptyStateProps) {
  return (
    <section className="flex flex-col items-start gap-4 rounded-lg border border-dashed bg-card p-8 sm:items-center sm:text-center">
      <span className="flex size-11 items-center justify-center rounded-md bg-accent text-accent-foreground">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="max-w-md space-y-1.5">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-muted-foreground">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </section>
  );
}
