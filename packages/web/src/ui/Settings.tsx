import { type ReactNode, useState } from "react";
import { Button } from "./Button";
import { TextField } from "./Fields";
import styles from "./Settings.module.css";

/** 一组设置，外面一个框，每项一行。 */
export function SettingGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      {title && <h3 className={styles.title}>{title}</h3>}
      <div className={styles.group}>{children}</div>
    </section>
  );
}

/** 一行设置：左边是名称和说明，右边是可以操作的，只作说明时没有。窄屏放不下时换到下一行。 */
export function SettingRow({ title, about, children }: { title: string; about: string; children?: ReactNode }) {
  return (
    <div className={styles.row} data-wrap>
      <div className={styles.text}>
        {title}
        <small>{about}</small>
      </div>
      {children}
    </div>
  );
}

/** 可以管理的一项，例如一个标签：从左到右排开，不换行。 */
export const ItemRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className={styles.row}>
    {children}
  </div>
);

/** 一行末尾的小字，例如数量。 */
export const RowNote = ({ children }: { children: ReactNode }) => <span className={styles.note}>{children}</span>;

/** 一项都没有时的说明。 */
export const EmptyRow = ({ children }: { children: ReactNode }) => <p className={styles.empty}>{children}</p>;

export interface AddRowProps {
  label: string;
  action: string;
  /** 返回是否成功。没成功时写的字留着 */
  onAdd: (text: string) => Promise<boolean>;
}

/** 写个名称就能添加一项，回车也行。 */
export function AddRow({ label, action, onAdd }: AddRowProps) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = text.trim() !== "" && !busy;
  const add = async () => {
    if (!ready) return;
    setBusy(true);
    if (await onAdd(text.trim())) setText("");
    setBusy(false);
  };
  return (
    <div className={styles.add}>
      <TextField hideLabel label={label} placeholder={label} value={text} onChange={setText} onEnter={() => void add()} />
      <Button kind="primary" disabled={!ready} onClick={() => void add()}>
        {action}
      </Button>
    </div>
  );
}

export interface CompareProps {
  /** 两列的标题 */
  heads: readonly [string, string];
  rows: readonly { name: string; values: readonly [number, number] }[];
}

/** 并排比较两份内容各有多少，不一样的标出来。 */
export function Compare({ heads, rows }: CompareProps) {
  return (
    <table className={styles.compare}>
      <thead>
        <tr>
          <td />
          {heads.map((head) => (
            <th key={head} scope="col">
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ name, values: [now, next] }) => (
          <tr key={name} data-changed={now !== next || undefined}>
            <th scope="row">{name}</th>
            <td>{now}</td>
            <td>{next}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
