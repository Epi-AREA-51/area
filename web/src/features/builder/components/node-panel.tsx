import { BracesIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { getNodeType, type ParamDef } from "../lib/catalog";
import {
  availableValues,
  BRANCHES,
  checkNodeName,
  findNode,
  kindOf,
  referenceText,
  type AvailableValue,
  type RenameError,
} from "../lib/model";
import { SERVICE_ICONS } from "../lib/service-icons";
import { useBuilderText } from "../lib/use-builder-text";
import type { WorkflowEditor } from "../lib/use-workflow-editor";

type NodePanelProps = {
  editor: WorkflowEditor;
  name: string;
};

/**
 * Settings of the selected node: its name, its parameters, and the values of the previous nodes
 * that can be inserted in them as {{node.key}}. Rendered with a `key` per node, so its local state
 * starts again when another node is selected.
 */
export function NodePanel({ editor, name }: NodePanelProps) {
  const t = useTranslations("builder");
  const text = useBuilderText();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const id = useId();

  const node = findNode(editor.workflow, name);
  const def = node ? getNodeType(node.type) : undefined;

  // Opening the panel moves the focus to it, so keyboard and screen reader users land on it.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  if (!node) return null;

  const values = availableValues(editor.workflow, node.name);
  const nodeIssues = editor.issues.filter((issue) => issue.node === node.name);
  const isCondition = kindOf(node) === "condition";

  function insertValue(param: string, value: AvailableValue) {
    const input = inputs.current.get(param);
    const current = node?.params[param] ?? "";
    const reference = referenceText(value);
    const start = input?.selectionStart ?? current.length;
    const end = input?.selectionEnd ?? current.length;
    editor.updateParam(name, param, current.slice(0, start) + reference + current.slice(end));
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + reference.length, start + reference.length);
    });
  }

  function remove() {
    const reason = editor.removeNode(name);
    if (reason) toast.error(t(`panel.removeErrors.${reason}`));
    else toast.success(t("panel.removed", { name }));
  }

  return (
    <aside
      aria-labelledby={`${id}-heading`}
      className="flex flex-col gap-5 rounded-lg border bg-card p-5 text-card-foreground shadow-sm lg:sticky lg:top-6"
    >
      <div className="flex items-start gap-3 border-b pb-4">
        {def && <PanelIcon service={def.service} />}
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">
            {def ? `${text.kindLabel(def)} · ${text.serviceLabel(def)}` : node.type}
          </p>
          <h2
            id={`${id}-heading`}
            ref={headingRef}
            tabIndex={-1}
            className="text-lg font-semibold focus:outline-none"
          >
            {text.nodeLabel(node)}
          </h2>
          {def && <p className="text-sm text-muted-foreground">{text.typeDescription(def)}</p>}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => editor.select(null)}
          aria-label={t("panel.close")}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>

      <RenameForm editor={editor} name={node.name} />

      {def?.params.map((param) => (
        <ParamField
          key={param.name}
          param={param}
          value={node.params[param.name] ?? ""}
          values={values}
          issues={[
            ...nodeIssues
              .filter((issue) => issue.param === param.name)
              .map((issue) => text.issueText(issue)),
            ...editor.serverIssues
              .filter((issue) => issue.node === node.name && issue.param === param.name)
              .map((issue) => text.serverIssueText(issue)),
          ]}
          inputRef={(element) => {
            if (element) inputs.current.set(param.name, element);
            else inputs.current.delete(param.name);
          }}
          onChange={(value) => editor.updateParam(node.name, param.name, value)}
          onInsert={(value) => insertValue(param.name, value)}
        />
      ))}

      {def && def.publishes.length > 0 && (
        <div className="text-sm">
          <h3 className="font-medium">{t("panel.publishes")}</h3>
          <ul className="mt-1 flex flex-wrap gap-1">
            {def.publishes.map((key) => (
              <li key={key}>
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  {referenceText({ node: node.name, key })}
                </code>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t pt-4">
        {isCondition ? (
          BRANCHES.map((branch) => (
            <Button
              key={branch}
              type="button"
              variant="outline"
              size="sm"
              className="h-auto min-h-8 max-w-full justify-start py-1.5 text-left whitespace-normal"
              onClick={() => editor.openPicker({ after: node.name, branch })}
            >
              <PlusIcon aria-hidden="true" />
              {t("canvas.addInBranch", { branch: t(`branches.${branch}`), name: node.name })}
            </Button>
          ))
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => editor.openPicker({ after: node.name })}
          >
            <PlusIcon aria-hidden="true" />
            {t("panel.addAfter")}
          </Button>
        )}
        <Button type="button" variant="destructive" size="sm" onClick={remove}>
          <Trash2Icon aria-hidden="true" />
          {t("panel.remove")}
        </Button>
      </div>
    </aside>
  );
}

function PanelIcon({ service }: { service: keyof typeof SERVICE_ICONS }) {
  const Icon = SERVICE_ICONS[service];
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
      <Icon aria-hidden="true" className="size-5" />
    </span>
  );
}

function RenameForm({ editor, name }: { editor: WorkflowEditor; name: string }) {
  const t = useTranslations("builder.panel");
  const [value, setValue] = useState(name);
  const [error, setError] = useState<RenameError | null>(null);
  const id = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = value.trim();
    const problem = checkNodeName(editor.workflow, name, next);
    setError(problem);
    if (!problem) editor.renameNode(name, next);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      <Label htmlFor={`${id}-name`}>{t("name")}</Label>
      <div className="flex gap-2">
        <Input
          id={`${id}-name`}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-invalid={error !== null}
          aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
          className="font-mono"
          autoComplete="off"
        />
        <Button type="submit" variant="secondary">
          {t("rename")}
        </Button>
      </div>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {t("nameHelp")}
      </p>
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {t(`nameErrors.${error}`)}
        </p>
      )}
    </form>
  );
}

function groupByNode(values: AvailableValue[]): [string, AvailableValue[]][] {
  const groups = new Map<string, AvailableValue[]>();
  for (const value of values) groups.set(value.node, [...(groups.get(value.node) ?? []), value]);
  return [...groups];
}

type ParamFieldProps = {
  param: ParamDef;
  value: string;
  values: AvailableValue[];
  issues: string[];
  inputRef: (element: HTMLInputElement | null) => void;
  onChange: (value: string) => void;
  onInsert: (value: AvailableValue) => void;
};

function ParamField({
  param,
  value,
  values,
  issues,
  inputRef,
  onChange,
  onInsert,
}: ParamFieldProps) {
  const t = useTranslations("builder");
  const text = useBuilderText();
  const id = useId();
  const label = text.paramLabel(param.name);
  const describedBy = issues.length > 0 ? `${id}-issues` : undefined;
  const inserted = useRef(false);

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        {label}
        {param.required && (
          <span className="text-xs font-normal text-muted-foreground">({t("panel.required")})</span>
        )}
      </Label>
      {param.options ? (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={id} aria-invalid={issues.length > 0} aria-describedby={describedBy}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {param.options.map((option) => (
              <SelectItem key={option} value={option}>
                {t(`operators.${option}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <div className="flex gap-2">
          <Input
            id={id}
            ref={inputRef}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={issues.length > 0}
            aria-describedby={describedBy}
            aria-required={param.required}
            autoComplete="off"
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t("panel.insertValueFor", { param: label })}
                title={t("panel.insertValue")}
              >
                <BracesIcon aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="max-h-72 overflow-y-auto"
              onCloseAutoFocus={(event) => {
                // After an insertion the focus goes back to the field, not to the menu button.
                if (inserted.current) event.preventDefault();
                inserted.current = false;
              }}
            >
              {values.length === 0 ? (
                <DropdownMenuLabel className="font-normal text-muted-foreground">
                  {t("panel.noValues")}
                </DropdownMenuLabel>
              ) : (
                groupByNode(values).map(([node, items]) => (
                  <DropdownMenuGroup key={node}>
                    <DropdownMenuLabel className="font-mono text-xs">{node}</DropdownMenuLabel>
                    {items.map((item) => (
                      <DropdownMenuItem
                        key={item.key}
                        onSelect={() => {
                          inserted.current = true;
                          onInsert(item);
                        }}
                      >
                        <code className="text-xs">{referenceText(item)}</code>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      {issues.length > 0 && (
        <ul id={`${id}-issues`} className="text-sm text-destructive">
          {issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
