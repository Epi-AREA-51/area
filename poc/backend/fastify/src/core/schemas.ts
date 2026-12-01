import { z } from 'zod';

/*
 * Schémas du contrat HTTP. Ils valident les entrées ET alimentent la description
 * OpenAPI dans les deux frameworks : une seule source pour le code et la doc.
 * `.meta({ id })` en fait des composants nommés dans l'OpenAPI.
 */

const Labels = z.object({ fr: z.string(), en: z.string() }).meta({ id: 'Labels' });

const Output = z
  .object({
    key: z.string(),
    type: z.enum(['string', 'number', 'boolean']),
    label: Labels,
  })
  .meta({ id: 'OutputDeclaration' });

const CapabilityDescription = z
  .object({
    id: z.string().meta({ example: 'gmail.email_received' }),
    name: Labels,
    description: Labels,
    params: z.record(z.string(), z.unknown()).describe('JSON Schema des paramètres'),
    outputs: z.array(Output),
  })
  .meta({ id: 'CapabilityDescription' });

export const Catalog = z
  .object({
    version: z.int().positive(),
    services: z.array(
      z.object({
        id: z.string(),
        name: Labels,
        actions: z.array(CapabilityDescription),
        reactions: z.array(CapabilityDescription),
      }),
    ),
  })
  .meta({ id: 'Catalog' });
export type Catalog = z.infer<typeof Catalog>;

const ParamValue = z.union([z.string().max(5000), z.number(), z.boolean()]);
const Params = z.record(z.string(), ParamValue).meta({ id: 'Params' });
const StepId = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/, 'identifiant en snake_case, 32 caractères max');

const ReactionStep = z
  .object({
    type: z.literal('reaction'),
    id: StepId,
    reaction: z.string().meta({ example: 'discord.send_message' }),
    params: Params,
  })
  .meta({ id: 'ReactionStep' });

const ConditionStep = z
  .object({
    type: z.literal('condition'),
    id: StepId,
    if: z.object({
      left: z.string().meta({ example: '{{ trigger.hasAttachment }}' }),
      op: z.enum(['eq', 'neq', 'contains']),
      right: ParamValue,
    }),
    then: z.array(ReactionStep).min(1),
    else: z.array(ReactionStep),
  })
  .meta({ id: 'ConditionStep' });

const Step = z.discriminatedUnion('type', [ReactionStep, ConditionStep]);

export const CreateWorkflow = z
  .object({
    name: z.string().min(1).max(100),
    trigger: z.object({
      action: z.string().meta({ example: 'gmail.email_received' }),
      params: Params,
    }),
    steps: z.array(Step).min(1),
  })
  .meta({ id: 'CreateWorkflow' });
export type CreateWorkflow = z.infer<typeof CreateWorkflow>;

export const Workflow = CreateWorkflow.extend({
  id: z.uuid(),
  ownerId: z.string(),
  catalogVersion: z.int().positive(),
  createdAt: z.iso.datetime(),
}).meta({ id: 'Workflow' });
export type Workflow = z.infer<typeof Workflow>;

export const WorkflowIdParams = z.object({ id: z.uuid() });

export const Issue = z
  .object({
    path: z.string().meta({ example: 'steps[0].params.content' }),
    code: z.string().meta({ example: 'UNDECLARED_REFERENCE' }),
    message: z.string(),
  })
  .meta({ id: 'Issue' });
export type Issue = z.infer<typeof Issue>;

/** Format unique des erreurs, quel que soit le framework. */
export const ErrorResponse = z
  .object({
    statusCode: z.int(),
    error: z.string(),
    message: z.string(),
    issues: z.array(Issue).optional(),
  })
  .meta({ id: 'ErrorResponse' });
export type ErrorResponse = z.infer<typeof ErrorResponse>;

export const Health = z.object({ status: z.literal('ok') }).meta({ id: 'Health' });
export type Health = z.infer<typeof Health>;

/** Journal d'exécution, nœud par nœud : ce que l'utilisateur consulte après coup. */
export const NodeLog = z
  .object({
    stepId: z.string(),
    status: z.enum(['success', 'failed']),
    at: z.iso.datetime(),
    outputs: z.record(z.string(), z.unknown()).optional(),
    error: z.string().optional(),
  })
  .meta({ id: 'NodeLog' });
export type NodeLog = z.infer<typeof NodeLog>;

export const Execution = z
  .object({
    id: z.string(),
    eventKey: z.string().describe("Clé externe de l'événement déclencheur"),
    status: z.enum(['running', 'success', 'failed']),
    startedAt: z.iso.datetime(),
    finishedAt: z.iso.datetime().optional(),
    nodes: z.array(NodeLog),
  })
  .meta({ id: 'Execution' });
export type Execution = z.infer<typeof Execution>;

export const ExecutionList = z.array(Execution).meta({ id: 'ExecutionList' });
