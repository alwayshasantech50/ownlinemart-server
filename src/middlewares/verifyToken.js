import {
    createLocalJWKSet,
    jwtVerify,
} from "jose";

import {
    findAuthUserById,
    findActiveSession,
    getPublicAccount,
} from "../modules/auth/auth.service.js";

import {
    JWT_AUDIENCE,
    isActiveAccount,
} from "../modules/auth/auth.constants.js";

import { createApiError } from "../utils/apiError.js";

export const createVerifyToken = (db, auth) => {
    const issuer = process.env.BETTER_AUTH_URL
        .trim()
        .replace(/\/+$/, "");

    const verifyToken = async (req, res, next) => {
        res.set("Cache-Control", "no-store");

        const authorization = req.headers.authorization;

        if (
            typeof authorization !== "string" ||
            authorization.length > 4096
        ) {
            return next(
                createApiError(
                    401,
                    "Please provide a valid login token."
                )
            );
        }

        const match = authorization.match(
            /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i
        );

        if (!match) {
            return next(
                createApiError(
                    401,
                    "Please provide a valid Bearer token."
                )
            );
        }

        const token = match[1];

        let publicKeys;

        try {
            const jwks = await auth.api.getJwks();

            publicKeys = createLocalJWKSet(jwks);
        } catch (error) {
            console.error(
                "JWT public key lookup failed:",
                error.name
            );

            return next(
                createApiError(
                    503,
                    "Unable to verify authentication right now."
                )
            );
        }

        let payload;

        try {
            const result = await jwtVerify(
                token,
                publicKeys,
                {
                    issuer,

                    audience: JWT_AUDIENCE,

                    algorithms: ["EdDSA"],

                    requiredClaims: [
                        "sub",
                        "sid",
                        "iat",
                        "exp",
                    ],
                }
            );

            payload = result.payload;
        } catch {
            return next(
                createApiError(
                    401,
                    "Your login token is invalid or expired."
                )
            );
        }

        if (
            typeof payload.sub !== "string" ||
            typeof payload.sid !== "string"
        ) {
            return next(
                createApiError(
                    401,
                    "Unable to identify your login session."
                )
            );
        }

        try {
            const session = await findActiveSession(
                db,
                payload.sid
            );

            if (
                !session ||
                session.userId?.toString() !== payload.sub
            ) {
                return next(
                    createApiError(
                        401,
                        "Your session has expired or been revoked."
                    )
                );
            }

            const user = await findAuthUserById(
                db,
                payload.sub
            );

            if (!user) {
                return next(
                    createApiError(
                        401,
                        "Your account could not be found."
                    )
                );
            }

            if (!isActiveAccount(user)) {
                return next(
                    createApiError(
                        403,
                        "Your account is restricted. Please contact support."
                    )
                );
            }

            req.user = getPublicAccount(user);

            req.authSessionId = payload.sid;
        } catch (error) {
            console.error(
                "Authentication database lookup failed:",
                error.name
            );

            return next(
                createApiError(
                    503,
                    "Unable to verify your account right now."
                )
            );
        }

        next();
    };

    return verifyToken;
};