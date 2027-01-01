import type { LoginOffer } from "@sagnex/domain";
import { useEffect, useEffectEvent, useState } from "react";
import { cancelLogin, loginState } from "@/data/services";
import { reasonOf } from "@/features/shared/PasswordDialog";
import { Button, LoginSteps, ProblemNote, SettingGroup, SettingRow } from "@/ui";

const ASK_EVERY_MS = 2000;

export interface LoginFieldProps {
  label: string;
  about: string | undefined;
  /** 登录好了：以前保存过，或者刚刚同意 */
  signedIn: boolean;
  /** 前面要填的都填好了 */
  ready: boolean;
  begin: () => Promise<LoginOffer>;
  /** 用户同意后是这次登录的编号，凭证不到界面来（备份-46）；重新开始时是空的 */
  onChange: (id: string) => void;
}

/** 设置-11：登录一次，同意以后才算填好。 */
export function LoginField({ label, about, signedIn, ready, begin, onChange }: LoginFieldProps) {
  const [offer, setOffer] = useState<LoginOffer | null>(null);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const fail = (text: string) => {
    setOffer(null);
    setProblem(text);
  };
  const start = async () => {
    setStarting(true);
    setProblem(null);
    setOffer(null);
    onChange("");
    await begin().then(setOffer, (error: unknown) => fail(reasonOf(error)));
    setStarting(false);
  };
  const ask = useEffectEvent(async (id: string) => {
    const now = await loginState(id).catch((error: unknown) => ({ state: "failed", text: reasonOf(error) }) as const);
    if (now.state === "failed") fail(now.text);
    if (now.state !== "done") return;
    setOffer(null);
    onChange(id);
  });
  const id = offer?.id;
  useEffect(() => {
    if (!id) return;
    const timer = setInterval(() => void ask(id), ASK_EVERY_MS);
    return () => clearInterval(timer);
  }, [id]);
  // 关掉弹窗，这次登录就作废。
  useEffect(() => () => cancelLogin(), []);
  const status = offer ? "正在等你同意…" : signedIn ? "已登录" : ready ? about : "先填好上面的内容";
  return (
    <>
      <SettingGroup>
        <SettingRow title={label} about={status}>
          <Button disabled={!ready || starting} onClick={() => void start()}>
            {starting ? "正在打开…" : signedIn || offer ? "重新登录" : "登录"}
          </Button>
        </SettingRow>
        {offer && <LoginSteps url={offer.url} code={offer.code} />}
      </SettingGroup>
      {problem && <ProblemNote>{problem}</ProblemNote>}
    </>
  );
}
