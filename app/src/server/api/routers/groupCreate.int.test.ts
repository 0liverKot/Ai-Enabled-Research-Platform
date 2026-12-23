import { describe, expect, it } from "vitest";

import { MAX_INVITES_ON_CREATE } from "~/app/lib/groupLimits";
import { db } from "~/server/db";
import { createUser } from "~/test/factories";
import { createTestCaller } from "~/test/trpc";

const setup = async () => {
    const [ada, bob, cat] = await Promise.all([
        createUser({ name: "Ada Lovelace" }),
        createUser({ name: "Bob Stone" }),
        createUser({ name: "Cat Stone" }),
    ]);
    return { ada, bob, cat };
};

describe("group.create", () => {
    it("invites the chosen people without adding them as members", async () => {
        const { ada, bob, cat } = await setup();
        const { id } = await createTestCaller(ada).group.create({ name: "Lab", inviteeIds: [bob.id, cat.id] });

        const invites = await createTestCaller(bob).group.myReceivedInvites();
        expect(invites).toMatchObject([{ group: { id, name: "Lab" }, inviter: { id: ada.id } }]);
        expect(await createTestCaller(ada).group.mySentInvites()).toHaveLength(2);
        expect(await db.groupMember.findMany({ where: { groupId: id } })).toMatchObject([{ userId: ada.id, role: "ADMIN" }]);
    });

    it("works without inviting anyone", async () => {
        const { ada } = await setup();
        await createTestCaller(ada).group.create({ name: "Lab" });
        expect(await db.group.count()).toBe(1);
        expect(await db.groupInvitation.count()).toBe(0);
    });

    it("ignores duplicates, unknown people and the creator", async () => {
        const { ada, bob } = await setup();
        await createTestCaller(ada).group.create({ name: "Lab", inviteeIds: [bob.id, bob.id, "missing", ada.id] });
        expect(await db.groupInvitation.findMany()).toMatchObject([{ inviteeId: bob.id }]);
    });

    it("rejects too many invites without creating the group", async () => {
        const { ada } = await setup();
        const inviteeIds = Array.from({ length: MAX_INVITES_ON_CREATE + 1 }, (_, index) => `user-${index}`);
        await expect(createTestCaller(ada).group.create({ name: "Lab", inviteeIds })).rejects.toMatchObject({ code: "BAD_REQUEST" });
        expect(await db.group.count()).toBe(0);
    });
});

describe("user.search", () => {
    it("matches part of a name in any case, and leaves out emails", async () => {
        const { ada, bob, cat } = await setup();
        expect(await createTestCaller(ada).user.search({ query: " sTONe " })).toEqual([
            { id: bob.id, name: "Bob Stone", image: null },
            { id: cat.id, name: "Cat Stone", image: null },
        ]);
    });

    it("doesn't return the person searching", async () => {
        const { ada } = await setup();
        expect(await createTestCaller(ada).user.search({ query: "ada" })).toEqual([]);
    });

    it("rejects empty searches and signed-out callers", async () => {
        const { ada } = await setup();
        await expect(createTestCaller(ada).user.search({ query: " " })).rejects.toMatchObject({ code: "BAD_REQUEST" });
        await expect(createTestCaller(null).user.search({ query: "ada" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
});
