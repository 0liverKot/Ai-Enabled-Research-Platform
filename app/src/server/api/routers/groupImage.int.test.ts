import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { User } from "../../../../generated/prisma";
import { GET } from "~/app/api/groups/[groupId]/image/route";
import { getGroupImageUrl, MAX_GROUP_IMAGE_BYTES } from "~/app/lib/groupImage";
import { getSession } from "~/server/better-auth/server";
import { db } from "~/server/db";
import { statObject } from "~/server/garage/storage";
import { createGroup, createUser } from "~/test/factories";
import { createTestCaller } from "~/test/trpc";

vi.mock("~/server/better-auth/server", () => ({ getSession: vi.fn() }));

const bytes = new TextEncoder().encode("pretend this is a picture");
const png = { contentType: "image/png" as const, size: bytes.length };

const signIn = (user: User | null) =>
    vi.mocked(getSession).mockResolvedValue((user && { user }) as Awaited<ReturnType<typeof getSession>>);

const put = (url: string, contentType = "image/png") =>
    fetch(url, { method: "PUT", body: bytes, headers: { "content-type": contentType } });

const uploadImage = async (user: User, groupId: string) => {
    const caller = createTestCaller(user);
    const { imageId, uploadUrl } = await caller.group.requestImageUpload({ groupId, ...png });
    expect((await put(uploadUrl)).status).toBe(200);
    return caller.group.confirmImageUpload({ groupId, imageId });
};

const getImage = (groupId: string, url = `/api/groups/${groupId}/image`) =>
    GET(new NextRequest(new URL(url, "http://localhost")), { params: Promise.resolve({ groupId }) });

const setup = async () => {
    const [ada, bob, eve] = await Promise.all([createUser(), createUser(), createUser()]);
    const group = await createGroup({ admin: ada, members: [{ user: bob }] });
    return { ada, bob, eve, group };
};

beforeEach(() => {
    vi.mocked(getSession).mockReset();
});

describe("group images", () => {
    it("shows an uploaded image to someone outside the group", async () => {
        const { ada, eve, group } = await setup();
        const { imageKey } = await uploadImage(ada, group.id);

        signIn(eve);
        const res = await getImage(group.id, getGroupImageUrl({ id: group.id, imageKey })!);

        expect(res.status).toBe(200);
        expect(res.headers.get("content-type")).toBe("image/png");
        expect(res.headers.get("x-content-type-options")).toBe("nosniff");
        expect(res.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
        expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
    });

    it("doesn't cache an image requested under an outdated version", async () => {
        const { ada, group } = await setup();
        await uploadImage(ada, group.id);

        signIn(ada);
        const res = await getImage(group.id, `/api/groups/${group.id}/image?v=old`);

        expect(res.headers.get("cache-control")).toBe("private, no-cache");
        await res.body?.cancel();
    });

    it("rejects signed-out requests", async () => {
        const { ada, group } = await setup();
        await uploadImage(ada, group.id);

        signIn(null);
        expect((await getImage(group.id)).status).toBe(401);
    });

    it("responds with 404 when there's no image, group or stored object", async () => {
        const { ada, group } = await setup();
        signIn(ada);
        expect((await getImage(group.id)).status).toBe(404);
        expect((await getImage("missing")).status).toBe(404);

        await db.group.update({ where: { id: group.id }, data: { imageKey: `groups/${group.id}/images/gone` } });
        expect((await getImage(group.id)).status).toBe(404);
    });

    it("only lets admins change the image", async () => {
        const { bob, eve, group } = await setup();
        const imageId = crypto.randomUUID();

        for (const user of [bob, eve]) {
            const caller = createTestCaller(user);
            await expect(caller.group.requestImageUpload({ groupId: group.id, ...png })).rejects.toMatchObject({ code: "FORBIDDEN" });
            await expect(caller.group.confirmImageUpload({ groupId: group.id, imageId })).rejects.toMatchObject({ code: "FORBIDDEN" });
        }
    });

    it("rejects SVGs and images over the size limit", async () => {
        const { ada, group } = await setup();
        const caller = createTestCaller(ada);

        await expect(
            caller.group.requestImageUpload({ groupId: group.id, ...png, contentType: "image/svg+xml" as "image/png" }),
        ).rejects.toMatchObject({ code: "BAD_REQUEST" });
        await expect(
            caller.group.requestImageUpload({ groupId: group.id, ...png, size: MAX_GROUP_IMAGE_BYTES + 1 }),
        ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("won't confirm an upload that never happened", async () => {
        const { ada, group } = await setup();
        const caller = createTestCaller(ada);
        const { imageId } = await caller.group.requestImageUpload({ groupId: group.id, ...png });

        await expect(caller.group.confirmImageUpload({ groupId: group.id, imageId })).rejects.toMatchObject({ code: "BAD_REQUEST" });
        expect((await db.group.findUniqueOrThrow({ where: { id: group.id } })).imageKey).toBeNull();
    });

    it("deletes the old image when it's replaced, but not when confirmed twice", async () => {
        const { ada, group } = await setup();
        const first = await uploadImage(ada, group.id);
        const second = await uploadImage(ada, group.id);

        expect(await statObject(first.imageKey)).toBeNull();

        await createTestCaller(ada).group.confirmImageUpload({ groupId: group.id, imageId: second.imageKey.split("/").at(-1)! });
        expect(await statObject(second.imageKey)).not.toBeNull();
    });

    it("deletes images with the group, including unconfirmed ones", async () => {
        const { ada, group } = await setup();
        const { imageKey } = await uploadImage(ada, group.id);
        const { imageId, uploadUrl } = await createTestCaller(ada).group.requestImageUpload({ groupId: group.id, ...png });
        await put(uploadUrl);

        await createTestCaller(ada).group.delete({ groupId: group.id });

        expect(await statObject(imageKey)).toBeNull();
        expect(await statObject(`groups/${group.id}/images/${imageId}`)).toBeNull();
    });
});
