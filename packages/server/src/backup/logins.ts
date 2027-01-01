import { randomUUID } from "node:crypto";
import { type LoginOffer, type LoginState, Refusal } from "@sagnex/domain";
import type { Login, Values } from "putget";
import { step } from "./deliver.ts";
import { problemOf } from "./service-book.ts";

interface Waiting {
  id: string;
  cancel: AbortController;
  state: LoginState;
  /** 同意后得到的凭证，等于密码，所以不给界面（备份-46） */
  token: string;
}

type Begin = (kind: string, values: Values, signal: AbortSignal) => Promise<Login>;

/** 等用户在 Google 这样的网站上同意。同一时间只等一个，开始新的，旧的就作废。 */
export class LoginDesk {
  readonly #begin: Begin;
  readonly #stop: AbortSignal;
  #now: Waiting | null = null;

  constructor(begin: Begin, stop: AbortSignal) {
    this.#begin = begin;
    this.#stop = stop;
  }

  async start(kind: string, values: Values): Promise<LoginOffer> {
    this.cancel();
    const waiting: Waiting = { id: randomUUID(), cancel: new AbortController(), state: { state: "waiting" }, token: "" };
    this.#now = waiting;
    const signal = AbortSignal.any([this.#stop, waiting.cancel.signal]);
    const { url, code, finish } = await step(signal, (inTime) => this.#begin(kind, values, inTime));
    void finish(signal).then(
      (token) => Object.assign(waiting, { token, state: { state: "done" } }),
      (error: unknown) => Object.assign(waiting, { state: { state: "failed", text: `${problemOf(error).message}。` } }),
    );
    return { id: waiting.id, url, code };
  }

  stateOf = (id: string): LoginState => this.#find(id).state;

  tokenOf = (id: string): string => this.#find(id).token;

  cancel(): void {
    this.#now?.cancel.abort();
    this.#now = null;
  }

  #find(id: string): Waiting {
    if (this.#now?.id !== id) throw new Refusal("这次登录已经作废，请重新登录。");
    return this.#now;
  }
}
