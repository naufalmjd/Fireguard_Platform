import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Link, RouterProvider } from "react-router";
import { Toaster } from "sonner";
import "./index.css";
import { Empty } from "@/components/common";
import { Shell } from "@/components/layout/shell";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/overlay";
import { ApiError } from "@/lib/api";
import { useUi } from "@/store/ui";

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) } } });
const page = (path: string, load: () => Promise<{ default: React.ComponentType }>) => { const C = lazy(load); return { path, element: <C /> }; };

const router = createBrowserRouter([{
  element: <Shell />,
  errorElement: <Empty title="This page stopped working" className="min-h-dvh"><Button className="mt-3" onClick={() => location.reload()}>Reload the page</Button></Empty>,
  children: [
    page("/", () => import("@/pages/overview")), page("/monitoring", () => import("@/pages/monitoring")), page("/hotspots", () => import("@/pages/intelligence")), page("/prediction", () => import("@/pages/prediction")),
    page("/globe", () => import("@/pages/globe")), page("/imagery", () => import("@/pages/imagery")), page("/vegetation", () => import("@/pages/vegetation")), page("/ai", () => import("@/pages/ai")),
    page("/reports", () => import("@/pages/reports")), page("/system", () => import("@/pages/system")), page("/settings", () => import("@/pages/settings")),
    { path: "*", element: <Empty title="This page does not exist" className="min-h-[60vh]"><Button asChild className="mt-3"><Link to="/">Open the overview</Link></Button></Empty> },
  ],
}]);
const Toasts = () => <Toaster theme={useUi((s) => (s.dark ? "dark" : "light"))} position="top-right" toastOptions={{ style: { background: "var(--surface)", color: "var(--foreground)", borderColor: "var(--border)", borderRadius: 10, fontFamily: "inherit" } }} />;

createRoot(document.getElementById("root")!).render(<StrictMode><QueryClientProvider client={client}><TooltipProvider delayDuration={250}><RouterProvider router={router} /><Toasts /></TooltipProvider></QueryClientProvider></StrictMode>);
