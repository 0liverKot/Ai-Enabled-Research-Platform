import { api } from "~/trpc/react";

/** Keeps unread counts and the latest direct messages up to date while mounted. */
export const useMessageActivity = () => {
    const utils = api.useUtils();

    const refresh = () => {
        void utils.channel.unreadCounts.invalidate();
        void utils.channel.recentDms.invalidate();
    };

    // onStarted also runs after a reconnect, covering anything missed while offline
    api.message.onActivity.useSubscription(undefined, { onStarted: refresh, onData: refresh });
};
