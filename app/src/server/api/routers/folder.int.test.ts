import { describe, expect, it } from "vitest";

import { auth } from "~/server/better-auth";
import { db } from "~/server/db";
import { statObject } from "~/server/garage/storage";
import { createGroup, createUser, masterFolderId } from "~/test/factories";
import { createTestCaller } from "~/test/trpc";
import type { User } from "../../../../generated/prisma";

const setup = async () => {
    const [ada, bob, cat, eve] = await Promise.all([createUser(), createUser(), createUser(), createUser()]);
    const group = await createGroup({ admin: ada, members: [{ user: bob }, { user: cat }] });
    return { ada, bob, cat, eve, group, master: await masterFolderId(ada, group.id) };
};

const create = (user: User, parentId: string, name: string) => createTestCaller(user).folder.create({ parentId, name });

const uploadTo = async (user: User, folderId: string) => {
    const caller = createTestCaller(user);
    const { fileId, uploadUrl } = await caller.file.requestUpload({
        folderId, fileName: "a.csv", contentType: "text/csv", size: 3,
    });
    await fetch(uploadUrl, { method: "PUT", body: "a,b", headers: { "content-type": "text/csv" } });
    await caller.file.confirmUpload({ fileId });
    return db.file.findUniqueOrThrow({ where: { id: fileId } });
};

describe("master folders", () => {
    it("are created on sign-up", async () => {
        const { user } = await auth.api.signUpEmail({
            body: { name: "New", email: "new@test.local", password: "a-long-password" },
        });
        expect(await db.folder.findMany({ where: { ownerId: user.id } })).toMatchObject([
            { name: "Personal", parentId: null, masterKey: `user:${user.id}` },
        ]);
    });

    it("are created with a group", async () => {
        const ada = await createUser();
        await createTestCaller(ada).group.create({ name: "Lab" });
        const group = await db.group.findFirstOrThrow({ include: { folders: true } });
        expect(group.folders).toMatchObject([{ name: "Lab", parentId: null, masterKey: `group:${group.id}` }]);
    });

    it("are filled in once for existing accounts and groups", async () => {
        const ada = await createUser();
        const group = await createGroup({ admin: ada, name: "Lab" });
        await createGroup({ admin: await createUser(), name: "Not Ada's" });
        const caller = createTestCaller(ada);

        const [first] = await Promise.all([caller.folder.masters(), caller.folder.masters()]);
        expect(first).toMatchObject([{ name: "Personal", groupId: null }, { name: "Lab", groupId: group.id }]);
        expect(await caller.folder.masters()).toEqual(first);
        expect(await db.folder.count()).toBe(2);
    });

    it("can't be renamed, moved or deleted, even by an admin", async () => {
        const { ada, master } = await setup();
        const folder = createTestCaller(ada).folder;
        const child = await create(ada, master, "Papers");

        for (const id of [master, await masterFolderId(ada)]) {
            await expect(folder.rename({ folderId: id, name: "x" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
            await expect(folder.move({ folderId: id, parentId: child.id })).rejects.toMatchObject({ code: "BAD_REQUEST" });
            await expect(folder.delete({ folderId: id })).rejects.toMatchObject({ code: "BAD_REQUEST" });
        }
    });
});

describe("folder router", () => {
    it("shows a folder's path and subfolders", async () => {
        const { bob, cat, group, master } = await setup();
        const papers = await create(bob, master, "Papers");
        const drafts = await create(cat, papers.id, "Drafts");

        const result = await createTestCaller(cat).folder.get({ folderId: papers.id });
        expect(result.path).toEqual([{ id: master, name: group.name }, { id: papers.id, name: "Papers" }]);
        expect(result.folders.map((f) => f.id)).toEqual([drafts.id]);
        expect(result).toMatchObject({ isMaster: false, canManage: false });
    });

    it("lists only the files directly inside a folder", async () => {
        const { bob, master } = await setup();
        const papers = await create(bob, master, "Papers");
        const file = await uploadTo(bob, papers.id);
        const caller = createTestCaller(bob);

        expect((await caller.file.list({ folderId: papers.id })).items.map((f) => f.id)).toEqual([file.id]);
        expect((await caller.file.list({ folderId: master })).items).toEqual([]);
    });

    it("hides folders from outsiders and personal folders from everyone else", async () => {
        const { ada, bob, eve, master } = await setup();
        const personal = await create(bob, await masterFolderId(bob), "Private");

        for (const [user, folderId] of [[eve, master], [ada, personal.id]] as const) {
            const { folder } = createTestCaller(user);
            await expect(folder.get({ folderId })).rejects.toMatchObject({ code: "NOT_FOUND" });
            await expect(folder.create({ parentId: folderId, name: "x" })).rejects.toMatchObject({ code: "NOT_FOUND" });
        }
    });

    it("lets the creator or an admin manage a folder, but not other members", async () => {
        const { ada, bob, cat, master } = await setup();
        const { id: folderId } = await create(bob, master, "Papers");
        const other = createTestCaller(cat).folder;

        await expect(other.rename({ folderId, name: "x" })).rejects.toMatchObject({ code: "FORBIDDEN" });
        await expect(other.move({ folderId, parentId: master })).rejects.toMatchObject({ code: "FORBIDDEN" });
        await expect(other.delete({ folderId })).rejects.toMatchObject({ code: "FORBIDDEN" });

        expect((await createTestCaller(bob).folder.rename({ folderId, name: "By Bob" })).name).toBe("By Bob");
        expect((await createTestCaller(ada).folder.rename({ folderId, name: "By Ada" })).name).toBe("By Ada");
    });

    it("rejects duplicate names in the same folder only", async () => {
        const { bob, master } = await setup();
        const a = await create(bob, master, "A");
        const b = await create(bob, master, "B");
        const nested = await create(bob, a.id, "B");
        const { folder } = createTestCaller(bob);

        await expect(create(bob, master, "A")).rejects.toMatchObject({ code: "CONFLICT" });
        await expect(folder.rename({ folderId: b.id, name: "A" })).rejects.toMatchObject({ code: "CONFLICT" });
        await expect(folder.move({ folderId: nested.id, parentId: master })).rejects.toMatchObject({ code: "CONFLICT" });
    });

    it("moves a folder, but never into itself or another group", async () => {
        const { ada, master } = await setup();
        const otherMaster = await masterFolderId(ada, (await createGroup({ admin: ada })).id);
        const a = await create(ada, master, "A");
        const b = await create(ada, a.id, "B");
        const c = await create(ada, b.id, "C");
        const { folder } = createTestCaller(ada);

        for (const parentId of [a.id, c.id, otherMaster, await masterFolderId(ada)]) {
            await expect(folder.move({ folderId: a.id, parentId })).rejects.toMatchObject({ code: "BAD_REQUEST" });
        }
        expect((await folder.move({ folderId: c.id, parentId: master })).parentId).toBe(master);
    });

    it("can't create a loop with simultaneous moves", async () => {
        const { ada, master } = await setup();
        const a = await create(ada, master, "A");
        const b = await create(ada, master, "B");
        const { folder } = createTestCaller(ada);

        const results = await Promise.allSettled([
            folder.move({ folderId: a.id, parentId: b.id }),
            folder.move({ folderId: b.id, parentId: a.id }),
        ]);
        expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    });

    it("won't let the creator delete a folder with other people's files, at any depth", async () => {
        const { ada, bob, cat, master } = await setup();
        const a = await create(bob, master, "A");
        const b = await create(bob, a.id, "B");
        await uploadTo(bob, a.id);
        const catsFile = await uploadTo(cat, b.id);

        await expect(createTestCaller(bob).folder.delete({ folderId: a.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
        expect(await statObject(catsFile.storageKey)).not.toBeNull();
        expect(await db.file.count()).toBe(2);

        await createTestCaller(ada).folder.delete({ folderId: a.id });
        expect(await db.file.count()).toBe(0);
        expect(await statObject(catsFile.storageKey)).toBeNull();
    });

    it("lets the creator delete a folder holding only their own files", async () => {
        const { bob, master } = await setup();
        const personal = await masterFolderId(bob);

        for (const parentId of [master, personal]) {
            const { id: folderId } = await create(bob, parentId, "Mine");
            const file = await uploadTo(bob, folderId);
            await createTestCaller(bob).folder.delete({ folderId });
            expect(await statObject(file.storageKey)).toBeNull();
        }
        expect(await db.file.count()).toBe(0);
    });

    it("deletes everything inside, including stored objects", async () => {
        const { ada, bob, cat, master } = await setup();
        const a = await create(bob, master, "A");
        const b = await create(cat, a.id, "B");
        const files = [await uploadTo(bob, a.id), await uploadTo(cat, b.id)];
        const kept = await uploadTo(bob, master);

        await createTestCaller(ada).folder.delete({ folderId: a.id });

        for (const { storageKey } of files) expect(await statObject(storageKey)).toBeNull();
        expect(await statObject(kept.storageKey)).not.toBeNull();
        expect((await db.file.findMany()).map((f) => f.id)).toEqual([kept.id]);
        expect(await db.folder.count({ where: { id: { in: [a.id, b.id] } } })).toBe(0);
    });
});
