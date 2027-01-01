import { addServiceSchema, backupRulesSchema, deleteBackupsSchema, editServiceSchema, openBackupSchema, pickBackupSchema, pinBackupSchema, servicePasswordSchema, serviceRulesSchema, serviceSwitchSchema, startLoginSchema } from "@sagnex/domain";
import { type Context, Hono } from "hono";
import type { BackupKeeper } from "../backup/keeper.ts";

/** 备份服务的设置、手动备份，以及管理和取回已经存好的备份。取回后的检查和替换，和选文件恢复走同一条路。 */
export function createServiceApi(keeper: BackupKeeper): Hono {
  const { shelf, logins } = keeper;
  const api = new Hono();
  api.use(async (c, next) => {
    await next();
    c.header("cache-control", "no-store");
  });
  /** 做一件事，回答最新的情况。 */
  const act = (path: string, work: (id: string, body: unknown) => Promise<void> | void) =>
    api.post(path, async (c: Context) => {
      await work(c.req.param("id") ?? "", await c.req.json());
      return c.json(keeper.view());
    });

  api.get("/", (c) => c.json(keeper.view()));
  act("/add", (_, body) => keeper.add(addServiceSchema.parse(body)));
  act("/password", (_, body) => keeper.setPassword(servicePasswordSchema.parse(body).password));
  act("/:id/edit", (id, body) => keeper.edit(id, editServiceSchema.parse(body)));
  act("/:id/rules", (id, body) => keeper.setRules(id, serviceRulesSchema.parse(body)));
  act("/:id/run", (id) => keeper.run(id));
  act("/:id/test", (id) => keeper.test(id));
  act("/:id/turn", (id, body) => keeper.turn(id, serviceSwitchSchema.parse(body).on));
  act("/:id/remove", (id) => keeper.remove(id));
  act("/:id/delete", (id, body) => shelf.remove(id, deleteBackupsSchema.parse(body).names));
  act("/:id/pin", (id, body) => {
    const { name, on } = pinBackupSchema.parse(body);
    shelf.pin(id, name, on);
  });

  api.post("/login", async (c) => c.json(await keeper.startLogin(startLoginSchema.parse(await c.req.json()))));
  api.post("/login/cancel", (c) => {
    logins.cancel();
    return c.json({});
  });
  api.get("/login/:id", (c) => c.json(logins.stateOf(c.req.param("id"))));
  api.post("/open", async (c) => {
    const { text, password } = openBackupSchema.parse(await c.req.json());
    return c.json(await shelf.open(text, password));
  });
  api.post("/:id/preview", async (c) => c.json({ removed: await shelf.wouldRemove(c.req.param("id"), backupRulesSchema.parse(await c.req.json())) }));
  api.get("/:id/backups", async (c) => c.json({ backups: await shelf.list(c.req.param("id")) }));
  api.get("/:id/file", async (c) => {
    const content = await shelf.read(c.req.param("id"), c.req.query("name") ?? "");
    return c.body(new Uint8Array(content), 200, { "content-type": "application/octet-stream", "content-disposition": "attachment" });
  });
  api.post("/:id/fetch", async (c) => {
    const { name, password } = pickBackupSchema.parse(await c.req.json());
    return c.json(await shelf.fetch(c.req.param("id"), name, password));
  });
  return api;
}
