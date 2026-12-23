import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { startPwa } from "./lib/pwa";
import { reconcileLayout } from "./lib/store";
import { MODULES } from "./modules/registry";

startPwa();
reconcileLayout(new Set(MODULES.map((m) => m.id)));

const queryClient = new QueryClient({
  // The server is on the local network: ask it even when the internet is down.
  defaultOptions: {
    queries: { refetchOnWindowFocus: true, networkMode: "always" },
    mutations: { networkMode: "always" },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
