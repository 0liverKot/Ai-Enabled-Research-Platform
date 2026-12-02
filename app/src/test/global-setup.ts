import { execSync } from "node:child_process"
import { loadEnv } from "vite"

const setup = () => {
    const { DATABASE_URL } = loadEnv("test", process.cwd(), "")
    if (!DATABASE_URL || new URL(DATABASE_URL).pathname.endsWith("_test")) {
        throw new Error(`"Test" database is not *_test: ${DATABASE_URL}`)
    }

    // bring test DB's schema up to dat with schema.prisma
    execSync("npx prisma db push --skip-generate", {
        stdio: "inherit",
        env: { ...process.env, DATABASE_URL }
    })
}

export default setup