import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "../trpc";
import { requireChannelMember } from "../channelHelpers";
import { getMembership } from "../groupHelpers";
import { markReadUpTo } from "../readHelpers";
import { bus, messageSelect, type ChannelReader, type ChatMessage, type MessageAudience } from "~/server/ws/events";
import { tracked } from "@trpc/server";
import { on } from "events";

export const messageRouter = createTRPCRouter({
    list: protectedProcedure
        .input(z.object({
            channelId: z.string(),
            limit: z.number().int().min(1).max(100).default(50),
            cursor: z.string().nullish(),
        }))
        .query(async ({ ctx, input }) => {
            await requireChannelMember(ctx.db, input.channelId, ctx.session.user.id)

            const messages = await ctx.db.message.findMany({
                where: { channelId: input.channelId },
                // id as a tiebreaker so messages with the same createdAt keep a stable order across pages
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                // one extra row tells us whether there's another page without a second count query
                take: input.limit + 1,
                // start at the cursor row and skip it, since the client already has it
                cursor: input.cursor ? { id: input.cursor } : undefined,
                skip: input.cursor ? 1 : 0,
                select: messageSelect
            })

            let nextCursor: string | null = null
            if (messages.length > input.limit) {
                messages.pop()
                nextCursor = messages.at(-1)!.id
            }

            return {
                items: messages.reverse(),
                nextCursor,
            }
        }),

    send: protectedProcedure
        .input(z.object({ content: z.string().trim().min(1).max(4000), channelId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const channel = await requireChannelMember(ctx.db, input.channelId, ctx.session.user.id)
        
            const message = await ctx.db.message.create({
                data: {
                    content: input.content,
                    channelId: input.channelId,
                    authorId: ctx.session.user.id
                },
                select: messageSelect
            })

            bus.emit("message", message, channel)
            return message
        }),

    markRead: protectedProcedure
        .input(z.object({ channelId: z.string(), messageId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const { id, name } = ctx.session.user
            await requireChannelMember(ctx.db, input.channelId, id)

            const lastReadAt = await markReadUpTo(ctx.db, input.channelId, input.messageId, id)
            if (lastReadAt) bus.emit("read", input.channelId, { user: { id, name }, lastReadAt })
        }),

    // how far the other people in a channel or DM have read
    readers: protectedProcedure
        .input(z.object({ channelId: z.string() }))
        .query(async ({ ctx, input }): Promise<ChannelReader[]> => {
            const me = ctx.session.user.id
            const { groupId } = await requireChannelMember(ctx.db, input.channelId, me)

            return ctx.db.channelRead.findMany({
                where: {
                    channelId: input.channelId,
                    userId: { not: me },
                    user: { memberships: { some: { groupId } } },
                },
                select: { user: { select: { id: true, name: true } }, lastReadAt: true },
                orderBy: { user: { name: "asc" } },
            })
        }),

    onRead: protectedProcedure
        .input(z.object({ channelId: z.string() }))
        .subscription(async function* ({ ctx, input, signal }) {
            await requireChannelMember(ctx.db, input.channelId, ctx.session.user.id)

            const live = on(bus, "read", { signal }) as AsyncIterableIterator<[string, ChannelReader]>
            for await (const [channelId, reader] of live) {
                if (channelId === input.channelId) yield reader
            }
        }),

    // signals a new message in any channel or DM the user can see
    onActivity: protectedProcedure.subscription(async function* ({ ctx, signal }) {
        const me = ctx.session.user.id

        const live = on(bus, "message", { signal }) as AsyncIterableIterator<[ChatMessage, MessageAudience]>
        for await (const [message, { groupId, isDM, userOneId, userTwoId }] of live) {
            if (isDM && me !== userOneId && me !== userTwoId) continue
            // checked per message, since groups can be joined or left while connected
            if (!(await getMembership(ctx.db, groupId, me))) continue
            yield { channelId: message.channelId }
        }
    }),

    onMessage: protectedProcedure
        .input(z.object({ channelId: z.string(), lastEventId: z.string().nullish() }))
        .subscription(async function* ({ ctx, input, signal }) {
            await requireChannelMember(ctx.db, input.channelId, ctx.session.user.id);

            // start listening before querying for missed messages
            const live = on(bus, "message", { signal }) as AsyncIterableIterator<[ChatMessage]>

            const sent = new Set<string>()

            if (input.lastEventId) {
                const last = await ctx.db.message.findFirst({
                    where: { id: input.lastEventId, channelId: input.channelId },
                    select: { id: true, createdAt: true },
                })

                if (last) {
                    const missed = await ctx.db.message.findMany({
                        where: {
                            channelId: input.channelId,
                            OR: [
                                { createdAt: { gt: last.createdAt } },
                                { createdAt: last.createdAt, id: { gt: last.id } },
                            ],
                        },
                        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
                        select: messageSelect,
                    })

                    for (const message of missed) {
                        sent.add(message.id)
                        yield tracked(message.id, message)
                    }
                }
            }

            for await (const [message] of live) {
                if (message.channelId !== input.channelId) continue
                if (sent.has(message.id)) continue
                yield tracked(message.id, message)
            }
        })
})
