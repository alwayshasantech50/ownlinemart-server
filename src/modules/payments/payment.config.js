import {
    orderError,
} from "../orders/order.validation.js";

const getOrigin = (value) => {
    try {
        const url = new URL(value);

        const isLocalhost = [
            "localhost",
            "127.0.0.1",
        ].includes(url.hostname);

        if (
            (
                url.protocol !== "https:" &&
                !(
                    url.protocol === "http:" &&
                    isLocalhost
                )
            ) ||
            url.username ||
            url.password ||
            url.pathname !== "/" ||
            url.search ||
            url.hash
        ) {
            throw new Error("Invalid URL.");
        }

        return url.origin;

    } catch {
        throw orderError(
            503,
            "Payment callback URLs are not configured correctly."
        );
    }
};

export const getPaymentConfig = () => {
    const storeId =
        process.env.SSLCOMMERZ_STORE_ID?.trim();

    const storePassword =
        process.env.SSLCOMMERZ_STORE_PASSWORD?.trim();

    if (!storeId || !storePassword) {
        throw orderError(
            503,
            "Payment gateway is not configured."
        );
    }

    return {
        storeId,

        storePassword,

        apiURL: getOrigin(
            process.env.PAYMENT_API_URL
        ),

        clientURL: getOrigin(
            process.env.PAYMENT_CLIENT_URL
        ),

        gatewayOrigin:
            "https://sandbox.sslcommerz.com",

        sessionEndpoint:
            "https://sandbox.sslcommerz.com/gwprocess/v4/api.php",
    };
};