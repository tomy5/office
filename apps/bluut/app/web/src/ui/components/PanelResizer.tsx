import { PanelResizer as Resize } from "@office/core/panels";
import { msg } from "../../shared/i18n";

export function PanelResizer(props: {
  side: "left" | "right";
  width: number;
  onResize: (width: number) => void;
}) {
  const left = props.side === "left";
  return <Resize {...props} label={left ? msg.app.sidebarWidth : msg.app.panelWidth}
    min={left ? 160 : 240} ratio={left ? 0.4 : 0.5} />;
}
