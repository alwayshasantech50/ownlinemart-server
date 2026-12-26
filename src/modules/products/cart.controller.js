import {
    getCartQuote,
} from "./cart.service.js";

export const createCartController = (db) => {
    const quote = async (
        req,
        res,
        next
    ) => {
        try {
            const result = await getCartQuote(
                db,
                req.body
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
        quote,
    };
};