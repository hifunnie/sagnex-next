import { useState } from "react";
import { TAG_COLORS, TASK_STATUSES } from "@sagnex/domain";
import { TAG_COLOR_TEXT } from "@/design";
import {
  BarSpace,
  Blank,
  Brand,
  BrandMark,
  Button,
  DueChip,
  Icon,
  IconButton,
  ICON_NAMES,
  Nav,
  PriorityChip,
  SearchButton,
  SectionHead,
  showToast,
  StatusChip,
  TagChip,
  TopBar,
} from "@/ui";
import styles from "./Gallery.module.css";
import { TODAY } from "./samples";
import { Row, Section } from "./Section";

const SWATCHES = [
  ["页面底", "--bg-page"],
  ["卡面", "--bg-surface"],
  ["浅底", "--bg-subtle"],
  ["凹槽", "--bg-sunken"],
  ["主色", "--accent"],
  ["主色按下", "--accent-deep"],
  ["主色浅底", "--accent-soft"],
  ["待开始", "--todo-mark"],
  ["已暂停", "--paused-mark"],
  ["已完成", "--done-mark"],
  ["警示", "--danger"],
  ["警示浅底", "--danger-soft"],
] as const;

const SIZES = [
  ["页面大标题 22", "page"],
  ["卡片名和小标题 16", "title"],
  ["正文 14", "body"],
  ["次要 13", "small"],
  ["最小 12", "tiny"],
] as const;

const PAGES = [
  { value: "focus", text: "聚焦" },
  { value: "all", text: "全部" },
  { value: "past", text: "过去" },
];

export function BasicSamples() {
  const [page, setPage] = useState("focus");
  return (
    <>
      <Section title="页面" about="顶栏、每一区的标题和没有内容时的说明，所有页面一样。">
        <TopBar>
          <Brand />
          <Nav value={page} options={PAGES} onChange={setPage} />
          <BarSpace />
          <SearchButton onClick={() => showToast("搜索")} />
          <IconButton icon="settings" label="设置" onClick={() => showToast("设置")} />
          <Button kind="primary" icon="plus" collapse onClick={() => showToast("新建")}>
            新建
          </Button>
        </TopBar>
        <SectionHead title="正在进行" status="in_progress" count={3}>
          <Button small>右边放按钮</Button>
        </SectionHead>
        <Blank title="现在没有正在做的事" about="从“全部”里挑一件开始">
          <Button>去“全部”</Button>
        </Blank>
      </Section>
      <Section title="标志" about="同一个形状。纯叶子用在顶栏和浏览器标签，单色用在刚开始用的聚焦页，带底框的是手机桌面图标。">
        <Row>
          <BrandMark />
          <BrandMark look="mono" />
          <BrandMark look="framed" />
        </Row>
      </Section>
      <Section title="颜色" about="绿色用于进行中、主要按钮和选中；琥珀色用于暂停和临近截止；红色只用于逾期、高优和删除。">
        <Row>
          {SWATCHES.map(([name, token]) => (
            <div key={token} className={styles.swatch}>
              <i style={{ background: `var(${token})` }} />
              {name}
            </div>
          ))}
        </Row>
      </Section>
      <Section title="字号" about="全站只用这五种大小。">
        <Row>
          {SIZES.map(([name, size]) => (
            <span key={size} className={styles.size} data-size={size}>
              {name}
            </span>
          ))}
        </Row>
      </Section>
      <Section title="四种状态" about="符号、颜色、文字固定搭配，每一处都一样。">
        <Row>
          {TASK_STATUSES.map((status) => (
            <StatusChip key={status} status={status} />
          ))}
          <StatusChip status="empty" />
        </Row>
      </Section>
      <Section title="截止、优先级和标签" about="已逾期标红，三天内标琥珀色，更远的只写日期。">
        <Row>
          <DueChip due="2026-12-28" today={TODAY} />
          <DueChip due="2026-12-31" today={TODAY} />
          <DueChip due="2027-01-08" today={TODAY} />
          <PriorityChip priority="high" />
          <PriorityChip priority="low" />
          {TAG_COLORS.map((color) => (
            <TagChip key={color} name={TAG_COLOR_TEXT[color]} color={color} />
          ))}
        </Row>
      </Section>
      <Section title="图标" about="线条粗细一致，全站共用这一套。">
        <Row>
          {ICON_NAMES.map((name) => (
            <Icon key={name} name={name} />
          ))}
        </Row>
      </Section>
    </>
  );
}
