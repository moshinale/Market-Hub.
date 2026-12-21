# Instructor guide: how the project works

Use this as a quick map while opening the code. The comments added to the main handlers explain the key decisions beside the implementation.

## Login, session, and roles

- `auth.ts` configures NextAuth's Credentials sign-in. It validates the submitted email/password, checks the bcrypt hash in SQLite, requires verified email, and returns only safe user fields.
- `app/api/auth/[...nextauth]/route.ts` exposes NextAuth's sign-in, callback, session, and sign-out HTTP endpoints.
- `lib/session.ts` calls `auth()` on the server, looks the user up again in the database, and compares `sessionVersion`. This makes the current database role authoritative and lets a password change invalidate older sessions.
- `app/components/AuthContext.tsx` shares login, signup, session, and logout state with interactive React components. It improves UI state; server routes still enforce authentication and roles.
- Admin and staff pages use server-side role checks. Public signup always assigns the customer role. `scripts/promote-admin.mjs` is a command-line helper for an existing local account, not a public admin-signup route.

## Database and validation

- `prisma/schema.prisma` defines users, products, orders, addresses, tasks, verification/reset tokens, and login-attempt buckets.
- `lib/prisma.ts` builds a Prisma client with the SQLite driver adapter. `DATABASE_URL` selects the database file.
- API handlers validate incoming JSON with Zod. Browser form checks help customers, but the server repeats validation because browser requests can be changed.
- Passwords are bcrypt hashes. Email verification and password-reset URLs carry random one-time tokens; SQLite stores their SHA-256 hashes, not the usable token.

## Product and checkout flow

- Admin product routes check the signed-in user's role before allowing inventory edits.
- `app/components/AdminProducts.tsx` lets an administrator select a product image from their computer. `app/api/admin/products/images/route.ts` checks the admin session, size, and actual image file signature before saving it with a random filename. The database stores the returned image URL; `app/api/product-images/[filename]/route.ts` serves the stored file. `PRODUCT_UPLOAD_DIR` points to the Render persistent disk in production so images survive deployments.
- `app/api/orders/route.ts` accepts product IDs and quantities, then reloads current prices from the database. It calculates the total and reserves stock inside a transaction so the browser cannot set its own price and two checkouts cannot claim the same last item.
- Order items keep a title, price, and image snapshot. Later catalog edits therefore do not rewrite old receipts.
- Cash-on-delivery orders are created as placed. Card orders start as awaiting payment and redirect to Stripe-hosted Checkout.
- `app/api/payments/stripe/webhook/route.ts` checks Stripe's signature, verifies the order and amount, and only then marks payment as paid. The browser's return page is not treated as proof of payment.
- Staff order handlers allow only the next valid fulfillment status and send shipped/delivered notices when email is configured. Delivering a cash order also marks it paid.
- `lib/order-cancellation.ts` is shared by customers and staff. It claims the order, asks Stripe for a refund when the card was charged, and only then returns the stock. If Stripe rejects the request, the order goes back to its previous status.

## Automated tests

- `npm run test` runs the real API handlers against a temporary SQLite database built from `prisma/migrations`. Stripe calls are replaced with fake responses.
- GitHub Actions runs lint, type checks, tests, and a production build on every push to `main` and every pull request.

## Deployment

`DEPLOYMENT.md` has the Render setup, commands, environment variables, health check, first admin account steps, and backup notes. The current production path uses SQLite on one persistent disk and one app instance. For a multi-instance store, migrate the schema and migration history to managed PostgreSQL before scaling.
