import {
    ORDER_COLLECTION,
    ORDER_STATUS,
    ORDER_CURRENCY,
} from "./order.constants.js";

import {
    PAYMENT_COLLECTION,
    PAYMENT_STATUS,
} from "../payments/payment.constants.js";

export const getBuyerOverview = async (
    db,
    buyerId
) => {
    const orders = db.collection(
        ORDER_COLLECTION
    );

    const [analytics, totalReviews, activeOrder] =
        await Promise.all([
            orders.aggregate([
                {
                    $match: {
                        buyerId,

                        status: ORDER_STATUS.PAID,

                        currency: ORDER_CURRENCY,
                    },
                },

                // Confirm that each paid order has
                // a matching verified payment.
                {
                    $lookup: {
                        from: PAYMENT_COLLECTION,

                        let: {
                            orderId: "$_id",
                            buyerId: "$buyerId",
                            transactionId: "$transactionId",
                            amount: "$totalInPaisa",
                            currency: "$currency",
                        },

                        pipeline: [
                            {
                                $match: {
                                    status: PAYMENT_STATUS.VERIFIED,

                                    $expr: {
                                        $and: [
                                            {
                                                $eq: [
                                                    "$orderId",
                                                    "$$orderId",
                                                ],
                                            },
                                            {
                                                $eq: [
                                                    "$buyerId",
                                                    "$$buyerId",
                                                ],
                                            },
                                            {
                                                $eq: [
                                                    "$transactionId",
                                                    "$$transactionId",
                                                ],
                                            },
                                            {
                                                $eq: [
                                                    "$amountInPaisa",
                                                    "$$amount",
                                                ],
                                            },
                                            {
                                                $eq: [
                                                    "$currency",
                                                    "$$currency",
                                                ],
                                            },
                                        ],
                                    },
                                },
                            },

                            {
                                $limit: 1,
                            },

                            {
                                $project: {
                                    _id: 1,
                                },
                            },
                        ],

                        as: "verifiedPayment",
                    },
                },

                {
                    $match: {
                        "verifiedPayment.0": {
                            $exists: true,
                        },
                    },
                },

                {
                    $facet: {
                        summary: [
                            {
                                $group: {
                                    _id: null,

                                    totalOrders: {
                                        $sum: 1,
                                    },

                                    totalSpentInPaisa: {
                                        $sum: "$totalInPaisa",
                                    },
                                },
                            },
                        ],

                        purchasedProducts: [
                            {
                                $unwind: "$items",
                            },

                            {
                                $group: {
                                    _id: "$items.productId",
                                },
                            },

                            {
                                $count: "total",
                            },
                        ],

                        recentPurchases: [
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
                                $limit: 5,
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

                        recentOrders: [
                            {
                                $sort: {
                                    paidAt: -1,
                                    _id: -1,
                                },
                            },

                            {
                                $limit: 5,
                            },

                            {
                                $project: {
                                    _id: 0,

                                    orderId: {
                                        $toString: "$_id",
                                    },

                                    transactionId: 1,

                                    status: 1,

                                    totalInPaisa: 1,

                                    currency: 1,

                                    paidAt: 1,

                                    totalProducts: {
                                        $size: "$items",
                                    },
                                },
                            },
                        ],
                    },
                },
            ]).toArray(),

            db.collection("reviews").countDocuments({
                buyerId,

                deletedAt: null,
            }),

            orders.findOne(
                {
                    buyerId,
                    activeCheckout: true,
                },
                {
                    projection: {
                        _id: 1,
                        status: 1,
                        totalInPaisa: 1,
                        currency: 1,
                        createdAt: 1,
                    },
                }
            ),
        ]);

    const result = analytics[0];

    const summary = result?.summary?.[0];

    const purchasedProducts =
        result?.purchasedProducts?.[0];

    return {
        currency: ORDER_CURRENCY,

        summary: {
            totalOrders:
                summary?.totalOrders || 0,

            totalSpentInPaisa:
                summary?.totalSpentInPaisa || 0,

            totalPurchasedProducts:
                purchasedProducts?.total || 0,

            totalReviews,
        },

        recentPurchases:
            result?.recentPurchases || [],

        recentOrders:
            result?.recentOrders || [],

        activeCheckout: activeOrder
            ? {
                orderId:
                    activeOrder._id.toString(),

                status:
                    activeOrder.status,

                totalInPaisa:
                    activeOrder.totalInPaisa,

                currency:
                    activeOrder.currency,

                createdAt:
                    activeOrder.createdAt,
            }
            : null,
    };
};