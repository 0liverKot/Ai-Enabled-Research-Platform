// Dev-only seed: fills your personal folder and one of your groups with nested folders and small text files.
// Safe to re-run: existing folders and files are skipped, nothing is deleted.
// Garage must be running (./start-storage.sh).
//
// Usage (from app/):
//   npx tsx --env-file=.env prisma/seed-files.ts <your-account-email> [group name]

import { randomUUID } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";

import { env } from "~/env";
import { ensureGroupMasterFolder, ensureUserMasterFolder } from "~/server/api/folderHelpers";
import { s3 } from "~/server/garage/garage";
import { buildFileKey } from "~/server/garage/storage";
import { type Folder, PrismaClient } from "../generated/prisma";

// a string is a file's contents, an object is a folder
type Tree = { [name: string]: string | Tree };

const PERSONAL: Tree = {
    "todo.txt": "- Finish the lit review\n- Book the microscope for Thursday\n- Reply to the ethics board\n",
    "Reading list": {
        "to read.txt": "Smith 2024 - Sampling bias in field studies\nOkafor 2025 - Reproducible pipelines\n",
        "Finished": {
            "smith-2023-notes.txt": "Good overview of methods. Small sample size, only 40 participants.\n",
        },
    },
    "Thesis": {
        "outline.txt": "1. Introduction\n2. Background\n3. Methods\n4. Results\n5. Discussion\n",
        "Chapters": {
            "Chapter 1 - Introduction": {
                "draft-v1.txt": "This chapter introduces the research question.\n",
                "draft-v2.txt": "This chapter introduces the research question and its motivation.\n",
                "Feedback": {
                    "supervisor-comments.txt": "Tighten the opening paragraph. Cite Okafor 2025.\n",
                },
            },
            "Chapter 2 - Background": {
                "draft-v1.txt": "Prior work falls into three broad areas.\n",
            },
        },
    },
    "Scratch": {},
};

const GROUP: Tree = {
    "README.txt": "Shared files for the group. Raw data is read-only, please copy it before editing.\n",
    "Admin": {
        "Meeting notes": {
            "2026-11-30.txt": "Agreed on the sampling plan. Next meeting in two weeks.\n",
            "2026-12-14.txt": "Pilot results look promising. Start the full run in January.\n",
        },
        "Funding": {
            "grant-summary.txt": "Two years of funding, first report due in June.\n",
        },
    },
    "Experiments": {
        "Pilot study": {
            "protocol.txt": "1. Calibrate the sensors\n2. Record a baseline\n3. Run three trials per sample\n",
            "Data": {
                "Raw": {
                    "trial-01.txt": "time value\n0 1.02\n1 1.10\n2 1.31\n",
                    "trial-02.txt": "time value\n0 0.98\n1 1.07\n2 1.25\n",
                    "trial-03.txt": "time value\n0 1.01\n1 1.12\n2 1.29\n",
                },
                "Processed": {
                    "averages.txt": "time mean\n0 1.00\n1 1.10\n2 1.28\n",
                },
            },
        },
        "Full study": {},
    },
    "Papers": {
        "Drafts": {
            "abstract.txt": "We present a pilot study of sensor drift under controlled conditions.\n",
        },
    },
};

const [email, groupName = "Demo Research Group"] = process.argv.slice(2);
if (!email) {
    console.error("Usage: npx tsx --env-file=.env prisma/seed-files.ts <your-account-email> [group name]");
    process.exit(1);
}
if (![env.DATABASE_URL, env.S3_ENDPOINT].every((url) => ["localhost", "127.0.0.1"].includes(new URL(url).hostname))) {
    throw new Error("Refusing to seed anything that isn't running locally");
}

const db = new PrismaClient();
const created = { folders: 0, files: 0 };

const seedTree = async (parent: Folder, tree: Tree, uploaderIds: string[]) => {
    for (const [name, entry] of Object.entries(tree)) {
        const uploaderId = uploaderIds[created.files % uploaderIds.length]!;

        if (typeof entry !== "string") {
            let folder = await db.folder.findUnique({ where: { parentId_name: { parentId: parent.id, name } } });
            if (!folder) {
                folder = await db.folder.create({
                    data: {
                        name,
                        parentId: parent.id,
                        groupId: parent.groupId,
                        ownerId: parent.ownerId,
                        createdById: uploaderId,
                    },
                });
                created.folders++;
            }
            await seedTree(folder, entry, uploaderIds);
            continue;
        }

        if (await db.file.findFirst({ where: { folderId: parent.id, name } })) continue;

        const id = randomUUID();
        const owner = parent.groupId !== null ? { groupId: parent.groupId } : { userId: uploaderId };
        const storageKey = buildFileKey({ ...owner, fileId: id, filename: name });
        const body = Buffer.from(entry);

        await s3.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: storageKey, Body: body, ContentType: "text/plain" }));
        await db.file.create({
            data: {
                id,
                name,
                storageKey,
                mimeType: "text/plain",
                size: body.length,
                status: "READY",
                uploaderId,
                groupId: parent.groupId,
                folderId: parent.id,
            },
        });
        created.files++;
    }
};

try {
    const user = await db.user.findUnique({ where: { email } });
    if (!user) throw new Error(`No user with email ${email}. Sign up with it first.`);

    await seedTree(await ensureUserMasterFolder(db, user.id), PERSONAL, [user.id]);

    const group = await db.group.findFirst({
        where: { name: groupName, members: { some: { userId: user.id } } },
        include: { members: { select: { userId: true }, orderBy: { userId: "asc" } } },
    });
    if (group) {
        const memberIds = group.members.map((member) => member.userId);
        await seedTree(await ensureGroupMasterFolder(db, group), GROUP, memberIds);
    } else {
        console.log(`You aren't in a group called "${groupName}", so only your personal folder was seeded.`);
    }

    console.log(`Created ${created.folders} folders and ${created.files} files.`);
} finally {
    await db.$disconnect();
    s3.destroy();
}
