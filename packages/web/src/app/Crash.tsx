import { Component, type ReactNode } from "react";
import { noteFault } from "@/data/logs";
import { Blank, Button, Page } from "@/ui";

interface Props {
  /** 现在在哪一页。换了一页就再试着画 */
  place: string;
  children: ReactNode;
}

/** 补-9：页面画不出来时说明情况，不留一片空白。 */
export class Crash extends Component<Props, { failed: boolean; place: string }> {
  override state = { failed: false, place: this.props.place };

  static getDerivedStateFromProps({ place }: Props, state: { place: string }) {
    return place === state.place ? null : { failed: false, place };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  /** 日志-1：说明在页面上，原因记进日志。 */
  override componentDidCatch(error: unknown) {
    noteFault(error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Page>
        <Blank title="这一页出错了" about="你的内容都还在。重新打开试试；还是这样时，先回到聚焦页">
          <Button kind="primary" onClick={() => window.location.reload()}>
            重新打开
          </Button>
          <Button onClick={() => window.location.assign("/")}>回到聚焦</Button>
        </Blank>
      </Page>
    );
  }
}
