import type { SaveService, ServiceField, ServiceKindInfo, ServiceView } from "@sagnex/domain";
import { useState } from "react";
import { saveService } from "@/data/services";
import { FormDialog } from "@/features/shared/FormDialog";
import { NewPassword, reasonOf } from "@/features/shared/PasswordDialog";
import { ProblemNote, SettingGroup, SettingRow, showToast, Switch, TextField } from "@/ui";

const ON = "on";

interface FieldInputProps {
  field: ServiceField;
  value: string;
  /** 以前保存过，空着就接着用 */
  saved: boolean;
  onChange: (value: string) => void;
}

/** 备份-4：照着服务的自我介绍显示要填的项。 */
function FieldInput({ field: { label, kind, required, example, about }, value, saved, onChange }: FieldInputProps) {
  if (kind === "switch") {
    return (
      <SettingGroup>
        <SettingRow title={label} about={about ?? ""}>
          <Switch label={label} on={value === ON} onChange={(on) => onChange(on ? ON : "")} />
        </SettingRow>
      </SettingGroup>
    );
  }
  return (
    <TextField
      secret={kind === "secret"}
      label={required ? label : `${label}，可以不写`}
      about={saved ? "已保存。不改就空着，改了地址要重新填" : about}
      placeholder={saved ? "已保存" : (example ?? "")}
      value={value}
      onChange={onChange}
    />
  );
}

const ENCRYPTED = "存出去的内容要用备份密码才能打开";
const PLAIN = "关掉以后，能打开那个位置的人，都能看到你的计划";

export interface ServiceDialogProps {
  kind: ServiceKindInfo;
  /** 修改时是原来的，新加时为 null */
  service: ServiceView | null;
  hasPassword: boolean;
  onClose: () => void;
}

/** 一开始填着什么：修改时是原来的，新加时是默认值。 */
const valuesAtFirst = ({ fields }: ServiceKindInfo, service: ServiceView | null): Record<string, string> =>
  Object.fromEntries(fields.map(({ id, initial }) => [id, service ? (service.values[id] ?? "") : initial]));

/** 设置-5：填写一个备份服务。测试通过才保存并启用，没通过时写的内容还在。 */
export function ServiceDialog({ kind, service, hasPassword, onClose }: ServiceDialogProps) {
  const { id, savedSecrets, ...before } = service ?? { id: null, savedSecrets: [] as readonly string[], name: kind.name, encrypted: true };
  const [name, setName] = useState(before.name);
  const [values, setValues] = useState(() => valuesAtFirst(kind, service));
  const [encrypted, setEncrypted] = useState(before.encrypted);
  const [password, setPassword] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const isSaved = (id: string) => savedSecrets.includes(id);
  const needsPassword = encrypted && !hasPassword;
  const filled = kind.fields.every(({ id, required }) => !required || values[id]?.trim() || isSaved(id));
  const ready = name.trim() !== "" && filled && (!needsPassword || password !== null);

  const submit = async () => {
    setProblem(null);
    const input: SaveService = { id, kind: kind.id, name: name.trim(), encrypted, values, password: needsPassword ? password : null };
    try {
      await saveService(input);
      onClose();
      showToast(`“${input.name}”已启用，正在备份`);
      return true;
    } catch (error) {
      setProblem(reasonOf(error));
      return false;
    }
  };
  return (
    <FormDialog title={service ? `修改“${service.name}”` : `添加“${kind.name}”`} action="测试并启用" ready={ready} onSubmit={submit} onClose={onClose}>
      <TextField label="名称" value={name} onChange={setName} maxLength={40} />
      {kind.fields.map((field) => (
        <FieldInput
          key={field.id}
          field={field}
          value={values[field.id] ?? ""}
          saved={isSaved(field.id)}
          onChange={(value) => setValues((before) => ({ ...before, [field.id]: value }))}
        />
      ))}
      <SettingGroup>
        <SettingRow title="加密" about={encrypted ? ENCRYPTED : PLAIN} problem={!encrypted}>
          <Switch label="加密" on={encrypted} onChange={setEncrypted} />
        </SettingRow>
      </SettingGroup>
      {needsPassword && <NewPassword onChange={setPassword} />}
      {problem && <ProblemNote>{problem}</ProblemNote>}
    </FormDialog>
  );
}
