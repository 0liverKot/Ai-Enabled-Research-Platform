import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { execSync } from "node:child_process"
import { loadEnv } from "vite"

import { assertTestBucket } from "./storage"

const setup = async () => {
    const env = loadEnv("test", process.cwd(), "")

    const { DATABASE_URL } = loadEnv("test", process.cwd(), "")
    if (!DATABASE_URL || !new URL(DATABASE_URL).pathname.endsWith("_test")) {
        throw new Error(`"Test" database is not *_test: ${DATABASE_URL}`)
    }

    assertTestBucket(env.S3_BUCKET)

    // bring test DB's schema up to dat with schema.prisma
    execSync("npx prisma db push --skip-generate", {
        stdio: "inherit",
        env: { ...process.env, DATABASE_URL }
    })

    const s3 = new S3Client({
        endpoint: env.S3_ENDPOINT,
        region: env.S3_REGION,
        forcePathStyle: true,
        maxAttempts: 1,
        credentials: { accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY! },
    });
    try {
        await s3.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }));
    } catch (err) {
        throw new Error(
            `Can't reach test bucket "${env.S3_BUCKET}" at ${env.S3_ENDPOINT}. Run ./start-storage.sh .env.test\n  (${(err as Error).name}: ${(err as Error).message})`,
        );
    } finally {
        s3.destroy();
    }
}


export default setup