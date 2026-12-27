import { ObjectId } from "mongodb";

import {
    PRODUCT_COLLECTION,
} from "../products/product.constants.js";

import {
    getStorageClient,
} from "../../config/storage.js";

import {
    orderError,
} from "./order.validation.js";

import {
    getVerifiedBuyerPurchase,
    hasDigitalFile,
} from "./buyer-purchase.service.js";

const DOWNLOAD_EXPIRY_SECONDS = 60;

export const createBuyerDownload = async (
    db,
    buyerId,
    orderId,
    productId
) => {
    // Verify ownership and successful payment first.
    const purchase =
        await getVerifiedBuyerPurchase(
            db,
            buyerId,
            orderId,
            productId
        );

    const product = await db
        .collection(PRODUCT_COLLECTION)
        .findOne(
            {
                _id: new ObjectId(
                    purchase.productId
                ),

                sellerId: purchase.sellerId,

                deletedAt: {
                    $exists: false,
                },
            },
            {
                projection: {
                    digitalFile: 1,
                },
            }
        );

    // Archived products remain downloadable
    // by buyers who previously purchased them.
    if (!hasDigitalFile(product)) {
        throw orderError(
            410,
            "The purchased file is currently unavailable."
        );
    }

    const file = product.digitalFile;

    const storage = getStorageClient();

    // Confirm that the digital file is stored
    // inside a private bucket.
    const {
        data: bucket,
        error: bucketError,
    } = await storage.storage.getBucket(
        file.bucket
    );

    if (
        bucketError ||
        !bucket ||
        bucket.public !== false
    ) {
        throw orderError(
            503,
            "Secure file storage is currently unavailable."
        );
    }

    const fileName =
        typeof file.originalName === "string"
            ? file.originalName
                .replace(
                    /[^a-zA-Z0-9._ -]/g,
                    "_"
                )
                .slice(0, 150)
            : "";

    const { data, error } = await storage.storage
        .from(file.bucket)
        .createSignedUrl(
            file.storageKey,
            DOWNLOAD_EXPIRY_SECONDS,
            {
                download: fileName || true,
            }
        );

    if (error || !data?.signedUrl) {
        throw orderError(
            503,
            "Unable to prepare your download. Please try again."
        );
    }

    return {
        downloadURL: data.signedUrl,

        expiresIn: DOWNLOAD_EXPIRY_SECONDS,
    };
};