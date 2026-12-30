import { type ReactNode, useState } from "react";
import { Button, type ButtonKind, Dialog } from "@/ui";

export interface FormDialogProps {
  title: string;
  /** 确定按钮上的字 */
  action: string;
  kind?: ButtonKind;
  ready?: boolean;
  /** 返回是否成功。没成功时弹窗留着，写的内容不丢（补-7） */
  onSubmit: () => Promise<boolean>;
  onClose: () => void;
  children: ReactNode;
}

/** 填写或确认后执行一个操作的弹窗。提交过程中不能重复点。 */
export function FormDialog({ title, action, kind = "primary", ready = true, onSubmit, onClose, children }: FormDialogProps) {
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    await onSubmit();
    setBusy(false);
  };
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button kind={kind} disabled={!ready || busy} onClick={() => void submit()}>
            {action}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
