import {
    getStorageClient,
} from "../../config/storage.js";

import {
    productError,
} from "./product.validation.js";

const normalizeType = (type) => {
    const value = String(type || "")
        .split(";")[0]
        .trim()
        .toLowerCase();

    return value === "application/x-zip-compressed"
        ? "application/zip"
        : value;
};

const matchesFileSignature = (buffer, type) => {
    switch (normalizeType(type)) {
        case "application/pdf":
            return buffer
                .subarray(0, 5)
                .toString() === "%PDF-";

        case "application/zip":
            return [
                "504b0304",
                "504b0506",
                "504b0708",
            ].includes(
                buffer.subarray(0, 4).toString("hex")
            );

        case "image/png":
            return (
                buffer.subarray(0, 8).toString("hex") ===
                "89504e470d0a1a0a"
            );

        case "image/jpeg":
            return (
                buffer.subarray(0, 3).toString("hex") ===
                "ffd8ff"
            );

        case "image/webp":
            return (
                buffer.subarray(0, 4).toString() === "RIFF" &&
                buffer.subarray(8, 12).toString() === "WEBP"
            );

        default:
            return false;
    }
};

export const verifyStoredFile = async (file) => {
    const supabase = getStorageClient();

    const bucket = supabase.storage.from(
        file.bucket
    );

    const { data, error } = await bucket.info(
        file.storageKey
    );

    if (error || !data) {
        throw productError(
            409,
            `${file.originalName} has not been uploaded successfully.`
        );
    }

    const actualSize = Number(
        data.size ?? data.metadata?.size
    );

    const actualType = normalizeType(
        data.contentType ??
        data.content_type ??
        data.metadata?.mimetype
    );

    if (
        actualSize !== file.size ||
        actualType !== normalizeType(file.contentType)
    ) {
        throw productError(
            400,
            `${file.originalName} does not match the declared file information.`
        );
    }

    const {
        data: signedData,
        error: signedError,
    } = await bucket.createSignedUrl(
        file.storageKey,
        60
    );

    if (signedError || !signedData?.signedUrl) {
        throw new Error(
            "Unable to verify stored file."
        );
    }

    const response = await fetch(
        signedData.signedUrl,
        {
            headers: {
                Range: "bytes=0-15",
            },
            signal: AbortSignal.timeout(30000),
        }
    );

    if (!response.ok) {
        throw new Error(
            "Unable to inspect uploaded file."
        );
    }

    const buffer = Buffer.from(
        await response.arrayBuffer()
    );

    if (
        !matchesFileSignature(
            buffer,
            file.contentType
        )
    ) {
        throw productError(
            400,
            `${file.originalName} has an invalid file format.`
        );
    }

    return true;
};

export const getProductImageURL = (file) => {
    const supabase = getStorageClient();

    const { data } = supabase.storage
        .from(file.bucket)
        .getPublicUrl(file.storageKey);

    return data.publicUrl;
};