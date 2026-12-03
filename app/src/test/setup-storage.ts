import { beforeEach } from "vitest";

import { env } from "~/env";
import { s3 } from "~/server/garage/garage";
import { emptyBucket } from "./storage";

beforeEach(async () => {
    await emptyBucket(s3, env.S3_BUCKET)
})