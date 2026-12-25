import { validateProfile } from "./profile.validation.js";

import { updateOwnProfile } from "./profile.service.js";

export const createProfileController = (db) => {
    const getProfile = (req, res) => {
        res.status(200).send({
            success: true,

            user: req.user,
        });
    };

    const updateProfile = async (req, res) => {
        const updates = validateProfile(req.body);

        const user = await updateOwnProfile(
            db,

            req.user.id,

            updates
        );

        res.status(200).send({
            success: true,

            message: "Profile updated successfully.",

            user,
        });
    };

    return {
        getProfile,
        updateProfile,
    };
};