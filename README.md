# OwnlineMart — Backend API

OwnlineMart Server is the REST API backend for the OwnlineMart multi-vendor digital product marketplace.

The backend manages authentication, authorization, digital product uploads, marketplace operations, payment verification, protected downloads, customer reviews, analytics and AI-assisted features.

## Live Links

- [Live Website](https://ownlinemart-client.vercel.app)
- [Live Server](https://ownlinemart-server.vercel.app)

## GitHub Repositories

- [Client Repository](https://github.com/alwayshasantech50/ownlinemart-client)
- [Server Repository](https://github.com/alwayshasantech50/ownlinemart-server)

## Core Features

- Better Auth authentication with MongoDB integration.
- Google OAuth authentication.
- JWT verification and role-based access control.
- Buyer, Seller and Administrator authorization.
- Modular REST API architecture.
- Seller application and product approval workflows.
- Dynamic search, filtering, sorting and pagination.
- MongoDB aggregation pipelines and database indexes.
- Secure Supabase digital product storage.
- Authorized uploads and short-lived signed download links.
- Server-side price and order validation.
- SSLCommerz sandbox payment integration.
- Payment callback and IPN handling.
- Transaction verification and payment reconciliation.
- Duplicate-payment settlement protection.
- Platform commission and seller earnings calculation.
- Verified-purchase review management.
- Administrative user, product and review moderation.
- Wishlist management.
- Gemini-powered product recommendations.
- AI Buddy22L marketplace support knowledge base.

## Technology Stack

- JavaScript (ES6+)
- Node.js
- Express.js
- MongoDB Atlas
- Better Auth
- MongoDB Adapter
- JOSE and JWT
- Supabase Storage
- SSLCommerz Sandbox
- Google Gemini API
- Google OAuth

## Authentication and Authorization

Better Auth manages user registration, authentication and login sessions.

Protected Express endpoints verify the JWT issued by Better Auth. The backend checks the corresponding active session, user account status and database role before granting access.

Role-based middleware and resource ownership checks prevent users from accessing protected operations or resources belonging to other users.

## Backend Architecture

The server follows a feature-based modular architecture.

```text
src/
├── config/
├── middlewares/
├── modules/
│   ├── auth/
│   ├── categories/
│   ├── seller-applications/
│   ├── products/
│   ├── orders/
│   ├── payments/
│   ├── reviews/
│   ├── sales/
│   ├── admin-commerce/
│   ├── storage/
│   └── support/
├── utils/
└── app.js

index.js
```

## Running the Server Locally

1. Install dependencies.

   ```bash
   npm install
   ```

2. Create a `.env` file using `.env.example` as a reference.

3. Configure the required environment variables for:

   - MongoDB Atlas
   - Better Auth
   - Google OAuth
   - Supabase Storage
   - SSLCommerz Sandbox
   - Gemini API

4. Configure the local application URLs.

   ```env
   PORT=7000
   CLIENT_URL=http://localhost:3000
   BETTER_AUTH_URL=http://localhost:7000
   PAYMENT_CLIENT_URL=http://localhost:3000
   ```

5. Start the development server.

   ```bash
   npm run dev
   ```

6. Open `http://localhost:7000` to check the server.

## API Endpoints

| Endpoint | Purpose |
|---|---|
| `/` | Server availability |
| `/api/health` | Server health check |
| `/api/auth` | Authentication |
| `/api/me` | Authenticated account |
| `/api/products` | Product management and discovery |
| `/api/orders` | Marketplace orders |
| `/api/payments` | Payment operations |
| `/api/reviews` | Product reviews |
| `/api/sales` | Seller sales |
| `/api/categories` | Category management |
| `/api/seller-applications` | Seller applications |
| `/api/admin/commerce` | Administrative commerce operations |
| `/api/support` | AI Buddy22L support |

## Payment Security

The backend calculates order amounts, initiates SSLCommerz payment sessions, validates transactions and verifies eligible purchases before granting download access.

Pending and high-risk payments are not automatically treated as successful payments.

Payment reconciliation allows eligible transactions to be recovered if the browser redirection or callback fails.

## Environment Security

Never commit `.env`, database credentials, authentication secrets, payment credentials, storage service keys or AI API keys to GitHub.

Use `.env.example` with placeholder values for documentation.

## Payment Mode

SSLCommerz Sandbox is used exclusively for development and educational demonstration.

## Developer

Developed by Al Amin Hasan.

OwnlineMart — All rights reserved by Luminous.