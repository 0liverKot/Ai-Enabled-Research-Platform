import { DeleteObjectCommand, DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, NoSuchKey, NotFound, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { env } from "~/env";
import { s3 } from "./garage";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
export const URL_TTL_SECONDS = 5 * 60;


export function safeFilename(name: string): string {
    const base = name.split(/[\\/]/).pop() ?? ""; // drop any path ("../../etc/passwd" → "passwd")
    const cleaned = base
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "") // "é" → "e"
        .replace(/[^\w.-]+/g, "_") // only letters, digits, _ . -
        .replace(/_+/g, "_")
        .replace(/^[._]+/, "") // no hidden files, no leading "_"
        .slice(-100); // keep the end, so the extension survives
    return cleaned || "file";
}

// fileId ensures uniqueness
export function buildFileKey(
    args: ({ groupId: string } | { userId: string }) & { fileId: string; filename: string },
): string {
    const owner = "groupId" in args ? `groups/${args.groupId}` : `users/${args.userId}`;
    return `${owner}/files/${args.fileId}/${safeFilename(args.filename)}`;
}

export async function createUploadUrl(
    args: { 
        key: string; 
        contentType: string;
        size: number 
    }): Promise<string> {
        if (args.size <= 0 || args.size > MAX_UPLOAD_BYTES) {
            throw new RangeError(`File size must be between 1 byte and ${MAX_UPLOAD_BYTES}`)
        }

        const command = new PutObjectCommand({
            Bucket: env.S3_BUCKET,
            Key: args.key,
            ContentType: args.contentType,
            ContentLength: args.size
        })

        // content-length signed by default, content-type is not unless
        // you ask for it
        return getSignedUrl(s3, command, { expiresIn: URL_TTL_SECONDS, signableHeaders: new Set(["content-type"])})
    }

export function createDownloadUrl(args: { key: string; filename: string }): Promise<string> {
    const command = new GetObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: args.key,
        ResponseContentDisposition: `attachment; filename="${safeFilename(args.filename)}"`,
    });
    return getSignedUrl(s3, command, { expiresIn: URL_TTL_SECONDS });
}

// Size and type of a stored object, or null if nothing was uploaded under that key.
export async function statObject(key: string): Promise<{ size: number; contentType: string | undefined } | null> {
    try {
        const head = await s3.send(new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
        return { size: head.ContentLength ?? 0, contentType: head.ContentType };
    } catch (err) {
        if (err instanceof NotFound) return null;
        throw err;
    }
}

// Contents and type of a stored object, or null if there's nothing under that key.
export async function getObject(key: string): Promise<{ body: ReadableStream; size: number | undefined; contentType: string | undefined } | null> {
    try {
        const object = await s3.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
        if (!object.Body) return null;
        return { body: object.Body.transformToWebStream(), size: object.ContentLength, contentType: object.ContentType };
    } catch (err) {
        if (err instanceof NoSuchKey) return null;
        throw err;
    }
}

export async function deleteObject(key: string): Promise<void> {
    await s3.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
}

const DELETE_BATCH_SIZE = 1000; // S3's limit per request

export async function deleteObjects(keys: string[]): Promise<void> {
    for (let i = 0; i < keys.length; i += DELETE_BATCH_SIZE) {
        const batch = keys.slice(i, i + DELETE_BATCH_SIZE);
        const { Errors } = await s3.send(
            new DeleteObjectsCommand({
                Bucket: env.S3_BUCKET,
                Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
            }),
        );
        // S3 answers 200 even when some of the deletes failed
        if (Errors?.length) {
            throw new Error(`Failed to delete ${Errors.length} objects from storage: ${Errors[0]?.Message}`);
        }
    }
}

export async function deletePrefix(prefix: string): Promise<void> {
    const keys: string[] = [];
    let ContinuationToken: string | undefined;
    do {
        const page = await s3.send(new ListObjectsV2Command({ Bucket: env.S3_BUCKET, Prefix: prefix, ContinuationToken }));
        keys.push(...(page.Contents ?? []).flatMap((object) => object.Key ?? []));
        ContinuationToken = page.NextContinuationToken;
    } while (ContinuationToken);

    await deleteObjects(keys);
}
