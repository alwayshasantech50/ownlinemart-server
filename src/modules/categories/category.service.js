import { ObjectId } from "mongodb";

import {
    CATEGORY_COLLECTION,
    DEFAULT_CATEGORIES,
} from "./category.constants.js";

export const ensureCategoryIndexes = async (db) => {
    const collection = db.collection(CATEGORY_COLLECTION);

    await collection.createIndex(
        { slug: 1 },
        { unique: true }
    );

    await collection.createIndex({
        active: 1,
        name: 1,
    });

    const now = new Date();

    await collection.bulkWrite(
        DEFAULT_CATEGORIES.map((category) => ({
            updateOne: {
                filter: {
                    slug: category.slug,
                },

                update: {
                    $setOnInsert: {
                        ...category,
                        active: true,
                        createdAt: now,
                        updatedAt: now,
                    },
                },

                upsert: true,
            },
        }))
    );
};

export const getActiveCategories = async (db) => {
    return db
        .collection(CATEGORY_COLLECTION)
        .find({ active: true })
        .project({
            name: 1,
            slug: 1,
            description: 1,
        })
        .sort({ name: 1 })
        .toArray();
};

export const getAllCategories = async (db) => {
    return db
        .collection(CATEGORY_COLLECTION)
        .find({})
        .sort({ name: 1 })
        .toArray();
};

export const createCategory = async (db, values) => {
    const collection = db.collection(CATEGORY_COLLECTION);

    const now = new Date();

    const category = {
        ...values,
        active: true,
        createdAt: now,
        updatedAt: now,
    };

    const result = await collection.insertOne(category);

    return {
        ...category,
        _id: result.insertedId,
    };
};

export const updateCategoryStatus = async (
    db,
    id,
    active
) => {
    if (!/^[a-fA-F0-9]{24}$/.test(id)) {
        const error = new Error("Invalid category ID.");

        error.statusCode = 400;
        error.isOperational = true;

        throw error;
    }

    return db
        .collection(CATEGORY_COLLECTION)
        .findOneAndUpdate(
            {
                _id: new ObjectId(id),
            },
            {
                $set: {
                    active,
                    updatedAt: new Date(),
                },
            },
            {
                returnDocument: "after",
            }
        );
};