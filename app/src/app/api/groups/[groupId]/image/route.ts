import type { NextRequest } from "next/server";
import { getImageVersion, isGroupImageType } from "~/app/lib/groupImage";
import { getSession } from "~/server/better-auth/server";
import { db } from "~/server/db";
import { getObject } from "~/server/garage/storage";

type RouteContext = { params: Promise<{ groupId: string }> };

// open to every signed-in user, so people outside a group can see its image
export const GET = async (request: NextRequest, { params }: RouteContext) => {
    if (!(await getSession())) return new Response("Unauthorized", { status: 401 });

    const { groupId } = await params;
    const group = await db.group.findUnique({ where: { id: groupId }, select: { imageKey: true } });
    const image = group?.imageKey ? await getObject(group.imageKey) : null;
    if (!group?.imageKey || !image || !isGroupImageType(image.contentType)) {
        return new Response("Not found", { status: 404 });
    }

    const isCurrentVersion = request.nextUrl.searchParams.get("v") === getImageVersion(group.imageKey);
    const headers = new Headers({
        "Content-Type": image.contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": isCurrentVersion ? "private, max-age=31536000, immutable" : "private, no-cache",
    });
    if (image.size !== undefined) headers.set("Content-Length", String(image.size));

    return new Response(image.body, { headers });
};
