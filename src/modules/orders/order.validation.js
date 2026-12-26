import {
    MAX_ORDER_ITEMS,
} from "./order.constants.js";

export const orderError = (
    statusCode,
    message
) => {
    const error = new Error(message);

    error.statusCode = statusCode;
    error.isOperational = true;

    return error;
};

const validateText = (
    value,
    label,
    min,
    max
) => {
    if (
        typeof value !== "string" ||
        value.trim().length < min ||
        value.trim().length > max
    ) {
        throw orderError(
            400,
            `${label} must contain ${min} to ${max} characters.`
        );
    }

    return value.trim();
};

export const validateCheckout = (body) => {
    const {
        productIds,
        expectedTotalInPaisa,
        billing,
    } = body || {};

    if (
        !Array.isArray(productIds) ||
        productIds.length === 0 ||
        productIds.length > MAX_ORDER_ITEMS
    ) {
        throw orderError(
            400,
            "Please select between 1 and 20 products."
        );
    }

    for (const id of productIds) {
        if (
            typeof id !== "string" ||
            !/^[a-fA-F0-9]{24}$/.test(id)
        ) {
            throw orderError(
                400,
                "Invalid product ID."
            );
        }
    }

    const ids = [
        ...new Set(
            productIds.map(
                (id) => id.toLowerCase()
            )
        ),
    ];

    if (
        !Number.isSafeInteger(expectedTotalInPaisa) ||
        expectedTotalInPaisa <= 0
    ) {
        throw orderError(
            400,
            "Invalid expected order amount."
        );
    }

    const phone = validateText(
        billing?.phone,
        "Phone number",
        7,
        20
    );

    if (!/^\+?[0-9 ()-]+$/.test(phone)) {
        throw orderError(
            400,
            "Please enter a valid phone number."
        );
    }

    return {
        productIds: ids,

        expectedTotalInPaisa,

        billing: {
            phone,

            address: validateText(
                billing?.address,
                "Address",
                3,
                50
            ),

            city: validateText(
                billing?.city,
                "City",
                2,
                50
            ),

            state: validateText(
                billing?.state,
                "State or division",
                2,
                50
            ),

            postcode: validateText(
                billing?.postcode,
                "Postal code",
                2,
                30
            ),

            country: validateText(
                billing?.country,
                "Country",
                2,
                50
            ),
        },
    };
};