import { redirect } from "next/navigation";
import { getSession } from "~/server/better-auth/server";
import { api, HydrateClient } from "~/trpc/server";

import FilesOverview from "~/app/_components/project/home/FilesOverview";
import GroupOverview from "~/app/_components/project/home/GroupOverview";
import MessagesOverview from "~/app/_components/project/home/MessagesOverview";
import { mockConversations } from "~/app/_components/project/home/mockData";
import TasksOverview from "~/app/_components/project/home/TasksOverview";

const projectHomePage = async () => {
    const session = await getSession();
    if (!session) redirect("/auth/sign-in");

    // awaited, since data arriving mid-render causes a hydration mismatch
    const [groups] = await Promise.all([
        api.group.mine(),
        api.group.mine.prefetch(),
        api.group.myReceivedInvites.prefetch(),
        api.group.mySentInvites.prefetch(),
        api.folder.masters.prefetch(),
    ]);

    return (
        <HydrateClient>
            <div className="font-gauge bg-primary-main h-full overflow-y-auto">
                <TasksOverview currentUserId={session.user.id} />
                <div className="grid gap-x-8 gap-y-10 px-6 py-6 lg:grid-cols-[5fr_4fr_3fr]">
                    <GroupOverview className="min-w-0" />
                    <MessagesOverview
                        className="min-w-0"
                        conversations={groups.length > 0 ? mockConversations : []}
                        isPreview
                    />
                    <FilesOverview className="min-w-0" />
                </div>
            </div>
        </HydrateClient>
    );
};

export default projectHomePage;
