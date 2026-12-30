import { DEFAULT_BACKUP_RULES, type ServiceKindInfo, type ServiceView } from "@sagnex/domain";
import { useState } from "react";
import { addService, editService } from "@/data/services";
import { FormDialog } from "@/features/shared/FormDialog";
import { NewPassword, reasonOf } from "@/features/shared/PasswordDialog";
import { ProblemNote, SettingGroup, showToast } from "@/ui";
import { useConnection } from "./ConnectionFields";
import { EncryptRow, EveryRow, KeepDaysRow } from "./RuleRows";

/** 测试通过才保存。没通过时在弹窗里写明原因，填的内容还在。 */
function useTested(work: () => Promise<void>, { done, onClose }: { done: string; onClose: () => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const submit = async () => {
    setProblem(null);
    try {
      await work();
      onClose();
      showToast(done);
      return true;
    } catch (error) {
      setProblem(reasonOf(error));
      return false;
    }
  };
  return { submit, note: problem && <ProblemNote>{problem}</ProblemNote> };
}

/** 设置-9：添加一个备份服务。规则只问最基本的 3 项，其余用默认的。 */
export function AddServiceDialog({ kind, hasPassword, onClose }: { kind: ServiceKindInfo; hasPassword: boolean; onClose: () => void }) {
  const { name, values, ready, inputs } = useConnection(kind, null);
  const [rules, setRules] = useState(DEFAULT_BACKUP_RULES);
  const [encrypted, setEncrypted] = useState(true);
  const [password, setPassword] = useState<string | null>(null);
  const needsPassword = encrypted && !hasPassword;
  const add = () => addService({ kind: kind.id, name, values, encrypted, rules, password: needsPassword ? password : null });
  const { submit, note } = useTested(add, { done: `“${name}”已启用，正在备份`, onClose });
  return (
    <FormDialog title={`添加“${kind.name}”`} action="测试并启用" ready={ready && (!needsPassword || password !== null)} onSubmit={submit} onClose={onClose}>
      {inputs}
      <SettingGroup title="备份规则">
        <EveryRow value={rules.every} onChange={(every) => setRules({ ...rules, every })} />
        <KeepDaysRow value={rules.keepDays} onChange={(keepDays) => setRules({ ...rules, keepDays })} />
        <EncryptRow value={encrypted} onChange={setEncrypted} />
      </SettingGroup>
      {needsPassword && <NewPassword onChange={setPassword} />}
      <p>启用后马上备份一次。更多规则可以在“管理”里改。</p>
      {note}
    </FormDialog>
  );
}

/** 修改名称和连接。 */
export function EditServiceDialog({ kind, service, onClose }: { kind: ServiceKindInfo; service: ServiceView; onClose: () => void }) {
  const { name, values, ready, inputs } = useConnection(kind, service);
  const { submit, note } = useTested(() => editService(service.id, { name, values }), { done: `“${name}”已保存`, onClose });
  return (
    <FormDialog title={`修改“${service.name}”`} action="测试并保存" ready={ready} onSubmit={submit} onClose={onClose}>
      {inputs}
      {note}
    </FormDialog>
  );
}
