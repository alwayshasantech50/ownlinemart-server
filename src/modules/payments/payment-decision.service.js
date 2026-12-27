import {
    isSuccessfulGatewayStatus,
    isValidationId,
    querySSLTransaction,
    querySSLSession,
    validateSSLTransaction,
} from "./sslcommerz-validation.service.js";

import {
    PAYMENT_STATUS,
} from "./payment.constants.js";

const toPaisa = (value) => {
    const amount = String(value ?? "");

    if (!/^\d+(\.\d{1,2})?$/.test(amount)) {
        return null;
    }

    const [whole, fraction = ""] =
        amount.split(".");

    const paisa =
        Number(whole) * 100 +
        Number(fraction.padEnd(2, "0"));

    return Number.isSafeInteger(paisa)
        ? paisa
        : null;
};

const getValidationDetails = (data) => ({
    status: data.status,

    transactionId: data.tran_id,

    validationId: data.val_id,

    bankTransactionId:
        data.bank_tran_id || null,

    amountInPaisa: toPaisa(data.amount),

    currency: data.currency,

    riskLevel: String(
        data.risk_level ?? "unknown"
    ),

    riskTitle: data.risk_title || "",

    gatewayMethod: data.card_type || "",

    gatewayValidatedOn:
        data.validated_on || null,
});

export const getPaymentDecision = async (
    order,
    payment,
    signedHint
) => {
    if (
        payment.status ===
        PAYMENT_STATUS.INITIATION_FAILED
    ) {
        return {
            type: "failed",
            gatewayStatus: "SESSION_REJECTED",
        };
    }

    const records = await querySSLTransaction(
        order.transactionId
    );

    const validationIds = new Set();

    for (const record of records) {
        if (
            isSuccessfulGatewayStatus(record.status) &&
            isValidationId(record.val_id)
        ) {
            validationIds.add(record.val_id);
        }
    }

    if (
        signedHint?.tran_id === order.transactionId &&
        isSuccessfulGatewayStatus(signedHint.status) &&
        isValidationId(signedHint.val_id)
    ) {
        validationIds.add(signedHint.val_id);
    }

    let session = null;

    if (validationIds.size === 0) {
        session = await querySSLSession(
            payment.sessionKey,
            order.transactionId
        );

        if (
            isSuccessfulGatewayStatus(session?.status) &&
            isValidationId(session?.val_id)
        ) {
            validationIds.add(session.val_id);
        }
    }

    if (validationIds.size > 1) {
        return {
            type: "review",

            reason:
                "Multiple successful payment attempts detected.",

            gatewayStatus: "MULTIPLE_TRANSACTIONS",
        };
    }

    if (validationIds.size === 1) {
        const [validationId] = validationIds;

        const data = await validateSSLTransaction(
            validationId
        );

        const validation =
            getValidationDetails(data);

        const valid =
            isSuccessfulGatewayStatus(data.status) &&
            data.tran_id === order.transactionId &&
            data.val_id === validationId &&
            validation.amountInPaisa ===
            order.totalInPaisa &&
            data.currency === order.currency &&
            (
                !data.currency_type ||
                data.currency_type === order.currency
            ) &&
            (
                data.currency_amount == null ||
                data.currency_amount === "" ||
                toPaisa(data.currency_amount) ===
                order.totalInPaisa
            ) &&
            (
                !data.value_a ||
                data.value_a ===
                order._id.toString()
            );

        if (!valid) {
            return {
                type: "review",

                reason:
                    "Gateway validation details did not match the order.",

                gatewayStatus: data.status,

                validation,
            };
        }

        if (validation.riskLevel !== "0") {
            return {
                type: "review",

                reason:
                    "Payment flagged for risk review.",

                gatewayStatus: data.status,

                validation,
            };
        }

        return {
            type: "paid",

            gatewayStatus: data.status,

            validation,
        };
    }

    // Only release the checkout when the gateway
    // reports a terminal session status.
    if (
        session &&
        !records.some(
            (record) =>
                record.status === "PENDING" ||
                isSuccessfulGatewayStatus(
                    record.status
                )
        )
    ) {
        if (session.status === "FAILED") {

            // SSLCommerz may report FAILED for both
            // cancelled and failed payment sessions.
            // Check the transaction records to
            // distinguish the actual outcome.
            const wasCancelled =
                records.length > 0 &&
                records.every(
                    (record) =>
                        record.status === "CANCELLED"
                );

            return {
                type: wasCancelled
                    ? "cancelled"
                    : "failed",

                gatewayStatus: wasCancelled
                    ? "CANCELLED"
                    : session.status,
            };
        }

        if (
            ["CANCELLED", "EXPIRED"].includes(
                session.status
            )
        ) {
            return {
                type: "cancelled",

                gatewayStatus: session.status,
            };
        }
    }

    return {
        type: "pending",

        gatewayStatus:
            session?.status || "PENDING",
    };
};