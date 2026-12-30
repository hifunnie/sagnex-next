import { LOCAL_BACKUPS, type ServiceKindInfo, type ServiceView } from "@sagnex/domain";
import { useState } from "react";
import { runService } from "@/data/services";
import { useToday } from "@/data/use-today";
import { Button, Dialog, Segments } from "@/ui";
import { ConnectionPage } from "./ConnectionPage";
import { FilesPage } from "./FilesPage";
import { RulesPage } from "./RulesPage";
import { hasProblem, joined, nextOf, report, statusOf } from "./text";

const PAGES = [
  { value: "files", text: "备份文件" },
  { value: "rules", text: "备份规则" },
  { value: "connection", text: "连接" },
] as const;
const LOCAL_PAGES = PAGES.filter(({ value }) => value !== "connection");
type Page = (typeof PAGES)[number]["value"];

export interface ServiceManagerProps {
  service: ServiceView;
  kind: ServiceKindInfo | undefined;
  hasPassword: boolean;
  onClose: () => void;
}

/** 设置-8：管理一处备份和它的备份文件。“这台电脑”没有连接（备份-42）。 */
export function ServiceManager({ service, kind, hasPassword, onClose }: ServiceManagerProps) {
  const today = useToday();
  const [page, setPage] = useState<Page>("files");
  const { id, name, enabled, busy } = service;
  const run = (
    <Button kind="primary" disabled={!enabled || busy} onClick={() => void report(runService(id), `“${name}”已备份`)}>
      立即备份
    </Button>
  );
  return (
    <Dialog wide title={name} about={joined(statusOf(service, today), nextOf(service, today))} problem={hasProblem(service)} actions={run} onClose={onClose}>
      <Segments wide label="管理什么" value={page} options={id === LOCAL_BACKUPS ? LOCAL_PAGES : PAGES} onChange={setPage} />
      {page === "files" && <FilesPage service={service} />}
      {page === "rules" && <RulesPage service={service} hasPassword={hasPassword} />}
      {page === "connection" && <ConnectionPage service={service} kind={kind} />}
    </Dialog>
  );
}
