import {
    getMarketplaceHome,
} from "./home-marketplace.service.js";

export const createHomeMarketplaceController = (
    db
) => {
    const overview = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await getMarketplaceHome(db);

            res.set(
                "Cache-Control",
                "no-store"
            );

            res.send({
                success: true,

                ...result,
            });

        } catch (error) {
            next(error);
        }
    };

    return {
        overview,
    };
};