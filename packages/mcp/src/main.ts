import { writeFileSync } from "node:fs";
import { toolsText } from "./tools.ts";

/** npm run tools：改了 domain/agent 或版本号以后运行一次。 */
writeFileSync(new URL("../../../.claude/skills/sagnex/scripts/tools.json", import.meta.url), toolsText());
