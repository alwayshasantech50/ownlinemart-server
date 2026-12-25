import {
    ACCOUNT_PROJECTION,
    findAuthUserById,
    getPublicAccount,
} from "../auth/auth.service.js";

import {
    ACCOUNT_STATUS,
    isActiveAccount,
} from "../auth/auth.constants.js";

import { createApiError } from "../../utils/apiError.js";

export const updateOwnProfile = async (
    db,
    userId,
    updates
) => {
    const currentUser = await findAuthUserById(
        db,
        userId
    );

    if (!currentUser) {
        throw createApiError(
            401,
            "Your account could not be found."
        );
    }

    if (!isActiveAccount(currentUser)) {
        throw createApiError(
            403,
            "Your account is restricted."
        );
    }

    const updatedUser = await db
        .collection("user")
        .findOneAndUpdate(
            {
                _id: currentUser._id,

                role: currentUser.role,

                accountStatus: ACCOUNT_STATUS.ACTIVE,
            },
            {
                $set: {
                    ...updates,

                    updatedAt: new Date(),
                },
            },
            {
                returnDocument: "after",

                includeResultMetadata: false,

                projection: ACCOUNT_PROJECTION,
            }
        );

    if (!updatedUser) {
        throw createApiError(
            403,
            "Your account permissions changed. Please try again."
        );
    }

    return getPublicAccount(updatedUser);
};