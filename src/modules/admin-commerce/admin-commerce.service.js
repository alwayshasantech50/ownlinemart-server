import { ObjectId } from "mongodb";

import {
    ORDER_COLLECTION,
    ORDER_STATUS,
} from "../orders/order.constants.js";

import {
    PAYMENT_COLLECTION,
    PAYMENT_STATUS,
} from "../payments/payment.constants.js";

import {
    orderError,
} from "../orders/order.validation.js";

const getPositiveInteger = (
    value,
    fallback,
    maximum
) => {
    if (value === undefined) {
        return fallback;
    }

    if (
        typeof value !== "string" ||
        !/^\d+$/.test(value)
    ) {
        throw orderError(
            400,
            "Invalid pagination parameter."
        );
    }

    const number = Number(value);

    if (
        !Number.isSafeInteger(number) ||
        number < 1 ||
        number > maximum
    ) {
        throw orderError(
            400,
            "Pagination parameter is out of range."
        );
    }

    return number;
};

const getListOptions = (
    query,
    allowedStatuses,
    type
) => {
    const page = getPositiveInteger(
        query.page,
        1,
        10000
    );

    const pageSize = getPositiveInteger(
        query.pageSize,
        10,
        50
    );

    const status = query.status ?? "all";

    const period = query.period ?? "all";

    if (
        status !== "all" &&
        !allowedStatuses.includes(status)
    ) {
        throw orderError(
            400,
            "Invalid status filter."
        );
    }

    if (
        !["all", "7", "30", "90"].includes(period)
    ) {
        throw orderError(
            400,
            "Invalid date filter."
        );
    }

    const filter = {};

    if (status !== "all") {
        filter.status = status;
    }

    if (period !== "all") {
        filter.createdAt = {
            $gte: new Date(
                Date.now() -
                Number(period) * 24 * 60 * 60 * 1000
            ),
        };
    }

    if (query.q !== undefined) {
        if (
            typeof query.q !== "string" ||
            query.q.length > 50
        ) {
            throw orderError(
                400,
                "Invalid search value."
            );
        }

        const search = query.q.trim();

        if (search) {
            if (/^[a-fA-F0-9]{24}$/.test(search)) {
                const id = new ObjectId(search);

                if (type === "orders") {
                    filter._id = id;
                } else {
                    filter.$or = [
                        { _id: id },
                        { orderId: id },
                    ];
                }
            } else if (
                /^OM[a-fA-F0-9]{24}$/i.test(search)
            ) {
                filter.transactionId =
                    `OM${search.slice(2).toLowerCase()}`;
            } else {
                throw orderError(
                    400,
                    "Search using a valid order or transaction ID."
                );
            }
        }
    }

    return {
        page,
        pageSize,
        filter,
    };
};

const getPagination = (
    total,
    page,
    pageSize
) => ({
    total,

    page,

    pageSize,

    totalPages: Math.ceil(
        total / pageSize
    ),
});

export const listAdminOrders = async (
    db,
    query = {}
) => {
    const {
        page,
        pageSize,
        filter,
    } = getListOptions(
        query,
        Object.values(ORDER_STATUS),
        "orders"
    );

    const collection = db.collection(
        ORDER_COLLECTION
    );

    const [total, orders] = await Promise.all([
        collection.countDocuments(filter),

        collection.aggregate([
            {
                $match: filter,
            },

            {
                $sort: {
                    createdAt: -1,
                    _id: -1,
                },
            },

            {
                $skip: (page - 1) * pageSize,
            },

            {
                $limit: pageSize,
            },

            {
                $lookup: {
                    from: PAYMENT_COLLECTION,

                    localField: "_id",

                    foreignField: "orderId",

                    as: "payment",
                },
            },

            {
                $set: {
                    payment: {
                        $arrayElemAt: [
                            "$payment",
                            0,
                        ],
                    },
                },
            },

            {
                $project: {
                    _id: 0,

                    orderId: {
                        $toString: "$_id",
                    },

                    transactionId: 1,

                    buyerName: 1,

                    status: 1,

                    totalInPaisa: 1,

                    platformCommissionInPaisa: 1,

                    sellerEarningsInPaisa: 1,

                    currency: 1,

                    activeCheckout: 1,

                    createdAt: 1,

                    paidAt: 1,

                    totalProducts: {
                        $size: {
                            $ifNull: [
                                "$items",
                                [],
                            ],
                        },
                    },

                    paymentStatus: {
                        $ifNull: [
                            "$payment.status",
                            null,
                        ],
                    },

                    paymentMatchesOrder: {
                        $and: [
                            {
                                $eq: [
                                    "$payment.buyerId",
                                    "$buyerId",
                                ],
                            },
                            {
                                $eq: [
                                    "$payment.transactionId",
                                    "$transactionId",
                                ],
                            },
                            {
                                $eq: [
                                    "$payment.amountInPaisa",
                                    "$totalInPaisa",
                                ],
                            },
                            {
                                $eq: [
                                    "$payment.currency",
                                    "$currency",
                                ],
                            },
                        ],
                    },

                    items: {
                        $map: {
                            input: {
                                $ifNull: [
                                    "$items",
                                    [],
                                ],
                            },

                            as: "item",

                            in: {
                                productId:
                                    "$$item.productId",

                                name:
                                    "$$item.name",

                                sellerName:
                                    "$$item.sellerName",

                                quantity:
                                    "$$item.quantity",

                                grossSaleInPaisa:
                                    "$$item.grossSaleInPaisa",

                                commissionInPaisa:
                                    "$$item.commissionInPaisa",

                                sellerEarningsInPaisa:
                                    "$$item.sellerEarningsInPaisa",
                            },
                        },
                    },
                },
            },
        ]).toArray(),
    ]);

    return {
        orders,

        pagination: getPagination(
            total,
            page,
            pageSize
        ),
    };
};

export const listAdminPayments = async (
    db,
    query = {}
) => {
    const {
        page,
        pageSize,
        filter,
    } = getListOptions(
        query,
        Object.values(PAYMENT_STATUS),
        "payments"
    );

    const collection = db.collection(
        PAYMENT_COLLECTION
    );

    const [total, payments] = await Promise.all([
        collection.countDocuments(filter),

        collection.aggregate([
            {
                $match: filter,
            },

            {
                $sort: {
                    createdAt: -1,
                    _id: -1,
                },
            },

            {
                $skip: (page - 1) * pageSize,
            },

            {
                $limit: pageSize,
            },

            {
                $lookup: {
                    from: ORDER_COLLECTION,

                    localField: "orderId",

                    foreignField: "_id",

                    as: "order",
                },
            },

            {
                $set: {
                    order: {
                        $arrayElemAt: [
                            "$order",
                            0,
                        ],
                    },
                },
            },

            {
                $project: {
                    _id: 0,

                    paymentId: {
                        $toString: "$_id",
                    },

                    orderId: {
                        $toString: "$orderId",
                    },

                    transactionId: 1,

                    buyerName: 1,

                    gateway: 1,

                    environment: 1,

                    amountInPaisa: 1,

                    currency: 1,

                    status: 1,

                    gatewayStatus: 1,

                    createdAt: 1,

                    updatedAt: 1,

                    riskLevel: {
                        $ifNull: [
                            "$riskLevel",
                            {
                                $ifNull: [
                                    "$validation.riskLevel",
                                    null,
                                ],
                            },
                        ],
                    },

                    orderStatus: {
                        $ifNull: [
                            "$order.status",
                            null,
                        ],
                    },

                    orderMatchesPayment: {
                        $and: [
                            {
                                $eq: [
                                    "$order.buyerId",
                                    "$buyerId",
                                ],
                            },
                            {
                                $eq: [
                                    "$order.transactionId",
                                    "$transactionId",
                                ],
                            },
                            {
                                $eq: [
                                    "$order.totalInPaisa",
                                    "$amountInPaisa",
                                ],
                            },
                            {
                                $eq: [
                                    "$order.currency",
                                    "$currency",
                                ],
                            },
                        ],
                    },
                },
            },
        ]).toArray(),
    ]);

    return {
        payments,

        pagination: getPagination(
            total,
            page,
            pageSize
        ),
    };
};