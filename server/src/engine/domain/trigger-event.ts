// TriggerEvent (#28): an occurrence of an Action, detected at a third-party service,
// for one workflow (docs/data-model.md, "TriggerEvent").
// Only the key is kept: whether to store the content is still an open decision.
// The content (PR title, author...) follows another path: the trigger's NodeRun, in the Run.

export type TriggerEvent = {
  readonly eventId: string;
  readonly workflowId: string;
};
