import { useMemo, useReducer } from "react";

import { getNodeType } from "./catalog";
import {
  addNode,
  addTrigger,
  removeNode,
  renameNode,
  updateParam,
  validate,
  type RemoveResult,
  type Slot,
  type Workflow,
} from "./model";

/** An issue returned by the server on save, attached to the node its path points to. */
export type ServerIssueView = {
  readonly code: string;
  readonly message: string;
  readonly node?: string;
  /** The parameter concerned, when the issue's path ends in params.<name>. */
  readonly param?: string;
};

type State = {
  readonly workflow: Workflow;
  /** Issues of the last rejected save. Cleared by the next change, since they may no longer apply. */
  readonly serverIssues: readonly ServerIssueView[];
  /** Name of the node open in the side panel. */
  readonly selected: string | null;
  /** Where the node picker adds a node: a slot, or the first node when undefined. */
  readonly picker: { readonly slot?: Slot } | null;
};

type Action =
  | { type: "rename-workflow"; name: string }
  | { type: "open-picker"; slot?: Slot }
  | { type: "close-picker" }
  | { type: "pick"; nodeType: string }
  | { type: "select"; name: string | null }
  | { type: "update-param"; node: string; param: string; value: string }
  | { type: "rename-node"; current: string; next: string }
  | { type: "remove"; result: RemoveResult & { ok: true } }
  | { type: "server-issues"; issues: readonly ServerIssueView[] };

function reducer(state: State, action: Action): State {
  const next = apply(state, action);
  const changed = next.workflow !== state.workflow;
  return changed && next.serverIssues.length > 0 ? { ...next, serverIssues: [] } : next;
}

function apply(state: State, action: Action): State {
  switch (action.type) {
    case "rename-workflow":
      return { ...state, workflow: { ...state.workflow, name: action.name } };
    case "open-picker":
      return { ...state, picker: { slot: action.slot } };
    case "close-picker":
      return { ...state, picker: null };
    case "pick": {
      const def = getNodeType(action.nodeType);
      if (!def || !state.picker) return state;
      const { slot } = state.picker;
      if (!slot) {
        const workflow = addTrigger(state.workflow, def);
        return { ...state, workflow, picker: null, selected: workflow.nodes[0]?.name ?? null };
      }
      const { workflow, name } = addNode(state.workflow, slot, def);
      return { ...state, workflow, picker: null, selected: name || state.selected };
    }
    case "select":
      return { ...state, selected: action.name };
    case "update-param":
      return {
        ...state,
        workflow: updateParam(state.workflow, action.node, action.param, action.value),
      };
    case "rename-node":
      return {
        ...state,
        workflow: renameNode(state.workflow, action.current, action.next),
        selected: state.selected === action.current ? action.next : state.selected,
      };
    case "remove":
      return { ...state, workflow: action.result.workflow, selected: null };
    case "server-issues":
      return { ...state, serverIssues: action.issues };
    default:
      return state;
  }
}

export function useWorkflowEditor(initial: Workflow) {
  const [state, dispatch] = useReducer(reducer, {
    workflow: initial,
    serverIssues: [],
    selected: null,
    picker: null,
  });
  const issues = useMemo(() => validate(state.workflow), [state.workflow]);

  return {
    ...state,
    issues,
    /** Problems on a node, found here or by the server. */
    issueCount: (name: string) =>
      issues.filter((issue) => issue.node === name).length +
      state.serverIssues.filter((issue) => issue.node === name).length,
    setServerIssues: (list: readonly ServerIssueView[]) =>
      dispatch({ type: "server-issues", issues: list }),
    renameWorkflow: (name: string) => dispatch({ type: "rename-workflow", name }),
    openPicker: (slot?: Slot) => dispatch({ type: "open-picker", slot }),
    closePicker: () => dispatch({ type: "close-picker" }),
    pick: (nodeType: string) => dispatch({ type: "pick", nodeType }),
    select: (name: string | null) => dispatch({ type: "select", name }),
    updateParam: (node: string, param: string, value: string) =>
      dispatch({ type: "update-param", node, param, value }),
    renameNode: (current: string, next: string) => dispatch({ type: "rename-node", current, next }),
    /** Returns why the node cannot be removed, or null once it is. */
    removeNode: (name: string) => {
      const result = removeNode(state.workflow, name);
      if (!result.ok) return result.reason;
      dispatch({ type: "remove", result });
      return null;
    },
  };
}

export type WorkflowEditor = ReturnType<typeof useWorkflowEditor>;
