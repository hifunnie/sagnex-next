import { MIN_BACKUP_PASSWORD } from "@sagnex/domain";
import { useState } from "react";
import { ProblemNote, TextField } from "@/ui";
import { FormDialog } from "./FormDialog";

export const reasonOf = (error: unknown) => (error instanceof Error ? error.message : "出错了，请再试一次。");

/** 新设的密码要填两遍，两遍一样才能用。没填好时 value 是 null。 */
export function NewPassword({ onChange }: { onChange: (value: string | null) => void }) {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const change = (one: string, two: string) => {
    setFirst(one);
    setSecond(two);
    onChange(one.length >= MIN_BACKUP_PASSWORD && one === two ? one : null);
  };
  return (
    <>
      <TextField secret label="备份密码" about={`至少 ${MIN_BACKUP_PASSWORD} 个字，全部备份服务共用`} value={first} onChange={(value) => change(value, second)} />
      <TextField
        secret
        label="再填一遍"
        about={second !== "" && first !== second ? "两遍还不一样" : undefined}
        value={second}
        onChange={(value) => change(first, value)}
      />
      <p>
        <b>请记好这个密码。忘了它，加密的备份谁也打不开，Sagnex 也找不回来。</b>
      </p>
    </>
  );
}

/** 备份-31：本机的密码打不开时，问这份备份的密码。只用这一次，不保存。 */
export function UnlockDialog({ onOpen, onClose }: { onOpen: (password: string) => Promise<void>; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const submit = async () => {
    setProblem(null);
    try {
      await onOpen(password);
      return true;
    } catch (error) {
      setProblem(reasonOf(error));
      return false;
    }
  };
  return (
    <FormDialog title="打开加密的备份" action="打开" ready={password !== ""} onSubmit={submit} onClose={onClose}>
      <p>请填写存这份备份时用的备份密码。只用这一次，不会保存。</p>
      <TextField secret label="备份密码" value={password} onChange={setPassword} />
      {problem && <ProblemNote>{problem}</ProblemNote>}
    </FormDialog>
  );
}
