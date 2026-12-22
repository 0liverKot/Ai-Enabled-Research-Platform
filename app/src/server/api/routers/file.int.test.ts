import { describe, expect, it } from "vitest";

import type { User } from "../../../../generated/prisma";
import { db } from "~/server/db";
import { MAX_UPLOAD_BYTES, statObject } from "~/server/garage/storage";
import { deleteAbandonedUploads, PENDING_UPLOAD_MAX_AGE_MS } from "~/server/api/fileHelpers";
import { createGroup, createUser, masterFolderId } from "~/test/factories";
import { createTestCaller } from "~/test/trpc";

const bytes = new TextEncoder().encode("dataset");
const csv = { fileName: "data.csv", contentType: "text/csv", size: bytes.length };

const request = async (user: User, groupId?: string) =>
    createTestCaller(user).file.requestUpload({ ...csv, folderId: await masterFolderId(user, groupId) });

const put = (url: string) => fetch(url, { method: "PUT", body: bytes, headers: { "content-type": "text/csv" } });

const uploadFile = async (user: User, groupId?: string) => {
    const { fileId, uploadUrl } = await request(user, groupId);
    expect((await put(uploadUrl)).status).toBe(200);
    await createTestCaller(user).file.confirmUpload({ fileId });
    return db.file.findUniqueOrThrow({ where: { id: fileId } });
};

const setup = async () => {
    const [ada, bob, cat, eve] = await Promise.all([createUser(), createUser(), createUser(), createUser()]);
    const group = await createGroup({ admin: ada, members: [{ user: bob }, { user: cat }] });
    return { ada, bob, cat, eve, group };
};

describe("file router", () => {
    it("lets a member upload a file and another member download it", async () => {
        const { bob, cat, group } = await setup();
        const file = await uploadFile(bob, group.id);

        const { url } = await createTestCaller(cat).file.downloadUrl({ fileId: file.id });
        expect(await (await fetch(url)).text()).toBe("dataset");
    });

    it("rejects signed-out callers", async () => {
        await expect(createTestCaller(null).file.list({ folderId: "any" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });

    it("rejects files over the size limit without creating a row", async () => {
        const ada = await createUser();
        await expect(
            createTestCaller(ada).file.requestUpload({ ...csv, folderId: "any", size: MAX_UPLOAD_BYTES + 1 }),
        ).rejects.toMatchObject({ code: "BAD_REQUEST" });
        expect(await db.file.count()).toBe(0);
    });

    it("won't confirm an upload that never happened", async () => {
        const { bob, group } = await setup();
        const { fileId } = await request(bob, group.id);

        await expect(createTestCaller(bob).file.confirmUpload({ fileId })).rejects.toMatchObject({ code: "BAD_REQUEST" });
        expect((await db.file.findUniqueOrThrow({ where: { id: fileId } })).status).toBe("PENDING");
    });

    it("only lets the uploader confirm", async () => {
        const { ada, bob, group } = await setup();
        const { fileId, uploadUrl } = await request(bob, group.id);
        await put(uploadUrl);

        await expect(createTestCaller(ada).file.confirmUpload({ fileId })).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("hides pending files from the list and from downloads", async () => {
        const { bob, group } = await setup();
        const { fileId } = await request(bob, group.id);
        const caller = createTestCaller(bob);

        expect((await caller.file.list({ folderId: await masterFolderId(bob, group.id) })).items).toEqual([]);
        await expect(caller.file.downloadUrl({ fileId })).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("gives outsiders nothing", async () => {
        const { bob, eve, group } = await setup();
        const file = await uploadFile(bob, group.id);
        const caller = createTestCaller(eve);

        await expect(caller.file.requestUpload({ ...csv, folderId: file.folderId })).rejects.toMatchObject({ code: "NOT_FOUND" });
        await expect(caller.file.list({ folderId: file.folderId })).rejects.toMatchObject({ code: "NOT_FOUND" });
        await expect(caller.file.downloadUrl({ fileId: file.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
        await expect(caller.file.delete({ fileId: file.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
        expect(await statObject(file.storageKey)).not.toBeNull();
    });

    it("cuts off the uploader once they leave the group", async () => {
        const { bob, group } = await setup();
        const file = await uploadFile(bob, group.id);
        await db.groupMember.delete({ where: { groupId_userId: { groupId: group.id, userId: bob.id } } });

        await expect(createTestCaller(bob).file.downloadUrl({ fileId: file.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("keeps personal files private and out of group lists", async () => {
        const { ada, bob, group } = await setup();
        const personal = await uploadFile(bob);
        const shared = await uploadFile(bob, group.id);

        const ids = async (user: User, groupId?: string) =>
            (await createTestCaller(user).file.list({ folderId: await masterFolderId(user, groupId) })).items.map((f) => f.id);
        expect(await ids(bob)).toEqual([personal.id]);
        expect(await ids(bob, group.id)).toEqual([shared.id]);
        expect(await ids(ada)).toEqual([]);
        await expect(createTestCaller(ada).file.downloadUrl({ fileId: personal.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("pages through files, newest first", async () => {
        const ada = await createUser();
        const folderId = await masterFolderId(ada);
        for (const n of [1, 2, 3]) {
            await db.file.create({
                data: {
                    id: `f${n}`, storageKey: `k${n}`, name: `${n}.csv`, mimeType: "text/csv", size: 1,
                    status: "READY", uploaderId: ada.id, folderId, createdAt: new Date(2026, 0, n),
                },
            });
        }
        const caller = createTestCaller(ada);

        const first = await caller.file.list({ folderId, limit: 2 });
        expect(first.items.map((f) => f.id)).toEqual(["f3", "f2"]);
        const second = await caller.file.list({ folderId, limit: 2, cursor: first.nextCursor });
        expect(second.items.map((f) => f.id)).toEqual(["f1"]);
        expect(second.nextCursor).toBeNull();
    });

    it("lets the uploader or an admin delete, removing the row and the object", async () => {
        const { ada, bob, group } = await setup();

        for (const user of [bob, ada]) {
            const file = await uploadFile(bob, group.id);
            await createTestCaller(user).file.delete({ fileId: file.id });
            expect(await db.file.findUnique({ where: { id: file.id } })).toBeNull();
            expect(await statObject(file.storageKey)).toBeNull();
        }
    });

    it("won't let other members delete someone's file", async () => {
        const { bob, cat, group } = await setup();
        const file = await uploadFile(bob, group.id);

        await expect(createTestCaller(cat).file.delete({ fileId: file.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
        expect(await statObject(file.storageKey)).not.toBeNull();
    });
});

describe("renaming and moving files", () => {
    it("downloads under the new name after a rename", async () => {
        const { bob, group } = await setup();
        const file = await uploadFile(bob, group.id);
        const caller = createTestCaller(bob);

        expect((await caller.file.rename({ fileId: file.id, name: " results.csv " })).name).toBe("results.csv");
        const res = await fetch((await caller.file.downloadUrl({ fileId: file.id })).url);
        expect(res.headers.get("content-disposition")).toBe('attachment; filename="results.csv"');
        expect(await res.text()).toBe("dataset");
    });

    it("moves a file into another folder, and it still downloads", async () => {
        const { ada, bob, group } = await setup();
        const file = await uploadFile(bob, group.id);
        const caller = createTestCaller(ada);
        const folder = await caller.folder.create({ parentId: file.folderId, name: "Papers" });

        await caller.file.move({ fileId: file.id, folderId: folder.id });

        expect((await caller.file.list({ folderId: file.folderId })).items).toEqual([]);
        expect((await caller.file.list({ folderId: folder.id })).items.map((f) => f.id)).toEqual([file.id]);
        expect((await fetch((await caller.file.downloadUrl({ fileId: file.id })).url)).status).toBe(200);
    });

    it("won't move a file out of its group or personal space", async () => {
        const { ada, bob, group } = await setup();
        const otherGroup = await createGroup({ admin: bob });
        const shared = await uploadFile(bob, group.id);
        const personal = await uploadFile(bob);
        const { file } = createTestCaller(bob);

        for (const [fileId, folderId] of [
            [shared.id, await masterFolderId(bob, otherGroup.id)],
            [shared.id, personal.folderId],
            [personal.id, shared.folderId],
        ] as const) {
            await expect(file.move({ fileId, folderId })).rejects.toMatchObject({ code: "BAD_REQUEST" });
        }
        await expect(
            file.move({ fileId: personal.id, folderId: await masterFolderId(ada) }),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("is limited to the uploader and admins", async () => {
        const { ada, bob, cat, eve, group } = await setup();
        const { id: fileId, folderId } = await uploadFile(bob, group.id);

        for (const [user, code] of [[cat, "FORBIDDEN"], [eve, "NOT_FOUND"]] as const) {
            const { file } = createTestCaller(user);
            await expect(file.rename({ fileId, name: "x" })).rejects.toMatchObject({ code });
            await expect(file.move({ fileId, folderId })).rejects.toMatchObject({ code });
        }
        expect((await createTestCaller(ada).file.rename({ fileId, name: "By Ada" })).name).toBe("By Ada");
    });
});

describe("deleteAbandonedUploads", () => {
    const age = (id: string, ms: number) =>
        db.file.update({ where: { id }, data: { createdAt: new Date(Date.now() - ms) } });

    it("removes old pending uploads, along with any bytes that arrived", async () => {
        const ada = await createUser();
        const { fileId, uploadUrl } = await request(ada);
        const neverUploaded = await request(ada);
        await put(uploadUrl);
        const { storageKey } = await age(fileId, PENDING_UPLOAD_MAX_AGE_MS + 60_000);
        await age(neverUploaded.fileId, PENDING_UPLOAD_MAX_AGE_MS + 60_000);

        expect(await deleteAbandonedUploads(db)).toBe(2);
        expect(await db.file.count()).toBe(0);
        expect(await statObject(storageKey)).toBeNull();
    });

    it("keeps recent pending uploads and old confirmed files", async () => {
        const ada = await createUser();
        const { fileId } = await request(ada);
        await age(fileId, PENDING_UPLOAD_MAX_AGE_MS - 60_000);
        const ready = await uploadFile(ada);
        await age(ready.id, PENDING_UPLOAD_MAX_AGE_MS * 30);

        expect(await deleteAbandonedUploads(db)).toBe(0);
        expect(await db.file.count()).toBe(2);
        expect(await statObject(ready.storageKey)).not.toBeNull();
    });
});

describe("group.delete", () => {
    it("deletes the group's files from storage and leaves everything else", async () => {
        const { ada, bob, group } = await setup();
        const otherGroup = await createGroup({ admin: ada });
        const file = await uploadFile(bob, group.id);
        const kept = [await uploadFile(bob), await uploadFile(ada, otherGroup.id)];

        await createTestCaller(ada).group.delete({ groupId: group.id });

        expect(await db.group.findUnique({ where: { id: group.id } })).toBeNull();
        expect(await db.file.findUnique({ where: { id: file.id } })).toBeNull();
        expect(await statObject(file.storageKey)).toBeNull();
        for (const { storageKey } of kept) expect(await statObject(storageKey)).not.toBeNull();
        expect(await db.file.count()).toBe(2);
    });

    it("is admin only", async () => {
        const { bob, eve, group } = await setup();
        const file = await uploadFile(bob, group.id);

        for (const user of [bob, eve]) {
            await expect(createTestCaller(user).group.delete({ groupId: group.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
        }
        expect(await statObject(file.storageKey)).not.toBeNull();
    });
});
