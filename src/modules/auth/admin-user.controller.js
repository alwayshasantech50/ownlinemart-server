import {
    validateAdminUserQuery,
    listAdminUsers,
    updateAdminUserStatus,
    updateAdminUserRole,
} from "./admin-user.service.js";

export const createAdminUserController = (db) => {
    const list = async (
        req,
        res,
        next
    ) => {
        try {
            const query =
                validateAdminUserQuery(
                    req.query
                );

            if (!query) {
                return res.status(400).send({
                    success: false,

                    message:
                        "Invalid user filter or pagination value.",
                });
            }

            const result =
                await listAdminUsers(
                    db,
                    query
                );

            res.set(
                "Cache-Control",
                "no-store"
            );

            res.send({
                success: true,

                ...result,
            });
        } catch (error) {
            next(error);
        }
    };

    const updateStatus = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await updateAdminUserStatus(
                    db,
                    req.user.id,
                    req.params.id,
                    req.body
                );

            res.set(
                "Cache-Control",
                "no-store"
            );

            res.send({
                success: true,

                message: !result.changed
                    ? "The account already has this status."
                    : result.user.accountStatus === "blocked"
                        ? "User account blocked successfully."
                        : "User account reactivated successfully.",

                ...result,
            });
        } catch (error) {
            next(error);
        }
    };

    const updateRole = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await updateAdminUserRole(
                    db,
                    req.user.id,
                    req.params.id,
                    req.body
                );

            res.set(
                "Cache-Control",
                "no-store"
            );

            res.send({
                success: true,

                message: result.changed
                    ? `User role changed to ${result.user.role} successfully.`
                    : "The user already has this role.",

                ...result,
            });
        } catch (error) {
            next(error);
        }
    };

    return {
        list,
        updateStatus,
        updateRole,
    };
};