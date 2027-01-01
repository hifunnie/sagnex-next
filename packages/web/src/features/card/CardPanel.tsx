import { buildCardDetail, type Card, type Workspace, type Ymd } from "@sagnex/domain";
import { useState } from "react";
import { Button, DrawerSection, Hint, Inline, ListPopover, TagChip } from "@/ui";
import { CreateTagDialog, tagPage } from "../shared/tag-list";
import { Computed } from "./Computed";
import type { OnConnect } from "./connect";
import { NameFields } from "./NameFields";
import { NotesSection } from "./NotesSection";
import { SoftLinks } from "./SoftLinks";

function Tags({ workspace, card, locked }: { workspace: Workspace; card: Card; locked: boolean }) {
  const [creating, setCreating] = useState(false);
  const tags = buildCardDetail(workspace, card.id)?.tags ?? [];
  const edit = (
    <ListPopover
      {...tagPage(workspace, card.id, () => setCreating(true))}
      side="end"
      trigger={(props) => (
        <Button {...props} small icon="tag" aria-label="编辑标签">
          编辑
        </Button>
      )}
    />
  );
  return (
    <DrawerSection title="标签" action={!locked && edit}>
      {tags.length === 0 && <Hint>没有标签</Hint>}
      <Inline>
        {tags.map((tag) => (
          <TagChip key={tag.id} {...tag} />
        ))}
      </Inline>
      {creating && <CreateTagDialog workspace={workspace} cardId={card.id} onClose={() => setCreating(false)} />}
    </DrawerSection>
  );
}

export function CardPanel({ workspace, today, locked, card, onConnect }: { workspace: Workspace; today: Ymd; locked: boolean; card: Card; onConnect: OnConnect }) {
  const target = { type: "card", id: card.id } as const;
  const summary = buildCardDetail(workspace, card.id)?.summary;
  return (
    <>
      <NameFields target={target} title={card.title} description={card.description} locked={locked} />
      {summary && <Computed summary={summary} />}
      <Tags workspace={workspace} card={card} locked={locked} />
      <SoftLinks workspace={workspace} target={target} locked={locked} onConnect={onConnect} />
      <NotesSection workspace={workspace} target={target} today={today} locked={locked} />
    </>
  );
}
