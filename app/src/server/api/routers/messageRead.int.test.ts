import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

import type * as PrismaModule from "generated/prisma";
import { createDM } from "~/server/api/channelHelpers";
import { db } from "~/server/db";
import { createGroup, createUser } from "~/test/factories";
import { createTestCaller } from "~/test/trpc";

const require = createRequire(import.meta.url);

const loadPrismaCopy = () => {
    for (const path of Object.keys(require.cache)) {
        if (path.includes("generated/prisma")) delete require.cache[path];
    }
    return require("../../../../generated/prisma") as typeof PrismaModule;
};

const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 12, minute));
const post = (channelId: string, authorId: string, minute: number) =>
    db.message.create({ data: { channelId, authorId, content: `message ${minute}`, createdAt: at(minute) } });

const setup = async () => {
    const [ada, bob, cat] = [await createUser({ name: "Ada" }), await createUser({ name: "Bob" }), await createUser({ name: "Cat" })];
    const group = await createGroup({ admin: ada, members: [{ user: bob }, { user: cat }] });
    const general = await db.channel.create({ data: { groupId: group.id, name: "general", main: true } });
    const dm = await createDM(db, group.id, ada.id, bob.id);
    return { ada, bob, cat, groupId: group.id, general, dm };
};

describe("unread counts", () => {
    it("counts other people's messages since the last read, per channel and DM", async () => {
        const { ada, bob, cat, groupId, general, dm } = await setup();
        const first = await post(general.id, bob.id, 1);
        await post(general.id, cat.id, 2);
        await post(general.id, ada.id, 3);
        const direct = await post(dm.id, bob.id, 4);
        const caller = createTestCaller(ada);

        expect(await caller.channel.unreadCounts({ groupId })).toEqual({ [general.id]: 2, [dm.id]: 1 });

        await caller.message.markRead({ channelId: general.id, messageId: first.id });
        await caller.message.markRead({ channelId: dm.id, messageId: direct.id });
        expect(await caller.channel.unreadCounts({ groupId })).toEqual({ [general.id]: 1 });
        expect(await caller.channel.recentDms()).toMatchObject([{ id: dm.id, unread: 0 }]);

        // other people's DMs stay hidden
        expect(await createTestCaller(cat).channel.unreadCounts({ groupId })).toEqual({ [general.id]: 2 });
    });

    // Next bundles can each load the Prisma client while sharing one connection
    it("works when the database client comes from another copy of Prisma", async () => {
        const { ada, bob, groupId, dm } = await setup();
        await post(dm.id, bob.id, 1);

        const otherDb = new (loadPrismaCopy().PrismaClient)();
        try {
            const { channel } = createTestCaller(ada, otherDb);
            expect(await channel.unreadCounts({ groupId })).toEqual({ [dm.id]: 1 });
            expect(await channel.recentDms()).toMatchObject([{ id: dm.id, unread: 1 }]);
        } finally {
            await otherDb.$disconnect();
        }
    });

    it("stops counting at 100", async () => {
        const { ada, bob, groupId, general } = await setup();
        await db.message.createMany({
            data: Array.from({ length: 120 }, () => ({ channelId: general.id, authorId: bob.id, content: "hi" })),
        });
        expect(await createTestCaller(ada).channel.unreadCounts({ groupId })).toEqual({ [general.id]: 100 });
    });

    it("doesn't count messages from before someone joined", async () => {
        const { ada, bob, groupId, general } = await setup();
        await post(general.id, bob.id, 1);
        const dan = await createUser();
        const invite = await db.groupInvitation.create({ data: { groupId, inviterId: ada.id, inviteeId: dan.id } });
        const caller = createTestCaller(dan);
        await caller.group.accept({ inviteId: invite.id });
        expect(await caller.channel.unreadCounts({ groupId })).toEqual({});

        await db.message.create({
            data: { channelId: general.id, authorId: bob.id, content: "welcome", createdAt: new Date(Date.now() + 1000) },
        });
        expect(await caller.channel.unreadCounts({ groupId })).toEqual({ [general.id]: 1 });
    });
});

describe("marking as read", () => {
    it("never moves backwards", async () => {
        const { ada, bob, general } = await setup();
        const older = await post(general.id, ada.id, 1);
        const newer = await post(general.id, ada.id, 2);
        const { message } = createTestCaller(bob);
        await message.markRead({ channelId: general.id, messageId: newer.id });
        await message.markRead({ channelId: general.id, messageId: older.id });

        expect(await createTestCaller(ada).message.readers({ channelId: general.id })).toEqual([
            { user: { id: bob.id, name: "Bob" }, lastReadAt: at(2) },
        ]);
    });

    it("ignores messages from other channels and refuses people who can't see the channel", async () => {
        const { ada, bob, cat, general, dm } = await setup();
        const elsewhere = await post(general.id, ada.id, 1);
        const direct = await post(dm.id, ada.id, 2);

        await createTestCaller(bob).message.markRead({ channelId: dm.id, messageId: elsewhere.id });
        expect(await db.channelRead.count()).toBe(0);

        const { message } = createTestCaller(cat);
        await expect(message.markRead({ channelId: dm.id, messageId: direct.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
        await expect(message.readers({ channelId: dm.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    });
});

describe("live events", () => {
    it("tells the channel about reads, and only its audience about messages", async () => {
        const { ada, bob, cat, general, dm } = await setup();
        const reads = (await createTestCaller(ada).message.onRead({ channelId: dm.id }))[Symbol.asyncIterator]();
        const activity = (await createTestCaller(cat).message.onActivity())[Symbol.asyncIterator]();
        const nextRead = reads.next();
        const nextActivity = activity.next();
        // lets both subscriptions start listening
        await new Promise((resolve) => setTimeout(resolve, 200));

        const sent = await createTestCaller(ada).message.send({ channelId: dm.id, content: "private" });
        await createTestCaller(bob).message.markRead({ channelId: dm.id, messageId: sent.id });
        await createTestCaller(ada).message.send({ channelId: general.id, content: "hi all" });

        expect((await nextRead).value).toEqual({ user: { id: bob.id, name: "Bob" }, lastReadAt: sent.createdAt });
        // Cat isn't told about the DM that was sent first
        expect((await nextActivity).value).toEqual({ channelId: general.id });
    });
});
