import express from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    verifyBuyer,
    verifyAdmin,
    verifyRole,
} from "../../middlewares/verifyRoles.js";

import {
    USER_ROLES,
} from "../auth/auth.constants.js";

import {
    createSellerApplicationController,
} from "./seller-application.controller.js";

export const createSellerApplicationRouter = (
    db,
    client,
    auth
) => {
    const router = express.Router();

    const verifyToken = createVerifyToken(
        db,
        auth
    );

    const {
        getApplication,

        submitApplication,

        getAdminApplications,

        reviewApplication,
    } = createSellerApplicationController(
        db,
        client
    );

    router.get(
        "/me",

        verifyToken,

        verifyRole(
            USER_ROLES.BUYER,
            USER_ROLES.SELLER
        ),

        getApplication
    );

    router.post(
        "/",

        verifyToken,

        verifyBuyer,

        submitApplication
    );

    router.get(
        "/admin",

        verifyToken,

        verifyAdmin,

        getAdminApplications
    );

    router.patch(
        "/admin/:id",

        verifyToken,

        verifyAdmin,

        reviewApplication
    );

    return router;
};