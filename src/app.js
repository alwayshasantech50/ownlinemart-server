import {
    createCategoryRouter,
} from "./modules/categories/category.routes.js";

import {
    ensureCategoryIndexes,
} from "./modules/categories/category.service.js";

import express from "express";
import cors from "cors";

import { createAuth } from "./config/auth.js";

import {
    addAuthRoutes,
    createAccountRouter,
} from "./modules/auth/auth.routes.js";

import {
    createHealthRouter,
} from "./modules/health/health.routes.js";

import {
    notFound,
    errorHandler,
} from "./middlewares/errorHandler.js";

import {
    createProfileRouter,
} from "./modules/profile/profile.routes.js";

import {
    createSellerApplicationRouter,
} from "./modules/seller-applications/seller-application.routes.js";

import {
    ensureSellerApplicationIndexes,
} from "./modules/seller-applications/seller-application.service.js";

import {
    createProductRouter,
} from "./modules/products/product.routes.js";

import {
    createOrderRouter,
} from "./modules/orders/order.routes.js";

import {
    createPaymentRouter,
} from "./modules/payments/payment.routes.js";

import {
    ensureProductIndexes,
} from "./modules/products/product.service.js";

import {
    ensureOrderIndexes,
} from "./modules/orders/order.service.js";

import {
    ensurePaymentIndexes,
} from "./modules/payments/payment.service.js";

import {
    createReviewRouter,
} from "./modules/reviews/review.routes.js";

import {
    ensureReviewIndexes,
} from "./modules/reviews/review.service.js";

import {
    createSellerSalesRouter,
} from "./modules/sales/seller-sales.routes.js";

import {
    createAdminCommerceRouter,
} from "./modules/admin-commerce/admin-commerce.routes.js";

import {
    createSupportRouter,
} from "./modules/support/support.routes.js";

import {
    ensureSupportAIIndexes,
} from "./modules/support/gemini-chat.service.js";

import {
    ensureAdminUserIndexes,
} from "./modules/auth/admin-user.service.js";


export const configureApp = async (app, { db, client } = {}) => {
    const clientURL = (process.env.CLIENT_URL || "")
        .trim()
        .replace(/\/+$/, "");

    if (!clientURL) {
        throw new Error("CLIENT_URL is missing from .env.");
    }

    app.disable("x-powered-by");

    app.use(
        cors({
            origin: clientURL,
            credentials: true,
        })
    );

    const auth = createAuth(db, client);

    await ensureSellerApplicationIndexes(db);
    await ensureCategoryIndexes(db);
    await ensureProductIndexes(db);
    await ensureOrderIndexes(db);
    await ensurePaymentIndexes(db);
    await ensureReviewIndexes(db);
    await ensureSupportAIIndexes(db);
    await ensureAdminUserIndexes(db);
    
    // Register Better Auth before the JSON middleware.
    addAuthRoutes(app, auth);

    app.use(
        express.json({
            limit: "1mb",
        })
    );

    app.get("/", (_req, res) => {
        res.send("OwnlineMart server is running");
    });

    app.use(
        "/api/health",
        createHealthRouter(db)
    );

    app.use(
        "/api",
        createAccountRouter(db, auth)
    );

    app.use(
        "/api/profile",
        createProfileRouter(db, auth)
    );

    app.use(
        "/api/seller-applications",
        createSellerApplicationRouter(db, client, auth)
    );

    app.use(
        "/api/categories",
        createCategoryRouter(db, auth)
    );

    app.use(
        "/api/products",
        createProductRouter(db, auth)
    );

    app.use(
        "/api/orders",
        createOrderRouter(db, auth)
    );

    app.use(
        "/api/reviews",
        createReviewRouter(db, auth)
    );

    app.use(
        "/api/sales",
        createSellerSalesRouter(db, auth)
    );

    app.use(
        "/api/payments",
        createPaymentRouter(db, auth)
    );

    app.use(
        "/api/admin/commerce",
        createAdminCommerceRouter(db, auth)
    );

    app.use(
        "/api/support",
        createSupportRouter(db)
    );

    app.use(notFound);
    app.use(errorHandler);

    return app;
};