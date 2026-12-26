export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

export const MAX_DIGITAL_FILE_SIZE =
    20 * 1024 * 1024;

export const IMAGE_TYPES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
};

export const DIGITAL_FILE_TYPES = {
    "application/zip": "zip",
    "application/x-zip-compressed": "zip",
    "application/pdf": "pdf",
    ...IMAGE_TYPES,
};