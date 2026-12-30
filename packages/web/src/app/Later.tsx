import { Blank, Page } from "@/ui";

/** 还没做的页面，先说明在哪个阶段做。做好一个就拿掉一个。 */
const STAGE = { all: ["全部", 5], past: ["过去", 6] } as const;

export function LaterPage({ page }: { page: keyof typeof STAGE }) {
  const [name, stage] = STAGE[page];
  return (
    <Page>
      <Blank title={`“${name}”还没有做`} about={`它排在第 ${stage} 阶段。`} />
    </Page>
  );
}
