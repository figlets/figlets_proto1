import { createRoot } from "react-dom/client";
import { FigletsProvider } from "@figlets/core";
import "@figlets/layout";
import { StudyApp } from "./study-app";

createRoot(document.getElementById("root")!).render(<FigletsProvider><StudyApp /></FigletsProvider>);
