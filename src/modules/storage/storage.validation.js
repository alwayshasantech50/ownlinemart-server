import {
    MAX_IMAGE_SIZE,
    MAX_DIGITAL_FILE_SIZE,
    IMAGE_TYPES,
    DIGITAL_FILE_TYPES,
} from "./storage.constants.js";

const invalidFile = (message) => {
    const error = new Error(message);

    error.statusCode = 400;
    error.isOperational = true;

    return error;
};

export const validateUpload = ({
    kind,
    contentType,
    size,
}) => {
    if (!["image", "digital"].includes(kind)) {
        throw invalidFile("Invalid upload category.");
    }

    const allowedTypes =
        kind === "image"
            ? IMAGE_TYPES
            : DIGITAL_FILE_TYPES;

    const maximumSize =
        kind === "image"
            ? MAX_IMAGE_SIZE
            : MAX_DIGITAL_FILE_SIZE;

    if (
        typeof contentType !== "string" ||
        !Object.hasOwn(allowedTypes, contentType)
    ) {
        throw invalidFile("Unsupported file type.");
    }

    if (
        !Number.isInteger(size) ||
        size <= 0 ||
        size > maximumSize
    ) {
        throw invalidFile(
            kind === "image"
                ? "Image size must not exceed 5 MB."
                : "Digital file size must not exceed 20 MB."
        );
    }

    return {
        extension: allowedTypes[contentType],
        contentType,
        size,
    };
};