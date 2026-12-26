import { ObjectId } from "mongodb";

import {
    PRODUCT_COLLECTION,
    PRODUCT_STATUS,
    PRODUCT_CURRENCY,
} from "./product.constants.js";

import {
    productError,
    validateProductSubmission,
} from "./product.validation.js";

import {
    createProductUploadTicket,
} from "../storage/storage.service.js";

import {
    getStorageClient,
} from "../../config/storage.js";

import {
    verifyStoredFile,
    getProductImageURL,
} from "./product-upload.service.js";

import {
    findAuthUserById,
} from "../auth/auth.service.js";

const getProductId = (id) => {
    if (
        typeof id !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(id)
    ) {
        throw productError(
            400,
            "Invalid product ID."
        );
    }

    return new ObjectId(id);
};

export const ensureProductIndexes = async (db) => {
    const collection = db.collection(
        PRODUCT_COLLECTION
    );

    await collection.createIndex(
        { sellerId: 1 },
        {
            name: "one_uploading_product_per_seller",
            unique: true,
            partialFilterExpression: {
                status: PRODUCT_STATUS.UPLOADING,
            },
        }
    );

    await collection.createIndex({
        sellerId: 1,
        status: 1,
        createdAt: -1,
    });

    await collection.createIndex({
        status: 1,
        createdAt: -1,
    });

    await collection.createIndex({
        status: 1,
        categorySlug: 1,
    });

    await collection.createIndex({
        status: 1,
        submittedAt: -1,
        _id: -1,
    });

    await collection.createIndex({
        status: 1,
        effectivePriceInPaisa: 1,
        _id: 1,
    });

    await collection.createIndex({
        status: 1,
        totalSales: -1,
        _id: -1,
    });
};

const getActiveCategory = async (
    db,
    categoryId
) => {
    const category = await db
        .collection("categories")
        .findOne({
            _id: new ObjectId(categoryId),
            active: true,
        });

    if (!category) {
        throw productError(
            400,
            "The selected category is no longer available."
        );
    }

    return category;
};

const getOwnProduct = async (
    db,
    sellerId,
    id
) => {
    const product = await db
        .collection(PRODUCT_COLLECTION)
        .findOne({
            _id: getProductId(id),
            sellerId,
        });

    if (!product) {
        throw productError(
            404,
            "This product was not found in your account."
        );
    }

    return product;
};

export const getOwnUploadDraft = async (
    db,
    sellerId
) => {
    const product = await db
        .collection(PRODUCT_COLLECTION)
        .findOne({
            sellerId,
            status: PRODUCT_STATUS.UPLOADING,
        });

    if (!product) {
        return null;
    }

    return {
        productId: product._id.toString(),
        name: product.name,
        expiresAt: product.uploadExpiresAt,
    };
};

const cleanupAbandonedUploads = async (
    db,
    sellerId
) => {
    const collection = db.collection(
        PRODUCT_COLLECTION
    );

    const now = new Date();

    // Expired drafts can no longer be submitted.
    await collection.updateMany(
        {
            sellerId,
            status: PRODUCT_STATUS.UPLOADING,
            uploadExpiresAt: {
                $lte: now,
            },
        },
        {
            $set: {
                status: PRODUCT_STATUS.ABANDONED,
                updatedAt: now,
            },
        }
    );

    // Allow old signed upload tickets to expire
    // before deleting abandoned files.
    const cutoff = new Date(
        Date.now() - 24 * 60 * 60 * 1000
    );

    const abandoned = await collection
        .find({
            sellerId,
            status: PRODUCT_STATUS.ABANDONED,
            uploadExpiresAt: {
                $lt: cutoff,
            },
        })
        .limit(3)
        .toArray();

    for (const product of abandoned) {
        try {
            const storage = getStorageClient();

            const buckets = [
                ...new Set(
                    product.uploads.map(
                        (file) => file.bucket
                    )
                ),
            ];

            for (const bucket of buckets) {
                const paths = product.uploads
                    .filter(
                        (file) => file.bucket === bucket
                    )
                    .map(
                        (file) => file.storageKey
                    );

                const { error } = await storage.storage
                    .from(bucket)
                    .remove(paths);

                if (error) {
                    throw error;
                }
            }

            await collection.deleteOne({
                _id: product._id,
                status: PRODUCT_STATUS.ABANDONED,
            });
        } catch {
            console.warn(
                "An abandoned product upload requires cleanup."
            );
        }
    }
};

export const prepareProductUpload = async (
    db,
    seller,
    body
) => {
    const {
        files,
        ...values
    } = validateProductSubmission(body);

    const category = await getActiveCategory(
        db,
        values.categoryId
    );

    const collection = db.collection(
        PRODUCT_COLLECTION
    );

    await cleanupAbandonedUploads(
        db,
        seller.id
    );

    const existing = await getOwnUploadDraft(
        db,
        seller.id
    );

    if (existing) {
        throw productError(
            409,
            "Finish or discard your previous product upload first."
        );
    }

    const recentAbandoned = await collection
        .countDocuments({
            sellerId: seller.id,
            status: PRODUCT_STATUS.ABANDONED,
            updatedAt: {
                $gt: new Date(
                    Date.now() - 24 * 60 * 60 * 1000
                ),
            },
        });

    if (recentAbandoned >= 8) {
        throw productError(
            429,
            "Too many abandoned uploads. Please try again later."
        );
    }

    const projectURL = new URL(
        process.env.SUPABASE_URL
    );

    if (
        projectURL.protocol !== "https:" ||
        !/^[a-z0-9]+\.supabase\.co$/.test(
            projectURL.hostname
        )
    ) {
        throw new Error(
            "Invalid Supabase project URL."
        );
    }

    const projectRef = projectURL.hostname
        .split(".")[0];

    const endpoint =
        `https://${projectRef}.storage.supabase.co/storage/v1/upload/resumable/sign`;

    const id = new ObjectId();
    const now = new Date();

    const tickets = await Promise.all(
        files.map(async (file) => {
            const ticket =
                await createProductUploadTicket({
                    productId: id.toString(),
                    kind: file.kind,
                    contentType: file.contentType,
                    size: file.size,
                });

            return {
                ...ticket,
                slot: file.slot,
            };
        })
    );

    // Store the expected file information,
    // but never store signed upload tokens.
    const uploads = files.map((file, index) => ({
        ...file,
        bucket: tickets[index].bucket,
        storageKey: tickets[index].path,
    }));

    const uploadExpiresAt = new Date(
        now.getTime() + 100 * 60 * 1000
    );

    const product = {
        _id: id,

        ...values,

        categoryId: category._id,
        categoryName: category.name,
        categorySlug: category.slug,

        sellerId: seller.id,
        sellerName: seller.name,

        currency: PRODUCT_CURRENCY,

        status: PRODUCT_STATUS.UPLOADING,

        uploads,
        uploadExpiresAt,

        totalSales: 0,
        averageRating: 0,
        totalReviews: 0,

        createdAt: now,
        updatedAt: now,
    };

    try {
        await collection.insertOne(product);
    } catch (error) {
        if (error.code === 11000) {
            throw productError(
                409,
                "You already have an unfinished product upload."
            );
        }

        throw error;
    }

    return {
        productId: id.toString(),
        expiresAt: uploadExpiresAt,
        endpoint,
        tickets,
    };
};

export const submitProduct = async (
    db,
    sellerId,
    id
) => {
    const product = await getOwnProduct(
        db,
        sellerId,
        id
    );

    // Prevent duplicate submissions when retrying
    // a request that has already succeeded.
    if (product.submittedAt) {
        return {
            productId: product._id.toString(),
            status: product.status,
        };
    }

    if (
        product.status !== PRODUCT_STATUS.UPLOADING ||
        product.uploadExpiresAt <= new Date()
    ) {
        throw productError(
            409,
            "This upload has expired or was discarded."
        );
    }

    const category = await getActiveCategory(
        db,
        product.categoryId
    );

    // Verify each stored file individually.
    for (const file of product.uploads) {
        await verifyStoredFile(file);
    }

    const seller = await findAuthUserById(
        db,
        sellerId
    );

    if (
        !seller ||
        seller.role !== "seller" ||
        seller.accountStatus !== "active"
    ) {
        throw productError(
            403,
            "Your seller account is no longer active."
        );
    }

    const thumbnail = product.uploads.find(
        (file) => file.slot === "thumbnail"
    );

    const previews = product.uploads.filter(
        (file) => file.kind === "image" &&
            file.slot !== "thumbnail"
    );

    const digital = product.uploads.find(
        (file) => file.slot === "digital"
    );

    const now = new Date();

    const updated = await db
        .collection(PRODUCT_COLLECTION)
        .findOneAndUpdate(
            {
                _id: product._id,
                sellerId,
                status: PRODUCT_STATUS.UPLOADING,
                uploadExpiresAt: {
                    $gt: now,
                },
            },
            {
                $set: {
                    status: PRODUCT_STATUS.PENDING,

                    categoryName: category.name,
                    categorySlug: category.slug,

                    sellerName: seller.name,

                    thumbnail:
                        getProductImageURL(thumbnail),

                    thumbnailStorageKey:
                        thumbnail.storageKey,

                    previewImages:
                        previews.map(getProductImageURL),

                    previewStorageKeys:
                        previews.map(
                            (file) => file.storageKey
                        ),

                    fileType: digital.fileType,
                    fileSize: digital.size,

                    digitalFile: {
                        bucket: digital.bucket,
                        storageKey: digital.storageKey,
                        originalName: digital.originalName,
                        contentType: digital.contentType,
                        size: digital.size,
                    },

                    submittedAt: now,
                    updatedAt: now,
                },

                $unset: {
                    uploads: "",
                    uploadExpiresAt: "",
                },
            },
            {
                returnDocument: "after",
            }
        );

    if (!updated) {
        const current = await getOwnProduct(
            db,
            sellerId,
            id
        );

        if (current.submittedAt) {
            return {
                productId: current._id.toString(),
                status: current.status,
            };
        }

        throw productError(
            409,
            "The product upload is no longer active."
        );
    }

    return {
        productId: updated._id.toString(),
        status: updated.status,
    };
};

export const discardProductUpload = async (
    db,
    sellerId,
    id
) => {
    const product = await getOwnProduct(
        db,
        sellerId,
        id
    );

    if (product.status === PRODUCT_STATUS.ABANDONED) {
        return;
    }

    const result = await db
        .collection(PRODUCT_COLLECTION)
        .updateOne(
            {
                _id: product._id,
                sellerId,
                status: PRODUCT_STATUS.UPLOADING,
            },
            {
                $set: {
                    status: PRODUCT_STATUS.ABANDONED,
                    updatedAt: new Date(),
                },
            }
        );

    if (result.modifiedCount !== 1) {
        throw productError(
            409,
            "This product cannot be discarded."
        );
    }
};