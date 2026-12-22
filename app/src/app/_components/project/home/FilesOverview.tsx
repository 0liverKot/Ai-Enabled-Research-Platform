"use client"

import { api } from "~/trpc/react"
import FolderItem from "./FolderItem"

type FilesOverviewProps = {
    className?: string
}

const FilesOverview = ({ className }: FilesOverviewProps) => {
    const { data: folders, isError } = api.folder.masters.useQuery()

    return (
        <div className={`${className ?? ""} flex min-h-0 flex-col overflow-hidden p-2`}>
            <span className="p-2 text-xl">Your Files</span>

            <div className="border"></div>
            <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none">
                <ul className="py-2">
                    {folders?.map((folder) => (
                        <FolderItem key={folder.id} id={folder.id} name={folder.name} />
                    ))}
                </ul>
                {isError && <span className="block px-2 text-text-muted">{"Couldn't load your files"}</span>}
            </div>
        </div>
    )
}

export default FilesOverview
