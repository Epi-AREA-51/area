import { useTranslations } from "use-intl";

/** Sets the document title and description. React 19 moves these tags into <head>. */
export function PageTitle({ title }: { title?: string }) {
  const t = useTranslations("metadata");
  return (
    <>
      <title>{title ? `${title} · ${t("title")}` : t("title")}</title>
      <meta name="description" content={t("description")} />
    </>
  );
}
