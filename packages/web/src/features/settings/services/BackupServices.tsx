import { type BackupServices as Services, LOCAL_BACKUPS, type ServiceKindInfo, type ServiceView } from "@sagnex/domain";
import { useState } from "react";
import { setBackupPassword } from "@/data/services";
import { useToday } from "@/data/use-today";
import { FormDialog } from "@/features/shared/FormDialog";
import { NewPassword } from "@/features/shared/PasswordDialog";
import { Button, EmptyRow, ListPopover, RowIcon, SettingGroup, SettingRow } from "@/ui";
import { AddServiceDialog } from "./ServiceForms";
import { ServiceManager } from "./ServiceManager";
import { EVERY_TEXT, hasProblem, joined, statusOf, stockText, submitted } from "./text";

/** 设置-5：一行说清一处备份现在怎么样，操作都在“管理”里。 */
function ServiceRow({ service, kind, onManage }: { service: ServiceView; kind: ServiceKindInfo | undefined; onManage: () => void }) {
  const today = useToday();
  const { name, place, stock, encrypted, rules } = service;
  const local = service.id === LOCAL_BACKUPS;
  const icon = local ? "computer" : kind?.online ? "cloud" : "folder";
  const [status, rest] = [statusOf(service, today), joined(stock ? stockText(stock) : "", EVERY_TEXT[rules.every], encrypted || local ? "" : "没有加密")];
  const problem = hasProblem(service);
  // 没成功时原因单独一行，只有它是红的。
  const text = problem ? { note: joined(place, rest), about: status } : { note: place, about: joined(status, rest) };
  return (
    <SettingRow title={name} tag={local ? "本机" : kind?.name} {...text} problem={problem} lead={<RowIcon name={icon} problem={problem} />}>
      <Button onClick={onManage}>管理</Button>
    </SettingRow>
  );
}

function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState<string | null>(null);
  const submit = () => submitted(() => setBackupPassword(password ?? ""), { done: "备份密码已改，以后的备份用新的", onClose });
  return (
    <FormDialog title="修改备份密码" action="修改" ready={password !== null} onSubmit={submit} onClose={onClose}>
      <p>只对以后的备份有效。以前存的备份，仍然要用以前的密码打开。</p>
      <NewPassword onChange={setPassword} />
    </FormDialog>
  );
}

type Opened = { what: "add"; kind: ServiceKindInfo } | { what: "manage"; id: string } | { what: "password" };

/** 点了某一项以后打开的弹窗。 */
function OpenedDialog({ opened, kinds, services, hasPassword, onClose }: Omit<Services, "attention" | "lost"> & { opened: Opened; onClose: () => void }) {
  if (opened.what === "password") return <ChangePasswordDialog onClose={onClose} />;
  if (opened.what === "add") return <AddServiceDialog kind={opened.kind} hasPassword={hasPassword} onClose={onClose} />;
  // 移除以后就找不到了，弹窗跟着关掉。
  const service = services.find(({ id }) => id === opened.id);
  return service && <ServiceManager service={service} kind={kinds.find(({ id }) => id === service.kind)} hasPassword={hasPassword} onClose={onClose} />;
}

/** 设置-5：“这台电脑”和每个服务各一行，加上“添加”和备份密码。 */
export function BackupServices({ kinds, services, hasPassword, lost }: Services) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const items = kinds.map((kind) => ({ id: kind.id, text: kind.name, sub: kind.about, onChoose: () => setOpened({ what: "add", kind }) }));
  const add = (
    <ListPopover
      title="再存一份到哪里"
      groups={[{ items }]}
      trigger={(props) => (
        <Button {...props} small icon="plus">
          添加
        </Button>
      )}
    />
  );
  return (
    <>
      <SettingGroup title="自动备份" action={add}>
        {lost && <EmptyRow>以前的备份服务设置读不出来，已放在一边，请重新添加。</EmptyRow>}
        {services.map((service) => (
          <ServiceRow key={service.id} service={service} kind={kinds.find(({ id }) => id === service.kind)} onManage={() => setOpened({ what: "manage", id: service.id })} />
        ))}
        {services.length === 1 && <EmptyRow>电脑坏了，这里的备份也会一起丢。最好点“添加”，再存一份到 U 盘、网盘或云存储。</EmptyRow>}
        {hasPassword && (
          <SettingRow title="备份密码" about="已设好，添加的服务共用。忘了它，加密的备份就打不开了">
            <Button onClick={() => setOpened({ what: "password" })}>修改</Button>
          </SettingRow>
        )}
      </SettingGroup>
      {opened && <OpenedDialog opened={opened} kinds={kinds} services={services} hasPassword={hasPassword} onClose={() => setOpened(null)} />}
    </>
  );
}
