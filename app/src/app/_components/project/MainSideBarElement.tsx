import Link from "next/link";

type MainSideBarElementProps = {
    href: string;
    active: boolean;
    align?: "center" | "start";
    children: React.ReactNode;
};

const MainSideBarElement = ({ href, active, align = "center", children }: MainSideBarElementProps) => {
    return (
        <Link
            href={href}
            aria-current={active ? "page" : undefined}
            className={`focus-visible:outline-signal relative flex h-full flex-col justify-center gap-1 pr-4 outline-offset-[-3px] transition-colors focus-visible:outline-2 ${
                align === "center" ? "items-center pl-2 text-center" : "items-start pl-3"
            } ${active ? "text-ink focus-visible:outline-ink" : "text-plate-muted hover:bg-ink-raised hover:text-text-inverted"}`}
        >
            {children}
        </Link>
    );
};

export default MainSideBarElement;
