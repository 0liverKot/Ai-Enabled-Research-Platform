import type { PrismaClient } from "../../generated/prisma"

// empties every table to keep tests independant
export const truncateAllTables = async (db: PrismaClient) => {
    const tables = await db.$queryRaw<{ tablename: string}[]>`
        SELECT tablename  FROM pg_tables
        WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
    
    if (tables.length === 0) return; 

    const names = tables.map((t) => `"public"."${t.tablename}"`).join(",")
    await db.$executeRawUnsafe(`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`)
}