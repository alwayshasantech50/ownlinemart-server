import {
    getPublicCreator,
} from "./creator.service.js";

export const createCreatorController = (db) => {
    const details = async (
        req,
        res,
        next
    ) => {
        try {
            const result = await getPublicCreator(
                db,
                req.params.sellerId,
                req.query
            );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,
                ...result,
            });
        } catch (error) {
            next(error);
        }
    };

    return {
        details,
    };
};