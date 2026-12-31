import { useState } from "react";
import { focusOnShow } from "./Fields";
import { Icon } from "./Icon";
import { isComposing } from "./keys";
import styles from "./Marks.module.css";
import { useEscape } from "./use-escape";

export interface NewTagProps {
  /** 正在写的名称。由外面保管，写了没按回车就提交时也算（顶-4） */
  text: string;
  onText: (text: string) => void;
  onAdd: () => void;
}

/** 放在 TagChoices 最后：点了原地变成输入框，按回车加上，可以接着写下一个。按 Esc 不加了。 */
export function NewTag({ text, onText, onAdd }: NewTagProps) {
  const [writing, setWriting] = useState(false);
  const stop = () => {
    setWriting(false);
    onText("");
  };
  useEscape(writing, stop);
  if (!writing) {
    return (
      <button type="button" className={styles.newTag} onClick={() => setWriting(true)}>
        <Icon name="plus" small />
        新标签
      </button>
    );
  }
  return (
    <input
      ref={focusOnShow}
      className={styles.newTag}
      value={text}
      aria-label="新标签的名称"
      placeholder="名称，按回车"
      autoComplete="off"
      onChange={(event) => onText(event.target.value)}
      onBlur={() => text.trim() === "" && stop()}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || isComposing(event)) return;
        event.preventDefault();
        onAdd();
      }}
    />
  );
}
