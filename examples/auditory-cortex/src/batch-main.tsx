import { createRoot } from "react-dom/client";
import { FigletsProvider } from "@figlets/core";
import "@figlets/layout";
import { BatchApp } from "./batch";

createRoot(document.getElementById("root")!).render(<FigletsProvider><BatchApp /></FigletsProvider>);
