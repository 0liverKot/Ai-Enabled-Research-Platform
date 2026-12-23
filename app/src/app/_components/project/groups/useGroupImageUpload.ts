import { isGroupImageType } from "~/app/lib/groupImage";
import { api } from "~/trpc/react";

export const useGroupImageUpload = () => {
    const utils = api.useUtils();
    const { mutateAsync: requestUpload } = api.group.requestImageUpload.useMutation();
    const { mutateAsync: confirmUpload } = api.group.confirmImageUpload.useMutation();

    return async (groupId: string, image: Blob) => {
        const contentType = image.type;
        if (!isGroupImageType(contentType)) throw new Error(`Unsupported image type: ${contentType}`);

        const { imageId, uploadUrl } = await requestUpload({ groupId, contentType, size: image.size });
        const response = await fetch(uploadUrl, { method: "PUT", body: image, headers: { "content-type": contentType } });
        if (!response.ok) throw new Error(`Upload failed with status ${response.status}`);

        const { imageKey } = await confirmUpload({ groupId, imageId });
        await utils.group.mine.invalidate();
        return imageKey;
    };
};
