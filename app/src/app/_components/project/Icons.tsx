type IconProps = {
    className?: string;
};

const createIcon = (path: string) => {
    const Icon = ({ className = "h-5 w-5" }: IconProps) => (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="miter"
            aria-hidden="true"
            className={`shrink-0 ${className}`}
        >
            <path d={path} />
        </svg>
    );
    return Icon;
};

export const HomeIcon = createIcon("M3 11 12 3.5 21 11M5.5 9v11.5h13V9M10 20.5V14h4v6.5");
export const GroupsIcon = createIcon("M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5 20.5V18a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2.5M4.5 5.5a3 3 0 0 0 0 5M19.5 5.5a3 3 0 0 1 0 5");
export const MessagesIcon = createIcon("M3.5 4.5h17v12H11l-5 4v-4H3.5ZM8 9h8M8 12.5h5");
export const CalendarIcon = createIcon("M3.5 5.5h17v15h-17ZM3.5 10h17M8 3v5M16 3v5M8 14h3");
export const FolderIcon = createIcon("M3 5h6.5l2 2.5H21v12H3Z");
export const FileIcon = createIcon("M6 3h8l4 4v14H6ZM14 3v4h4M9 12h6M9 16h6");
export const SignOutIcon = createIcon("M14 4H5v16h9M10 12h11M17 8l4 4-4 4");
export const PlusIcon = createIcon("M12 4v16M4 12h16");
export const CloseIcon = createIcon("m5 5 14 14M19 5 5 19");
export const ChevronIcon = createIcon("m9 5 7 7-7 7");
export const EnvelopeIcon = createIcon("M3 5.5h18v13H3Zm0 .5 9 7 9-7");
export const GanttIcon = createIcon("M4 6h9M8 12h11M6 18h6");
