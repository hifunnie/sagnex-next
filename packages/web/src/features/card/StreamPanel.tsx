import { type Stream, summarize, type Workspace, type Ymd } from "@sagnex/domain";
import { Computed } from "./Computed";
import { NameFields } from "./NameFields";
import { NotesSection } from "./NotesSection";
import { SoftLinks } from "./SoftLinks";

export function StreamPanel({ workspace, today, locked, stream }: { workspace: Workspace; today: Ymd; locked: boolean; stream: Stream }) {
  const target = { type: "stream", id: stream.id } as const;
  return (
    <>
      <NameFields target={target} title={stream.title} description={stream.description} locked={locked} />
      <Computed summary={summarize(workspace.tasks.filter((task) => task.streamId === stream.id))} />
      <SoftLinks workspace={workspace} target={target} locked={locked} />
      <NotesSection workspace={workspace} target={target} today={today} locked={locked} />
    </>
  );
}
