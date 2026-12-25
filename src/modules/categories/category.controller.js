import {
    getActiveCategories,
    getAllCategories,
    createCategory,
    updateCategoryStatus,
} from "./category.service.js";

import {
    validateCategory,
    validateCategoryStatus,
} from "./category.validation.js";

export const createCategoryController = (db) => {
    const listActive = async (_req, res, next) => {
        try {
            const categories = await getActiveCategories(db);

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,
                categories,
            });
        } catch (error) {
            next(error);
        }
    };

    const listAll = async (_req, res, next) => {
        try {
            const categories = await getAllCategories(db);

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,
                categories,
            });
        } catch (error) {
            next(error);
        }
    };

    const add = async (req, res, next) => {
        try {
            const values = validateCategory(req.body);

            const category = await createCategory(db, values);

            res.status(201).send({
                success: true,
                message: "Category created successfully.",
                category,
            });
        } catch (error) {
            if (error.code === 11000) {
                return res.status(409).send({
                    success: false,
                    message: "This category already exists.",
                });
            }

            next(error);
        }
    };

    const changeStatus = async (req, res, next) => {
        try {
            const active = validateCategoryStatus(req.body);

            const category = await updateCategoryStatus(
                db,
                req.params.id,
                active
            );

            if (!category) {
                return res.status(404).send({
                    success: false,
                    message: "Category not found.",
                });
            }

            res.send({
                success: true,
                message: active
                    ? "Category activated successfully."
                    : "Category deactivated successfully.",
                category,
            });
        } catch (error) {
            next(error);
        }
    };

    return {
        listActive,
        listAll,
        add,
        changeStatus,
    };
};