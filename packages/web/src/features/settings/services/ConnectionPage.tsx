import type { ServiceField, ServiceKindInfo, ServiceView } from "@sagnex/domain";
import { useState } from "react";
import { removeService, testService, turnService } from "@/data/services";
import { FormDialog } from "@/features/shared/FormDialog";
import { Button, SettingGroup, SettingRow, Switch } from "@/ui";
import { ON } from "./ConnectionFields";
import { EditServiceDialog } from "./ServiceForms";
import { report, submitted } from "./text";

function shownValue({ id, kind }: ServiceField, { values, savedSecrets }: ServiceView): string {
  if (kind === "secret") return savedSecrets.includes(id) ? "已保存" : "没有填";
  if (kind === "login") return savedSecrets.includes(id) ? "已登录" : "没有登录";
  if (kind === "switch") return values[id] === ON ? "开" : "关";
  return values[id] || "没有填";
}

function RemoveDialog({ service: { id, name }, onClose }: { service: ServiceView; onClose: () => void }) {
  return (
    <FormDialog title={`移除“${name}”`} action="移除" kind="danger-fill" onSubmit={() => submitted(() => removeService(id), { done: `“${name}”已移除`, onClose })} onClose={onClose}>
      <p>会删掉本机保存的设置和密码，不再往那里备份。那边已有的备份不会删，想删的话，先在“备份文件”里删掉。</p>
    </FormDialog>
  );
}

/** 设置-8：填过的内容，和修改、测试、停用、移除。kind 为空：这个程序不认识的种类。 */
export function ConnectionPage({ service, kind }: { service: ServiceView; kind: ServiceKindInfo | undefined }) {
  const { id, name, enabled } = service;
  const [opened, setOpened] = useState<"edit" | "remove" | null>(null);
  const [testing, setTesting] = useState(false);
  const test = () => {
    setTesting(true);
    void report(testService(id), `“${name}”可以正常存取`).finally(() => setTesting(false));
  };
  const close = () => setOpened(null);
  return (
    <>
      {kind && (
        <SettingGroup title="填过的内容">
          {kind.fields.map((field) => (
            <SettingRow key={field.id} title={field.label} about={shownValue(field, service)} />
          ))}
          <SettingRow title="名称和连接" about="改了连接要重新测试，通过了才保存">
            <Button onClick={() => setOpened("edit")}>修改</Button>
          </SettingRow>
        </SettingGroup>
      )}
      <SettingGroup title="操作">
        <SettingRow title="测试连接" about="存、列、取、删一个小文件，都对才算通过">
          <Button disabled={testing} onClick={test}>
            {testing ? "正在测试…" : "测试"}
          </Button>
        </SettingRow>
        <SettingRow title="启用" about="停用后不再往那里备份，已有的备份还在">
          <Switch label="启用" on={enabled} onChange={(on) => void report(turnService(id, on), on ? `“${name}”已启用，正在备份` : `“${name}”已停用`)} />
        </SettingRow>
        <SettingRow title="移除" about="删掉本机保存的设置和密码，那边的备份不删">
          <Button kind="danger" onClick={() => setOpened("remove")}>
            移除
          </Button>
        </SettingRow>
      </SettingGroup>
      {opened === "edit" && kind && <EditServiceDialog kind={kind} service={service} onClose={close} />}
      {opened === "remove" && <RemoveDialog service={service} onClose={close} />}
    </>
  );
}
