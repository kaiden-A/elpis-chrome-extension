import { z } from "zod";
import { CommonSchemas } from "@a2ui/web_core/v1_0";

export const ELPIS_CATALOG_ID = "https://elpis.app/a2ui/catalog/v1";

export const ALLOWED_BASIC_COMPONENTS = [
  "Column",
  "Row",
  "Card",
  "Text",
  "Divider",
  "Button",
  "TextField",
  "CheckBox",
  "ChoicePicker",
  "List",
  "Tabs",
  "Icon",
] as const;

export const ALLOWED_BASIC_FUNCTIONS = [
  "formatString",
  "formatNumber",
  "formatCurrency",
  "formatDate",
  "pluralize",
  "required",
  "regex",
  "length",
  "numeric",
  "email",
  "and",
  "or",
  "not",
] as const;

export const MetricCardApi = {
  name: "MetricCard",
  schema: z.object({
    label: CommonSchemas.DynamicString,
    value: CommonSchemas.DynamicString,
    delta: CommonSchemas.DynamicString.optional(),
    trend: z.enum(["up", "down", "flat"]).optional(),
    sentiment: z.enum(["positive", "negative", "neutral"]).optional(),
    caption: CommonSchemas.DynamicString.optional(),
  }),
};

export const CalloutApi = {
  name: "Callout",
  schema: z.object({
    tone: z.enum(["info", "success", "warning", "danger"]).default("info"),
    title: CommonSchemas.DynamicString.optional(),
    body: CommonSchemas.DynamicString,
  }),
};

export const DataTableApi = {
  name: "DataTable",
  schema: z.object({
    title: CommonSchemas.DynamicString.optional(),
    columns: z.array(z.string().min(1).max(80)).min(1).max(8),
    rows: z
      .array(z.array(z.union([z.string(), z.number()])))
      .min(1)
      .max(100),
    align: z.array(z.enum(["left", "right", "center"])).optional(),
    caption: CommonSchemas.DynamicString.optional(),
  }),
};

export const ChartApi = {
  name: "Chart",
  schema: z.object({
    kind: z.enum(["bar", "line", "area", "donut"]).default("bar"),
    title: CommonSchemas.DynamicString.optional(),
    labels: z.array(z.string().max(60)).min(1).max(20),
    series: z
      .array(
        z.object({
          name: z.string().min(1).max(40),
          values: z.array(z.number().finite()).min(1).max(20),
          tone: z.enum(["accent", "gold", "teal", "plum", "muted"]).optional(),
        }),
      )
      .min(1)
      .max(4),
    height: z.number().min(160).max(360).optional(),
    stacked: z.boolean().optional(),
    valueFormat: z.enum(["number", "compact", "percent", "currency"]).optional(),
    currency: z.string().length(3).optional(),
    caption: CommonSchemas.DynamicString.optional(),
  }),
};

export const QuizApi = {
  name: "Quiz",
  schema: z.object({
    title: CommonSchemas.DynamicString.optional(),
    questions: z
      .array(
        z.object({
          prompt: z.string().min(1).max(400),
          options: z.array(z.string().min(1).max(160)).min(2).max(6),
          correctIndex: z.number().int().min(0).max(5),
          explanation: z.string().max(600).optional(),
        }),
      )
      .min(1)
      .max(12),
  }),
};

export const ChecklistApi = {
  name: "Checklist",
  schema: z.object({
    title: CommonSchemas.DynamicString.optional(),
    items: z
      .array(
        z.object({
          text: z.string().min(1).max(240),
          done: z.boolean().optional(),
          note: z.string().max(240).optional(),
        }),
      )
      .min(1)
      .max(20),
  }),
};

export const TimelineApi = {
  name: "Timeline",
  schema: z.object({
    title: CommonSchemas.DynamicString.optional(),
    items: z
      .array(
        z.object({
          title: z.string().min(1).max(160),
          detail: z.string().max(400).optional(),
          meta: z.string().max(80).optional(),
          status: z.enum(["done", "current", "upcoming", "warning"]).optional(),
        }),
      )
      .min(1)
      .max(16),
  }),
};

export const SourcesApi = {
  name: "Sources",
  schema: z.object({
    title: CommonSchemas.DynamicString.optional(),
    items: z
      .array(
        z.object({
          title: z.string().min(1).max(200),
          url: z.string().min(1).max(2000),
          snippet: z.string().max(400).optional(),
          domain: z.string().max(120).optional(),
        }),
      )
      .min(1)
      .max(8),
  }),
};

export const CUSTOM_COMPONENT_APIS = [
  MetricCardApi,
  ChartApi,
  DataTableApi,
  QuizApi,
  ChecklistApi,
  TimelineApi,
  CalloutApi,
  SourcesApi,
];

export const ELPIS_CATALOG_INSTRUCTIONS = `\
Elpis builds compact, useful interfaces inside a narrow browser side panel.

Response shape:
- Lead with 1-3 short sentences of prose. Then add one interface only when it
  genuinely helps; a plain answer may have no interface.
- Put the artifact in a Card. Do not nest Cards more than two levels deep.
- Keep labels short. The panel is 360-520px wide.
- Use Text for prose inside cards. Markdown is allowed, but links belong in
  Sources and raw HTML is never allowed.

Data:
- Never invent numbers. If the page does not contain the data, ask for it or use
  Callout to explain what is missing.
- Charts: 1-20 labels, 1-4 series, numeric values only. Use Chart for trends and
  comparisons, DataTable for exact values, and MetricCard for 1-4 key numbers.
- Tables: at most 8 columns and 100 rows. Keep cells short.
- State the source and assumptions in a caption or Callout when they matter.

Learning:
- Quiz: 5 questions by default (max 12), 2-6 options each, exactly one
  correctIndex (zero-based), and one short explanation per question. Ground
  every question in the supplied page or the user's topic. Do not use trick
  questions or "all of the above".

Work:
- Checklist for tasks, Timeline for ordered plans, DataTable for comparisons,
  Callout for warnings and next steps.
- Use Sources only for links you actually have. Never fabricate URLs.`;
