import { getGroupImageUrl } from "~/app/lib/groupImage";
import { timeAgo } from "~/app/lib/time";
import PersonAvatar from "../../ui/PersonAvatar";

type InviteRowProps = {
    person: { name: string; image: string | null };
    lead: string;
    group: { id: string; name: string; imageKey: string | null };
    details?: string;
    message: string | null;
    createdAt: Date;
    error?: string;
    children: React.ReactNode;
};

const InviteRow = ({ person, lead, group, details, message, createdAt, error, children }: InviteRowProps) => {
    const groupImage = getGroupImageUrl(group);

    return (
        <li className="@container border-b py-5 first:pt-1 last:border-b-0">
            <div className="flex gap-4">
                <PersonAvatar person={person} className="h-11 w-11 text-sm" />

                <div className="flex min-w-0 flex-1 flex-col gap-3 @xl:flex-row @xl:items-start @xl:justify-between @xl:gap-6">
                    <div className="min-w-0">
                        <p className="text-text-muted text-sm break-words">
                            <span className="text-text-main font-medium">{person.name}</span> {lead}
                        </p>
                        <div className="my-1 flex items-center gap-2">
                            {groupImage && <img src={groupImage} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />}
                            <h3 className="text-text-accent min-w-0 text-xl leading-7 font-semibold break-words">{group.name}</h3>
                        </div>
                        <p className="text-text-muted text-sm">
                            {details && `${details}, `}
                            {timeAgo(createdAt)}
                        </p>
                        {message && (
                            <p className="bg-primary-tertiary/50 mt-3 w-fit max-w-[52ch] rounded-xl rounded-tl-none px-4 py-2.5 text-sm leading-5 break-words">
                                {message}
                            </p>
                        )}
                    </div>

                    <div className="flex shrink-0 gap-2">{children}</div>
                </div>
            </div>

            {error && <p role="alert" className="mt-2 ml-15 text-sm text-red-700">{error}</p>}
        </li>
    );
};

export default InviteRow;
