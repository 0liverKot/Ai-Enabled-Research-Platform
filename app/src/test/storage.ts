import { DeleteObjectsCommand, ListObjectsV2Command, PutBucketCorsCommand, type S3Client } from "@aws-sdk/client-s3"

// Assertion functions need an explicit type on the name you call (TS2775), so annotate the const.
type AssertTestBucket = (bucket: string | undefined) => asserts bucket is string

export const assertTestBucket: AssertTestBucket = (bucket) => {
    if (!bucket?.endsWith("-test")) {
        throw new Error(`Bucket does not end with -test: ${bucket}`)
    }
}

export const emptyBucket = async (s3: S3Client, bucket: string) => {
    assertTestBucket(bucket)
    let ContinuationToken: string | undefined

    do {
        const page = await s3.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken }))
        const keys = (page.Contents ?? []).map((o) => ({ Key: o.Key! }))

        if (keys.length > 0) {
            await s3.send(new DeleteObjectsCommand({ 
                Bucket: bucket, 
                Delete: { 
                    Objects: keys,
                    Quiet: true 
                } 
            }))
        }
        ContinuationToken = page.NextContinuationToken
    } while (ContinuationToken)
}

// lets a browser put on `origin` PUT/GET with presigned URLs. needed for E2E uploads
export const allowBrowserUploads = async (s3: S3Client, bucket: string, origin: string) => {
    await s3.send(
        new PutBucketCorsCommand({
            Bucket: bucket,
            CORSConfiguration: {
                CORSRules: [
                    {
                        AllowedOrigins: [origin],
                        AllowedMethods: ["PUT", "GET"],
                        AllowedHeaders: ["*"],
                        ExposeHeaders: ["ETag"],
                        MaxAgeSeconds: 3600,
                    }
                ]
            }
        })
    )
}