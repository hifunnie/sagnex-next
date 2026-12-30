import { LOG_DAYS, type LogPage, type LogPlace, type LogProblem, type LogView, MOST_LOG_PROBLEMS } from "@sagnex/domain";
import { useEffect, useState } from "react";
import { changeLogs, clearLogs, downloadLogs, refreshLogs, useLogs } from "@/data/logs";
import { useToday } from "@/data/use-today";
import { formatMoment, formatSize } from "@/design";
import { FormDialog } from "@/features/shared/FormDialog";
import { reasonOf } from "@/features/shared/PasswordDialog";
import { Button, Dialog, EmptyRow, Segments, SettingGroup, SettingRow, showProblem, showToast, TechText } from "@/ui";
import { joined, report, submitted } from "./services/text";

const PLACES: Readonly<Record<LogPlace, string>> = { request: "读取或保存时出错", page: "页面出错", backup: "备份时出错", login: "确认账号时出错", start: "启动时出错", crash: "Sagnex 意外停下" };
const PAGES: Readonly<Record<LogPage, string>> = { focus: "聚焦", all: "全部", past: "过去", card: "卡片详情", gallery: "样式总览" };
const DAYS = LOG_DAYS.map((days) => ({ value: String(days), text: `${days} 天` }));
const LEVELS = [
  { value: "normal", text: "平常" },
  { value: "detail", text: "详细" },
] as const;

const change = (input: Parameters<typeof changeLogs>[0]) => void report(changeLogs(input), "设置已保存");
const download = () =>
  void downloadLogs().then(
    (name) => showToast(`已导出 ${name}`),
    (error: unknown) => showProblem(reasonOf(error)),
  );

/** 日志-11：一种错一行，点“细节”看给修的人用的内容。 */
function ProblemRow({ problem }: { problem: LogProblem }) {
  const today = useToday();
  const [open, setOpen] = useState(false);
  const { place, page, name, text, trace, version, times, first, last } = problem;
  const when = times > 1 ? `最近 ${formatMoment(last, today)}` : formatMoment(last, today);
  const about = joined(page ? `在“${PAGES[page]}”` : "", when, `${version} 版`);
  return (
    <SettingRow title={PLACES[place]} tag={times > 1 ? `${times} 次` : undefined} about={about}>
      <Button small onClick={() => setOpen(true)}>
        细节
      </Button>
      {open && (
        <Dialog title={PLACES[place]} about={times > 1 ? `${about} · 第一次 ${formatMoment(first, today)}` : about} onClose={() => setOpen(false)}>
          <TechText>{[`${name}${text && `：${text}`}`, ...trace].join("\n")}</TechText>
        </Dialog>
      )}
    </SettingRow>
  );
}

function ClearDialog({ onClose }: { onClose: () => void }) {
  return (
    <FormDialog title="清空日志" action="清空" kind="danger-fill" onSubmit={() => submitted(clearLogs, { done: "日志已清空", onClose })} onClose={onClose}>
      <p>删掉留着的全部日志，不能找回。卡片、任务和备份不受影响。</p>
    </FormDialog>
  );
}

function Content({ keepDays, detailUntil, bytes, problems }: LogView) {
  const today = useToday();
  const [clearing, setClearing] = useState(false);
  return (
    <>
      <SettingGroup title={problems.length === MOST_LOG_PROBLEMS ? `问题，最近 ${MOST_LOG_PROBLEMS} 种` : "问题"}>
        {problems.map((problem) => (
          <ProblemRow key={problem.id} problem={problem} />
        ))}
        {problems.length === 0 && <EmptyRow>没有出过错。</EmptyRow>}
      </SettingGroup>
      <SettingGroup title="记录">
        <SettingRow title="留多久" about="更早的自动删，最多占 20 MB">
          <Segments label="留多久" value={String(keepDays)} options={DAYS} onChange={(value) => change({ keepDays: LOG_DAYS.find((days) => String(days) === value) })} />
        </SettingRow>
        <SettingRow title="记多细" about={detailUntil ? `${formatMoment(detailUntil, today)} 自动变回平常` : "找问题时换成“详细”，再加上每次操作用了多久"}>
          <Segments label="记多细" value={detailUntil ? "detail" : "normal"} options={LEVELS} onChange={(value) => change({ detail: value === "detail" })} />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title="文件">
        <SettingRow title="导出日志" about={`存成一个文件，现在共 ${formatSize(bytes)}。里面没有你写的内容`}>
          <Button onClick={download}>导出</Button>
        </SettingRow>
        <SettingRow title="清空日志" about="卡片、任务和备份不受影响">
          <Button disabled={bytes === 0} onClick={() => setClearing(true)}>
            清空
          </Button>
        </SettingRow>
      </SettingGroup>
      {clearing && <ClearDialog onClose={() => setClearing(false)} />}
    </>
  );
}

/** 设置-10：日志只用来找出和改掉软件的问题。每次打开这一页都读最新的。 */
export function LogTab() {
  const logs = useLogs();
  useEffect(() => void refreshLogs().catch((error: unknown) => void showProblem(reasonOf(error))), []);
  return logs ? <Content {...logs} /> : <EmptyRow>正在读取…</EmptyRow>;
}
