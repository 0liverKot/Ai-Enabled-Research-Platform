"use client";

import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { createWSClient, httpBatchStreamLink, loggerLink, splitLink, wsLink } from "@trpc/client";
import { createTRPCReact } from "@trpc/react-query";
import { type inferRouterInputs, type inferRouterOutputs } from "@trpc/server";
import { useState } from "react";
import SuperJSON from "superjson";

import { type AppRouter } from "~/server/api/root";
import { createQueryClient } from "./query-client";


let clientQueryClientSingleton: QueryClient | undefined = undefined;
const getQueryClient = () => {
    if (typeof window === "undefined") {
        // Server: always make a new query client
        return createQueryClient();
    }
    // Browser: use singleton pattern to keep the same query client
    clientQueryClientSingleton ??= createQueryClient();

    return clientQueryClientSingleton;
};

// these publish live events, which only reach subscribers from the websocket server's process
const WS_MUTATIONS = ["message.send", "message.markRead"];

export const api = createTRPCReact<AppRouter>();

/**
 * Inference helper for inputs.
 *
 * @example type HelloInput = RouterInputs['example']['hello']
 */
export type RouterInputs = inferRouterInputs<AppRouter>;

/**
 * Inference helper for outputs.
 *
 * @example type HelloOutput = RouterOutputs['example']['hello']
 */
export type RouterOutputs = inferRouterOutputs<AppRouter>;

export function TRPCReactProvider(props: { children: React.ReactNode }) {
    const queryClient = getQueryClient();

    const [trpcClient] = useState(() => {
        
        const wsClient = typeof window !== "undefined" 
            ? createWSClient({ url: "ws://localhost:3001", lazy: { enabled: true, closeMs: 0 } })
            : null
        return api.createClient({
            links: [
                loggerLink({
                    enabled: (op) =>
                        process.env.NODE_ENV === "development" ||
                        (op.direction === "down" && op.result instanceof Error),
                }),
                splitLink({
                    condition: (op) => wsClient !== null && (op.type === "subscription" || WS_MUTATIONS.includes(op.path)),
                    true: wsLink({ client: wsClient!, transformer: SuperJSON }),
                    false: httpBatchStreamLink({
                        transformer: SuperJSON,
                        url: getBaseUrl() + "/api/trpc",
                        headers: () => {
                            const headers = new Headers();
                            headers.set("x-trpc-source", "nextjs-react");
                            return headers;
                        },
                    }),
                })
            ],
        })
    });

    return (
        <QueryClientProvider client={queryClient}>
            <api.Provider client={trpcClient} queryClient={queryClient}>
                {props.children}
            </api.Provider>
        </QueryClientProvider>
    );
}

function getBaseUrl() {
    if (typeof window !== "undefined") return window.location.origin;
    if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
    return `http://localhost:${process.env.PORT ?? 3000}`;
}
