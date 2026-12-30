import { cardLinksOf, type LinkedItem, type Place, relatable, type SoftLink, softLinksOf, titleOf, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { openCard, type Target } from "@/data/route";
import { Button, DrawerSection, Hint, Icon, IconButton, LinkRow, ListPopover, StatusMark, TextField } from "@/ui";
import { FormDialog } from "../shared/FormDialog";

const MAX_DESCRIPTION = 140;
const KINDS = { card: "卡片", stream: "任务流", task: "任务" };

function leadOf(type: Target["type"], { task }: Place) {
  return task ? <StatusMark status={task.status} /> : <Icon name={type === "card" ? "card" : "flow"} />;
}

function DescriptionDialog({ link, onClose }: { link: SoftLink; onClose: () => void }) {
  const [text, setText] = useState(link.description ?? "");
  const submit = () => {
    const input = { id: link.id, from: link.description, to: text.trim() || null };
    return perform({ name: "update-soft-link", input }, "关联说明已保存", onClose);
  };
  return (
    <FormDialog title="关联说明" action="保存" onSubmit={submit} onClose={onClose}>
      <TextField label="它们有什么关系？可以不写" value={text} onChange={setText} maxLength={MAX_DESCRIPTION} />
    </FormDialog>
  );
}

/** 和谁有关：能选卡片、任务流、任务，不能建立的不出现（关联-1、关联-2）。 */
function AddLink({ workspace, target }: { workspace: Workspace; target: Target }) {
  const add = (to: Target, title: string) => {
    const ends = { fromType: target.type, fromId: target.id, toType: to.type, toId: to.id };
    void perform({ name: "add-soft-link", input: { id: crypto.randomUUID(), ...ends, description: null } }, `已关联“${title}”`);
  };
  const items = () =>
    relatable(workspace, target).map(({ target: to, place }) => ({
      id: `${to.type} ${to.id}`,
      text: titleOf(place),
      sub: to.type === "card" ? KINDS.card : `${KINDS[to.type]} · ${place.card.title}`,
      lead: leadOf(to.type, place),
      onChoose: () => add(to, titleOf(place)),
    }));
  return (
    <ListPopover
      title="和谁有关"
      side="end"
      search="搜索卡片、任务流、任务"
      empty="没有可以关联的内容"
      groups={() => [{ items: items() }]}
      trigger={(props) => (
        <Button {...props} small icon="plus" aria-label="添加关联">
          添加
        </Button>
      )}
    />
  );
}

/** 软关联。卡片的也包括里面的任务流和任务的，并写明来自哪一个（抽屉-8）。 */
export function SoftLinks({ workspace, target, locked }: { workspace: Workspace; target: Target; locked: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const links: (LinkedItem & { own?: Place | null })[] = target.type === "card" ? cardLinksOf(workspace, target.id) : softLinksOf(workspace, target);
  const edited = links.find(({ link }) => link.id === editing);
  return (
    <DrawerSection title="关联" count={links.length} action={!locked && <AddLink workspace={workspace} target={target} />}>
      {links.length === 0 && <Hint>没有</Hint>}
      {links.map(({ link, target: other, place, own }) => {
        const title = titleOf(place);
        const sub = [
          other.type === "card" ? KINDS.card : `${KINDS[other.type]} · ${place.card.title}`,
          own && `来自“${titleOf(own)}”`,
          place.archived && "已归档",
          link.description,
        ];
        const fixed = locked || place.archived || own?.archived;
        const remove = () => void perform({ name: "delete-soft-link", input: { id: link.id } }, `已解除和“${title}”的关联`);
        return (
          <LinkRow
            key={link.id}
            lead={leadOf(other.type, place)}
            text={title}
            sub={sub.filter(Boolean).join(" · ")}
            onOpen={() => openCard(place.card.id, other)}
          >
            {!fixed && (
              <>
                <IconButton icon="edit" label="写关联说明" onClick={() => setEditing(link.id)} />
                <IconButton icon="unlink" label="解除关联" onClick={remove} />
              </>
            )}
          </LinkRow>
        );
      })}
      {edited && <DescriptionDialog link={edited.link} onClose={() => setEditing(null)} />}
    </DrawerSection>
  );
}
