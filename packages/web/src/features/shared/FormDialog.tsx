import { type ReactNode, useState } from "react";
import { Button, type ButtonKind, Dialog } from "@/ui";

export interface FormDialogProps {
  title: string;
  /** 标题下面的一行小字 */
  about?: string;
  /** 确定按钮上的字 */
  action: string;
  kind?: ButtonKind;
  ready?: boolean;
  /** 没有输入框时，把光标放到确定按钮上，按回车就是确定。值变了就再放一次 */
  focusAction?: string;
  /** 返回是否成功。没成功时弹窗留着，写的内容不丢（补-7） */
  onSubmit: () => Promise<boolean>;
  onClose: () => void;
  /** 里面有输入框要按回车提交时，写成函数 */
  children: ReactNode | ((submit: () => void) => ReactNode);
}

/** 填写或确认后执行一个操作的弹窗。提交过程中不能重复点。 */
export function FormDialog({ title, about, action, kind = "primary", ready = true, focusAction, onSubmit, onClose, children }: FormDialogProps) {
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    await onSubmit();
    setBusy(false);
  };
  return (
    <Dialog
      title={title}
      {...(about && { about })}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button key={focusAction} focused={focusAction !== undefined} kind={kind} disabled={!ready || busy} onClick={() => void submit()}>
            {action}
          </Button>
        </>
      }
    >
      {typeof children === "function" ? children(() => void submit()) : children}
    </Dialog>
  );
}
