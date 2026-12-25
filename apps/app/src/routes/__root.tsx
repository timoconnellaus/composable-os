import { Toaster } from "@composable-os/ui/components/sonner";
import { TooltipProvider } from "@composable-os/ui/components/tooltip";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  useRouter,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { PreviewBridge } from "#/components/build/preview-bridge";
import { NotFoundPage } from "../components/not-found.tsx";
import { glossaryContent, PRODUCT_GLOSSARY_META } from "../components/product-glossary.ts";
import { currentProductName, PRODUCT_NAME_META } from "../components/product-name.ts";
import { staffTheme, ThemedHtml } from "../components/product-theme.tsx";
import { THEME_INIT_SCRIPT, ThemeProvider, useTheme } from "../components/theme.tsx";
import appCss from "../styles.css?url";

/** What every route's loader gets: the page's QueryClient (see router.tsx). */
export interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: currentProductName() },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  component: () => <Outlet />,
  // A URL that is no page, and a page a fixed-role account may not open (stage 47): the same.
  notFoundComponent: () => <NotFoundPage />,
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: ReactNode }) {
  return (
    // The product's theme on <html> from the server (product-theme.tsx): no unthemed first paint.
    <ThemedHtml theme={staffTheme()}>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static theme bootstrap script. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* The deployment's product name (issue #155), written by the server, read by the page. */}
        <meta name={PRODUCT_NAME_META} content={currentProductName()} />
        {/* The product's words (ADR 1400), the same way: what the packs' messages read in. */}
        <meta name={PRODUCT_GLOSSARY_META} content={glossaryContent()} />
        <HeadContent />
      </head>
      <body className="min-h-svh font-sans antialiased">
        <ThemeProvider>
          <QueryProvider>
            <TooltipProvider>{children}</TooltipProvider>
            {/* Build's preview frame (stage 87 step 2): outlines and renewed tickets, when framed. */}
            <PreviewBridge />
          </QueryProvider>
          <ThemedToaster />
        </ThemeProvider>
        <Scripts />
      </body>
    </ThemedHtml>
  );
}

/** The router's QueryClient (one per page load), which route loaders also prefetch into. */
function QueryProvider({ children }: { children: ReactNode }) {
  const { queryClient } = useRouter().options.context as RouterContext;
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

function ThemedToaster() {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="bottom-right" closeButton />;
}
