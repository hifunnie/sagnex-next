import type { ServiceField, ServiceKindInfo, ServiceView } from "@sagnex/domain";
import { useState } from "react";
import { startLogin } from "@/data/services";
import { SettingGroup, SettingRow, Switch, TextField } from "@/ui";
import { LoginField } from "./LoginField";

export const ON = "on";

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
        <SettingRow title={label} about={about}>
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

/** 名称和连接要填的内容。一开始填着什么：修改时是原来的，新加时是默认值。 */
export function useConnection(kind: ServiceKindInfo, service: ServiceView | null) {
  const [name, setName] = useState(service?.name ?? kind.name);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(kind.fields.map(({ id, initial }) => [id, service ? (service.values[id] ?? "") : initial])),
  );
  const isSaved = (id: string) => service?.savedSecrets.includes(id) ?? false;
  const isFilled = ({ id, required }: ServiceField) => !required || Boolean(values[id]?.trim()) || isSaved(id);
  const ready = name.trim() !== "" && kind.fields.every(isFilled);
  const change = (id: string, value: string) => setValues((before) => ({ ...before, [id]: value }));
  const inputs = (
    <>
      <TextField label="名称" value={name} onChange={setName} maxLength={40} />
      {kind.fields.map((field) =>
        field.kind === "login" ? (
          <LoginField
            key={field.id}
            label={field.label}
            about={field.about}
            signedIn={Boolean(values[field.id]) || isSaved(field.id)}
            ready={kind.fields.every((other) => other.kind === "login" || isFilled(other))}
            begin={() => startLogin({ kind: kind.id, values, service: service?.id ?? null })}
            onChange={(id) => change(field.id, id)}
          />
        ) : (
          <FieldInput key={field.id} field={field} value={values[field.id] ?? ""} saved={isSaved(field.id)} onChange={(value) => change(field.id, value)} />
        ),
      )}
    </>
  );
  return { name: name.trim(), values, ready, inputs };
}
