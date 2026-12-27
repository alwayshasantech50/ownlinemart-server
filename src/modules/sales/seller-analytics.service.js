import {
    ORDER_COLLECTION,
    ORDER_CURRENCY,
} from "../orders/order.constants.js";

import {
    PRODUCT_COLLECTION,
    PRODUCT_STATUS,
} from "../products/product.constants.js";

import {
    emptySalesSummary,
    getSellerSalesStages,
    getSalesSummaryStages,
    sellerSaleProjection,
} from "./seller-sales.service.js";

const DHAKA_OFFSET =
    6 * 60 * 60 * 1000;

const getMonthlyPeriod = () => {
    // Calculate months using Bangladesh time,
    // independently of the server's local timezone.
    const now = new Date(
        Date.now() + DHAKA_OFFSET
    );

    const year = now.getUTCFullYear();

    const month = now.getUTCMonth();

    const months = Array.from(
        { length: 6 },
        (_, index) => {
            const date = new Date(
                Date.UTC(
                    year,
                    month - 5 + index,
                    1
                )
            );

            return date
                .toISOString()
                .slice(0, 7);
        }
    );

    return {
        months,

        start: new Date(
            Date.UTC(
                year,
                month - 5,
                1
            ) - DHAKA_OFFSET
        ),

        end: new Date(
            Date.UTC(
                year,
                month + 1,
                1
            ) - DHAKA_OFFSET
        ),
    };
};

export const getSellerOverview = async (
    db,
    sellerId
) => {
    const period = getMonthlyPeriod();

    const [
        salesResults,
        productGroups,
        reviewGroups,
    ] = await Promise.all([
        db.collection(ORDER_COLLECTION)
            .aggregate([
                ...getSellerSalesStages(
                    sellerId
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

                        recentSales: [
                            {
                                $limit: 5,
                            },
                            {
                                $project:
                                    sellerSaleProjection,
                            },
                        ],

                        monthly: [
                            {
                                $match: {
                                    paidAt: {
                                        $gte: period.start,

                                        $lt: period.end,
                                    },
                                },
                            },
                            {
                                $group: {
                                    _id: {
                                        $dateToString: {
                                            format: "%Y-%m",

                                            date: "$paidAt",

                                            timezone:
                                                "Asia/Dhaka",
                                        },
                                    },

                                    totalSales: {
                                        $sum:
                                            "$items.quantity",
                                    },

                                    grossInPaisa: {
                                        $sum:
                                            "$items.grossSaleInPaisa",
                                    },

                                    commissionInPaisa: {
                                        $sum:
                                            "$items.commissionInPaisa",
                                    },

                                    earningsInPaisa: {
                                        $sum:
                                            "$items.sellerEarningsInPaisa",
                                    },
                                },
                            },
                            {
                                $sort: {
                                    _id: 1,
                                },
                            },
                        ],

                        topProducts: [
                            {
                                $group: {
                                    _id:
                                        "$items.productId",

                                    name: {
                                        $first:
                                            "$items.name",
                                    },

                                    thumbnail: {
                                        $first:
                                            "$items.thumbnail",
                                    },

                                    totalSales: {
                                        $sum:
                                            "$items.quantity",
                                    },

                                    grossInPaisa: {
                                        $sum:
                                            "$items.grossSaleInPaisa",
                                    },

                                    earningsInPaisa: {
                                        $sum:
                                            "$items.sellerEarningsInPaisa",
                                    },
                                },
                            },
                            {
                                $sort: {
                                    totalSales: -1,

                                    earningsInPaisa: -1,

                                    _id: 1,
                                },
                            },
                            {
                                $limit: 5,
                            },
                            {
                                $project: {
                                    _id: 0,

                                    productId: "$_id",

                                    name: 1,

                                    thumbnail: 1,

                                    totalSales: 1,

                                    grossInPaisa: 1,

                                    earningsInPaisa: 1,
                                },
                            },
                        ],
                    },
                },
            ])
            .toArray(),

        db.collection(PRODUCT_COLLECTION)
            .aggregate([
                {
                    $match: {
                        sellerId,

                        deletedAt: {
                            $exists: false,
                        },

                        status: {
                            $in: [
                                PRODUCT_STATUS.PENDING,

                                PRODUCT_STATUS.APPROVED,

                                PRODUCT_STATUS.REJECTED,

                                PRODUCT_STATUS.ARCHIVED,
                            ],
                        },
                    },
                },
                {
                    $group: {
                        _id: "$status",

                        count: {
                            $sum: 1,
                        },
                    },
                },
            ])
            .toArray(),

        db.collection("reviews")
            .aggregate([
                {
                    $match: {
                        sellerId,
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
                {
                    $project: {
                        _id: 0,
                    },
                },
            ])
            .toArray(),
    ]);

    const sales = salesResults[0];

    const products = {
        total: 0,

        pending: 0,

        approved: 0,

        rejected: 0,

        archived: 0,
    };

    for (const group of productGroups) {
        products[group._id] = group.count;

        products.total += group.count;
    }

    const monthlyMap = new Map(
        (sales?.monthly || []).map(
            (record) => [
                record._id,
                record,
            ]
        )
    );

    // Include months without sales
    // so the chart never has missing dates.
    const monthly = period.months.map(
        (month) => {
            const record =
                monthlyMap.get(month);

            return {
                month,

                totalSales:
                    record?.totalSales || 0,

                grossInPaisa:
                    record?.grossInPaisa || 0,

                commissionInPaisa:
                    record?.commissionInPaisa || 0,

                earningsInPaisa:
                    record?.earningsInPaisa || 0,
            };
        }
    );

    return {
        currency: ORDER_CURRENCY,

        summary:
            sales?.summary?.[0] ||
            { ...emptySalesSummary },

        products,

        reviews: reviewGroups[0] || {
            totalReviews: 0,

            averageRating: 0,
        },

        monthly,

        recentSales:
            sales?.recentSales || [],

        topProducts:
            sales?.topProducts || [],
    };
};