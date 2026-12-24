import { Prisma } from "generated/prisma";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "../trpc";
import { requireAdmin, requireMember } from "../groupHelpers";
import { unreadJoin } from "../readHelpers";
import { ensureMainChannel, requireChannelMember } from "../channelHelpers";

const DM_PREVIEW_LENGTH = 200

type RecentDmRow = {
    id: string
    groupId: string
    groupName: string
    otherId: string
    otherName: string
    otherImage: string | null
    content: string
    createdAt: Date
    authorId: string
    unread: number
}

export const channelRouter = createTRPCRouter({
    create: protectedProcedure
        .input(z.object({ name: z.string().trim().min(1).max(50), groupId: z.string(), main: z.boolean(), isDM: z.boolean() }))
        .mutation(async ({ ctx, input }) => {
            await requireAdmin(ctx.db, input.groupId, ctx.session.user.id)

            return ctx.db.channel.create({
                data: {
                    name: input.name,
                    groupId: input.groupId,
                    main: input.main,
                    isDM: input.isDM
                }
            })
        }),

    list: protectedProcedure
        .input(z.object({ groupId: z.string() }))
        .query(async ({ ctx, input }) => {
            await requireMember(ctx.db, input.groupId, ctx.session.user.id)

            // the sidebar loads alongside the redirect to the main channel, so it can't rely on that creating it
            await ensureMainChannel(ctx.db, input.groupId)

            return ctx.db.channel.findMany({
                where: { groupId: input.groupId, isDM: false },
                select: { id: true, name: true, main: true },
                // main channel first, then alphabetical
                orderBy: [{ main: "desc" }, { name: "asc" }],
            })
        }),

    dms: protectedProcedure
        .input(z.object({ groupId: z.string() }))
        .query(async ({ ctx, input }) => {
            const me = ctx.session.user.id
            await requireMember(ctx.db, input.groupId, me)

            const userSelect = { select: { id: true, name: true, image: true } }
            const stillMember = { memberships: { some: { groupId: input.groupId } } }

            const channels = await ctx.db.channel.findMany({
                where: {
                    groupId: input.groupId,
                    isDM: true,
                    OR: [{ userOneId: me }, { userTwoId: me }],
                    userOne: stillMember,
                    userTwo: stillMember,
                },
                select: { id: true, userOne: userSelect, userTwo: userSelect },
            })

            return channels
                .flatMap(({ id, userOne, userTwo }) => {
                    if (!userOne || !userTwo) return []
                    return [{ id, otherUser: userOne.id === me ? userTwo : userOne }]
                })
                .sort((a, b) => a.otherUser.name.localeCompare(b.otherUser.name))
        }),

    // every DM that has messages, across all of the user's groups, newest first
    recentDms: protectedProcedure.query(async ({ ctx }) => {
        const me = ctx.session.user.id

        // raw SQL, to read only the latest message of each DM
        const rows = await ctx.db.$queryRaw<RecentDmRow[]>(Prisma.sql`
            SELECT
                c."id", c."groupId", g."name" AS "groupName",
                other."id" AS "otherId", other."name" AS "otherName", other."image" AS "otherImage",
                latest."content", latest."createdAt", latest."authorId",
                unread."count" AS "unread"
            FROM "Channel" c
            JOIN "Group" g ON g."id" = c."groupId"
            JOIN "user" other
                ON other."id" = CASE WHEN c."userOneId" = ${me} THEN c."userTwoId" ELSE c."userOneId" END
            JOIN "GroupMember" mine ON mine."groupId" = c."groupId" AND mine."userId" = ${me}
            JOIN "GroupMember" theirs ON theirs."groupId" = c."groupId" AND theirs."userId" = other."id"
            CROSS JOIN LATERAL (
                SELECT LEFT(m."content", ${DM_PREVIEW_LENGTH}::int) AS "content", m."createdAt", m."authorId"
                FROM "Message" m
                WHERE m."channelId" = c."id"
                ORDER BY m."createdAt" DESC, m."id" DESC
                LIMIT 1
            ) latest
            ${unreadJoin(me)}
            WHERE c."isDM" AND (c."userOneId" = ${me} OR c."userTwoId" = ${me})
            ORDER BY latest."createdAt" DESC, c."id"`)

        return rows.map((row) => ({
            id: row.id,
            group: { id: row.groupId, name: row.groupName },
            otherUser: { id: row.otherId, name: row.otherName, image: row.otherImage },
            lastMessage: { content: row.content, createdAt: row.createdAt, isOwn: row.authorId === me },
            unread: row.unread,
        }))
    }),

    // unread messages per channel and DM id, leaving out those with none
    unreadCounts: protectedProcedure
        .input(z.object({ groupId: z.string() }))
        .query(async ({ ctx, input }) => {
            const me = ctx.session.user.id
            await requireMember(ctx.db, input.groupId, me)

            const rows = await ctx.db.$queryRaw<{ id: string; unread: number }[]>(Prisma.sql`
                SELECT c."id", unread."count" AS "unread"
                FROM "Channel" c
                ${unreadJoin(me)}
                WHERE c."groupId" = ${input.groupId}
                    AND (NOT c."isDM" OR c."userOneId" = ${me} OR c."userTwoId" = ${me})
                    AND unread."count" > 0`)

            return Object.fromEntries(rows.map(({ id, unread }) => [id, unread]))
        }),

    mainChannel: protectedProcedure
        .input(z.object({ groupId: z.string() }))
        .query(async ({ ctx, input }) => {
            await requireMember(ctx.db, input.groupId, ctx.session.user.id)

            return ensureMainChannel(ctx.db, input.groupId)
       }),
    
    getChannel: protectedProcedure
       .input(z.object({ channelId: z.string(), groupId: z.string() }))
       .query(async ({ ctx, input }) => {
        await requireChannelMember(ctx.db, input.channelId, ctx.session.user.id)

        const channel = await ctx.db.channel.findFirst({
            where: { groupId: input.groupId, id: input.channelId},
            select: {
                id: true,
                name: true,
                isDM: true,
                userOne: { select: { id: true, name: true, image: true } },
                userTwo: { select: { id: true, name: true, image: true } },
            }
        })
        if (!channel) return null

        // for DMs, the person on the other end (so the page can show their name instead of "dm")
        const { userOne, userTwo, ...rest } = channel
        const otherUser = channel.isDM
            ? (userOne?.id === ctx.session.user.id ? userTwo : userOne)
            : null

        return { ...rest, otherUser }
       })

    
})