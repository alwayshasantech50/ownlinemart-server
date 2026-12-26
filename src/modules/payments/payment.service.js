import {
    PAYMENT_COLLECTION,
    PAYMENT_GATEWAY,
    PAYMENT_STATUS,
} from "./payment.constants.js";

import {
    ORDER_COLLECTION,
    ORDER_STATUS,
} from "../orders/order.constants.js";

import {
    validateCheckout,
    orderError,
} from "../orders/order.validation.js";

import {
    createPendingOrder,
    getActiveBuyerOrder,
    getCheckoutFingerprint,
} from "../orders/order.service.js";

import {
    findAuthUserById,
} from "../auth/auth.service.js";

import {
    getPaymentConfig,
} from "./payment.config.js";

import {
    createSSLCommerzSession,
    isSandboxGatewayURL,
} from "./sslcommerz.service.js";

export const ensurePaymentIndexes = async (db) => {
    const collection = db.collection(
        PAYMENT_COLLECTION
    );

    await collection.createIndex(
        { transactionId: 1 },
        { unique: true }
    );

    await collection.createIndex(
        { orderId: 1 },
        { unique: true }
    );

    await collection.createIndex({
        buyerId: 1,
        createdAt: -1,
    });

    await collection.createIndex({
        status: 1,
        createdAt: -1,
    });
};

const getExistingSession = async (
    db,
    order,
    input
) => {
    if (
        order.checkoutFingerprint !==
        getCheckoutFingerprint(input)
    ) {
        throw orderError(
            409,
            "You already have an unfinished checkout."
        );
    }

    const payment = await db
        .collection(PAYMENT_COLLECTION)
        .findOne({
            orderId: order._id,
            buyerId: order.buyerId,
        });

    if (
        payment?.status ===
        PAYMENT_STATUS.SESSION_CREATED &&
        isSandboxGatewayURL(
            payment.gatewayURL
        )
    ) {
        return {
            orderId: order._id.toString(),

            transactionId: order.transactionId,

            gatewayURL: payment.gatewayURL,

            resumed: true,
        };
    }

    throw orderError(
        409,
        "Your payment session is still being processed or requires verification."
    );
};

export const initiateBuyerPayment = async (
    db,
    buyerId,
    body
) => {
    const input = validateCheckout(body);

    const config = getPaymentConfig();

    const account = await findAuthUserById(
        db,
        buyerId
    );

    if (
        !account ||
        account.role !== "buyer" ||
        account.accountStatus !== "active"
    ) {
        throw orderError(
            403,
            "Only active Buyers can purchase products."
        );
    }

    if (
        !account.name ||
        !account.email ||
        account.email.length > 50
    ) {
        throw orderError(
            400,
            "Your account must have a valid name and email."
        );
    }

    const buyer = {
        id: buyerId,
        name: account.name,
        email: account.email,
    };

    const existing = await getActiveBuyerOrder(
        db,
        buyerId
    );

    if (existing) {
        return getExistingSession(
            db,
            existing,
            input
        );
    }

    const order = await createPendingOrder(
        db,
        buyer,
        input
    );

    const payments = db.collection(
        PAYMENT_COLLECTION
    );

    const orders = db.collection(
        ORDER_COLLECTION
    );

    const now = new Date();

    await payments.insertOne({
        orderId: order._id,

        transactionId: order.transactionId,

        buyerId: order.buyerId,

        buyerName: order.buyerName,

        gateway: PAYMENT_GATEWAY,

        environment: "sandbox",

        amountInPaisa: order.totalInPaisa,

        currency: order.currency,

        status: PAYMENT_STATUS.INITIALIZING,

        createdAt: now,

        updatedAt: now,
    });

    let session;

    try {
        session =
            await createSSLCommerzSession({
                config,
                order,
                buyer,
                billing: input.billing,
            });

    } catch (error) {
        const rejected =
            error.gatewayRejected === true;

        await payments.updateOne(
            {
                orderId: order._id,
                status: PAYMENT_STATUS.INITIALIZING,
            },
            {
                $set: {
                    status: rejected
                        ? PAYMENT_STATUS.INITIATION_FAILED
                        : PAYMENT_STATUS.INITIATION_UNKNOWN,

                    updatedAt: new Date(),
                },
            }
        );

        // An explicit session rejection may
        // release the active checkout reservation.
        if (rejected) {
            await orders.updateOne(
                {
                    _id: order._id,
                    status: ORDER_STATUS.PENDING,
                },
                {
                    $set: {
                        status: ORDER_STATUS.FAILED,
                        activeCheckout: false,
                        updatedAt: new Date(),
                    },
                }
            );
        }

        // An uncertain response remains locked.
        // Do not automatically create another payment.
        throw error;
    }

    const update = await payments.updateOne(
        {
            orderId: order._id,
            status: PAYMENT_STATUS.INITIALIZING,
        },
        {
            $set: {
                status:
                    PAYMENT_STATUS.SESSION_CREATED,

                gatewayURL: session.gatewayURL,

                sessionKey: session.sessionKey,

                sessionCreatedAt: new Date(),

                updatedAt: new Date(),
            },
        }
    );

    if (update.matchedCount !== 1) {
        throw orderError(
            409,
            "The payment session could not be confirmed."
        );
    }

    return {
        orderId: order._id.toString(),

        transactionId: order.transactionId,

        gatewayURL: session.gatewayURL,

        resumed: false,
    };
};