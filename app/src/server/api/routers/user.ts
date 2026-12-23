import { createTRPCRouter, protectedProcedure } from "../trpc";
import { z } from "zod";
import { Prisma } from "generated/prisma";
import { requireAdmin } from "../groupHelpers";

export const userRouter = createTRPCRouter({
    
    // names only, since anyone signed in can search
    search: protectedProcedure
        .input(z.object({ query: z.string().trim().min(1).max(50) }))
        .query(({ ctx, input }) =>
            ctx.db.user.findMany({
                where: {
                    id: { not: ctx.session.user.id },
                    name: { contains: input.query, mode: "insensitive" },
                },
                select: { id: true, name: true, image: true },
                orderBy: [{ name: "asc" }, { id: "asc" }],
                take: 20,
            })
        ),

    // gets all users not in group, will adjust work with searching specific users in future
    notInGroup: protectedProcedure
        .input(z.object({ groupId: z.string() }))
        .query(async ({ ctx, input }) => {
            await requireAdmin(ctx.db, input.groupId, ctx.session.user.id)
            
            return ctx.db.user.findMany({
                where: {
                    memberships: { none: {groupId: input.groupId } },
                    invitationsReceived: { none: { groupId: input.groupId } },
                },
                select: { id: true, name: true, image: true },
                orderBy: { name: "asc" },
            })
        })
})