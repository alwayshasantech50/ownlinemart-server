import { ObjectId } from "mongodb";

import {
    PRODUCT_COLLECTION,
    PRODUCT_STATUS,
} from "../products/product.constants.js";

import {
    getVerifiedBuyerPurchase,
} from "../orders/buyer-purchase.service.js";

import {
    findAuthUserById,
} from "../auth/auth.service.js";

import {
    reviewError,
    validateReview,
    validateAdminReviewRemoval,
} from "./review.validation.js";
const REVIEW_COLLECTION = "reviews";

const REVIEW_MODERATION_COLLECTION =
    "adminReviewModerationEvents";

const publicProjection = {
    _id: 1,
    buyerName: 1,
    rating: 1,
    comment: 1,
    createdAt: 1,
    updatedAt: 1,
};

const buyerProjection = {
    ...publicProjection,

    orderId: 1,
    productId: 1,
    productName: 1,
    productThumbnail: 1,
    sellerName: 1,
};

const sellerProjection = {
    ...publicProjection,

    productId: 1,
    productName: 1,
    productThumbnail: 1,
};

const adminProjection = {
    ...publicProjection,

    productId: 1,

    productName: 1,

    productThumbnail: 1,

    sellerName: 1,
};

export const ensureReviewIndexes = async (db) => {
    const collection = db.collection(
        REVIEW_COLLECTION
    );

    // A buyer can review each product only once.
    await collection.createIndex(
        {
            buyerId: 1,
            productId: 1,
        },
        {
            name: "one_review_per_buyer_product",

            unique: true,
        }
    );

    await collection.createIndex({
        productId: 1,
        createdAt: -1,
        _id: -1,
    });

    await collection.createIndex({
        buyerId: 1,
        updatedAt: -1,
        _id: -1,
    });

    await collection.createIndex({
        sellerId: 1,
        createdAt: -1,
        _id: -1,
    });

    await collection.createIndex({
        createdAt: -1,
        _id: -1,
    });

    await collection.createIndex({
        rating: 1,
        createdAt: -1,
        _id: -1,
    });

    await db
        .collection(REVIEW_MODERATION_COLLECTION)
        .createIndex({
            reviewId: 1,
            createdAt: -1,
        });
};

const getObjectId = (id) => {
    if (
        typeof id !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(id)
    ) {
        throw reviewError(
            400,
            "Invalid ID."
        );
    }

    return new ObjectId(id);
};

const getPageNumber = (value, fallback, max) => {
    if (value === undefined) {
        return fallback;
    }

    if (
        typeof value !== "string" ||
        !/^\d+$/.test(value) ||
        !Number.isSafeInteger(Number(value)) ||
        Number(value) < 1 ||
        Number(value) > max
    ) {
        throw reviewError(
            400,
            "Invalid pagination value."
        );
    }

    return Number(value);
};

const listReviews = async (
    db,
    filter,
    query,
    projection,
    sortField = "createdAt"
) => {
    const collection = db.collection(
        REVIEW_COLLECTION
    );

    const page = getPageNumber(
        query?.page,
        1,
        10000
    );

    const pageSize = getPageNumber(
        query?.pageSize,
        8,
        24
    );

    const total = await collection
        .countDocuments(filter);

    const totalPages = Math.ceil(
        total / pageSize
    );

    const currentPage = Math.min(
        page,
        Math.max(1, totalPages)
    );

    const reviews = await collection
        .find(
            filter,
            {
                projection,
            }
        )
        .sort({
            [sortField]: -1,
            _id: -1,
        })
        .skip(
            (currentPage - 1) * pageSize
        )
        .limit(pageSize)
        .toArray();

    return {
        reviews,

        pagination: {
            total,

            page: currentPage,

            pageSize,

            totalPages,
        },
    };
};

export const listPublicProductReviews = async (
    db,
    productId,
    query
) => {
    const id = getObjectId(productId);

    const product = await db
        .collection(PRODUCT_COLLECTION)
        .findOne(
            {
                _id: id,

                status: PRODUCT_STATUS.APPROVED,

                deletedAt: {
                    $exists: false,
                },
            },
            {
                projection: {
                    sellerId: 1,
                    categoryId: 1,
                    averageRating: 1,
                    totalReviews: 1,
                },
            }
        );

    if (!product) {
        throw reviewError(
            404,
            "This product is unavailable."
        );
    }

    const [category, seller] = await Promise.all([
        db.collection("categories").findOne(
            {
                _id: product.categoryId,
                active: true,
            },
            {
                projection: {
                    _id: 1,
                },
            }
        ),

        findAuthUserById(
            db,
            product.sellerId
        ),
    ]);

    if (
        !category ||
        seller?.role !== "seller" ||
        seller?.accountStatus !== "active"
    ) {
        throw reviewError(
            404,
            "This product is unavailable."
        );
    }

    const result = await listReviews(
        db,
        {
            productId: id.toString(),
        },
        query,
        publicProjection
    );

    return {
        ...result,

        summary: {
            averageRating:
                product.averageRating || 0,

            totalReviews:
                product.totalReviews || 0,
        },
    };
};

export const listBuyerReviews = async (
    db,
    buyerId,
    query
) => {
    return listReviews(
        db,
        {
            buyerId,
        },
        query,
        buyerProjection,
        "updatedAt"
    );
};

export const listSellerReviews = async (
    db,
    sellerId,
    query
) => {
    return listReviews(
        db,
        {
            sellerId,
        },
        query,
        sellerProjection
    );
};

const getPurchasedProduct = async (
    db,
    purchase,
    session
) => {
    const product = await db
        .collection(PRODUCT_COLLECTION)
        .findOne(
            {
                _id: new ObjectId(
                    purchase.productId
                ),

                sellerId: purchase.sellerId,

                deletedAt: {
                    $exists: false,
                },
            },
            {
                session,

                projection: {
                    name: 1,
                    thumbnail: 1,
                    sellerName: 1,
                },
            }
        );

    if (!product) {
        throw reviewError(
            404,
            "The purchased product is unavailable."
        );
    }

    return product;
};

export const getBuyerPurchaseReview = async (
    db,
    buyerId,
    orderId,
    productId
) => {
    const purchase =
        await getVerifiedBuyerPurchase(
            db,
            buyerId,
            orderId,
            productId
        );

    const product = await getPurchasedProduct(
        db,
        purchase
    );

    const review = await db
        .collection(REVIEW_COLLECTION)
        .findOne(
            {
                buyerId,

                productId:
                    purchase.productId,
            },
            {
                projection: buyerProjection,
            }
        );

    return {
        product,

        review: review || null,
    };
};

// Recalculate the product's actual rating
// inside the review transaction.
const refreshProductRating = async (
    db,
    productId,
    session
) => {
    const [summary] = await db
        .collection(REVIEW_COLLECTION)
        .aggregate(
            [
                {
                    $match: {
                        productId,
                    },
                },
                {
                    $group: {
                        _id: null,

                        totalReviews: {
                            $sum: 1,
                        },

                        averageRating: {
                            $avg: "$rating",
                        },
                    },
                },
            ],
            {
                session,
            }
        )
        .toArray();

    await db
        .collection(PRODUCT_COLLECTION)
        .updateOne(
            {
                _id: new ObjectId(productId),
            },
            {
                $set: {
                    totalReviews:
                        summary?.totalReviews || 0,

                    averageRating:
                        summary?.averageRating || 0,
                },
            },
            {
                session,
            }
        );
};

export const saveBuyerReview = async (
    db,
    buyer,
    orderId,
    productId,
    body
) => {
    const values = validateReview(body);

    // Reuse Set 20's verified-purchase protection.
    const purchase =
        await getVerifiedBuyerPurchase(
            db,
            buyer.id,
            orderId,
            productId
        );

    const account = await findAuthUserById(
        db,
        buyer.id
    );

    if (
        !account ||
        account.role !== "buyer" ||
        account.accountStatus !== "active"
    ) {
        throw reviewError(
            403,
            "Only active Buyers can submit reviews."
        );
    }

    const buyerName =
        typeof account.name === "string" &&
            account.name.trim()
            ? account.name.trim().slice(0, 100)
            : "Verified buyer";

    try {
        return await db.client.withSession(
            async (session) => {
                return session.withTransaction(
                    async () => {
                        const product =
                            await getPurchasedProduct(
                                db,
                                purchase,
                                session
                            );

                        const now = new Date();

                        const review = await db
                            .collection(REVIEW_COLLECTION)
                            .findOneAndUpdate(
                                {
                                    buyerId: buyer.id,

                                    productId:
                                        purchase.productId,
                                },
                                {
                                    $set: {
                                        ...values,

                                        buyerName,

                                        productName:
                                            product.name,

                                        productThumbnail:
                                            product.thumbnail,

                                        sellerName:
                                            product.sellerName,

                                        updatedAt: now,
                                    },

                                    $setOnInsert: {
                                        buyerId: buyer.id,

                                        productId:
                                            purchase.productId,

                                        sellerId:
                                            purchase.sellerId,

                                        orderId:
                                            orderId.toLowerCase(),

                                        createdAt: now,
                                    },
                                },
                                {
                                    session,

                                    upsert: true,

                                    returnDocument: "after",

                                    projection: buyerProjection,
                                }
                            );

                        await refreshProductRating(
                            db,
                            purchase.productId,
                            session
                        );

                        return review;
                    }
                );
            }
        );
    } catch (error) {
        if (error.code === 11000) {
            throw reviewError(
                409,
                "Your review has changed. Please try again."
            );
        }

        throw error;
    }
};

export const deleteBuyerReview = async (
    db,
    buyerId,
    reviewId
) => {
    const id = getObjectId(reviewId);

    return db.client.withSession(
        async (session) => {
            return session.withTransaction(
                async () => {
                    const review = await db
                        .collection(REVIEW_COLLECTION)
                        .findOneAndDelete(
                            {
                                _id: id,

                                buyerId,
                            },
                            {
                                session,

                                projection: {
                                    productId: 1,
                                },
                            }
                        );

                    if (!review) {
                        throw reviewError(
                            404,
                            "This review was not found in your account."
                        );
                    }

                    await refreshProductRating(
                        db,
                        review.productId,
                        session
                    );
                }
            );
        }
    );
};

const getAdminReviewStatistics = async (db) => {
    const groups = await db
        .collection(REVIEW_COLLECTION)
        .aggregate([
            {
                $group: {
                    _id: "$rating",

                    count: {
                        $sum: 1,
                    },
                },
            },
        ])
        .toArray();

    const totalReviews = groups.reduce(
        (total, group) =>
            total + group.count,
        0
    );

    const ratingCounts = [5, 4, 3, 2, 1].map(
        (rating) => ({
            rating,

            count:
                groups.find(
                    (group) =>
                        group._id === rating
                )?.count || 0,
        })
    );

    const ratedReviews = ratingCounts.reduce(
        (total, item) =>
            total + item.count,
        0
    );

    const totalRating = ratingCounts.reduce(
        (total, item) =>
            total + item.rating * item.count,
        0
    );

    return {
        totalReviews,

        averageRating: ratedReviews
            ? totalRating / ratedReviews
            : 0,

        ratingCounts,
    };
};

const escapeReviewSearch = (value) =>
    value.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );

export const listAdminReviews = async (
    db,
    query
) => {
    const search = query?.search ?? "";

    const rating = query?.rating ?? "";

    if (
        typeof search !== "string" ||
        search.length > 100
    ) {
        throw reviewError(
            400,
            "Search must contain at most 100 characters."
        );
    }

    if (
        typeof rating !== "string" ||
        (
            rating !== "" &&
            !["1", "2", "3", "4", "5"].includes(
                rating
            )
        )
    ) {
        throw reviewError(
            400,
            "Invalid review rating filter."
        );
    }

    const filter = {};

    if (search.trim()) {
        const pattern = new RegExp(
            escapeReviewSearch(search.trim()),
            "i"
        );

        filter.$or = [
            { buyerName: pattern },

            { sellerName: pattern },

            { productName: pattern },

            { comment: pattern },
        ];
    }

    if (rating !== "") {
        filter.rating = Number(rating);
    }

    const [result, statistics] =
        await Promise.all([
            listReviews(
                db,
                filter,
                query,
                adminProjection
            ),

            getAdminReviewStatistics(db),
        ]);

    return {
        ...result,

        statistics,
    };
};

export const removeAdminReview = async (
    db,
    administratorId,
    reviewId,
    body
) => {
    const id = getObjectId(reviewId);

    const reason =
        validateAdminReviewRemoval(body);

    return db.client.withSession(
        async (session) => {
            return session.withTransaction(
                async () => {
                    const administrator =
                        await findAuthUserById(
                            db,
                            administratorId,
                            session
                        );

                    if (
                        !administrator ||
                        administrator.role !== "admin" ||
                        administrator.accountStatus !== "active"
                    ) {
                        throw reviewError(
                            403,
                            "Administrator access is required."
                        );
                    }

                    const review = await db
                        .collection(REVIEW_COLLECTION)
                        .findOneAndDelete(
                            {
                                _id: id,
                            },
                            {
                                session,

                                projection: {
                                    productId: 1,

                                    rating: 1,
                                },
                            }
                        );

                    if (!review) {
                        throw reviewError(
                            404,
                            "The selected review was not found."
                        );
                    }

                    // Recalculate the product rating
                    // after removing the review.

                    await refreshProductRating(
                        db,
                        review.productId,
                        session
                    );

                    // Record the moderation activity.

                    await db
                        .collection(
                            REVIEW_MODERATION_COLLECTION
                        )
                        .insertOne(
                            {
                                administratorId,

                                reviewId:
                                    review._id.toString(),

                                productId:
                                    review.productId,

                                rating:
                                    review.rating,

                                reason,

                                createdAt: new Date(),
                            },
                            {
                                session,
                            }
                        );

                    return {
                        reviewId:
                            review._id.toString(),

                        productId:
                            review.productId,

                        reason,
                    };
                }
            );
        }
    );
};