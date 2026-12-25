import {
    USER_ROLES,
    ACCOUNT_STATUS,
} from "../modules/auth/auth.constants.js";

import { createApiError } from "../utils/apiError.js";

export const verifyRole = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            return next(
                createApiError(
                    401,
                    "Authentication is required."
                )
            );
        }

        if (
            req.user.accountStatus !== ACCOUNT_STATUS.ACTIVE
        ) {
            return next(
                createApiError(
                    403,
                    "Your account is restricted."
                )
            );
        }

        if (!allowedRoles.includes(req.user.role)) {
            return next(
                createApiError(
                    403,
                    "You do not have permission to access this feature."
                )
            );
        }

        next();
    };
};

export const verifyBuyer = verifyRole(
    USER_ROLES.BUYER
);

export const verifySeller = verifyRole(
    USER_ROLES.SELLER
);

export const verifyAdmin = verifyRole(
    USER_ROLES.ADMIN
);