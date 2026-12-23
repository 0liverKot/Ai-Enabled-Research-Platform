import { describe, expect, it } from "vitest";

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
