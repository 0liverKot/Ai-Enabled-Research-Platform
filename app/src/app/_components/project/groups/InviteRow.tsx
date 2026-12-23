import { timeAgo } from "~/app/lib/time";

type InviteRowProps = {
    groupName: string;
    person: string;
    message: string | null;
    createdAt: Date;
    error?: string;
    children: React.ReactNode;
};

const InviteRow = ({ groupName, person, message, createdAt, error, children }: InviteRowProps) => {
    return (
        <li className="border-b py-4">
            <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                    <h3 className="text-text-accent text-lg leading-6 font-extrabold break-words font-stretch-115%">{groupName}</h3>
                    <p className="text-text-muted text-sm">
                        {person}, {timeAgo(createdAt)}
                    </p>
                    {message && <p className="mt-1 text-sm break-words">{message}</p>}
                </div>
                <div className="flex shrink-0 gap-2">{children}</div>
            </div>
            {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
        </li>
    );
};

export default InviteRow;
