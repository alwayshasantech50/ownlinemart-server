import { Router } from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    verifyBuyer,
    verifySeller,
    verifyAdmin,
} from "../../middlewares/verifyRoles.js";

import {
    createProductController,
} from "./product.controller.js";

import {
    createSellerProductController,
} from "./seller-product.controller.js";

import {
    createAdminProductController,
} from "./admin-product.controller.js";

import {
    createPublicProductController,
} from "./public-product.controller.js";

import {
    createCreatorController,
} from "./creator.controller.js";

import {
    createCartController,
} from "./cart.controller.js";

import {
    createHomeMarketplaceController,
} from "./home-marketplace.controller.js";

import {
    createRecommendationController,
} from "./recommendation.controller.js";

import {
    createWishlistController,
} from "./wishlist.controller.js";


export const createProductRouter = (db, auth) => {
    const router = Router();

    const verifyToken = createVerifyToken(
        db,
        auth
    );

    const controller =
        createProductController(db);

    const sellerController =
        createSellerProductController(db);

    const adminController =
        createAdminProductController(db);

    const publicController =
        createPublicProductController(db);

    const homeController =
        createHomeMarketplaceController(db);

    const creatorController =
        createCreatorController(db);

    const cartController =
        createCartController(db);

    const recommendationController =
        createRecommendationController(db);

    const wishlistController =
        createWishlistController(db);

    // Seller Product uploads

    router.get(
        "/seller/uploads",
        verifyToken,
        verifySeller,
        controller.getDraft
    );

    router.post(
        "/seller/uploads",
        verifyToken,
        verifySeller,
        controller.prepare
    );

    router.post(
        "/seller/uploads/:id/submit",
        verifyToken,
        verifySeller,
        controller.submit
    );

    router.delete(
        "/seller/uploads/:id",
        verifyToken,
        verifySeller,
        controller.discard
    );

    // Seller product management

    router.get(
        "/seller/products",
        verifyToken,
        verifySeller,
        sellerController.list
    );

    router.get(
        "/seller/products/:id",
        verifyToken,
        verifySeller,
        sellerController.details
    );

    router.patch(
        "/seller/products/:id",
        verifyToken,
        verifySeller,
        sellerController.update
    );

    router.patch(
        "/seller/products/:id/archive",
        verifyToken,
        verifySeller,
        sellerController.archive
    );

    // Admin product management

    router.get(
        "/admin/products",
        verifyToken,
        verifyAdmin,
        adminController.list
    );

    router.get(
        "/admin/products/:id",
        verifyToken,
        verifyAdmin,
        adminController.details
    );

    router.patch(
        "/admin/products/:id/moderate",
        verifyToken,
        verifyAdmin,
        adminController.moderate
    );

    // Public marketplace

    router.get(
        "/public/home",
        homeController.overview
    );

    router.get(
        "/public",
        publicController.list
    );

    router.get(
        "/public/:id",
        publicController.details
    );

    router.get(
        "/public/creators/:sellerId",
        creatorController.details
    );

    // AI product recommendations

    router.post(
        "/buyer/recommendations",
        verifyToken,
        verifyBuyer,
        recommendationController.recommend
    );

    // Buyer wishlist

    router.get(
        "/buyer/wishlist",
        verifyToken,
        verifyBuyer,
        wishlistController.list
    );

    router.put(
        "/buyer/wishlist/:productId",
        verifyToken,
        verifyBuyer,
        wishlistController.save
    );

    router.delete(
        "/buyer/wishlist/:productId",
        verifyToken,
        verifyBuyer,
        wishlistController.remove
    );


    router.post(
        "/buyer/cart/quote",
        verifyToken,
        verifyBuyer,
        cartController.quote
    );

    return router;
};