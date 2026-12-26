import {
    getOwnUploadDraft,
    prepareProductUpload,
    submitProduct,
    discardProductUpload,
} from "./product.service.js";

export const createProductController = (db) => {
    const getDraft = async (
        req,
        res,
        next
    ) => {
        try {
            const draft = await getOwnUploadDraft(
                db,
                req.user.id
            );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,
                draft,
            });
        } catch (error) {
            next(error);
        }
    };

    const prepare = async (
        req,
        res,
        next
    ) => {
        try {
            const upload = await prepareProductUpload(
                db,
                req.user,
                req.body
            );

            res.set("Cache-Control", "no-store");

            res.status(201).send({
                success: true,
                upload,
            });
        } catch (error) {
            next(error);
        }
    };

    const submit = async (
        req,
        res,
        next
    ) => {
        try {
            const product = await submitProduct(
                db,
                req.user.id,
                req.params.id
            );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,
                message:
                    "Product submitted for admin approval!",
                product,
            });
        } catch (error) {
            next(error);
        }
    };

    const discard = async (
        req,
        res,
        next
    ) => {
        try {
            await discardProductUpload(
                db,
                req.user.id,
                req.params.id
            );

            res.send({
                success: true,
                message:
                    "Unfinished product upload discarded.",
            });
        } catch (error) {
            next(error);
        }
    };

    return {
        getDraft,
        prepare,
        submit,
        discard,
    };
};