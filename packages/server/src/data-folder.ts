import path from "node:path";
import { fileURLToPath } from "node:url";

/** 数据放在项目的 data 文件夹，也可以用 SAGNEX_DATA_DIR 指定。 */
export const DATA_FOLDER = path.resolve(
  process.env["SAGNEX_DATA_DIR"] ?? fileURLToPath(new URL("../../../data", import.meta.url)),
);
