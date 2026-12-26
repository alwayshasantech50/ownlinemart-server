import {
    initiateBuyerPayment,
} from "./payment.service.js";

import {
    getPaymentConfig,
} from "./payment.config.js";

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

    // Temporary callback for Set 18.
    // It does not confirm payment.
    const callback = (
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

            res.redirect(
                303,
                `${config.clientURL}/payment-result?orderId=${encodeURIComponent(orderId)}`
            );

        } catch (error) {
            next(error);
        }
    };

    // Full IPN validation will be implemented
    // in Set 19.
    const ipn = (req, res) => {
        res.status(503).send({
            success: false,

            message:
                "Payment verification is not enabled yet.",
        });
    };

    return {
        initiate,
        callback,
        ipn,
    };
};