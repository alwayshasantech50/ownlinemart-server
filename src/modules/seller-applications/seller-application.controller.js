import {
    validateSellerApplication,
    validateApplicationDecision,
} from "./seller-application.validation.js";

import {
    getOwnApplication,
    submitSellerApplication,
} from "./seller-application.service.js";

import {
    listSellerApplications,
    reviewSellerApplication,
} from "./seller-review.service.js";

export const createSellerApplicationController = (
    db,
    client
) => {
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

    const getAdminApplications = async (req, res) => {
        const result = await listSellerApplications(
            db,
            req.query
        );

        res.send({
            success: true,

            ...result,
        });
    };

    const reviewApplication = async (req, res) => {
        const values = validateApplicationDecision(
            req.body
        );

        const application = await reviewSellerApplication(
            db,

            client,

            req.user.id,

            req.params.id,

            values
        );

        res.send({
            success: true,

            message:
                `Seller application ${values.decision} successfully.`,

            application,
        });
    };

    return {
        getApplication,

        submitApplication,

        getAdminApplications,

        reviewApplication,
    };
};