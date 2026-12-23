import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  /** Null while it loads: its line is kept, so that the page does not move when it comes. */
  description?: string | null;
  actions?: ReactNode;
};

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-5 md:mb-10">
      <div className="space-y-3">
        <h1 className="type-h1">{title}</h1>
        {description !== undefined && (
          <p className="max-w-xl text-lg text-pretty text-muted-foreground">
            {description ?? "\u00a0"}
          </p>
        )}
      </div>
      {actions}
    </div>
  );
}
