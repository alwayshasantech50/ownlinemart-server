export const USER_ROLES = Object.freeze({
    BUYER: "buyer",
    SELLER: "seller",
    ADMIN: "admin",
});

export const ACCOUNT_STATUS = Object.freeze({
    ACTIVE: "active",
    BLOCKED: "blocked",
});

export const JWT_AUDIENCE = "ownlinemart-api";

export const isActiveAccount = (user) => {
    return (
        Boolean(user) &&
        user.accountStatus === ACCOUNT_STATUS.ACTIVE &&
        Object.values(USER_ROLES).includes(user.role)
    );
};  