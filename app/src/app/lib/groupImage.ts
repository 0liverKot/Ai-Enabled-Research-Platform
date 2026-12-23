// no SVG, since it can contain scripts
export const GROUP_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const MAX_GROUP_IMAGE_BYTES = 2 * 1024 * 1024;

export type GroupImageType = (typeof GROUP_IMAGE_TYPES)[number];

export const isGroupImageType = (type: string | undefined): type is GroupImageType =>
    GROUP_IMAGE_TYPES.some((allowed) => allowed === type);

export const getImageVersion = (imageKey: string) => imageKey.split("/").at(-1)!;

// the version changes with every upload, so browsers can cache each url for good
export const getGroupImageUrl = (group: { id: string; imageKey: string | null }) =>
    group.imageKey && `/api/groups/${group.id}/image?v=${getImageVersion(group.imageKey)}`;
