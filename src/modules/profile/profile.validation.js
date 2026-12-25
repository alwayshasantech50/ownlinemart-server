import { createApiError } from "../../utils/apiError.js";

const allowedFields = [
    "name",
    "image",
    "phone",
    "bio",
];

export const validateProfile = (body) => {
    if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body)
    ) {
        throw createApiError(
            400,
            "Invalid profile information."
        );
    }

    const fields = Object.keys(body);

    if (!fields.length) {
        throw createApiError(
            400,
            "Please provide information to update."
        );
    }

    if (
        fields.some(
            (field) => !allowedFields.includes(field)
        )
    ) {
        throw createApiError(
            400,
            "One or more profile fields cannot be modified."
        );
    }

    const updates = {};

    for (const field of fields) {
        if (typeof body[field] !== "string") {
            throw createApiError(
                400,
                `Invalid ${field} value.`
            );
        }

        const value = body[field].trim();

        if (field === "name") {
            if (
                value.length < 2 ||
                value.length > 80 ||
                /[\r\n\t]/.test(value)
            ) {
                throw createApiError(
                    400,
                    "Name must contain between 2 and 80 characters."
                );
            }
        }

        if (field === "image" && value) {
            if (value.length > 2048) {
                throw createApiError(
                    400,
                    "Profile photo URL is too long."
                );
            }

            try {
                const imageURL = new URL(value);

                if (
                    imageURL.protocol !== "https:" ||
                    imageURL.username ||
                    imageURL.password
                ) {
                    throw new Error("Invalid image URL.");
                }
            } catch {
                throw createApiError(
                    400,
                    "Please provide a valid HTTPS image URL."
                );
            }
        }

        if (field === "phone" && value) {
            const digits = value.replace(/\D/g, "");

            if (
                value.length > 25 ||
                !/^\+?[0-9(). -]+$/.test(value) ||
                digits.length < 7 ||
                digits.length > 15
            ) {
                throw createApiError(
                    400,
                    "Please enter a valid phone number."
                );
            }
        }

        if (field === "bio" && value.length > 500) {
            throw createApiError(
                400,
                "Bio cannot exceed 500 characters."
            );
        }

        updates[field] = value;
    }

    return updates;
};