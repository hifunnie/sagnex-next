import { BACKUP_EVERY, type BackupRules, KEEP_AT_LEAST, LOCAL_BACKUPS, MAX_MB, REMIND_DAYS, type ServiceView } from "@sagnex/domain";
import { useState } from "react";
import { previewRules, setServiceRules } from "@/data/services";
import { FormDialog } from "@/features/shared/FormDialog";
import { NewPassword, reasonOf } from "@/features/shared/PasswordDialog";
import { SettingGroup, SettingRow, showProblem, Switch } from "@/ui";
import { EncryptRow, EveryRow, KeepDaysRow, PickRow, PLAIN } from "./RuleRows";
import { keepAtLeastText, maxMbText, remindDaysText, submitted } from "./text";

/** 没有写上限的，当作无限大。 */
const lower = (next: number | null, before: number | null) => (next ?? Infinity) < (before ?? Infinity);
/** 改了以后可能会多删备份。 */
const isTighter = (next: BackupRules, before: BackupRules) =>
  lower(next.keepDays, before.keepDays) || lower(next.keepAtLeast, before.keepAtLeast) || lower(next.maxMb, before.maxMb);

interface Tighter {
  rules: BackupRules;
  /** 会多删几份；算不出来时是原因 */
  removed: number | string;
}

/** 备份-37：会多删备份时，先写明再改。 */
function TighterDialog({ service: { id, encrypted }, next: { rules, removed }, onClose }: { service: ServiceView; next: Tighter; onClose: () => void }) {
  const submit = () => submitted(() => setServiceRules(id, { encrypted, rules, password: null }), { done: "备份规则已改", onClose });
  return (
    <FormDialog title="改备份规则" action="改" kind={typeof removed === "number" ? "danger-fill" : "primary"} onSubmit={submit} onClose={onClose}>
      {typeof removed === "number" ? (
        <p>现在不会删。下次备份成功后，会比原来多删 {removed} 份旧备份，删了找不回来。</p>
      ) : (
        <p>现在看不到那边有什么，算不出会多删几份：{removed} 改了以后，下次备份成功时按新规则清理。</p>
      )}
    </FormDialog>
  );
}

/** 打开加密而还没有备份密码时设一个；关掉之前说明后果（备份-19、备份-20）。 */
function EncryptDialog({ service: { id, rules }, on, onClose }: { service: ServiceView; on: boolean; onClose: () => void }) {
  const [password, setPassword] = useState<string | null>(null);
  const done = on ? "以后的备份会加密" : "以后的备份不再加密";
  const submit = () => submitted(() => setServiceRules(id, { encrypted: on, rules, password }), { done, onClose });
  if (!on) {
    return (
      <FormDialog title="不再加密" action="不再加密" kind="danger-fill" onSubmit={submit} onClose={onClose}>
        <p>以后存出去的备份，{PLAIN}。已经加密的那些不变。</p>
      </FormDialog>
    );
  }
  return (
    <FormDialog title="设备份密码" action="打开加密" ready={password !== null} onSubmit={submit} onClose={onClose}>
      <p>只对以后的备份有效。已经存好的、没有加密的那些不变。</p>
      <NewPassword onChange={setPassword} />
    </FormDialog>
  );
}

/** 备份-42：这台电脑不能“只手动”。 */
const ALWAYS = BACKUP_EVERY.filter((every) => every !== "manual");

/** 备份-34：这一处自己的备份规则，改了立即生效。 */
export function RulesPage({ service, hasPassword }: { service: ServiceView; hasPassword: boolean }) {
  const { id, encrypted, rules } = service;
  const [busy, setBusy] = useState(false);
  const [tighter, setTighter] = useState<Tighter | null>(null);
  const [encrypting, setEncrypting] = useState<boolean | null>(null);

  const save = (next: { encrypted: boolean; rules: BackupRules }) => setServiceRules(id, { ...next, password: null });
  const change = async (part: Partial<BackupRules>) => {
    const next = { ...rules, ...part };
    setBusy(true);
    try {
      const removed = isTighter(next, rules) ? await previewRules(id, next).catch(reasonOf) : 0;
      if (removed === 0) await save({ encrypted, rules: next });
      else setTighter({ rules: next, removed });
    } catch (error) {
      showProblem(reasonOf(error));
    } finally {
      setBusy(false);
    }
  };
  const changeEncrypted = (on: boolean) => {
    if (!on || !hasPassword) setEncrypting(on);
    else void save({ encrypted: on, rules }).catch((error: unknown) => showProblem(reasonOf(error)));
  };
  const pick = { disabled: busy };
  const local = id === LOCAL_BACKUPS;
  return (
    <>
      <SettingGroup title="什么时候备份">
        <EveryRow {...pick} options={local ? ALWAYS : BACKUP_EVERY} value={rules.every} onChange={(every) => void change({ every })} />
        <SettingRow title="内容没变就跳过" about="自动备份时，和上次一样就不再存一份">
          <Switch label="内容没变就跳过" on={rules.skipSame} onChange={(skipSame) => void change({ skipSame })} />
        </SettingRow>
        <PickRow {...pick} title="多久没成功就提醒" about="设置按钮上出现小红点" value={rules.remindDays} options={REMIND_DAYS} textOf={remindDaysText} onChange={(remindDays) => void change({ remindDays })} />
      </SettingGroup>
      <SettingGroup title="留哪些">
        <KeepDaysRow {...pick} value={rules.keepDays} onChange={(keepDays) => void change({ keepDays })} />
        <PickRow {...pick} title="至少留几份" about="最近的几份，再旧、再大也不会自动删" value={rules.keepAtLeast} options={KEEP_AT_LEAST} textOf={keepAtLeastText} onChange={(keepAtLeast) => void change({ keepAtLeast })} />
        <PickRow {...pick} title="最多占多少空间" about={`${local ? "恢复前、更新前存的不算" : "只算这台电脑存的"}，超过时先删最旧的`} value={rules.maxMb} options={MAX_MB} textOf={maxMbText} onChange={(maxMb) => void change({ maxMb })} />
      </SettingGroup>
      {!local && (
        <SettingGroup title="安全">
          <EncryptRow value={encrypted} onChange={changeEncrypted} />
        </SettingGroup>
      )}
      {tighter && <TighterDialog service={service} next={tighter} onClose={() => setTighter(null)} />}
      {encrypting !== null && <EncryptDialog service={service} on={encrypting} onClose={() => setEncrypting(null)} />}
    </>
  );
}
