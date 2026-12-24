import { Prisma, type PrismaClient } from "generated/prisma";

// counting stops here, the badge shows "99+" from this point
const MAX_UNREAD_COUNTED = 100;

/**
 * A lateral join adding `unread."count"` for each row of a "Channel" aliased as c.
 *
 * Use it inside $queryRaw(Prisma.sql`...`), not $queryRaw`...`: Next can load the Prisma client more than once,
 * and a client only recognises nested SQL made by its own copy.
 */
export const unreadJoin = (userId: string) => Prisma.sql`
    CROSS JOIN LATERAL (
        SELECT COUNT(*)::int AS "count"
        FROM (
            SELECT 1
            FROM "Message" m
            WHERE m."channelId" = c."id"
                AND m."authorId" <> ${userId}
                AND m."createdAt" > COALESCE(
                    (SELECT r."lastReadAt" FROM "ChannelRead" r WHERE r."channelId" = c."id" AND r."userId" = ${userId}),
                    '-infinity'::timestamp
                )
            LIMIT ${MAX_UNREAD_COUNTED}::int
        ) capped
    ) unread`;

/** Returns the new read time, or null if the user had already read this far. */
export const markReadUpTo = async (db: PrismaClient, channelId: string, messageId: string, userId: string) => {
    // one statement, so a slower request can't move the read time backwards
    const [read] = await db.$queryRaw<{ lastReadAt: Date }[]>`
        INSERT INTO "ChannelRead" ("channelId", "userId", "lastReadAt")
        SELECT m."channelId", ${userId}, m."createdAt"
        FROM "Message" m
        WHERE m."id" = ${messageId} AND m."channelId" = ${channelId}
        ON CONFLICT ("channelId", "userId") DO UPDATE SET "lastReadAt" = EXCLUDED."lastReadAt"
        WHERE "ChannelRead"."lastReadAt" < EXCLUDED."lastReadAt"
        RETURNING "lastReadAt"`;
    return read?.lastReadAt ?? null;
};

/** Used when someone joins, so messages from before then don't count as unread. */
export const markGroupRead = async (tx: Prisma.TransactionClient, groupId: string, userId: string) => {
    const channels = await tx.channel.findMany({
        where: { groupId, OR: [{ isDM: false }, { userOneId: userId }, { userTwoId: userId }] },
        select: { id: true },
    });
    const lastReadAt = new Date();
    await tx.channelRead.deleteMany({ where: { userId, channel: { groupId } } });
    await tx.channelRead.createMany({ data: channels.map(({ id }) => ({ channelId: id, userId, lastReadAt })) });
};
