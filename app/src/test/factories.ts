import type { GroupRole, User } from "../../generated/prisma";
import { ensureGroupMasterFolder, ensureUserMasterFolder } from "~/server/api/folderHelpers";
import { db } from "~/server/db";

let seq = 0;
const unique = () => `${Date.now().toString(36)}${(++seq).toString(36)}`;

export const createUser = (overrides: Partial<Pick<User, "name" | "email">> = {}) => {
    const id = unique();
    return db.user.create({
        data: {
            id: `user_${id}`,
            name: overrides.name ?? `Test User ${id}`,
            email: overrides.email ?? `user-${id}@test.local`,
        },
    });
};

export const createGroup = (args: { admin: User; name?: string; members?: { user: User; role?: GroupRole }[] }) =>
    db.group.create({
        data: {
            name: args.name ?? `Group ${unique()}`,
            members: {
                create: [
                    { userId: args.admin.id, role: "ADMIN" as const },
                    ...(args.members ?? []).map((m) => ({ userId: m.user.id, role: m.role ?? ("MEMBER" as const) })),
                ],
            },
        },
    });

export const masterFolderId = async (user: User, groupId?: string) => {
    const folder = groupId
        ? await ensureGroupMasterFolder(db, await db.group.findUniqueOrThrow({ where: { id: groupId } }))
        : await ensureUserMasterFolder(db, user.id);
    return folder.id;
};
