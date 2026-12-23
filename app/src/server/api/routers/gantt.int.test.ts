import { describe, expect, it } from "vitest";

import { db } from "~/server/db";
import { createGroup, createUser } from "~/test/factories";
import { createTestCaller } from "~/test/trpc";

const task = { name: "Write paper", color: "#3366ff", startDate: "2026-01-05", endDate: "2026-01-09" };

const setup = async () => {
    const [ada, bob, cat, eve] = await Promise.all([createUser(), createUser(), createUser(), createUser()]);
    const group = await createGroup({ admin: ada, members: [{ user: bob }, { user: cat }] });
    const gantt = (user: typeof ada) => createTestCaller(user).gantt;
    return { ada, bob, cat, eve, group, gantt };
};

describe("group tasks", () => {
    it("can be created by any member with several people assigned", async () => {
        const { ada, bob, cat, group, gantt } = await setup();
        const created = await gantt(bob).create({
            ...task, description: "Draft", groupId: group.id, assigneeIds: [ada.id, cat.id],
        });

        expect(created).toMatchObject({
            name: "Write paper",
            description: "Draft",
            color: "#3366ff",
            startDate: new Date("2026-01-05"),
            endDate: new Date("2026-01-09"),
        });
        expect(created.assignees.map((user) => user.id).sort()).toEqual([ada.id, cat.id].sort());
        expect(await gantt(cat).list({ groupId: group.id })).toEqual([created]);
        expect(await gantt(bob).list({ groupId: null })).toEqual([]);
    });

    it("can only be assigned to group members", async () => {
        const { bob, eve, group, gantt } = await setup();
        await expect(gantt(bob).create({ ...task, groupId: group.id, assigneeIds: [bob.id, eve.id] }))
            .rejects.toMatchObject({ code: "BAD_REQUEST" });

        const { id } = await gantt(bob).create({ ...task, groupId: group.id });
        await expect(gantt(bob).update({ taskId: id, assigneeIds: [eve.id] }))
            .rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("are hidden from people outside the group", async () => {
        const { bob, eve, group, gantt } = await setup();
        const { id } = await gantt(bob).create({ ...task, groupId: group.id });

        await expect(gantt(eve).list({ groupId: group.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
        await expect(gantt(eve).create({ ...task, groupId: group.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
        await expect(gantt(eve).update({ taskId: id, name: "x" })).rejects.toMatchObject({ code: "NOT_FOUND" });
        await expect(gantt(eve).delete({ taskId: id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("can only be changed by their creator or an admin", async () => {
        const { ada, bob, cat, group, gantt } = await setup();
        const { id } = await gantt(bob).create({ ...task, groupId: group.id, assigneeIds: [cat.id] });

        await expect(gantt(cat).update({ taskId: id, name: "x" })).rejects.toMatchObject({ code: "FORBIDDEN" });
        await expect(gantt(cat).delete({ taskId: id })).rejects.toMatchObject({ code: "FORBIDDEN" });

        const renamed = await gantt(bob).update({ taskId: id, name: "Edit paper" });
        expect(renamed).toMatchObject({ name: "Edit paper", color: task.color, assignees: [{ id: cat.id }] });
        expect(await gantt(bob).update({ taskId: id, assigneeIds: [bob.id] }))
            .toMatchObject({ assignees: [{ id: bob.id }] });

        await gantt(ada).delete({ taskId: id });
        expect(await db.ganttTask.count()).toBe(0);
    });
});

describe("personal tasks", () => {
    it("are assigned to their creator and private to them", async () => {
        const { ada, bob, gantt } = await setup();
        const created = await gantt(bob).create({ ...task, groupId: null });

        expect(created.assignees).toMatchObject([{ id: bob.id }]);
        expect(await gantt(bob).list({ groupId: null })).toEqual([created]);
        expect(await gantt(ada).list({ groupId: null })).toEqual([]);
        await expect(gantt(ada).update({ taskId: created.id, name: "x" })).rejects.toMatchObject({ code: "NOT_FOUND" });
        await expect(gantt(ada).delete({ taskId: created.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("can't be assigned to anyone else", async () => {
        const { ada, bob, gantt } = await setup();
        await expect(gantt(bob).create({ ...task, groupId: null, assigneeIds: [bob.id, ada.id] }))
            .rejects.toMatchObject({ code: "BAD_REQUEST" });

        const { id } = await gantt(bob).create({ ...task, groupId: null });
        await expect(gantt(bob).update({ taskId: id, assigneeIds: [ada.id] }))
            .rejects.toMatchObject({ code: "BAD_REQUEST" });
    });
});

describe("paging by date", () => {
    it("lists tasks overlapping the requested days, including both ends", async () => {
        const { bob, group, gantt } = await setup();
        await gantt(bob).create({ ...task, groupId: group.id });
        const count = async (from: string, to: string) =>
            (await gantt(bob).list({ groupId: group.id, from, to })).length;

        expect(await count("2026-01-01", "2026-01-04")).toBe(0);
        expect(await count("2026-01-01", "2026-01-05")).toBe(1);
        expect(await count("2026-01-06", "2026-01-07")).toBe(1);
        expect(await count("2026-01-09", "2026-01-31")).toBe(1);
        expect(await count("2026-01-10", "2026-01-31")).toBe(0);
    });

    it("gives the first and last day of the chart", async () => {
        const { ada, bob, eve, group, gantt } = await setup();
        expect(await gantt(bob).bounds({ groupId: group.id })).toBeNull();

        await gantt(bob).create({ ...task, groupId: group.id });
        await gantt(ada).create({ ...task, groupId: group.id, startDate: "2025-06-01", endDate: "2025-06-02" });
        await gantt(bob).create({ ...task, groupId: null, endDate: "2030-01-01" });

        expect(await gantt(bob).bounds({ groupId: group.id }))
            .toEqual({ startDate: new Date("2025-06-01"), endDate: new Date("2026-01-09") });
        expect(await gantt(ada).bounds({ groupId: null })).toBeNull();
        await expect(gantt(eve).bounds({ groupId: group.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    });
});

describe("validation", () => {
    it("rejects an end date before the start date, including on partial updates", async () => {
        const { bob, gantt } = await setup();
        await expect(gantt(bob).create({ ...task, groupId: null, endDate: "2026-01-04" }))
            .rejects.toMatchObject({ code: "BAD_REQUEST" });

        const { id } = await gantt(bob).create({ ...task, groupId: null });
        await expect(gantt(bob).update({ taskId: id, startDate: "2026-01-10" }))
            .rejects.toMatchObject({ code: "BAD_REQUEST" });
        await gantt(bob).update({ taskId: id, startDate: "2026-01-09" });
    });

    it("rejects malformed colours and dates", async () => {
        const { bob, gantt } = await setup();
        await expect(gantt(bob).create({ ...task, groupId: null, color: "red" }))
            .rejects.toMatchObject({ code: "BAD_REQUEST" });
        await expect(gantt(bob).create({ ...task, groupId: null, startDate: "2026-02-30" }))
            .rejects.toMatchObject({ code: "BAD_REQUEST" });
    });
});
