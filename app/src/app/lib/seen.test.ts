import { describe, expect, it } from "vitest";

import { formatSeenBy, getLastSeen } from "./seen";

const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 12, minute));
const message = (id: string, authorId: string, minute: number) => ({ id, createdAt: at(minute), author: { id: authorId } });
const reader = (id: string, minute: number) => ({ user: { id, name: id }, lastReadAt: at(minute) });

describe("getLastSeen", () => {
    const messages = [message("m1", "me", 1), message("m2", "bob", 2), message("m3", "me", 3), message("m4", "me", 4)];

    it("picks the user's newest message someone has read", () => {
        expect(getLastSeen(messages, [reader("bob", 3), reader("cat", 1)], "me")).toEqual({ messageId: "m3", names: ["bob"] });
    });

    it("ignores the user's own reads and unread messages", () => {
        expect(getLastSeen(messages, [reader("me", 4), reader("bob", 0)], "me")).toBeNull();
    });
});

describe("formatSeenBy", () => {
    it("shortens long lists", () => {
        expect(formatSeenBy(["A", "B", "C"])).toBe("Seen by A, B, C");
        expect(formatSeenBy(["A", "B", "C", "D", "E"])).toBe("Seen by A, B, C and 2 more");
    });
});
