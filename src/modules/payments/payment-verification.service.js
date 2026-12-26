import { ObjectId } from "mongodb";

import {
    ORDER_COLLECTION,
    ORDER_STATUS,
} from "../orders/order.constants.js";

import {
    PAYMENT_COLLECTION,
    PAYMENT_STATUS,
} from "./payment.constants.js";

import {
    orderError,
} from "../orders/order.validation.js";

import {
    isSandboxGatewayURL,
} from "./sslcommerz.service.js";

import {
    getPaymentDecision,
} from "./payment-decision.service.js";

import {
    settlePayment,
} from "./payment-settlement.service.js";

const getOrderAndPayment = async (
    db,
    orderId,
    buyerId
) => {
    if (
        typeof orderId !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(orderId)
    ) {
        throw orderError(
            400,
            "Invalid order ID."
        );
    }

    const filter = {
        _id: new ObjectId(orderId),
    };

    if (buyerId !== undefined) {
        filter.buyerId = buyerId;
    }

    const order = await db
        .collection(ORDER_COLLECTION)
        .findOne(filter);

    if (!order) {
        throw orderError(
            404,
            "Order not found."
        );
    }

    const payment = await db
        .collection(PAYMENT_COLLECTION)
        .findOne({
            orderId: order._id,
            buyerId: order.buyerId,
        });

    if (!payment) {
        throw orderError(
            409,
            "Payment record is still being prepared."
        );
    }

    return {
        order,
        payment,
    };
};

export const reconcilePayment = async (
    db,
    orderId,
    {
        buyerId,
        signedHint,
    } = {}
) => {
    const {
        order,
        payment,
    } = await getOrderAndPayment(
        db,
        orderId,
        buyerId
    );

    const currentStatus = {
        orderId: order._id.toString(),

        orderStatus: order.status,

        paymentStatus: payment.status,
    };

    if (
        payment.status ===
        PAYMENT_STATUS.VERIFIED ||
        payment.status ===
        PAYMENT_STATUS.REVIEW_REQUIRED
    ) {
        return currentStatus;
    }

    const now = new Date();

    // Limit repeated gateway queries.
    const claim = await db
        .collection(PAYMENT_COLLECTION)
        .updateOne(
            {
                _id: payment._id,

                $or: [
                    {
                        lastGatewayCheckAt: {
                            $exists: false,
                        },
                    },
                    {
                        lastGatewayCheckAt: {
                            $lte: new Date(
                                Date.now() - 3000
                            ),
                        },
                    },
                ],
            },
            {
                $set: {
                    lastGatewayCheckAt: now,
                },
            }
        );

    if (claim.matchedCount !== 1) {
        return currentStatus;
    }

    const decision = await getPaymentDecision(
        order,
        payment,
        signedHint
    );

    return settlePayment(
        db,
        orderId,
        decision
    );
};

export const resumeBuyerPayment = async (
    db,
    buyerId,
    orderId
) => {
    const {
        order,
        payment,
    } = await getOrderAndPayment(
        db,
        orderId,
        buyerId
    );

    if (
        order.status !== ORDER_STATUS.PENDING ||
        order.activeCheckout !== true ||
        payment.status !==
        PAYMENT_STATUS.SESSION_CREATED ||
        !isSandboxGatewayURL(
            payment.gatewayURL
        )
    ) {
        throw orderError(
            409,
            "This payment cannot be resumed. Check its status first."
        );
    }

    return {
        orderId: order._id.toString(),

        gatewayURL: payment.gatewayURL,
    };
};