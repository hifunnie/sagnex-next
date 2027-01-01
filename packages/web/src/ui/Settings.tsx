import { type ReactNode, useState } from "react";
import { Button } from "./Button";
import { TextField } from "./Fields";
import { Icon, type IconName } from "./Icon";
import styles from "./Settings.module.css";

/** 一组设置，外面一个框，每项一行。action 放在标题右边，对整组起作用，例如“添加”。 */
export function SettingGroup({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title}>
      {title && (
        <div className={styles.head}>
          <h3>{title}</h3>
          {action}
        </div>
      )}
      <div className={styles.group}>{children}</div>
    </section>
  );
}

export interface SettingRowProps {
  title: string;
  about?: string | undefined;
  /** 名称后面的小标签，例如种类 */
  tag?: string | undefined;
  /** 名称和说明之间的一行，例如存在哪里 */
  note?: string;
  /** 最前面的图标或勾选框 */
  lead?: ReactNode;
  /** 说明写的是出了什么问题 */
  problem?: boolean;
  children?: ReactNode;
}

/** 一行设置：左边是名称和说明，右边是可以操作的，只作说明时没有。窄屏放不下时换到下一行。 */
export function SettingRow({ title, about, tag, note, lead, problem = false, children }: SettingRowProps) {
  return (
    <div role="group" aria-label={title} className={styles.row} data-wrap>
      {lead}
      <div className={styles.text}>
        {title}
        {tag && <span className={styles.tag}>{tag}</span>}
        {note && <small>{note}</small>}
        {about && <small data-problem={problem || undefined}>{about}</small>}
      </div>
      {children && <div className={styles.side}>{children}</div>}
    </div>
  );
}

/** 一行最前面的图标，说明是哪一种。problem：出了问题。 */
export const RowIcon = ({ name, problem = false }: { name: IconName; problem?: boolean }) => (
  <span className={styles.icon} data-problem={problem || undefined}>
    <Icon name={name} />
  </span>
);

/** 可以管理的一项，例如一个标签：从左到右排开，不换行。 */
export const ItemRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className={styles.row}>
    {children}
  </div>
);

/** 一行末尾的小字，例如数量。 */
export const RowNote = ({ children }: { children: ReactNode }) => <span className={styles.note}>{children}</span>;

const showWhole = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });

/** 弹窗里写明哪里没成功，改好之前一直在。出现时滚到看得见的地方。 */
export const ProblemNote = ({ children }: { children: ReactNode }) => (
  <p ref={showWhole} role="alert" className={styles.problem}>
    {children}
  </p>
);

/** 在别的网站上登录要做的事：打开网址，输入代码。网址也能在手机上打开。 */
export const LoginSteps = ({ url, code }: { url: string; code: string }) => (
  <div className={styles.login}>
    <p>
      打开{" "}
      <a href={url} target="_blank" rel="noreferrer">
        {url}
      </a>
      ，输入代码，点同意。手机上也行。
    </p>
    <strong>{code}</strong>
  </div>
);

/** 给修软件的人看的内容，一行一条，原样显示。 */
export const TechText = ({ children }: { children: string }) => <pre className={styles.tech}>{children}</pre>;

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
