import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import {
    createAuthMiddleware,
    APIError,
} from "better-auth/api";

import { validateRegistration } from "../modules/auth/auth.validation.js";

export const createAuth = (db, client) => {
    const authURL = process.env.BETTER_AUTH_URL;
    const secret = process.env.BETTER_AUTH_SECRET;

    const clientURL = process.env.CLIENT_URL
        ?.trim()
        .replace(/\/+$/, "");

    const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

    if (!authURL || !secret || !clientURL) {
        throw new Error(
            "Better Auth environment variables are missing."
        );
    }

    if (secret.length < 32) {
        throw new Error(
            "BETTER_AUTH_SECRET must contain at least 32 characters."
        );
    }

    if (!googleClientId || !googleClientSecret) {
        throw new Error(
            "Google authentication environment variables are missing."
        );
    }

    return betterAuth({
        appName: "OwnlineMart",

        baseURL: authURL,

        secret,

        database: mongodbAdapter(db, {
            client,
        }),

        trustedOrigins: [clientURL],

        emailAndPassword: {
            enabled: true,
            minPasswordLength: 6,
            maxPasswordLength: 128,
            requireEmailVerification: false,
            autoSignIn: false,
        },

        socialProviders: {
            google: {
                clientId: googleClientId,
                clientSecret: googleClientSecret,
            },
        },

        account: {
            accountLinking: {
                enabled: false,
            },
        },

        session: {
            expiresIn: 60 * 60 * 24 * 7,
            updateAge: 60 * 60 * 24,

            cookieCache: {
                enabled: false,
            },
        },

        user: {
            additionalFields: {
                role: {
                    type: "string",
                    required: false,
                    defaultValue: "buyer",
                    input: false,
                },

                accountStatus: {
                    type: "string",
                    required: false,
                    defaultValue: "active",
                    input: false,
                },
            },
        },

        hooks: {
            before: createAuthMiddleware(async (context) => {
                if (context.path !== "/sign-up/email") {
                    return;
                }

                const errorMessage = validateRegistration(
                    context.body || {}
                );

                if (errorMessage) {
                    throw new APIError("BAD_REQUEST", {
                        message: errorMessage,
                    });
                }
            }),
        },
    });
};