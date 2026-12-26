import {
    orderError,
} from "../orders/order.validation.js";

export const isSandboxGatewayURL = (value) => {
    try {
        const url = new URL(value);

        return (
            url.origin ===
            "https://sandbox.sslcommerz.com" &&
            !url.username &&
            !url.password
        );
    } catch {
        return false;
    }
};

export const createSSLCommerzSession = async ({
    config,
    order,
    buyer,
    billing,
}) => {
    const orderId = order._id.toString();

    const callbackBase =
        `${config.apiURL}/api/payments/callback`;

    const fields = new URLSearchParams({
        store_id: config.storeId,

        store_passwd: config.storePassword,

        total_amount:
            (order.totalInPaisa / 100).toFixed(2),

        currency: order.currency,

        tran_id: order.transactionId,

        success_url:
            `${callbackBase}/success/${orderId}`,

        fail_url:
            `${callbackBase}/fail/${orderId}`,

        cancel_url:
            `${callbackBase}/cancel/${orderId}`,

        ipn_url:
            `${config.apiURL}/api/payments/ipn`,

        cus_name: buyer.name.slice(0, 50),

        cus_email: buyer.email,

        cus_phone: billing.phone,

        cus_add1: billing.address,

        cus_city: billing.city,

        cus_state: billing.state,

        cus_postcode: billing.postcode,

        cus_country: billing.country,

        shipping_method: "NO",

        num_of_item: String(order.items.length),

        product_name: order.items
            .map((item) => item.name)
            .join(", ")
            .slice(0, 255),

        product_category: "Digital Products",

        product_profile: "non-physical-goods",

        emi_option: "0",

        value_a: orderId,
    });

    let response;

    let data;

    try {
        response = await fetch(
            config.sessionEndpoint,
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/x-www-form-urlencoded",
                },

                body: fields,

                redirect: "error",

                signal: AbortSignal.timeout(15000),
            }
        );

        data = await response.json();

    } catch {
        throw orderError(
            502,
            "Payment session response could not be confirmed."
        );
    }

    if (
        response.ok &&
        data?.status === "FAILED"
    ) {
        const error = orderError(
            502,
            "SSLCommerz rejected the payment session."
        );

        error.gatewayRejected = true;

        throw error;
    }

    if (
        !response.ok ||
        data?.status !== "SUCCESS" ||
        !isSandboxGatewayURL(
            data.GatewayPageURL
        )
    ) {
        throw orderError(
            502,
            "Unable to confirm a valid sandbox payment session."
        );
    }

    return {
        gatewayURL: data.GatewayPageURL,

        sessionKey: data.sessionkey || null,
    };
};