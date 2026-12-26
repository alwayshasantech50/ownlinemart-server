import { ObjectId } from "mongodb";

import {
    PRODUCT_COLLECTION,
    PRODUCT_STATUS,
    PRODUCT_CURRENCY,
} from "./product.constants.js";

import {
    productError,
} from "./product.validation.js";

import {
    findAuthUserById,
} from "../auth/auth.service.js";

const MAX_CART_ITEMS = 20;

export const getCartQuote = async (
    db,
    body
) => {
    const productIds = body?.productIds;

    if (
        !Array.isArray(productIds) ||
        productIds.length > MAX_CART_ITEMS
    ) {
        throw productError(
            400,
            "A cart can contain up to 20 products."
        );
    }

    for (const id of productIds) {
        if (
            typeof id !== "string" ||
            !/^[a-fA-F0-9]{24}$/.test(id)
        ) {
            throw productError(
                400,
                "Invalid product ID in the cart."
            );
        }
    }

    const uniqueIds = [
        ...new Set(
            productIds.map(
                (id) => id.toLowerCase()
            )
        ),
    ];

    const categories = await db
        .collection("categories")
        .find(
            { active: true },
            { projection: { _id: 1 } }
        )
        .toArray();

    const products = await db
        .collection(PRODUCT_COLLECTION)
        .find(
            {
                _id: {
                    $in: uniqueIds.map(
                        (id) => new ObjectId(id)
                    ),
                },

                status: PRODUCT_STATUS.APPROVED,

                deletedAt: {
                    $exists: false,
                },

                categoryId: {
                    $in: categories.map(
                        (category) => category._id
                    ),
                },

                currency: PRODUCT_CURRENCY,
            },
            {
                projection: {
                    name: 1,
                    thumbnail: 1,
                    categoryName: 1,
                    sellerId: 1,
                    sellerName: 1,
                    priceInPaisa: 1,
                    effectivePriceInPaisa: 1,
                    fileType: 1,
                },
            }
        )
        .toArray();

    const sellerIds = [
        ...new Set(
            products.map(
                (product) => product.sellerId
            )
        ),
    ];

    const sellers = await Promise.all(
        sellerIds.map(
            async (sellerId) => {
                const seller =
                    await findAuthUserById(
                        db,
                        sellerId
                    );

                return {
                    id: sellerId,

                    active:
                        seller?.role === "seller" &&
                        seller?.accountStatus === "active",
                };
            }
        )
    );

    const activeSellers = new Set(
        sellers
            .filter((seller) => seller.active)
            .map((seller) => seller.id)
    );

    const items = [];
    const unavailableIds = [];

    for (const id of uniqueIds) {
        const product = products.find(
            (item) =>
                item._id.toString() === id
        );

        if (
            !product ||
            !activeSellers.has(product.sellerId)
        ) {
            unavailableIds.push(id);
            continue;
        }

        const regularPrice = product.priceInPaisa;

        const sellingPrice =
            product.effectivePriceInPaisa;

        if (
            !Number.isSafeInteger(regularPrice) ||
            !Number.isSafeInteger(sellingPrice) ||
            sellingPrice <= 0 ||
            regularPrice < sellingPrice
        ) {
            unavailableIds.push(id);
            continue;
        }

        items.push({
            productId: id,

            name: product.name,

            thumbnail: product.thumbnail,

            categoryName: product.categoryName,

            sellerId: product.sellerId,

            sellerName: product.sellerName,

            fileType: product.fileType,

            priceInPaisa: regularPrice,

            effectivePriceInPaisa: sellingPrice,

            discountInPaisa:
                regularPrice - sellingPrice,
        });
    }

    const subtotal = items.reduce(
        (total, product) =>
            total + product.priceInPaisa,
        0
    );

    const discount = items.reduce(
        (total, product) =>
            total + product.discountInPaisa,
        0
    );

    return {
        items,

        unavailableIds,

        summary: {
            totalItems: items.length,

            subtotalInPaisa: subtotal,

            discountInPaisa: discount,

            totalInPaisa: subtotal - discount,

            currency: PRODUCT_CURRENCY,
        },
    };
};