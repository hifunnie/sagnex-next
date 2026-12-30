import type { BackupServices as Services, ServiceKindInfo, ServiceView, Ymd } from "@sagnex/domain";
import { useState } from "react";
import { removeService, runService, setBackupPassword, testService, turnService } from "@/data/services";
import { useToday } from "@/data/use-today";
import { FormDialog } from "@/features/shared/FormDialog";
import { NewPassword, reasonOf } from "@/features/shared/PasswordDialog";
import { formatMoment } from "@/design";
import { Button, EmptyRow, type ListGroup, ListPopover, Menu, SettingGroup, SettingRow, showProblem, showToast } from "@/ui";
import { ServiceDialog } from "./ServiceDialog";

/** 成功时说明做了什么，没成功时说明原因。 */
const report = (work: Promise<void>, done: string) =>
  void work.then(
    () => showToast(done),
    (error: unknown) => showProblem(reasonOf(error)),
  );

function statusOf({ busy, enabled, problem, retryAt, lastSuccess }: ServiceView, today: Ymd): string {
  if (busy) return "正在备份…";
  if (!enabled) return "已停用";
  if (problem) return `${problem.text}${retryAt ? `，${formatMoment(retryAt, today)} 再试` : ""}`;
  return lastSuccess ? `${formatMoment(lastSuccess, today)} 已备份` : "还没有备份过";
}

interface RowProps {
  service: ServiceView;
  onEdit: () => void;
  onRemove: () => void;
}

function ServiceRow({ service, onEdit, onRemove }: RowProps) {
  const today = useToday();
  const { id, name, enabled, busy, problem, encrypted } = service;
  const groups: ListGroup[] = [
    {
      items: [
        { id: "edit", text: "修改", icon: "edit", onChoose: onEdit },
        { id: "test", text: "测试连接", icon: "link", onChoose: () => report(testService(id), `“${name}”可以正常存取`) },
        enabled
          ? { id: "off", text: "停用", icon: "pause", onChoose: () => report(turnService(id, false), `“${name}”已停用`) }
          : { id: "on", text: "启用", icon: "play", onChoose: () => report(turnService(id, true), `“${name}”已启用，正在备份`) },
      ],
    },
    { items: [{ id: "remove", text: "移除", icon: "trash", danger: true, onChoose: onRemove }] },
  ];
  return (
    <SettingRow title={encrypted ? name : `${name}（没有加密）`} about={statusOf(service, today)} problem={enabled && !busy && problem !== null}>
      <Button disabled={!enabled || busy} onClick={() => report(runService(id), `“${name}”已备份`)}>
        立即备份
      </Button>
      <Menu label={`${name}的操作`} title={name} groups={groups} />
    </SettingRow>
  );
}

function RemoveDialog({ service: { id, name }, onClose }: { service: ServiceView; onClose: () => void }) {
  const submit = async () => {
    try {
      await removeService(id);
      onClose();
      showToast(`“${name}”已移除`);
      return true;
    } catch (error) {
      showProblem(reasonOf(error));
      return false;
    }
  };
  return (
    <FormDialog title={`移除“${name}”`} action="移除" kind="danger-fill" onSubmit={submit} onClose={onClose}>
      <p>会删掉本机保存的设置和密码，不再往那里备份。那边已有的备份不会删，需要的话请自己去删。</p>
    </FormDialog>
  );
}

function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState<string | null>(null);
  const submit = async () => {
    try {
      if (password !== null) await setBackupPassword(password);
      onClose();
      showToast("备份密码已改，以后的备份用新的");
      return true;
    } catch (error) {
      showProblem(reasonOf(error));
      return false;
    }
  };
  return (
    <FormDialog title="修改备份密码" action="修改" ready={password !== null} onSubmit={submit} onClose={onClose}>
      <p>只对以后的备份有效。以前存的备份，仍然要用以前的密码打开。</p>
      <NewPassword onChange={setPassword} />
    </FormDialog>
  );
}

type Opened = { what: "add"; kind: ServiceKindInfo } | { what: "edit" | "remove"; service: ServiceView } | { what: "password" };

/** 点了某一项以后打开的弹窗。 */
function OpenedDialog({ opened, kinds, hasPassword, onClose }: Pick<Services, "kinds" | "hasPassword"> & { opened: Opened; onClose: () => void }) {
  if (opened.what === "password") return <ChangePasswordDialog onClose={onClose} />;
  if (opened.what === "remove") return <RemoveDialog service={opened.service} onClose={onClose} />;
  const service = opened.what === "edit" ? opened.service : null;
  const kind = opened.what === "add" ? opened.kind : kinds.find(({ id }) => id === service?.kind);
  return kind && <ServiceDialog kind={kind} service={service} hasPassword={hasPassword} onClose={onClose} />;
}

/** 设置-5：每个服务一行，加上“添加”和备份密码。 */
export function BackupServices({ kinds, services, hasPassword, lost }: Services) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const items = kinds.map((kind) => ({ id: kind.id, text: kind.name, sub: kind.about, onChoose: () => setOpened({ what: "add", kind }) }));
  return (
    <>
      <SettingGroup title="备份服务">
        <SettingRow title="再存一份到别的地方" about="每天自动存一次，默认加密，留最近 30 天。电脑坏了也能找回来">
          <ListPopover
            title="存到哪里"
            groups={[{ items }]}
            trigger={(props) => (
              <Button {...props} icon="plus">
                添加
              </Button>
            )}
          />
        </SettingRow>
        {lost && <EmptyRow>以前的备份服务设置读不出来，已放在一边，请重新添加。</EmptyRow>}
        {services.map((service) => (
          <ServiceRow
            key={service.id}
            service={service}
            onEdit={() => setOpened({ what: "edit", service })}
            onRemove={() => setOpened({ what: "remove", service })}
          />
        ))}
        {hasPassword && (
          <SettingRow title="备份密码" about="已设好，全部服务共用。忘了它，加密的备份就打不开了">
            <Button onClick={() => setOpened({ what: "password" })}>修改</Button>
          </SettingRow>
        )}
      </SettingGroup>
      {opened && <OpenedDialog opened={opened} kinds={kinds} hasPassword={hasPassword} onClose={() => setOpened(null)} />}
    </>
  );
}
