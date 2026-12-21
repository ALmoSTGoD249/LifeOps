import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./lib/auth";
import App from "./App";
import "@fontsource-variable/inter";
import "./index.css";

const client = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: true,
      // Keep successful content visible while a refresh is in flight. This
      // avoids replacing usable UI with a blocking spinner on refocus.
      staleTime: 15_000,
      refetchOnReconnect: true,
    },
    mutations: {
      // Mutations should expose their pending state immediately rather than
      // waiting for a background retry to finish.
      retry: 0,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter basename="/lifeops"><AuthProvider><App /></AuthProvider></BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
