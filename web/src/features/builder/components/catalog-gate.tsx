import type { ReactNode } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

import { useCatalog } from "../lib/api";
import { setCatalog } from "../lib/catalog";

/**
 * Renders its children once the catalogue of node types is loaded from GET /about.json, and makes
 * it the one getNodeType() reads. Until then, a placeholder, `placeholder` when the page knows a closer one; on failure, a message and a retry.
 */
export function CatalogGate({
  children,
  placeholder,
}: {
  children: ReactNode;
  placeholder?: ReactNode;
}) {
  const t = useTranslations("builder.catalog");
  const catalog = useCatalog();

  if (catalog.isPending) {
    if (placeholder) return placeholder;
    return (
      <div className="flex flex-col gap-4">
        <output className="sr-only">{t("loading")}</output>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-[40vh] w-full" />
      </div>
    );
  }
  if (catalog.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-destructive">{t("failed")}</p>
        <Button variant="outline" onClick={() => void catalog.refetch()}>
          {t("retry")}
        </Button>
      </div>
    );
  }
  setCatalog(catalog.data);
  return children;
}
