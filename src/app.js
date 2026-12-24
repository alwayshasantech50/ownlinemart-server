import express from "express";
import cors from "cors";

import { createAuth } from "./config/auth.js";

import { addAuthRoutes } from "./modules/auth/auth.routes.js";
import { createHealthRouter } from "./modules/health/health.routes.js";

import {
    notFound,
    errorHandler,
} from "./middlewares/errorHandler.js";

export const configureApp = (app, { db, client } = {}) => {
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

    // Better Auth must be registered before JSON parsing.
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

    app.use(notFound);
    app.use(errorHandler);

    return app;
};