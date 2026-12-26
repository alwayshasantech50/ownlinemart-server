import {
    initiateBuyerPayment,
} from "./payment.service.js";

import {
    getPaymentConfig,
} from "./payment.config.js";

import {
    reconcilePayment,
    resumeBuyerPayment,
} from "./payment-verification.service.js";

import {
    verifySSLCommerzSignature,
} from "./sslcommerz-validation.service.js";

import {
    PAYMENT_STATUS,
} from "./payment.constants.js";

import {
    orderError,
} from "../orders/order.validation.js";

export const createPaymentController = (db) => {
    const initiate = async (
        req,
        res,
        next
    ) => {
        try {
            const payment =
                await initiateBuyerPayment(
                    db,
                    req.user.id,
                    req.body
                );

            res.set("Cache-Control", "no-store");

            res.status(
                payment.resumed ? 200 : 201
            ).send({
                success: true,
                ...payment,
            });

        } catch (error) {
            next(error);
        }
    };

    const callback = async (
        req,
        res,
        next
    ) => {
        try {
            const {
                outcome,
                orderId,
            } = req.params;

            if (
                ![
                    "success",
                    "fail",
                    "cancel",
                ].includes(outcome) ||
                !/^[a-fA-F0-9]{24}$/.test(orderId)
            ) {
                throw orderError(
                    400,
                    "Invalid payment callback."
                );
            }

            const config = getPaymentConfig();

            try {
                const signedHint =
                    verifySSLCommerzSignature(
                        req.body
                    )
                        ? req.body
                        : undefined;

                await reconcilePayment(
                    db,
                    orderId,
                    { signedHint }
                );

            } catch {
                console.warn(
                    "Payment callback requires another status check."
                );
            }

            // The page retrieves the real order state.
            // Never use the callback outcome as proof.
            res.redirect(
                303,
                `${config.clientURL}/payment-result?orderId=${encodeURIComponent(orderId)}`
            );

        } catch (error) {
            next(error);
        }
    };

    const ipn = async (
        req,
        res,
        next
    ) => {
        try {
            if (
                !verifySSLCommerzSignature(
                    req.body
                )
            ) {
                throw orderError(
                    400,
                    "Invalid payment notification signature."
                );
            }

            const transactionId =
                req.body.tran_id;

            if (
                typeof transactionId !== "string" ||
                !/^OM[a-f0-9]{24}$/.test(
                    transactionId
                )
            ) {
                throw orderError(
                    400,
                    "Invalid transaction ID."
                );
            }

            const orderId =
                transactionId.slice(2);

            const result =
                await reconcilePayment(
                    db,
                    orderId,
                    {
                        signedHint: req.body,
                    }
                );

            const handled = [
                PAYMENT_STATUS.VERIFIED,
                PAYMENT_STATUS.FAILED,
                PAYMENT_STATUS.CANCELLED,
                PAYMENT_STATUS.REVIEW_REQUIRED,
            ].includes(
                result.paymentStatus
            );

            res.status(
                handled ? 200 : 503
            ).send({
                success: handled,

                message: handled
                    ? "Payment notification processed."
                    : "Payment requires another status check.",
            });

        } catch (error) {
            next(error);
        }
    };

    const reconcile = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await reconcilePayment(
                    db,
                    req.params.id,
                    {
                        buyerId: req.user.id,
                    }
                );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,

                ...result,
            });

        } catch (error) {
            next(error);
        }
    };

    const resume = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await resumeBuyerPayment(
                    db,
                    req.user.id,
                    req.params.id
                );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,

                ...result,
            });

        } catch (error) {
            next(error);
        }
    };

    return {
        initiate,
        callback,
        ipn,
        reconcile,
        resume,
    };
};