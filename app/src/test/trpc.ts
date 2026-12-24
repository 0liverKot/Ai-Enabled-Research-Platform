import type { User } from "../../generated/prisma";
import { createCaller } from "~/server/api/root";
import type { createTRPCContext } from "~/server/api/trpc";
import { db } from "~/server/db";

type Context = Awaited<ReturnType<typeof createTRPCContext>>;

export const createTestCaller = (user: User | null, database = db) => {
    const now = new Date();
    const session: Context["session"] = user
        ? {
              user,
              session: {
                  id: `session_${user.id}`,
                  userId: user.id,
                  token: `token_${user.id}`,
                  expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
                  createdAt: now,
                  updatedAt: now,
                  ipAddress: null,
                  userAgent: null,
              },
          }
        : null;

    return createCaller({ db: database, session, headers: new Headers() });
};
