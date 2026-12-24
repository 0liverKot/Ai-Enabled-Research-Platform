import { TRPCError } from "@trpc/server";
import { notFound, redirect } from "next/navigation";
import ChatContainer from "~/app/_components/project/chat/ChatContainer";
import PersonAvatar from "~/app/_components/ui/PersonAvatar";
import { getSession } from "~/server/better-auth/server";
import { api } from "~/trpc/server";

type ChatRoomPageProps = {
    params: Promise<{ groupId: string; channelId: string }>
}

const ChatRoomPage = async ({ params }: ChatRoomPageProps) => {
    const { groupId, channelId } = await params

    // (protected)/layout.tsx already redirects signed-out users, this just narrows the type
    const session = await getSession()
    if (!session) redirect("/auth/sign-in")
    const { id, name, image } = session.user

    let channel
    try {
        channel = await api.channel.getChannel({ groupId: groupId, channelId: channelId})
    } catch (error) {
        // requireChannelMember throws NOT_FOUND for missing channels and other people's DMs
        if (error instanceof TRPCError && error.code === "NOT_FOUND") notFound()
        throw error
    }
    if (!channel) notFound()

    return (
        <div className="font-gauge bg-primary-main flex h-full w-full flex-col">
            <header className="flex min-h-16 shrink-0 items-center gap-3 border-b px-6 py-3">
                {channel.otherUser ? (
                    <>
                        <PersonAvatar person={channel.otherUser} className="h-8 w-8 text-xs" />
                        <h1 className="truncate text-xl font-bold font-stretch-125%">{channel.otherUser.name}</h1>
                    </>
                ) : (
                    <h1 className="truncate text-xl font-bold font-stretch-125%">{`# ${channel.name}`}</h1>
                )}
            </header>
            <ChatContainer user={{ id, name, image: image ?? null }} channelId={channelId} isDM={channel.isDM}/>
        </div>
    );
};

export default ChatRoomPage;
