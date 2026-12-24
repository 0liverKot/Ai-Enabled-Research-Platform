import Link from "next/link"
import type { RouterOutputs } from "~/trpc/react"
import { GanttIcon } from "../Icons"

export type OverviewGroup = RouterOutputs["group"]["mine"][number] & {
    image: string
}

type GroupOverviewElementProps = {
    group: OverviewGroup
}

const GroupOverviewElement = ({ group }: GroupOverviewElementProps) => {
    return (
        <div className="group flex items-stretch border-b">
            {/* /project/chat/[groupId] redirects to the group's main channel */}
            <Link
                href={`/project/chat/${group.id}`}
                className="focus-visible:outline-accent-main relative flex min-h-21 min-w-0 flex-1 items-center gap-4 py-3 pr-4 outline-offset-[-2px] transition-[padding] duration-200 group-hover:pl-5 focus-visible:pl-5 focus-visible:outline-2 motion-reduce:transition-none"
            >
                <span
                    aria-hidden="true"
                    className="bg-signal absolute inset-y-0 left-0 w-3 origin-left scale-x-0 transition-transform duration-200 [clip-path:polygon(0_0,100%_50%,0_100%)] group-hover:scale-x-100 motion-reduce:transition-none"
                />
                <img
                    src={group.image}
                    alt=""
                    className={`h-14 w-14 shrink-0 rounded-xl ${group.imageKey ? "object-cover" : "bg-primary-tertiary object-contain p-2.5"}`}
                />
                <div className="min-w-0">
                    <h3 className="text-text-accent text-2xl leading-7 font-extrabold tracking-tight break-words font-stretch-115%">{group.name}</h3>
                    {group.description && (
                        <p className="text-text-muted mt-0.5 truncate text-sm" data-tooltip={group.description}>
                            {group.description}
                        </p>
                    )}
                </div>
            </Link>
            <Link
                href={`/project/chat/${group.id}/gantt`}
                aria-label={`Gantt chart for ${group.name}`}
                className="text-text-muted hover:bg-accent-main hover:text-text-accent-secondary focus-visible:outline-accent-main flex w-18 shrink-0 flex-col items-center justify-center gap-1 border-l text-xs font-medium transition-colors focus-visible:outline-2"
            >
                <GanttIcon />
                Gantt
            </Link>
        </div>
    )
}

export default GroupOverviewElement
