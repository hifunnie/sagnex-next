import { folderService } from "./folder.ts";
import type { ServiceKind } from "./service.ts";

/** 内置的备份服务。加一种：写一个文件，在这里登记，并加进 contract.test.ts。 */
export const SERVICE_KINDS: readonly ServiceKind[] = [folderService];
