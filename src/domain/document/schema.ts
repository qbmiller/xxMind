import { z } from "zod"
import type { MindDocument } from "./types"

const finiteNumber = z.number().finite()

const textMarkSchema = z.object({
  from: z.number().int().nonnegative(),
  to: z.number().int().nonnegative(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  strike: z.boolean().optional(),
  href: z.string().url().optional(),
})

const nodeStyleSchema = z.object({
  shape: z
    .enum(["rounded-rectangle", "rectangle", "ellipse"])
    .optional(),
  color: z.string().optional(),
  backgroundColor: z.string().optional(),
  borderColor: z.string().optional(),
  fontFamily: z.string().optional(),
  fontSize: finiteNumber.positive().optional(),
  fontWeight: finiteNumber.positive().optional(),
  textAlign: z.enum(["left", "center", "right"]).optional(),
  width: finiteNumber.positive().optional(),
  wrapText: z.boolean().optional(),
  branchColor: z.string().optional(),
  branchWidth: finiteNumber.positive().optional(),
  branchStyle: z.enum(["curve", "elbow", "straight"]).optional(),
  branchDash: z.array(finiteNumber.nonnegative()).optional(),
})

const relationStyleSchema = z.object({
  color: z.string().optional(),
  width: finiteNumber.positive().optional(),
  dash: z.array(finiteNumber.nonnegative()).optional(),
  startArrow: z.enum(["none", "arrow"]).optional(),
  endArrow: z.enum(["none", "arrow"]).optional(),
})

const nodeSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().min(1).nullable(),
  order: z.number().int().nonnegative(),
  branchDirection: z.enum(["left", "right", "up", "down"]).optional(),
  text: z.object({
    plainText: z.string(),
    marks: z.array(textMarkSchema),
  }),
  folded: z.boolean(),
  style: nodeStyleSchema,
  image: z
    .object({
      assetId: z.string().min(1),
      position: z.enum(["top", "bottom", "left", "right"]),
      width: finiteNumber.positive(),
    })
    .nullable(),
  notesMarkdown: z.string(),
  tags: z.array(z.string()),
  task: z.object({ completed: z.boolean() }).nullable(),
})

export const mindDocumentSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  title: z.string(),
  roots: z.array(
    z.object({
      nodeId: z.string().min(1),
      position: z.object({ x: finiteNumber, y: finiteNumber }),
      layout: z.enum([
        "right",
        "left",
        "balanced",
        "down",
        "vertical-balanced",
      ]),
    }),
  ),
  nodes: z.record(z.string(), nodeSchema),
  associations: z.array(
    z.object({
      id: z.string().min(1),
      sourceNodeId: z.string().min(1),
      targetNodeId: z.string().min(1),
      label: z.string(),
      style: relationStyleSchema,
    }),
  ),
  summaries: z.array(
    z.object({
      id: z.string().min(1),
      memberNodeIds: z.array(z.string().min(1)).min(1),
      summaryNodeId: z.string().min(1),
      direction: z.enum(["left", "right", "top", "bottom"]),
      style: relationStyleSchema,
    }),
  ),
  assets: z.record(
    z.string(),
    z.object({
      id: z.string().min(1),
      mediaType: z.string().min(1),
      fileName: z.string().min(1),
      byteLength: z.number().int().nonnegative(),
      sha256: z.string().min(1),
    }),
  ),
  theme: z.object({
    id: z.string().min(1),
    name: z.string(),
    canvasColor: z.string(),
    rootStyle: nodeStyleSchema,
    nodeStyle: nodeStyleSchema,
  }),
  view: z.object({
    mode: z.enum(["mindmap", "outline"]),
    zoom: finiteNumber.positive(),
    viewport: z.object({ x: finiteNumber, y: finiteNumber }),
  }),
})

export function parseMindDocument(input: unknown): MindDocument {
  if (
    typeof input === "object" &&
    input !== null &&
    "schemaVersion" in input &&
    input.schemaVersion !== 1
  ) {
    throw new Error(`Unsupported document schema version: ${String(input.schemaVersion)}`)
  }

  return mindDocumentSchema.parse(input) as MindDocument
}
