import { describe, expect, it } from "vitest";

import { db } from "~/server/db";
import { createGroup, createUser } from "~/test/factories";
import { createTestCaller } from "~/test/trpc";

const setup = async () => {
    const [ada, bob, cat, dan] = await Promise.all(
        ["Ada", "Bob", "Cat", "Dan"].map((name) => createUser({ name: `${name} Stone` })),
    );
    const group = await createGroup({ admin: ada!, members: [{ user: bob! }] });
    return { ada: ada!, bob: bob!, cat: cat!, dan: dan!, group };
};

describe("group.invite", () => {
    it("sends the same message to everyone picked", async () => {
        const { ada, cat, dan, group } = await setup();
        await createTestCaller(ada).group.invite({ groupId: group.id, inviteeIds: [cat.id, dan.id], message: "Join us" });

        for (const user of [cat, dan]) {
            expect(await createTestCaller(user).group.myReceivedInvites()).toMatchObject([
                { message: "Join us", group: { id: group.id }, inviter: { id: ada.id } },
            ]);
        }
    });

    it("skips members and people already invited, and keeps their first invitation", async () => {
        const { ada, bob, cat, dan, group } = await setup();
        const caller = createTestCaller(ada);
        await caller.group.invite({ groupId: group.id, inviteeIds: [cat.id], message: "First" });

        const result = await caller.group.invite({ groupId: group.id, inviteeIds: [bob.id, cat.id, dan.id, "missing"], message: "Second" });

        expect(result).toEqual({ count: 1 });
        expect(await db.groupInvitation.findMany({ orderBy: { createdAt: "asc" } })).toMatchObject([
            { inviteeId: cat.id, message: "First" },
            { inviteeId: dan.id, message: "Second" },
        ]);
    });

    it("reports a conflict when there's no one left to invite", async () => {
        const { ada, bob, group } = await setup();
        await expect(createTestCaller(ada).group.invite({ groupId: group.id, inviteeIds: [bob.id] })).rejects.toMatchObject({ code: "CONFLICT" });
    });

    it("only lets admins invite", async () => {
        const { bob, cat, dan, group } = await setup();
        for (const user of [bob, dan]) {
            await expect(createTestCaller(user).group.invite({ groupId: group.id, inviteeIds: [cat.id] })).rejects.toMatchObject({ code: "FORBIDDEN" });
        }
        expect(await db.groupInvitation.count()).toBe(0);
    });
});

describe("user.search for a group", () => {
    it("leaves out members and people already invited", async () => {
        const { ada, cat, dan, group } = await setup();
        const caller = createTestCaller(ada);
        await caller.group.invite({ groupId: group.id, inviteeIds: [cat.id] });

        expect(await caller.user.search({ query: "stone", groupId: group.id })).toMatchObject([{ id: dan.id }]);
        expect(await caller.user.search({ query: "stone" })).toHaveLength(3);
    });

    it("only works for the group's admins", async () => {
        const { bob, group } = await setup();
        await expect(createTestCaller(bob).user.search({ query: "stone", groupId: group.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    });
});
