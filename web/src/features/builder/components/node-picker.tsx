import { useId, useState } from "react";
import { useTranslations } from "use-intl";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import { nodeTypesOfKinds, SERVICES, type NodeTypeDef } from "../lib/catalog";
import { allowedKinds } from "../lib/model";
import { KIND_DOT, SERVICE_ICONS } from "../lib/service-icons";
import { useBuilderText } from "../lib/use-builder-text";
import type { WorkflowEditor } from "../lib/use-workflow-editor";

/** Lower case, without accents: "Créer" matches "creer". */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Lists the node types allowed at the chosen place, grouped by service, with a search field. */
export function NodePicker({ editor }: { editor: WorkflowEditor }) {
  const t = useTranslations("builder.picker");
  const text = useBuilderText();
  const [query, setQuery] = useState("");
  const searchId = useId();

  const { picker, workflow } = editor;
  const open = picker !== null;
  const isFirst = open && !picker.slot;
  const kinds = open ? allowedKinds(workflow, picker.slot) : [];

  const search = normalize(query.trim());
  const matches = (def: NodeTypeDef) =>
    search === "" ||
    [text.typeLabel(def), text.typeDescription(def), text.serviceLabel(def)].some((value) =>
      normalize(value).includes(search),
    );
  const types = nodeTypesOfKinds(kinds).filter(matches);
  const groups = SERVICES.map((service) => ({
    service,
    types: types.filter((def) => def.service === service),
  })).filter((group) => group.types.length > 0);

  function onOpenChange(next: boolean) {
    if (!next) {
      editor.closePicker();
      setQuery("");
    }
  }

  function pick(def: NodeTypeDef) {
    editor.pick(def.type);
    setQuery("");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isFirst ? t("triggerTitle") : t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <label htmlFor={searchId} className="sr-only">
          {t("search")}
        </label>
        <Input
          id={searchId}
          type="search"
          placeholder={t("search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {groups.length === 0 ? (
          <output className="block text-sm text-muted-foreground">{t("empty")}</output>
        ) : (
          <div className="flex flex-col gap-4">
            {groups.map(({ service, types: group }) => {
              const first = group[0];
              return (
                <section key={service} aria-labelledby={`${searchId}-${service}`}>
                  <h3
                    id={`${searchId}-${service}`}
                    className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase"
                  >
                    {first ? text.serviceLabel(first) : service}
                  </h3>
                  <ul className="flex flex-col gap-1">
                    {group.map((def) => {
                      const Icon = SERVICE_ICONS[def.service];
                      return (
                        <li key={def.type}>
                          <button
                            type="button"
                            onClick={() => pick(def)}
                            className="flex w-full items-start gap-3 rounded-md border px-3 py-2.5 text-left transition-colors hover:border-ring hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                          >
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                              <Icon aria-hidden="true" className="size-4" />
                            </span>
                            <span className="flex flex-col">
                              <span className="font-medium">{text.typeLabel(def)}</span>
                              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                                <span
                                  aria-hidden="true"
                                  className={`size-1.5 shrink-0 rounded-full ${KIND_DOT[def.kind]}`}
                                />
                                {text.kindLabel(def)} · {text.typeDescription(def)}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
