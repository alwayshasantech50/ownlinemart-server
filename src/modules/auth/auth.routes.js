import express from "express";

import { toNodeHandler } from "better-auth/node";

import {
    getMe,
    createRoleCheck,
} from "./auth.controller.js";

import {
    verifyBuyer,
    verifySeller,
    verifyAdmin,
} from "../../middlewares/verifyRoles.js";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    createAdminUserController,
} from "./admin-user.controller.js";

export const addAuthRoutes = (app, auth) => {
    app.all(
        "/api/auth/*splat",
        toNodeHandler(auth)
    );
};

export const createAccountRouter = (db, auth) => {
    const router = express.Router();

    const verifyToken =
        createVerifyToken(db, auth);

    const adminUserController =
        createAdminUserController(db);

    router.get(
        "/me",
        verifyToken,
        getMe
    );

    // Administrator user management.

    router.get(
        "/admin/users",
        verifyToken,
        verifyAdmin,
        adminUserController.list
    );

    router.patch(
        "/admin/users/:id/status",
        verifyToken,
        verifyAdmin,
        adminUserController.updateStatus
    );

    router.patch(
        "/admin/users/:id/role",
        verifyToken,
        verifyAdmin,
        adminUserController.updateRole
    );

    // Development-only role verification endpoints.

    if (
        process.env.NODE_ENV !== "production" &&
        !process.env.VERCEL
    ) {
        router.get(
            "/test/buyer",
            verifyToken,
            verifyBuyer,
            createRoleCheck("Buyer")
        );

        router.get(
            "/test/seller",
            verifyToken,
            verifySeller,
            createRoleCheck("Seller")
        );

        router.get(
            "/test/admin",
            verifyToken,
            verifyAdmin,
            createRoleCheck("Admin")
        );
    }

    return router;
};