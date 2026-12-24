import { BracesIcon, InfoIcon, SaveIcon } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/error";

import { issueNode, issueParam, useCreateWorkflow } from "../lib/api";
import type { Workflow } from "../lib/model";
import { useBuilderText } from "../lib/use-builder-text";
import { useWorkflowEditor, type WorkflowEditor as Editor } from "../lib/use-workflow-editor";
import { NodePanel } from "./node-panel";
import { NodePicker } from "./node-picker";
import { WorkflowCanvas } from "./workflow-canvas";
import { WorkflowList } from "./workflow-list";

/**
 * The workflow builder (#29): a canvas in the style of node-based automation tools, a side panel to
 * set each step, and a list view with the same content for keyboard and screen reader users.
 */
type WorkflowEditorProps = {
  initial: Workflow;
  /** Id of a saved workflow. The contract has no route to change one yet, so it is read only. */
  savedId?: string;
};

export function WorkflowEditor({ initial, savedId }: WorkflowEditorProps) {
  const t = useTranslations("builder");
  const editor = useWorkflowEditor(initial);
  const create = useCreateWorkflow();
  const router = useRouter();
  const nameId = useId();

  function save() {
    if (editor.issues.length > 0) {
      toast.error(t("toolbar.saveBlocked", { count: editor.issues.length }));
      return;
    }
    const sent = editor.workflow;
    create.mutate(sent, {
      onSuccess: (saved) => {
        toast.success(t("save.saved"));
        void router.replace(`/workflows/${saved.id}/builder`);
      },
      onError: (error) => {
        const issues = error instanceof ApiError ? (error.body?.issues ?? []) : [];
        if (error instanceof ApiError && error.status === 400 && issues.length > 0) {
          editor.setServerIssues(
            issues.map((issue) => ({
              ...issue,
              node: issueNode(issue, sent),
              param: issueParam(issue),
            })),
          );
          toast.error(t("save.rejected", { count: issues.length }));
        } else {
          toast.error(t("save.failed"));
        }
      },
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {savedId && (
        <p className="flex items-start gap-2 rounded-md border-l-4 border-l-primary bg-accent px-3 py-2 text-sm text-accent-foreground">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t("save.readOnly")}
        </p>
      )}

      <Tabs defaultValue="canvas" className="gap-4">
        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3 shadow-xs">
          <div className="flex min-w-60 flex-1 flex-col gap-2">
            <Label htmlFor={nameId}>{t("toolbar.name")}</Label>
            <Input
              id={nameId}
              value={editor.workflow.name}
              onChange={(event) => editor.renameWorkflow(event.target.value)}
              autoComplete="off"
            />
          </div>
          <TabsList aria-label={t("toolbar.view")}>
            <TabsTrigger value="canvas">{t("toolbar.canvas")}</TabsTrigger>
            <TabsTrigger value="list">{t("toolbar.list")}</TabsTrigger>
          </TabsList>
          <JsonDialog workflow={editor.workflow} />
          {!savedId && (
            <Button type="button" onClick={save} disabled={create.isPending}>
              <SaveIcon aria-hidden="true" />
              {create.isPending ? t("save.saving") : t("toolbar.save")}
            </Button>
          )}
        </div>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div>
            <TabsContent value="canvas">
              <WorkflowCanvas editor={editor} />
            </TabsContent>
            <TabsContent value="list">
              <WorkflowList editor={editor} />
            </TabsContent>
          </div>
          {editor.selected ? (
            <NodePanel key={editor.selected} editor={editor} name={editor.selected} />
          ) : (
            <IssueList editor={editor} />
          )}
        </div>
      </Tabs>

      <NodePicker editor={editor} />
    </div>
  );
}

type IssueItem = { key: string; message: string; node?: string };

function IssueList({ editor }: { editor: Editor }) {
  const t = useTranslations("builder.issues");
  const text = useBuilderText();
  const id = useId();

  const local = editor.issues.map((issue) => ({
    key: `${issue.code}-${issue.node ?? ""}-${issue.param ?? ""}-${issue.detail ?? ""}`,
    message: text.issueText(issue),
    node: issue.node,
  }));
  const server = editor.serverIssues.map((issue, index) => ({
    key: `server-${index}`,
    message: text.serverIssueText(issue),
    node: issue.node,
  }));

  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-lg border bg-card p-5 shadow-sm lg:sticky lg:top-6"
    >
      <h2 id={id} className="font-semibold">
        {t("title")}
      </h2>
      {local.length === 0 && server.length === 0 && (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      )}
      {server.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-medium">{t("serverTitle")}</h3>
          <Issues editor={editor} items={server} />
        </div>
      )}
      {local.length > 0 && <Issues editor={editor} items={local} />}
    </section>
  );
}

function Issues({ editor, items }: { editor: Editor; items: IssueItem[] }) {
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {items.map(({ key, message, node }) => (
        <li key={key}>
          {node ? (
            <button
              type="button"
              onClick={() => editor.select(node)}
              className="text-left text-destructive underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
            >
              {message}
            </button>
          ) : (
            <span className="text-destructive">{message}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function JsonDialog({ workflow }: { workflow: Workflow }) {
  const t = useTranslations("builder");
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          <BracesIcon aria-hidden="true" />
          {t("toolbar.showJson")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("json.title")}</DialogTitle>
          <DialogDescription>{t("json.description")}</DialogDescription>
        </DialogHeader>
        <pre className="rounded-md bg-muted p-3 text-xs break-all whitespace-pre-wrap">
          {JSON.stringify(workflow, null, 2)}
        </pre>
      </DialogContent>
    </Dialog>
  );
}
