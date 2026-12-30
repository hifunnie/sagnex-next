import type { Stream } from "@sagnex/domain";
import { openPlace, replaceRow, type RunCommand, updateDated } from "./command.ts";

export const updateStream: RunCommand<"update-stream"> = (workspace, { id, from, to }, { now }) => {
  const stream = openPlace(workspace, "stream", id).stream as Stream;
  return { workspace: { ...workspace, streams: replaceRow(workspace.streams, updateDated(stream, from, to, now)) } };
};
