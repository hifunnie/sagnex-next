import { openBackupSchema, pickBackupSchema, saveServiceSchema, servicePasswordSchema, serviceSwitchSchema } from "@sagnex/domain";
import { Hono } from "hono";
import type { BackupKeeper } from "../backup/keeper.ts";

/** 备份服务的设置、手动备份，以及取回一份备份。取回后的检查和替换，和选文件恢复走同一条路。 */
export function createServiceApi(keeper: BackupKeeper): Hono {
  const api = new Hono();
  api.use(async (c, next) => {
    await next();
    c.header("cache-control", "no-store");
  });

  api.get("/", (c) => c.json(keeper.view()));
  api.post("/save", async (c) => {
    await keeper.save(saveServiceSchema.parse(await c.req.json()));
    return c.json(keeper.view());
  });
  api.post("/password", async (c) => {
    await keeper.setPassword(servicePasswordSchema.parse(await c.req.json()).password);
    return c.json(keeper.view());
  });
  api.post("/open", async (c) => {
    const { text, password } = openBackupSchema.parse(await c.req.json());
    return c.json(await keeper.open(text, password));
  });

  api.get("/:id/backups", async (c) => c.json({ backups: await keeper.list(c.req.param("id")) }));
  api.post("/:id/fetch", async (c) => {
    const { name, password } = pickBackupSchema.parse(await c.req.json());
    return c.json(await keeper.fetch(c.req.param("id"), name, password));
  });
  api.post("/:id/run", async (c) => {
    await keeper.run(c.req.param("id"));
    return c.json(keeper.view());
  });
  api.post("/:id/test", async (c) => {
    await keeper.test(c.req.param("id"));
    return c.json(keeper.view());
  });
  api.post("/:id/turn", async (c) => {
    keeper.turn(c.req.param("id"), serviceSwitchSchema.parse(await c.req.json()).on);
    return c.json(keeper.view());
  });
  api.post("/:id/remove", (c) => {
    keeper.remove(c.req.param("id"));
    return c.json(keeper.view());
  });
  return api;
}
