import { createTRPCRouter, protectedProcedure } from "../trpc";
import { z } from "zod";
import { requireAdmin } from "../groupHelpers";

export const userRouter = createTRPCRouter({
    
    // names only, since anyone signed in can search
    search: protectedProcedure
        // a groupId leaves out people already in that group or invited to it
        .input(z.object({ query: z.string().trim().min(1).max(50), groupId: z.string().optional() }))
        .query(async ({ ctx, input: { query, groupId } }) => {
            if (groupId !== undefined) await requireAdmin(ctx.db, groupId, ctx.session.user.id)

            return ctx.db.user.findMany({
                where: {
                    id: { not: ctx.session.user.id },
                    name: { contains: query, mode: "insensitive" },
                    ...(groupId !== undefined && {
                        memberships: { none: { groupId } },
                        invitationsReceived: { none: { groupId } },
                    }),
                },
                select: { id: true, name: true, image: true },
                orderBy: [{ name: "asc" }, { id: "asc" }],
                take: 20,
            })
        }),
})
