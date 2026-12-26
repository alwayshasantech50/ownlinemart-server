import {
    MAX_PREVIEW_IMAGES,
    MAX_PRODUCT_PRICE,
} from "./product.constants.js";

import {
    validateUpload,
} from "../storage/storage.validation.js";

export const productError = (statusCode, message) => {
    const error = new Error(message);

    error.statusCode = statusCode;
    error.isOperational = true;

    return error;
};

const validateText = (value, label, min, max) => {
    if (
        typeof value !== "string" ||
        value.trim().length < min ||
        value.trim().length > max
    ) {
        throw productError(
            400,
            `${label} must contain ${min} to ${max} characters.`
        );
    }

    return value.trim();
};

const validatePrice = (value, label) => {
    if (
        typeof value !== "string" ||
        !/^\d+(\.\d{1,2})?$/.test(value)
    ) {
        throw productError(
            400,
            `Please enter a valid ${label}.`
        );
    }

    const amount = Number(value);

    if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        amount > MAX_PRODUCT_PRICE
    ) {
        throw productError(
            400,
            `${label} must be between 0.01 and ${MAX_PRODUCT_PRICE} BDT.`
        );
    }

    return Math.round(amount * 100);
};

const validateFile = (file, kind, slot) => {
    if (!file || typeof file !== "object") {
        throw productError(
            400,
            `Please select a file for ${slot}.`
        );
    }

    const name = validateText(
        file.name,
        "File name",
        1,
        150
    );

    if (/[/\\\u0000-\u001f]/.test(name)) {
        throw productError(
            400,
            "Invalid file name."
        );
    }

    const validated = validateUpload({
        kind,
        contentType: file.contentType,
        size: file.size,
    });

    const extension = name
        .split(".")
        .pop()
        .toLowerCase();

    const matchesExtension =
        extension === validated.extension ||
        (
            validated.extension === "jpg" &&
            extension === "jpeg"
        );

    if (!matchesExtension) {
        throw productError(
            400,
            "The file extension does not match its type."
        );
    }

    return {
        slot,
        kind,
        originalName: name,
        contentType: validated.contentType,
        size: validated.size,
        fileType: validated.extension.toUpperCase(),
    };
};

export const validateProductDetails = (body) => {
    const values = body || {};

    const name = validateText(
        values.name,
        "Product name",
        4,
        100
    );

    const shortDescription = validateText(
        values.shortDescription,
        "Short description",
        20,
        200
    );

    const description = validateText(
        values.description,
        "Full description",
        50,
        5000
    );

    if (
        typeof values.categoryId !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(values.categoryId)
    ) {
        throw productError(
            400,
            "Please select a valid category."
        );
    }

    const priceInPaisa = validatePrice(
        values.price,
        "Regular price"
    );

    const discountPriceInPaisa =
        values.discountPrice === ""
            ? null
            : validatePrice(
                values.discountPrice,
                "Discount price"
            );

    if (
        discountPriceInPaisa !== null &&
        discountPriceInPaisa >= priceInPaisa
    ) {
        throw productError(
            400,
            "Discount price must be lower than regular price."
        );
    }

    if (
        !Array.isArray(values.tags) ||
        values.tags.length < 1 ||
        values.tags.length > 10
    ) {
        throw productError(
            400,
            "Please provide between 1 and 10 tags."
        );
    }

    const tags = [
        ...new Set(
            values.tags.map((tag) =>
                validateText(
                    tag,
                    "Tag",
                    2,
                    35
                ).toLowerCase()
            )
        ),
    ];

    return {
        name,
        shortDescription,
        description,
        categoryId: values.categoryId,
        priceInPaisa,
        discountPriceInPaisa,
        effectivePriceInPaisa:
            discountPriceInPaisa ?? priceInPaisa,
        tags,
    };
};

export const validateProductSubmission = (body) => {
    const values = body || {};

    const details = validateProductDetails(values);

    if (
        !Array.isArray(values.previews) ||
        values.previews.length < 1 ||
        values.previews.length > MAX_PREVIEW_IMAGES
    ) {
        throw productError(
            400,
            "Please upload between 1 and 4 preview images."
        );
    }

    const files = [
        validateFile(
            values.thumbnail,
            "image",
            "thumbnail"
        ),

        ...values.previews.map((file, index) =>
            validateFile(
                file,
                "image",
                `preview-${index}`
            )
        ),

        validateFile(
            values.digitalFile,
            "digital",
            "digital"
        ),
    ];

    return {
        ...details,
        files,
    };
};