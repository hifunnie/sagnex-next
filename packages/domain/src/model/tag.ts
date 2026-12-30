export const TAG_COLORS = [
  "emerald",
  "cerulean",
  "indigo",
  "amber",
  "terracotta",
  "pine",
  "ochre",
  "slate",
] as const;
export type TagColor = (typeof TAG_COLORS)[number];
