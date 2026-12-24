import { getSession } from "~/server/better-auth/server";
import { api, HydrateClient } from "~/trpc/server";
import PersonAvatar from "../ui/PersonAvatar";
import MainSideBarNav from "./MainSideBarNav";
import SignOutButton from "./SignOutButton";

const ProjectsMainSideBar = async () => {
    const session = await getSession();
    const user = session?.user;

    if (user) await api.group.mine.prefetch();

    return (
        <aside className="bg-ink font-gauge text-text-inverted flex h-full w-26 shrink-0 flex-col">
            <HydrateClient>
                <MainSideBarNav />
            </HydrateClient>

            {user && (
                <div className="border-ink-raised flex shrink-0 flex-col items-center gap-1 border-t px-2 pt-2 pb-3">
                    <SignOutButton />
                    <PersonAvatar person={user} className="h-8 w-8 text-xs" />
                    <span className="w-full truncate text-center text-xs font-stretch-85%" data-tooltip={user.name}>
                        {user.name}
                    </span>
                </div>
            )}
        </aside>
    );
};

export default ProjectsMainSideBar;
