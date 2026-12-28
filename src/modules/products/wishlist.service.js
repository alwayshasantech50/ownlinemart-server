import { ObjectId } from "mongodb";

import {
    PRODUCT_COLLECTION,
} from "./product.constants.js";

import {
    productError,
} from "./product.validation.js";

import {
    publicProjection,
    getPublicProduct,
    getActiveCategories,
    getPublicMarketplaceScope,
} from "./public-product.service.js";

const WISHLIST_COLLECTION = "wishlists";

const MAX_WISHLIST_ITEMS = 50;

const normalizeProductId = (id) => {
    if (
        typeof id !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(id)
    ) {
        throw productError(
            400,
            "Invalid product ID."
        );
    }

    return id.toLowerCase();
};

export const getBuyerWishlist = async (
    db,
    buyerId
) => {
    const wishlist = await db
        .collection(WISHLIST_COLLECTION)
        .findOne(
            {
                _id: buyerId,
            },
            {
                projection: {
                    productIds: 1,
                },
            }
        );

    const productIds =
        wishlist?.productIds || [];

    if (productIds.length === 0) {
        return {
            productIds: [],

            products: [],

            unavailableIds: [],

            totalSaved: 0,
        };
    }

    const categories =
        await getActiveCategories(db);

    const { filter } =
        await getPublicMarketplaceScope(
            db,
            categories
        );

    const products = await db
        .collection(PRODUCT_COLLECTION)
        .find(
            {
                ...filter,

                _id: {
                    $in: productIds.map(
                        (id) => new ObjectId(id)
                    ),
                },
            },
            {
                projection: publicProjection,
            }
        )
        .toArray();

    const productMap = new Map(
        products.map(
            (product) => [
                product._id.toString(),
                product,
            ]
        )
    );

    // Preserve the order in which products
    // were added to the wishlist.

    const availableProducts = productIds
        .map((id) => productMap.get(id))
        .filter(Boolean);

    const unavailableIds = productIds.filter(
        (id) => !productMap.has(id)
    );

    return {
        productIds,

        products: availableProducts,

        unavailableIds,

        totalSaved: productIds.length,
    };
};

export const saveWishlistProduct = async (
    db,
    buyerId,
    id
) => {
    const productId = normalizeProductId(id);

    // Verify that the product is publicly
    // available before allowing it to be saved.

    await getPublicProduct(
        db,
        productId
    );

    const collection =
        db.collection(WISHLIST_COLLECTION);

    const now = new Date();

    // Create the buyer's wishlist if it
    // does not already exist.

    try {
        await collection.updateOne(
            {
                _id: buyerId,
            },
            {
                $setOnInsert: {
                    productIds: [],

                    createdAt: now,

                    updatedAt: now,
                },
            },
            {
                upsert: true,
            }
        );
    } catch (error) {
        if (error.code !== 11000) {
            throw error;
        }
    }

    // Add the product only if it is not
    // already saved and the list is not full.

    const result =
        await collection.updateOne(
            {
                _id: buyerId,

                productIds: {
                    $ne: productId,
                },

                [`productIds.${MAX_WISHLIST_ITEMS - 1}`]: {
                    $exists: false,
                },
            },
            {
                $push: {
                    productIds: {
                        $each: [productId],

                        $position: 0,
                    },
                },

                $set: {
                    updatedAt: now,
                },
            }
        );

    if (result.modifiedCount !== 1) {
        const current =
            await collection.findOne(
                {
                    _id: buyerId,
                },
                {
                    projection: {
                        productIds: 1,
                    },
                }
            );

        if (
            current?.productIds.includes(
                productId
            )
        ) {
            return {
                productId,
                saved: true,
            };
        }

        throw productError(
            409,
            "Your wishlist can contain up to 50 products."
        );
    }

    return {
        productId,

        saved: true,
    };
};

export const removeWishlistProduct = async (
    db,
    buyerId,
    id
) => {
    const productId =
        normalizeProductId(id);

    await db
        .collection(WISHLIST_COLLECTION)
        .updateOne(
            {
                _id: buyerId,

                productIds: productId,
            },
            {
                $pull: {
                    productIds: productId,
                },

                $set: {
                    updatedAt: new Date(),
                },
            }
        );

    return {
        productId,

        saved: false,
    };
};