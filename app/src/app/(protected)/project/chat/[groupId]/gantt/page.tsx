import { redirect } from "next/navigation";
import GanttChart from "~/app/_components/project/gantt/GanttChart";
import { getSession } from "~/server/better-auth/server";

type GanttPageProps = {
    params: Promise<{ groupId: string }>;
};

const GanttPage = async ({ params }: GanttPageProps) => {
    const { groupId } = await params;

    const session = await getSession();
    if (!session) redirect("/auth/sign-in");

    return <GanttChart key={groupId} groupId={groupId} userId={session.user.id} />;
};

export default GanttPage;
