import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";

import { env } from "~/env";
import { ensureUserMasterFolder } from "~/server/api/folderHelpers";
import { db } from "~/server/db";

export const auth = betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    database: prismaAdapter(db, {
        provider: "postgresql", // or "sqlite" or "mysql"
    }),
    emailAndPassword: {
        enabled: true,
    },
    databaseHooks: {
        user: {
            create: {
                after: async (user) => {
                    await ensureUserMasterFolder(db, user.id);
                },
            },
        },
    },
});

export type Session = typeof auth.$Infer.Session;
