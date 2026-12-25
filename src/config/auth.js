import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";

import {
    createAuthMiddleware,
    getSessionFromCtx,
    APIError,
} from "better-auth/api";

import { jwt } from "better-auth/plugins";

import { validateRegistration } from "../modules/auth/auth.validation.js";

import {
    USER_ROLES,
    ACCOUNT_STATUS,
    JWT_AUDIENCE,
    isActiveAccount,
} from "../modules/auth/auth.constants.js";

import {
    findAuthUserById,
} from "../modules/auth/auth.service.js";

export const createAuth = (db, client) => {
    const authURL = process.env.BETTER_AUTH_URL
        ?.trim()
        .replace(/\/+$/, "");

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

        disabledPaths: [
            "/update-user",
            "/change-email",
        ],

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
                overrideUserInfoOnSignIn: false,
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
                    defaultValue: USER_ROLES.BUYER,
                    input: false,
                },

                accountStatus: {
                    type: "string",
                    required: false,
                    defaultValue: ACCOUNT_STATUS.ACTIVE,
                    input: false,
                },

                phone: {
                    type: "string",
                    required: false,
                    defaultValue: "",
                    input: false,
                },

                bio: {
                    type: "string",
                    required: false,
                    defaultValue: "",
                    input: false,
                },
            },
        },

        plugins: [
            jwt({
                jwks: {
                    keyPairConfig: {
                        alg: "EdDSA",
                        crv: "Ed25519",
                    },
                },

                jwt: {
                    issuer: authURL,

                    audience: JWT_AUDIENCE,

                    expirationTime: "10m",

                    getSubject: ({ user }) => user.id,

                    definePayload: ({ session }) => ({
                        sid: session.id,
                    }),
                },

                disableSettingJwtHeader: true,
            }),
        ],

        databaseHooks: {
            user: {
                create: {
                    before: async (user) => {
                        return {
                            data: {
                                ...user,

                                role: USER_ROLES.BUYER,

                                accountStatus:
                                    ACCOUNT_STATUS.ACTIVE,
                            },
                        };
                    },
                },
            },

            session: {
                create: {
                    before: async (session, context) => {
                        const user = context?.context
                            ?.internalAdapter
                            ? await context.context.internalAdapter
                                .findUserById(session.userId)
                            : await findAuthUserById(
                                db,
                                session.userId
                            );

                        if (!isActiveAccount(user)) {
                            throw new APIError("FORBIDDEN", {
                                message:
                                    "Your account is restricted. Please contact support.",
                            });
                        }

                        return {
                            data: session,
                        };
                    },
                },
            },
        },

        hooks: {
            before: createAuthMiddleware(async (context) => {
                if (context.path === "/sign-up/email") {
                    const errorMessage = validateRegistration(
                        context.body || {}
                    );

                    if (errorMessage) {
                        throw new APIError("BAD_REQUEST", {
                            message: errorMessage,
                        });
                    }
                }

                const allowedPaths = [
                    "/ok",
                    "/jwks",
                    "/get-session",
                    "/sign-out",
                ];

                if (allowedPaths.includes(context.path)) {
                    return;
                }

                const session = await getSessionFromCtx(context);

                if (
                    session?.user &&
                    !isActiveAccount(session.user)
                ) {
                    throw new APIError("FORBIDDEN", {
                        message:
                            "Your account is restricted. Please contact support.",
                    });
                }
            }),
        },
    });
};