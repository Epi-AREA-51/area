import { useParams } from "react-router";
import { useTranslations } from "use-intl";

import { PageHeader } from "@/components/layout/page-header";
import { PageTitle } from "@/components/layout/page-title";
import { WorkflowCanvas } from "@/features/builder/components/workflow-canvas";

/** Loaded on demand (see router.tsx): React Flow is only downloaded when the builder opens. */
export function BuilderPage() {
  const { id = "" } = useParams();
  const t = useTranslations("builder");

  return (
    <>
      <PageTitle title={t("description")} />
      <PageHeader title={t("title", { id })} description={t("description")} />
      <WorkflowCanvas />
    </>
  );
}
