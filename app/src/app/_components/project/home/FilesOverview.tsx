"use client"

import { api } from "~/trpc/react"
import FolderItem from "./FolderItem"

type FilesOverviewProps = {
    className?: string
}

const FilesOverview = ({ className }: FilesOverviewProps) => {
    const { data: folders, isError } = api.folder.masters.useQuery()

    return (
        <section aria-labelledby="files-heading" className={className}>
            <div className="flex h-10 items-center">
                <h2 id="files-heading" className="text-xl font-bold font-stretch-125%">Files</h2>
            </div>

            <ul className="mt-3 border-t pt-1">
                {folders?.map((folder) => (
                    <FolderItem key={folder.id} id={folder.id} name={folder.name} />
                ))}
            </ul>
            {isError && <p className="text-text-muted py-2 text-sm">{"Couldn't load your files"}</p>}
        </section>
    )
}

export default FilesOverview
