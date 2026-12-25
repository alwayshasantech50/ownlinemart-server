const createCategoryError = (statusCode, message) => {
    const error = new Error(message);

    error.statusCode = statusCode;
    error.isOperational = true;

    return error;
};

export const validateCategory = (body) => {
    const { name, description } = body || {};

    if (
        typeof name !== "string" ||
        name.trim().length < 3 ||
        name.trim().length > 60
    ) {
        throw createCategoryError(
            400,
            "Category name must contain 3 to 60 characters."
        );
    }

    if (
        typeof description !== "string" ||
        description.trim().length < 10 ||
        description.trim().length > 250
    ) {
        throw createCategoryError(
            400,
            "Description must contain 10 to 250 characters."
        );
    }

    const slug = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

    if (!slug) {
        throw createCategoryError(
            400,
            "Please enter a valid category name."
        );
    }

    return {
        name: name.trim(),
        slug,
        description: description.trim(),
    };
};

export const validateCategoryStatus = (body) => {
    if (typeof body?.active !== "boolean") {
        throw createCategoryError(
            400,
            "Category status must be true or false."
        );
    }

    return body.active;
};