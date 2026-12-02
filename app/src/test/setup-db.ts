import { afterAll, beforeEach } from "vitest"

import { db } from "~/server/db"
import { truncateAllTables } from "./db"

beforeEach(async () => {
    await truncateAllTables(db)
});

afterAll(async () => {
    await db.$disconnect()
})