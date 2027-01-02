import { TASK_STATUSES, type TaskStatus, type Ymd } from "@sagnex/domain";
import { useState } from "react";
import { PRIORITY_TEXT, setCalm, STATUS_TEXT } from "@/design";
import { Button, DateField, DaysPicker, IconButton, InlineTitle, Key, PickButton, Picker, Segments, Stepper, Switch, TextArea, TextField } from "@/ui";
import { TODAY } from "./samples";
import { Row, Sample, Section } from "./Section";

const SORTS = [
  { value: "priority", text: "按优先级" },
  { value: "active", text: "按最近动过" },
  { value: "due", text: "按最早的截止" },
  { value: "created", text: "按新建时间" },
] as const;

function Buttons() {
  const [on, setOn] = useState(true);
  return (
    <Section title="按钮" about="高 34，小号 28。一个区域最多一个主要按钮。">
      <Row>
        <Button kind="primary" icon="plus">
          新建
        </Button>
        <Button>普通</Button>
        <Button icon="check" on={on} onClick={() => setOn(!on)}>
          显示已完成
        </Button>
        <Button kind="quiet" icon="back">
          返回
        </Button>
        <Button kind="danger">删除</Button>
        <Button kind="danger-fill">确定删除</Button>
        <Button small icon="plus">
          小号
        </Button>
        <Button disabled>不能用</Button>
        <IconButton icon="settings" label="设置" />
        <Key>Ctrl K</Key>
      </Row>
    </Section>
  );
}

function Choices() {
  const [status, setStatus] = useState<TaskStatus>("in_progress");
  const [priority, setPriority] = useState<"high" | "normal" | "low">("normal");
  const [sort, setSort] = useState<(typeof SORTS)[number]["value"]>("priority");
  const [day, setDay] = useState<Ymd | null>("2027-01-08");
  const [days, setDays] = useState(14);
  const [step, setStep] = useState(0);
  const [calm, setCalmOn] = useState(false);
  return (
    <Section title="选择" about="选项少、要一直看得见的用分段切换；其他的点开列表选。不用浏览器自带的下拉框。">
      <Row>
        <Sample name="状态">
          <Segments
            label="状态"
            value={status}
            onChange={setStatus}
            options={TASK_STATUSES.map((value) => ({ value, text: STATUS_TEXT[value], status: value }))}
          />
        </Sample>
        <Sample name="优先级">
          <Segments
            label="优先级"
            value={priority}
            onChange={setPriority}
            options={(["high", "normal", "low"] as const).map((value) => ({ value, text: PRIORITY_TEXT[value] }))}
          />
        </Sample>
        <Sample name="选择框">
          <Picker label="排序" icon="sort" value={sort} options={SORTS} onChange={setSort} />
        </Sample>
        <Sample name="日期">
          <DateField label="截止日期" value={day} today={TODAY} onChange={setDay} />
        </Sample>
        <Sample name="天数和结果">
          <DaysPicker days={days} urgent="soon" onChange={setDays}>
            <PickButton joined label="快到期 3">
              快到期 3
            </PickButton>
          </DaysPicker>
        </Sample>
        <Sample name="左右切换">
          <span data-status="in_progress">
            <Stepper label="任务流" icon="flow" index={step} count={3} onChange={setStep} />
          </span>
        </Sample>
        <Sample name="减少动画">
          <Switch
            label="减少动画"
            on={calm}
            onChange={(on) => {
              setCalmOn(on);
              setCalm(on);
            }}
          />
        </Sample>
      </Row>
    </Section>
  );
}

function Inputs() {
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [title, setTitle] = useState("写文章页模板");
  return (
    <Section title="输入" about="详情里的名称和说明看起来是文字，点一下就能改。">
      <Row>
        <TextField label="名称" value={name} onChange={setName} placeholder="想做什么" />
        <TextArea label="说明" value={about} onChange={setAbout} placeholder="可以不写" />
        <Sample name="直接修改">
          <InlineTitle label="任务名称" value={title} onChange={setTitle} />
        </Sample>
      </Row>
    </Section>
  );
}

export function ControlSamples() {
  return (
    <>
      <Buttons />
      <Choices />
      <Inputs />
    </>
  );
}
