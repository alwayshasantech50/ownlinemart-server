import express from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    createProfileController,
} from "./profile.controller.js";

export const createProfileRouter = (db, auth) => {
    const router = express.Router();

    const verifyToken = createVerifyToken(
        db,
        auth
    );

    const {
        getProfile,
        updateProfile,
    } = createProfileController(db);

    router.get(
        "/",
        verifyToken,
        getProfile
    );

    router.patch(
        "/",
        verifyToken,
        updateProfile
    );

    return router;
};