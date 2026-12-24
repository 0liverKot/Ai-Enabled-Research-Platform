import { describe, expect, it } from "vitest";

import { createDM } from "~/server/api/channelHelpers";
import { db } from "~/server/db";
import { createGroup, createUser } from "~/test/factories";
import { createTestCaller } from "~/test/trpc";

describe("main channel", () => {
    it("is filled in once for groups created without one", async () => {
        const ada = await createUser();
        const group = await createGroup({ admin: ada });
        const { channel } = createTestCaller(ada);

        const [main, list] = await Promise.all([
            channel.mainChannel({ groupId: group.id }),
            channel.list({ groupId: group.id }),
        ]);

        expect(main).toMatchObject({ name: "general" });
        expect(list).toEqual([{ ...main, main: true }]);
        expect(await db.channel.count()).toBe(1);
    });

    it("isn't created by people outside the group", async () => {
        const group = await createGroup({ admin: await createUser() });
        const { channel } = createTestCaller(await createUser());

        await expect(channel.mainChannel({ groupId: group.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
        expect(await db.channel.count()).toBe(0);
    });
});

describe("recent DMs", () => {
    const post = (channelId: string, authorId: string, content: string, minute: number) =>
        db.message.create({
            data: { channelId, authorId, content, createdAt: new Date(Date.UTC(2026, 0, 1, 12, minute)) },
        });

    it("has a row per person per group with the latest message, newest first", async () => {
        const [ada, bob] = [await createUser({ name: "Ada" }), await createUser({ name: "Bob" })];
        const first = await createGroup({ admin: ada, name: "First", members: [{ user: bob }] });
        const second = await createGroup({ admin: bob, name: "Second", members: [{ user: ada }] });
        const firstDm = await createDM(db, first.id, ada.id, bob.id);
        const secondDm = await createDM(db, second.id, ada.id, bob.id);
        await post(firstDm.id, bob.id, "old", 1);
        await post(secondDm.id, bob.id, "from second", 2);
        await post(firstDm.id, ada.id, "newest", 3);

        const otherUser = { id: bob.id, name: "Bob", image: null };
        expect(await createTestCaller(ada).channel.recentDms()).toEqual([
            {
                id: firstDm.id,
                group: { id: first.id, name: "First" },
                otherUser,
                lastMessage: { content: "newest", createdAt: new Date(Date.UTC(2026, 0, 1, 12, 3)), isOwn: true },
                unread: 1,
            },
            {
                id: secondDm.id,
                group: { id: second.id, name: "Second" },
                otherUser,
                lastMessage: { content: "from second", createdAt: new Date(Date.UTC(2026, 0, 1, 12, 2)), isOwn: false },
                unread: 1,
            },
        ]);
        expect(await createTestCaller(bob).channel.recentDms()).toMatchObject([
            { otherUser: { name: "Ada" }, lastMessage: { isOwn: false } },
            { otherUser: { name: "Ada" }, lastMessage: { isOwn: true } },
        ]);
    });

    it("leaves out group channels, empty DMs, other people's DMs and people who left", async () => {
        const [ada, bob, cat] = [await createUser(), await createUser(), await createUser()];
        const group = await createGroup({ admin: ada, members: [{ user: bob }, { user: cat }] });
        const general = await db.channel.create({ data: { groupId: group.id, name: "general", main: true } });
        await post(general.id, bob.id, "hi all", 1);
        await createDM(db, group.id, ada.id, bob.id);
        const theirs = await createDM(db, group.id, bob.id, cat.id);
        await post(theirs.id, bob.id, "private", 2);
        const withCat = await createDM(db, group.id, ada.id, cat.id);
        await post(withCat.id, cat.id, "bye", 3);

        const { channel } = createTestCaller(ada);
        expect(await channel.recentDms()).toMatchObject([{ id: withCat.id }]);

        await db.groupMember.delete({ where: { groupId_userId: { groupId: group.id, userId: cat.id } } });
        expect(await channel.recentDms()).toEqual([]);
        expect(await createTestCaller(cat).channel.recentDms()).toEqual([]);
    });
});
