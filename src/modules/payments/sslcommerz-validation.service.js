import {
    createHash,
    timingSafeEqual,
} from "node:crypto";

import {
    getPaymentConfig,
} from "./payment.config.js";

import {
    orderError,
} from "../orders/order.validation.js";

export const isSuccessfulGatewayStatus = (status) =>
    ["VALID", "VALIDATED"].includes(status);

export const isValidationId = (value) =>
    typeof value === "string" &&
    /^[a-zA-Z0-9_-]{1,50}$/.test(value);

const md5 = (value) =>
    createHash("md5")
        .update(value, "utf8")
        .digest("hex");

export const verifySSLCommerzSignature = (body) => {
    const config = getPaymentConfig();

    const signature = body?.verify_sign;

    const keyList = body?.verify_key;

    if (
        typeof signature !== "string" ||
        !/^[a-fA-F0-9]{32}$/.test(signature) ||
        typeof keyList !== "string" ||
        keyList.length > 4000
    ) {
        return false;
    }

    const keys = keyList.split(",");

    if (
        keys.length > 80 ||
        new Set(keys).size !== keys.length ||
        !keys.includes("tran_id") ||
        !keys.includes("status") ||
        !keys.includes("store_id") ||
        body.store_id !== config.storeId
    ) {
        return false;
    }

    if (
        isSuccessfulGatewayStatus(body.status) &&
        !keys.includes("val_id")
    ) {
        return false;
    }

    const values = [];

    for (const key of keys) {
        if (
            !/^[a-zA-Z0-9_]{1,50}$/.test(key) ||
            key === "store_passwd" ||
            !Object.hasOwn(body, key) ||
            typeof body[key] !== "string"
        ) {
            return false;
        }

        values.push([
            key,
            body[key],
        ]);
    }

    values.push([
        "store_passwd",
        md5(config.storePassword),
    ]);

    values.sort(([first], [second]) =>
        first < second ? -1 : first > second ? 1 : 0
    );

    const information = values
        .map(([key, value]) =>
            `${key}=${value}`
        )
        .join("&");

    const expected = Buffer.from(
        md5(information),
        "hex"
    );

    const received = Buffer.from(
        signature,
        "hex"
    );

    return timingSafeEqual(
        expected,
        received
    );
};

const requestGateway = async (
    endpoint,
    parameters
) => {
    const config = getPaymentConfig();

    const url = new URL(
        endpoint,
        config.gatewayOrigin
    );

    url.search = new URLSearchParams({
        ...parameters,

        store_id: config.storeId,

        store_passwd: config.storePassword,

        format: "json",

        v: "1",
    }).toString();

    let response;

    let data;

    try {
        response = await fetch(
            url,
            {
                method: "GET",

                redirect: "error",

                cache: "no-store",

                signal:
                    AbortSignal.timeout(10000),
            }
        );

        data = await response.json();

    } catch {
        throw orderError(
            502,
            "Unable to communicate with SSLCommerz."
        );
    }

    if (
        !response.ok ||
        data?.APIConnect !== "DONE"
    ) {
        throw orderError(
            502,
            "SSLCommerz could not confirm the transaction."
        );
    }

    return data;
};

export const validateSSLTransaction = async (
    validationId
) => {
    if (!isValidationId(validationId)) {
        throw orderError(
            400,
            "Invalid payment validation ID."
        );
    }

    return requestGateway(
        "/validator/api/validationserverAPI.php",
        {
            val_id: validationId,
        }
    );
};

export const querySSLTransaction = async (
    transactionId
) => {
    const data = await requestGateway(
        "/validator/api/merchantTransIDvalidationAPI.php",
        {
            tran_id: transactionId,
        }
    );

    if (
        Number(data.no_of_trans_found) === 0 &&
        !Array.isArray(data.element)
    ) {
        return [];
    }

    if (!Array.isArray(data.element)) {
        throw orderError(
            502,
            "Invalid gateway transaction response."
        );
    }

    return data.element.filter(
        (item) =>
            item.tran_id === transactionId
    );
};

export const querySSLSession = async (
    sessionKey,
    transactionId
) => {
    if (!sessionKey) {
        return null;
    }

    const data = await requestGateway(
        "/validator/api/merchantTransIDvalidationAPI.php",
        {
            sessionkey: sessionKey,
        }
    );

    if (
        (
            data.tran_id &&
            data.tran_id !== transactionId
        ) ||
        (
            data.sessionkey &&
            data.sessionkey !== sessionKey
        )
    ) {
        throw orderError(
            502,
            "Gateway session identity did not match."
        );
    }

    if (
        data.tran_id !== transactionId &&
        data.sessionkey !== sessionKey
    ) {
        return null;
    }

    return data;
};