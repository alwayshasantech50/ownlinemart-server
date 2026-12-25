import {
    validateSellerApplication,
} from "./seller-application.validation.js";

import {
    getOwnApplication,
    submitSellerApplication,
} from "./seller-application.service.js";

export const createSellerApplicationController = (db) => {
    const getApplication = async (req, res) => {
        const application = await getOwnApplication(
            db,
            req.user.id
        );

        res.send({
            success: true,

            role: req.user.role,

            application,
        });
    };

    const submitApplication = async (req, res) => {
        const values = validateSellerApplication(
            req.body
        );

        const application = await submitSellerApplication(
            db,

            req.user.id,

            values
        );

        res.status(201).send({
            success: true,

            message:
                "Seller application submitted for review!",

            application,
        });
    };

    return {
        getApplication,
        submitApplication,
    };
};