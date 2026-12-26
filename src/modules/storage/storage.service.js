import { randomUUID } from "node:crypto";

import {
    getStorageClient,
} from "../../config/storage.js";

import {
    validateUpload,
} from "./storage.validation.js";

export const getStorageBuckets = () => ({
    images:
        process.env.SUPABASE_IMAGE_BUCKET ||
        "product-images",

    digital:
        process.env.SUPABASE_DIGITAL_BUCKET ||
        "digital-products",
});

export const createProductUploadTicket = async ({
    productId,
    kind,
    contentType,
    size,
}) => {
    if (
        typeof productId !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(productId)
    ) {
        throw new Error("Invalid storage product ID.");
    }

    const file = validateUpload({
        kind,
        contentType,
        size,
    });

    const storage = getStorageClient();
    const buckets = getStorageBuckets();

    const bucket =
        kind === "image"
            ? buckets.images
            : buckets.digital;

    const path =
        `${productId}/${randomUUID()}.${file.extension}`;

    const { data, error } = await storage.storage
        .from(bucket)
        .createSignedUploadUrl(path, {
            upsert: false,
        });

    if (error || !data?.token) {
        throw new Error(
            "Unable to prepare the file upload."
        );
    }

    return {
        bucket,
        path,
        token: data.token,
        contentType: file.contentType,
        size: file.size,
    };
};