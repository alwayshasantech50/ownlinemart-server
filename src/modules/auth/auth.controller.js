export const getMe = (req, res) => {
    res.status(200).send({
        success: true,

        message: "Account verified successfully.",

        user: req.user,
    });
};

export const createRoleCheck = (role) => {
    return (req, res) => {
        res.status(200).send({
            success: true,

            message: `${role} access granted.`,
        });
    };
};