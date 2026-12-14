import { useParams } from "react-router";
import { useTranslations } from "use-intl";

import { PageHeader } from "@/components/layout/page-header";
import { PageTitle } from "@/components/layout/page-title";
import { Skeleton } from "@/components/ui/skeleton";
import { CatalogGate } from "@/features/builder/components/catalog-gate";
import { WorkflowEditor } from "@/features/builder/components/workflow-editor";
import { isWorkflowId, useWorkflow } from "@/features/builder/lib/api";
import { ApiError } from "@/lib/api/error";
import { EXAMPLE_WORKFLOW, emptyWorkflow } from "@/features/builder/lib/model";

/**
 * /workflows/new/builder starts an empty workflow, /workflows/example/builder opens a sample, and
 * /workflows/<id>/builder loads a saved one. Loaded on demand (see router.tsx).
 */
export function BuilderPage() {
  const { id = "new" } = useParams();
  const t = useTranslations("builder");

  return (
    <>
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} description={t("description")} />
      <CatalogGate>
        {isWorkflowId(id) ? (
          <SavedWorkflow id={id} />
        ) : (
          <WorkflowEditor
            key={id}
            initial={id === "example" ? EXAMPLE_WORKFLOW : emptyWorkflow("")}
          />
        )}
      </CatalogGate>
    </>
  );
}

function SavedWorkflow({ id }: { id: string }) {
  const t = useTranslations("builder.load");
  const { data, error, isPending } = useWorkflow(id);

  if (isPending) {
    return (
      <div className="flex flex-col gap-4">
        <output className="sr-only">{t("loading")}</output>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-[60vh] w-full" />
      </div>
    );
  }
  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    return <p className="text-destructive">{notFound ? t("notFound") : t("failed")}</p>;
  }
  return (
    <WorkflowEditor
      key={id}
      savedId={id}
      initial={{ name: data.name, nodes: data.nodes, links: data.links }}
    />
  );
}
