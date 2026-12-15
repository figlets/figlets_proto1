import { createRoot } from "react-dom/client";
import { FigletsProvider } from "@figlets/core";
import "@figlets/layout";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(<FigletsProvider><App /></FigletsProvider>);
