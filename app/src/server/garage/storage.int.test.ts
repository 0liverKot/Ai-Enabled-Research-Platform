import { afterEach, describe, expect, it, vi } from "vitest";

import { env } from "~/env";
import { createDownloadUrl, createUploadUrl, deleteObject, statObject, URL_TTL_SECONDS } from "./storage";

const pdf = new TextEncoder().encode("%PDF-1.7 pretend this is a paper");

function upload(url: string, body: Uint8Array<ArrayBuffer>, contentType = "application/pdf") {
    return fetch(url, { method: "PUT", body, headers: { "content-type": contentType } });
}

describe("object storage (real Garage, test bucket)", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it("round-trips a file through presigned upload and download URLs", async () => {
        const key = "groups/g1/files/f1/paper.pdf";
        const putUrl = await createUploadUrl({ key, contentType: "application/pdf", size: pdf.length });

        expect((await upload(putUrl, pdf)).status).toBe(200);

        const res = await fetch(await createDownloadUrl({ key, filename: "My Paper.pdf" }));
        expect(res.status).toBe(200);
        expect(res.headers.get("content-disposition")).toBe('attachment; filename="My_Paper.pdf"');
        expect(new Uint8Array(await res.arrayBuffer())).toEqual(pdf);
    });

    it("rejects an upload bigger than the size that was signed", async () => {
        const key = "groups/g1/files/f1/paper.pdf";
        const putUrl = await createUploadUrl({ key, contentType: "application/pdf", size: pdf.length });

        const res = await upload(putUrl, new TextEncoder().encode("a much bigger file than the one we asked to upload"));

        expect(res.status).toBe(403);
        expect(await statObject(key)).toBeNull();
    });

    it("rejects an upload with a different content type than the one signed", async () => {
        const key = "groups/g1/files/f1/paper.pdf";
        const putUrl = await createUploadUrl({ key, contentType: "application/pdf", size: pdf.length });

        const res = await upload(putUrl, pdf, "text/html");

        expect(res.status).toBe(403);
        expect(await statObject(key)).toBeNull();
    });

    it("refuses to sign uploads over the size limit", async () => {
        await expect(
            createUploadUrl({ key: "k", contentType: "application/pdf", size: 51 * 1024 * 1024 }),
        ).rejects.toThrow(RangeError);
    });

    it("download links stop working after they expire", async () => {
        const key = "groups/g1/files/f1/paper.pdf";
        await upload(await createUploadUrl({ key, contentType: "application/pdf", size: pdf.length }), pdf);

        // Sign the URL "in the past": fake only Date, so fetch's real timers still work.
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(Date.now() - (URL_TTL_SECONDS + 60) * 1000);
        const url = await createDownloadUrl({ key, filename: "paper.pdf" });
        vi.useRealTimers();

        const res = await fetch(url);
        expect(res.ok).toBe(false);
        expect(res.status).toBeGreaterThanOrEqual(400);
    });

    it("keeps the bucket private: no signature, no file", async () => {
        const key = "groups/g1/files/f1/paper.pdf";
        await upload(await createUploadUrl({ key, contentType: "application/pdf", size: pdf.length }), pdf);

        const res = await fetch(`${env.S3_ENDPOINT}/${env.S3_BUCKET}/${key}`);

        expect(res.status).toBe(403);
    });

    it("reports what was stored, and nothing once it's deleted", async () => {
        const key = "groups/g1/files/f1/paper.pdf";
        expect(await statObject(key)).toBeNull();

        await upload(await createUploadUrl({ key, contentType: "application/pdf", size: pdf.length }), pdf);
        expect(await statObject(key)).toEqual({ size: pdf.length, contentType: "application/pdf" });

        await deleteObject(key);
        expect(await statObject(key)).toBeNull();
    });

    it("starts every test with an empty bucket", async () => {
        // The previous tests uploaded to this key; setup-storage.ts emptied the bucket since.
        expect(await statObject("groups/g1/files/f1/paper.pdf")).toBeNull();
    });
});