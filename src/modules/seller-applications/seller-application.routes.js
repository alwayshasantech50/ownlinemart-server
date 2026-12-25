import express from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    verifyBuyer,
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
    } = createSellerApplicationController(db);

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

    return router;
};