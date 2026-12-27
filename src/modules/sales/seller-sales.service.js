import {
    ORDER_COLLECTION,
    ORDER_STATUS,
    ORDER_CURRENCY,
} from "../orders/order.constants.js";

import {
    PAYMENT_COLLECTION,
    PAYMENT_STATUS,
} from "../payments/payment.constants.js";

import {
    orderError,
} from "../orders/order.validation.js";

export const emptySalesSummary = {
    totalOrders: 0,

    totalSales: 0,

    grossInPaisa: 0,

    commissionInPaisa: 0,

    earningsInPaisa: 0,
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
        throw orderError(
            400,
            "Invalid pagination value."
        );
    }

    return Number(value);
};

// Return only verified paid order items
// belonging to the authenticated seller.
export const getSellerSalesStages = (
    sellerId,
    dateFilter = {}
) => [
        {
            $match: {
                ...dateFilter,

                status: ORDER_STATUS.PAID,

                currency: ORDER_CURRENCY,

                "items.sellerId": sellerId,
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
                            status: PAYMENT_STATUS.VERIFIED,
                        },
                    },
                    {
                        $project: {
                            _id: 0,
                            buyerId: 1,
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
                                "$buyerId",
                                "$verifiedPayment.buyerId",
                            ],
                        },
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
        {
            $unwind: "$items",
        },
        {
            $match: {
                "items.sellerId": sellerId,
            },
        },
    ];

// Group by order first to calculate
// the number of unique seller orders.
export const getSalesSummaryStages = () => [
    {
        $group: {
            _id: "$_id",

            totalSales: {
                $sum: "$items.quantity",
            },

            grossInPaisa: {
                $sum: "$items.grossSaleInPaisa",
            },

            commissionInPaisa: {
                $sum: "$items.commissionInPaisa",
            },

            earningsInPaisa: {
                $sum: "$items.sellerEarningsInPaisa",
            },
        },
    },
    {
        $group: {
            _id: null,

            totalOrders: {
                $sum: 1,
            },

            totalSales: {
                $sum: "$totalSales",
            },

            grossInPaisa: {
                $sum: "$grossInPaisa",
            },

            commissionInPaisa: {
                $sum: "$commissionInPaisa",
            },

            earningsInPaisa: {
                $sum: "$earningsInPaisa",
            },
        },
    },
    {
        $project: {
            _id: 0,
        },
    },
];

export const sellerSaleProjection = {
    _id: 0,

    orderId: {
        $toString: "$_id",
    },

    productId:
        "$items.productId",

    productName:
        "$items.name",

    thumbnail:
        "$items.thumbnail",

    categoryName:
        "$items.categoryName",

    quantity:
        "$items.quantity",

    grossInPaisa:
        "$items.grossSaleInPaisa",

    commissionInPaisa:
        "$items.commissionInPaisa",

    earningsInPaisa:
        "$items.sellerEarningsInPaisa",

    currency: 1,

    paidAt: 1,
};

export const listSellerSales = async (
    db,
    sellerId,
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

    const period = query.period ?? "all";

    if (
        !["all", "7", "30", "90"].includes(
            period
        )
    ) {
        throw orderError(
            400,
            "Invalid sales period."
        );
    }

    const dateFilter = {};

    if (period !== "all") {
        dateFilter.paidAt = {
            $gte: new Date(
                Date.now() -
                Number(period) *
                24 * 60 * 60 * 1000
            ),
        };
    }

    const [result] = await db
        .collection(ORDER_COLLECTION)
        .aggregate([
            ...getSellerSalesStages(
                sellerId,
                dateFilter
            ),

            {
                $sort: {
                    paidAt: -1,
                    _id: -1,
                    "items.productId": 1,
                },
            },
            {
                $facet: {
                    summary:
                        getSalesSummaryStages(),

                    metadata: [
                        {
                            $count: "total",
                        },
                    ],

                    sales: [
                        {
                            $skip:
                                (page - 1) * pageSize,
                        },
                        {
                            $limit: pageSize,
                        },
                        {
                            $project:
                                sellerSaleProjection,
                        },
                    ],
                },
            },
        ])
        .toArray();

    const total =
        result?.metadata?.[0]?.total || 0;

    return {
        sales: result?.sales || [],

        summary:
            result?.summary?.[0] ||
            { ...emptySalesSummary },

        currency: ORDER_CURRENCY,

        period,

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