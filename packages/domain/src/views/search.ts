import type { Card, Workspace } from "../model/workspace.ts";
import { createPlacer } from "../rules/place.ts";
import { type Target, titleOf } from "../rules/soft-links.ts";

export type HitKind = "card" | "stream" | "task" | "note";

export interface Hit {
  id: string;
  kind: HitKind;
  /** 名称，或命中的那一段文字 */
  text: string;
  card: Card;
  /** 打开哪一项 */
  target: Target;
  /** 备注写在谁上面 */
  owner: string;
  archived: boolean;
}

interface Entry extends Hit {
  /** 也参与搜索，但平时不显示的文字，例如说明 */
  more: string;
}

const KIND_ORDER: readonly HitKind[] = ["card", "stream", "task", "note"];
const EXCERPT_BEFORE = 12;
const EXCERPT_LENGTH = 60;

const plain = (text: string) => text.normalize("NFC").toLowerCase();
/** 用空格隔开的几个词都要出现。 */
const termsOf = (query: string) => plain(query).split(/\s+/).filter(Boolean);

/** 长文字只取命中位置附近的一段。 */
function excerpt(text: string, term: string): string {
  const oneLine = text.trim().replace(/\s+/g, " ");
  const start = Math.max(0, plain(oneLine).indexOf(term) - EXCERPT_BEFORE);
  const part = oneLine.slice(start, start + EXCERPT_LENGTH);
  return `${start > 0 ? "…" : ""}${part}${start + EXCERPT_LENGTH < oneLine.length ? "…" : ""}`;
}

function entriesOf(ws: Workspace): Entry[] {
  const placeOf = createPlacer(ws);
  const entry = (id: string, kind: HitKind, target: Target, text: string, more: string | null = null): Entry[] => {
    const place = placeOf(target.type, target.id);
    if (!place) return [];
    return [{ id, kind, text, more: more ?? "", card: place.card, target, owner: titleOf(place), archived: place.archived }];
  };
  return [
    ...ws.cards.flatMap((row) => entry(row.id, "card", { type: "card", id: row.id }, row.title, row.description)),
    ...ws.streams.flatMap((row) => entry(row.id, "stream", { type: "stream", id: row.id }, row.title ?? "", row.description)),
    ...ws.tasks.flatMap((row) => entry(row.id, "task", { type: "task", id: row.id }, row.title, row.description)),
    ...ws.notes.flatMap((row) => entry(row.id, "note", { type: row.targetType, id: row.targetId }, row.content)),
  ];
}

/** 搜索卡片、任务流、任务和备注（顶-6），包括已归档的。名称命中的在前，已归档的在后。 */
export function search(ws: Workspace, query: string): Hit[] {
  const terms = termsOf(query);
  const [first] = terms;
  if (!first) return [];
  const has = (text: string) => terms.every((term) => plain(text).includes(term));
  return entriesOf(ws)
    .filter(({ text, more }) => has(`${text}\n${more}`))
    .map(({ more, ...hit }) => {
      const inName = plain(hit.text).includes(first);
      const text = hit.kind === "note" ? excerpt(hit.text, first) : hit.text;
      return { hit: { ...hit, text: inName ? text : `${text}：${excerpt(more, first)}` }, rank: rankOf(hit, inName) };
    })
    .toSorted((a, b) => a.rank - b.rank)
    .map(({ hit }) => hit);
}

const rankOf = (hit: Hit, inName: boolean) =>
  (hit.archived ? 100 : 0) + (inName ? 0 : 10) + KIND_ORDER.indexOf(hit.kind);
