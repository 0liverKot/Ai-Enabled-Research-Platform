// Dev-only seed: fills a group's Gantt chart with sample tasks, dated relative to today.
// Safe to re-run: tasks that already exist are skipped, nothing is deleted.
//
// Usage (from app/), defaults to the group with the most members:
//   node --env-file=.env prisma/seed-gantt.mjs [group id]

import { PrismaClient } from "../generated/prisma/index.js";

const MS_PER_DAY = 86_400_000;

// start and end are days from today, creator and assignees are positions in the member list (admins first)
const TASKS = [
    { name: "Grant proposal", start: -420, end: -375, color: "#64748b", creator: 0, assignees: [0, 1], description: "Funding application for the first phase." },
    { name: "Pilot study", start: -210, end: -160, color: "#0d9488", creator: 1, assignees: [1, 2] },
    { name: "Project coordination", start: -90, end: 240, color: "#64748b", creator: 0, assignees: [0], description: "Weekly check-ins and progress reports." },
    { name: "Literature review", start: -45, end: -8, color: "#7c3aed", creator: 1, assignees: [1, 3], description: "Summarise prior work and list the open questions." },
    { name: "Ethics approval", start: -30, end: 3, color: "#dc2626", creator: 0, assignees: [0], description: "Waiting on the board's second round of comments." },
    { name: "Design survey", start: -14, end: 2, color: "#2563eb", creator: 2, assignees: [2, 4] },
    { name: "Set up data pipeline", start: -6, end: 9, color: "#0d9488", creator: 1, assignees: [1], description: "Import, clean and validate the raw exports." },
    { name: "Team meeting", start: 1, end: 1, color: "#eab308", creator: 0, assignees: [0, 1, 2, 3, 4], description: "Agree on the recruitment plan." },
    { name: "Recruit participants", start: 4, end: 25, color: "#ea580c", creator: 3, assignees: [3, 4], description: "Target: 60 people across both sites." },
    { name: "Data collection", start: 18, end: 60, color: "#16a34a", creator: 1, assignees: [1, 2, 3, 4] },
    { name: "Order lab equipment", start: 7, end: 12, color: "#ea580c", creator: 4, assignees: [] },
    { name: "Interim report", start: 45, end: 52, color: "#dc2626", creator: 0, assignees: [0, 1] },
    { name: "Statistical analysis", start: 58, end: 85, color: "#2563eb", creator: 2, assignees: [1, 2], description: "Fit the main models, then run the robustness checks." },
    { name: "Write first draft", start: 80, end: 115, color: "#7c3aed", creator: 1, assignees: [1, 3] },
    { name: "Internal review", start: 116, end: 126, color: "#eab308", creator: 0, assignees: [0, 2, 4] },
    { name: "Submit paper", start: 130, end: 130, color: "#dc2626", creator: 1, assignees: [1] },
    { name: "Conference presentation", start: 300, end: 303, color: "#16a34a", creator: 3, assignees: [1, 3], description: "Slides are due a week before." },
    { name: "Follow-up study", start: 420, end: 540, color: "#0d9488", creator: 0, assignees: [0, 2] },
];

const db = new PrismaClient();

try {
    const groupId = process.argv[2];
    const group = await db.group.findFirst({
        where: { id: groupId },
        orderBy: [{ members: { _count: "desc" } }, { id: "asc" }],
        include: { members: { orderBy: [{ role: "asc" }, { user: { name: "asc" } }] } },
    });
    if (!group || group.members.length === 0) throw new Error("No group with members found.");

    const memberIds = group.members.map((member) => member.userId);
    const today = Math.floor(Date.now() / MS_PER_DAY);
    const toDate = (offset) => new Date((today + offset) * MS_PER_DAY);

    let created = 0;
    for (const [i, { start, end, creator, assignees, ...task }] of TASKS.entries()) {
        const id = `seed-gantt-${group.id}-${i}`;
        if (await db.ganttTask.findUnique({ where: { id } })) continue;

        await db.ganttTask.create({
            data: {
                ...task,
                id,
                groupId: group.id,
                startDate: toDate(start),
                endDate: toDate(end),
                createdById: memberIds[creator % memberIds.length],
                assignees: { connect: assignees.filter((n) => n < memberIds.length).map((n) => ({ id: memberIds[n] })) },
            },
        });
        created++;
    }

    console.log(`Created ${created} tasks in "${group.name}" (${group.id}, ${memberIds.length} members).`);
} finally {
    await db.$disconnect();
}
