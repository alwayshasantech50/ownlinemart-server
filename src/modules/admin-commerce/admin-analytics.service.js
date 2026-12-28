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
    listAdminOrders,
    listAdminPayments,
} from "./admin-commerce.service.js";

const getMonthWindow = () => {
    // Bangladesh standard time: UTC+6.
    const offset = 6 * 60 * 60 * 1000;

    const localNow = new Date(
        Date.now() + offset
    );

    const year = localNow.getUTCFullYear();

    const month = localNow.getUTCMonth();

    const start = new Date(
        Date.UTC(year, month - 5, 1) - offset
    );

    const end = new Date(
        Date.UTC(year, month + 1, 1) - offset
    );

    const months = Array.from(
        { length: 6 },
        (_, index) =>
            new Date(
                Date.UTC(
                    year,
                    month - 5 + index,
                    1
                )
            ).toISOString().slice(0, 7)
    );

    return {
        start,
        end,
        months,
    };
};

const getStatusCounts = async (
    collection,
    statuses
) => {
    const records = await collection.aggregate([
        {
            $group: {
                _id: "$status",

                total: {
                    $sum: 1,
                },
            },
        },
    ]).toArray();

    const counts = Object.fromEntries(
        Object.values(statuses).map(
            (status) => [status, 0]
        )
    );

    for (const record of records) {
        if (
            typeof record._id === "string" &&
            Object.hasOwn(counts, record._id)
        ) {
            counts[record._id] = record.total;
        } else {
            counts.unknown =
                (counts.unknown || 0) +
                record.total;
        }
    }

    return counts;
};

export const getAdminCommerceOverview = async (
    db
) => {
    const orders = db.collection(
        ORDER_COLLECTION
    );

    const payments = db.collection(
        PAYMENT_COLLECTION
    );

    const {
        start,
        end,
        months,
    } = getMonthWindow();

    const [
        revenue,
        orderStatuses,
        paymentStatuses,
        recentOrderResult,
        recentPaymentResult,
    ] = await Promise.all([
        orders.aggregate([
            // Only paid orders may contribute
            // to verified financial totals.
            {
                $match: {
                    status: ORDER_STATUS.PAID,

                    currency: ORDER_CURRENCY,
                },
            },

            // Independently confirm the matching
            // verified sandbox payment record.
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

                                environment: "sandbox",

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

                                verifiedOrders: {
                                    $sum: 1,
                                },

                                totalProductsSold: {
                                    $sum: {
                                        $size: "$items",
                                    },
                                },

                                grossInPaisa: {
                                    $sum: "$totalInPaisa",
                                },

                                platformCommissionInPaisa: {
                                    $sum: "$platformCommissionInPaisa",
                                },

                                sellerEarningsInPaisa: {
                                    $sum: "$sellerEarningsInPaisa",
                                },
                            },
                        },
                    ],

                    monthly: [
                        {
                            $match: {
                                paidAt: {
                                    $gte: start,
                                    $lt: end,
                                },
                            },
                        },

                        {
                            $group: {
                                _id: {
                                    $dateToString: {
                                        format: "%Y-%m",

                                        date: "$paidAt",

                                        timezone: "Asia/Dhaka",
                                    },
                                },

                                verifiedOrders: {
                                    $sum: 1,
                                },

                                grossInPaisa: {
                                    $sum: "$totalInPaisa",
                                },

                                platformCommissionInPaisa: {
                                    $sum: "$platformCommissionInPaisa",
                                },

                                sellerEarningsInPaisa: {
                                    $sum: "$sellerEarningsInPaisa",
                                },
                            },
                        },
                    ],
                },
            },
        ]).toArray(),

        getStatusCounts(
            orders,
            ORDER_STATUS
        ),

        getStatusCounts(
            payments,
            PAYMENT_STATUS
        ),

        listAdminOrders(
            db,
            {
                page: "1",
                pageSize: "5",
            }
        ),

        listAdminPayments(
            db,
            {
                page: "1",
                pageSize: "5",
            }
        ),
    ]);

    const analytics = revenue[0];

    const summary = analytics?.summary?.[0];

    const monthlyRecords =
        analytics?.monthly || [];

    // Include months that had no sales.
    const monthly = months.map((month) => {
        const record = monthlyRecords.find(
            (item) => item._id === month
        );

        return {
            month,

            verifiedOrders:
                record?.verifiedOrders || 0,

            grossInPaisa:
                record?.grossInPaisa || 0,

            platformCommissionInPaisa:
                record?.platformCommissionInPaisa || 0,

            sellerEarningsInPaisa:
                record?.sellerEarningsInPaisa || 0,
        };
    });

    return {
        currency: ORDER_CURRENCY,

        revenueEnvironment: "sandbox",

        summary: {
            totalOrders: Object.values(
                orderStatuses
            ).reduce(
                (total, count) => total + count,
                0
            ),

            totalPayments: Object.values(
                paymentStatuses
            ).reduce(
                (total, count) => total + count,
                0
            ),

            verifiedOrders:
                summary?.verifiedOrders || 0,

            totalProductsSold:
                summary?.totalProductsSold || 0,

            grossInPaisa:
                summary?.grossInPaisa || 0,

            platformCommissionInPaisa:
                summary?.platformCommissionInPaisa || 0,

            sellerEarningsInPaisa:
                summary?.sellerEarningsInPaisa || 0,

            reviewRequiredPayments:
                paymentStatuses[
                PAYMENT_STATUS.REVIEW_REQUIRED
                ] || 0,
        },

        orderStatuses,

        paymentStatuses,

        monthly,

        recentOrders:
            recentOrderResult.orders,

        recentPayments:
            recentPaymentResult.payments,
    };
};