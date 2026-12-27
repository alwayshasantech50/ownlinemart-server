import { ObjectId } from "mongodb";

import {
    ORDER_COLLECTION,
    ORDER_STATUS,
} from "./order.constants.js";

import {
    orderError,
} from "./order.validation.js";

import {
    PAYMENT_COLLECTION,
    PAYMENT_STATUS,
} from "../payments/payment.constants.js";

import {
    PRODUCT_COLLECTION,
} from "../products/product.constants.js";

const isValidId = (value) =>
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value);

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
        throw orderError(
            400,
            "Invalid pagination value."
        );
    }

    return Number(value);
};

// Require a paid order and its matching verified payment.
const getVerifiedOrderStages = (
    buyerId,
    filter = {}
) => [
        {
            $match: {
                ...filter,

                buyerId,

                status: ORDER_STATUS.PAID,
            },
        },
        {
            $lookup: {
                from: PAYMENT_COLLECTION,

                localField: "_id",

                foreignField: "orderId",

                pipeline: [
                    {
                        $match: {
                            buyerId,

                            status: PAYMENT_STATUS.VERIFIED,
                        },
                    },
                    {
                        $project: {
                            _id: 0,
                            transactionId: 1,
                            amountInPaisa: 1,
                            currency: 1,
                        },
                    },
                ],

                as: "verifiedPayment",
            },
        },
        {
            $unwind: "$verifiedPayment",
        },
        {
            $match: {
                $expr: {
                    $and: [
                        {
                            $eq: [
                                "$transactionId",
                                "$verifiedPayment.transactionId",
                            ],
                        },
                        {
                            $eq: [
                                "$totalInPaisa",
                                "$verifiedPayment.amountInPaisa",
                            ],
                        },
                        {
                            $eq: [
                                "$currency",
                                "$verifiedPayment.currency",
                            ],
                        },
                    ],
                },
            },
        },
    ];

export const hasDigitalFile = (product) => {
    const file = product?.digitalFile;

    return Boolean(
        file &&
        typeof file.bucket === "string" &&
        file.bucket.length > 0 &&
        typeof file.storageKey === "string" &&
        file.storageKey.length > 0
    );
};

export const listBuyerPurchases = async (
    db,
    buyerId,
    query = {}
) => {
    const page = getPageNumber(
        query.page,
        1,
        10000
    );

    const pageSize = getPageNumber(
        query.pageSize,
        8,
        24
    );

    const [result] = await db
        .collection(ORDER_COLLECTION)
        .aggregate([
            ...getVerifiedOrderStages(buyerId),

            {
                $unwind: "$items",
            },
            {
                $sort: {
                    paidAt: -1,
                    _id: -1,
                    "items.productId": 1,
                },
            },
            {
                $facet: {
                    metadata: [
                        {
                            $count: "total",
                        },
                    ],

                    purchases: [
                        {
                            $skip:
                                (page - 1) * pageSize,
                        },
                        {
                            $limit: pageSize,
                        },
                        {
                            $project: {
                                _id: 0,

                                orderId: {
                                    $toString: "$_id",
                                },

                                productId:
                                    "$items.productId",

                                name:
                                    "$items.name",

                                thumbnail:
                                    "$items.thumbnail",

                                categoryName:
                                    "$items.categoryName",

                                sellerId:
                                    "$items.sellerId",

                                sellerName:
                                    "$items.sellerName",

                                fileType:
                                    "$items.fileType",

                                priceInPaisa:
                                    "$items.effectivePriceInPaisa",

                                currency: 1,

                                purchasedAt: "$paidAt",
                            },
                        },
                    ],
                },
            },
        ])
        .toArray();

    const purchases =
        result?.purchases || [];

    const total =
        result?.metadata?.[0]?.total || 0;

    const productIds = [
        ...new Set(
            purchases
                .map((item) => item.productId)
                .filter(isValidId)
        ),
    ];

    const products = await db
        .collection(PRODUCT_COLLECTION)
        .find(
            {
                _id: {
                    $in: productIds.map(
                        (id) => new ObjectId(id)
                    ),
                },

                deletedAt: {
                    $exists: false,
                },
            },
            {
                projection: {
                    sellerId: 1,
                    fileSize: 1,
                    digitalFile: 1,
                },
            }
        )
        .toArray();

    const productMap = new Map(
        products.map((product) => [
            product._id.toString(),
            product,
        ])
    );

    const items = purchases.map((purchase) => {
        const product = productMap.get(
            purchase.productId
        );

        const downloadAvailable =
            product?.sellerId === purchase.sellerId &&
            hasDigitalFile(product);

        return {
            ...purchase,

            fileSize: downloadAvailable
                ? product.fileSize ??
                product.digitalFile.size ??
                null
                : null,

            downloadAvailable,
        };
    });

    return {
        purchases: items,

        pagination: {
            total,
            page,
            pageSize,

            totalPages: Math.ceil(
                total / pageSize
            ),
        },
    };
};

export const getVerifiedBuyerPurchase = async (
    db,
    buyerId,
    orderId,
    productId
) => {
    if (
        !isValidId(orderId) ||
        !isValidId(productId)
    ) {
        throw orderError(
            400,
            "Invalid order or product ID."
        );
    }

    const normalizedProductId =
        productId.toLowerCase();

    const [purchase] = await db
        .collection(ORDER_COLLECTION)
        .aggregate([
            ...getVerifiedOrderStages(
                buyerId,
                {
                    _id: new ObjectId(orderId),

                    "items.productId":
                        normalizedProductId,
                }
            ),
            {
                $unwind: "$items",
            },
            {
                $match: {
                    "items.productId":
                        normalizedProductId,
                },
            },
            {
                $project: {
                    _id: 0,

                    productId:
                        "$items.productId",

                    sellerId:
                        "$items.sellerId",
                },
            },
            {
                $limit: 1,
            },
        ])
        .toArray();

    if (!purchase) {
        throw orderError(
            404,
            "This verified purchase was not found in your account."
        );
    }

    return purchase;
};