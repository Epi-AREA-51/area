import { PlusIcon } from "lucide-react";
import { useTranslations } from "use-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { getNodeType } from "../lib/catalog";
import { BRANCHES, findNode, kindOf, outgoing, rootNode, type Branch } from "../lib/model";
import { useBuilderText } from "../lib/use-builder-text";
import type { WorkflowEditor } from "../lib/use-workflow-editor";

/**
 * The same workflow as the canvas, as nested lists: the steps in order, and the two branches of the
 * condition under it. The keyboard and screen reader view of the builder.
 */
export function WorkflowList({ editor }: { editor: WorkflowEditor }) {
  const t = useTranslations("builder");
  const root = rootNode(editor.workflow);

  return (
    <section aria-label={t("list.label")} className="rounded-lg border p-4">
      {root ? (
        <Steps editor={editor} start={root.name} />
      ) : (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">{t("list.empty")}</p>
          <Button type="button" variant="outline" onClick={() => editor.openPicker()}>
            <PlusIcon aria-hidden="true" />
            {t("canvas.addTrigger")}
          </Button>
        </div>
      )}
    </section>
  );
}

function Steps({ editor, start }: { editor: WorkflowEditor; start: string }) {
  const t = useTranslations("builder");
  const text = useBuilderText();
  const { workflow } = editor;

  const items = [];
  let current = findNode(workflow, start);
  const seen = new Set<string>();
  while (current && !seen.has(current.name)) {
    seen.add(current.name);
    const node = current;
    const def = getNodeType(node.type);
    const issueCount = editor.issueCount(node.name);
    const isCondition = kindOf(node) === "condition";
    const links = outgoing(workflow, node.name);

    items.push(
      <li key={node.name} className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => editor.select(node.name)}
          aria-pressed={editor.selected === node.name}
          className={cn(
            "flex w-full items-center justify-between gap-3 rounded-md border bg-card px-3 py-2 text-left transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
            editor.selected === node.name && "border-primary ring-2 ring-primary",
          )}
        >
          <span className="flex flex-col">
            <span className="text-xs text-muted-foreground">
              {def ? `${text.kindLabel(def)} · ${text.serviceLabel(def)}` : node.type}
            </span>
            <span className="font-medium">{text.nodeLabel(node)}</span>
            <span className="font-mono text-xs text-muted-foreground">{node.name}</span>
          </span>
          {issueCount > 0 && (
            <Badge variant="destructive">{t("list.issues", { count: issueCount })}</Badge>
          )}
        </button>
        {isCondition && (
          <ul className="ml-4 flex flex-col gap-3 border-l pl-4">
            {BRANCHES.map((branch) => (
              <BranchItem key={branch} editor={editor} condition={node.name} branch={branch} />
            ))}
          </ul>
        )}
      </li>,
    );

    if (isCondition) break;
    const next = links[0];
    if (!next) {
      items.push(
        <li key="add">
          <AddButton
            label={t("canvas.addStep", { name: node.name })}
            onClick={() => editor.openPicker({ after: node.name })}
          />
        </li>,
      );
      break;
    }
    current = findNode(workflow, next.to);
  }

  return <ol className="flex flex-col gap-2">{items}</ol>;
}

function BranchItem({
  editor,
  condition,
  branch,
}: {
  editor: WorkflowEditor;
  condition: string;
  branch: Branch;
}) {
  const t = useTranslations("builder");
  const link = outgoing(editor.workflow, condition).find((other) => other.branch === branch);
  const name = t(`branches.${branch}`);

  return (
    <li className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{name}</h3>
      {link ? (
        <Steps editor={editor} start={link.to} />
      ) : (
        <AddButton
          label={t("canvas.addInBranch", { branch: name, name: condition })}
          onClick={() => editor.openPicker({ after: condition, branch })}
        />
      )}
    </li>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" className="border-dashed" onClick={onClick}>
      <PlusIcon aria-hidden="true" />
      {label}
    </Button>
  );
}
