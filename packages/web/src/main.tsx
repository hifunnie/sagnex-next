import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
import { watchFaults } from "@/data/logs";
import { watchMotion } from "@/design";

watchMotion();
watchFaults();
const root = document.getElementById("root");
if (!root) throw new Error("页面缺少 #root");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
