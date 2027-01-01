import type { TagColor } from "@sagnex/domain";
import { useState } from "react";
import { AddRow, Button, Checkbox, ColorPicker, Compare, Dialog, EmptyRow, FileButton, IconButton, InlineTitle, ItemRow, LoginSteps, RowIcon, RowNote, SettingGroup, SettingRow, showToast, Switch, TabDialog, TechText } from "@/ui";
import { Row, Sample, Section } from "./Section";

const TABS = [
  { value: "a", text: "第一页", icon: "filter" },
  { value: "b", text: "第二页", icon: "tag" },
] as const;

function SampleTabs({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<"a" | "b">("a");
  return (
    <TabDialog title="分页的弹窗" tabs={TABS} value={tab} onChange={setTab} onClose={onClose}>
      <p>换页时弹窗的大小不变。</p>
    </TabDialog>
  );
}

/** 设置里用到的零件。 */
export function SettingSamples() {
  const [on, setOn] = useState(true);
  const [name, setName] = useState("学习");
  const [color, setColor] = useState<TagColor>("cerulean");
  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const [checked, setChecked] = useState(true);
  const add = (text: string) => {
    showToast(`添加了“${text}”`);
    return Promise.resolve(true);
  };
  return (
    <Section title="设置用的零件" about="改了立即生效，没有保存按钮。">
      <SettingGroup title="一组设置">
        <SettingRow title="一项设置" about="一句话说明它有什么用">
          <Switch label="一项设置" on={on} onChange={setOn} />
        </SettingRow>
        <SettingRow title="带图标和标签的一项" tag="种类" note="存在哪里" about="现在怎么样" lead={<RowIcon name="cloud" />}>
          <Button onClick={() => setWide(true)}>管理</Button>
        </SettingRow>
        <SettingRow title="出了问题的一项" about="写明原因" problem lead={<RowIcon name="folder" problem />} />
        <SettingRow title="多选时" about="最前面是勾选框" lead={<Checkbox label="选这一项" on={checked} onChange={setChecked} />} />
        <LoginSteps url="https://login.example" code="ABC-DEF-GHI" />
        <ItemRow label="示例标签">
          <ColorPicker label="示例颜色" value={color} onChange={setColor} />
          <InlineTitle small label="示例标签的名称" value={name} onChange={setName} />
          <RowNote>3 张卡片</RowNote>
          <IconButton icon="trash" label="删除示例" onClick={() => showToast("已删除")} />
        </ItemRow>
        <EmptyRow>一项都没有时的说明</EmptyRow>
      </SettingGroup>
      <Row>
        <Sample name="添加一项">
          <AddRow label="新的名称" action="添加" onAdd={add} />
        </Sample>
        <Sample name="选文件">
          <FileButton accept=".json" onPick={(file) => showToast(`选了 ${file.name}`)}>
            选择文件
          </FileButton>
        </Sample>
        <Sample name="分页的弹窗">
          <Button onClick={() => setOpen(true)}>打开分页弹窗</Button>
        </Sample>
        <Sample name="给修软件的人看的">
          <TechText>{"出错的说明\n走到了哪一行"}</TechText>
        </Sample>
        <Sample name="前后数量">
          <Compare heads={["现在", "备份里"]} rows={[{ name: "卡片", values: [11, 9] }, { name: "标签", values: [6, 6] }]} />
        </Sample>
      </Row>
      {wide && (
        <Dialog wide title="管理的弹窗" about="现在怎么样 · 下次什么时候" actions={<Button kind="primary">主要操作</Button>} onClose={() => setWide(false)}>
          <p>宽一些，高度固定。</p>
        </Dialog>
      )}
      {open && <SampleTabs onClose={() => setOpen(false)} />}
    </Section>
  );
}
