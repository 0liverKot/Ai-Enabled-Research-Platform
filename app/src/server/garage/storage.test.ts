import { describe, expect, it } from "vitest";

import { buildFileKey, safeFilename } from "./storage";

describe("safeFilename", () => {
    it.each([
        ["thesis draft.pdf", "thesis_draft.pdf"],
        ["../../etc/passwd", "passwd"],
        ["C:\\Users\\ada\\notes.txt", "notes.txt"],
        [".env", "env"],
        ["résumé.docx", "resume.docx"],
        ["", "file"],
        ["///", "file"],
    ])("%j → %j", (input, expected) => {
        expect(safeFilename(input)).toBe(expected);
    });

    it("caps the length but keeps the extension", () => {
        const name = safeFilename(`${"a".repeat(300)}.csv`);
        expect(name).toHaveLength(100);
        expect(name.endsWith(".csv")).toBe(true);
    });
});

describe("buildFileKey", () => {
    it("scopes the key to the group and file", () => {
        expect(buildFileKey({ groupId: "g1", fileId: "f1", filename: "data.csv" })).toBe("groups/g1/files/f1/data.csv");
    });

    it("scopes personal files to the user", () => {
        expect(buildFileKey({ userId: "u1", fileId: "f1", filename: "data.csv" })).toBe("users/u1/files/f1/data.csv");
    });

    it("can't be steered into another group's prefix", () => {
        const key = buildFileKey({ groupId: "g1", fileId: "f1", filename: "../../g2/files/x/secret.pdf" });
        expect(key).toBe("groups/g1/files/f1/secret.pdf");
    });
});