import { z } from "zod";

export const Issue = z
  .object({
    path: z.string().meta({ example: "nodes[0].params.content" }),
    code: z.string().meta({ example: "TOO_SMALL" }),
    message: z.string(),
  })
  .meta({ id: "Issue" });
export type Issue = z.output<typeof Issue>;

export const ErrorResponse = z
  .object({
    statusCode: z.int().min(400).max(599),
    error: z.string().meta({ example: "Bad Request" }),
    message: z.string(),
    issues: z.array(Issue).optional(),
  })
  .meta({ id: "ErrorResponse" });
export type ErrorResponse = z.output<typeof ErrorResponse>;
