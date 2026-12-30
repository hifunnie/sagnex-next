import { forgetVersion, refresh, refreshTo, setLive } from "./workspace";

type Listener = (data: string) => unknown;
type LiveEvent = "open" | "services" | "logs";
const listeners: { event: LiveEvent; run: Listener }[] = [];

/** 刚连上，备份服务有变化，或日志换了“平常”“详细”时要做什么。 */
export const onEvent = (event: LiveEvent, run: Listener) => void listeners.push({ event, run });

/** 服务每 30 秒报一次平安。这么久没有声音，就是断了，只是浏览器不知道 */
const SILENT_MS = 45_000;
const LOOK_MS = 3_000;

/**
 * 连上服务：先读一次，之后每次收到通知再读。返回断开的方法。
 * 浏览器多数时候会自己重连，但手机锁屏后、转发的服务回答“暂时打不开”后不会，所以自己再看着（部署-22）。
 */
export function connect(): () => void {
  let source: EventSource;
  let heard = 0;
  let build: string | null = null;

  const open = () => {
    heard = Date.now();
    source = new EventSource("/api/changes");
    source.addEventListener("open", () => {
      heard = Date.now();
      forgetVersion();
      void refresh();
    });
    source.addEventListener("change", ({ data }: MessageEvent<string>) => void refreshTo(Number(data)));
    for (const { event, run } of listeners) source.addEventListener(event, (sent) => void run((sent as MessageEvent<string>).data));
    source.addEventListener("heartbeat", ({ data }: MessageEvent<string>) => {
      heard = Date.now();
      build ??= data;
      if (build !== data) setLive({ outdated: true });
    });
    // 读一次就知道是连不上，还是不能进来了。
    source.addEventListener("error", () => void refresh());
  };
  const look = () => {
    if (document.hidden || (source.readyState !== EventSource.CLOSED && Date.now() - heard < SILENT_MS)) return;
    source.close();
    open();
  };

  open();
  const timer = setInterval(look, LOOK_MS);
  document.addEventListener("visibilitychange", look);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", look);
    source.close();
  };
}
