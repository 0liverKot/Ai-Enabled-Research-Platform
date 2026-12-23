import { createCallerFactory, createTRPCRouter } from "~/server/api/trpc";
import { groupRouter } from "./routers/group";
import { userRouter } from "./routers/user";
import { channelRouter } from "./routers/channel";
import { messageRouter } from "./routers/message";
import { fileRouter } from "./routers/file";
import { folderRouter } from "./routers/folder";
import { ganttRouter } from "./routers/gantt";

/**
 * This is the primary router for your server.
 *
 * All routers added in /api/routers should be manually added here.
 */
export const appRouter = createTRPCRouter({
    user: userRouter,
    group: groupRouter,
    channel: channelRouter,
    message: messageRouter,
    file: fileRouter,
    folder: folderRouter,
    gantt: ganttRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 * @example
 * const trpc = createCaller(createContext);
 * const res = await trpc.post.all();
 *       ^? Post[]
 */
export const createCaller = createCallerFactory(appRouter);
