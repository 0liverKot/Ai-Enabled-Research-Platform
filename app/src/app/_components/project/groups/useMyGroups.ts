import { api } from "~/trpc/react";

export const useMyGroups = () => {
    const { data, isPending, isError } = api.group.mine.useQuery();
    // the query has no fixed order, and a pinned locale keeps server and browser sorting identical
    const groups = [...(data ?? [])].sort((a, b) => a.name.localeCompare(b.name, "en"));

    return { groups, isPending, isError };
};
