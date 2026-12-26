import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import factory from "virtual:factory";
import { App } from "@/app/app";
import "@/styles/index.css";

const root = document.getElementById("root");
if (!root) {
    throw new Error("index.html has no element with the id `root`.");
}
createRoot(root).render(
    <StrictMode>
        {/* Only the dev server can start Claude Code, not a build. */}
        <App factory={factory} canChange={import.meta.env.DEV} />
    </StrictMode>,
);
