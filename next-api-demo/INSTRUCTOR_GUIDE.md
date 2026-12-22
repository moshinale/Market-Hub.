# Instructor guide: how the project works

Use this as a quick map while opening the code. The comments added to the main handlers explain the key decisions beside the implementation.

## Login, session, and roles

- `auth.ts` configures NextAuth's Credentials sign-in. It validates the submitted email/password, checks the bcrypt hash in SQLite, requires verified email, and returns only safe user fields.
- `app/api/auth/[...nextauth]/route.ts` exposes NextAuth's sign-in, callback, session, and sign-out HTTP endpoints.
- `lib/session.ts` calls `auth()` on the server, looks the user up again in the database, and compares `sessionVersion`. This makes the current database role authoritative and lets a password change invalidate older sessions.
- `app/components/AuthContext.tsx` shares login, signup, session, and logout state with interactive React components. It improves UI state; server routes still enforce authentication and roles.
- `app/components/useHydrated.ts` keeps the submit button of every password form off until the page's JavaScript is running. Before that, the browser would send the form by itself and show the password in the address bar.
- Admin and staff pages use server-side role checks. Public signup always assigns the customer role. `scripts/promote-admin.mjs` is a command-line helper for an existing local account, not a public admin-signup route.

## Database and validation

- `prisma/schema.prisma` defines users, products, orders, order status events, saved carts, wishlists, coupons, reviews, addresses, tasks, verification/reset tokens, and login-attempt buckets.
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

## Public shop, search, and cart

- `app/shop/page.tsx` runs on the server and does not require a login. The search text, filters, and page number live in the URL, so a result page can be shared and the Back button works.
- `lib/catalog.ts` searches, sorts, and pages in the database, so the browser receives 24 products at a time instead of the whole catalog. User input is always passed as a query parameter, which prevents SQL injection.
- `app/components/useCart.ts` keeps a guest's cart in the browser. At sign-in it merges into the account's cart through `app/api/cart/route.ts`. The cart stores only product IDs and quantities; prices are read again at checkout.
- `lib/safe-path.ts` allows the login page to return people to a page on this site only, which prevents open-redirect links.

## TanStack on the front end and back end

- `lib/queries.ts` lists every TanStack Query in one place. Each has a key (its name in the cache) and a function that loads it from our API.
- Server side: a page such as `app/dashboard/admin/products/page.tsx` checks the role, reads the database, and stores the result under the same key. `lib/server-cache.tsx` sends it to the browser with the page. The page and its API route call the same function, for example `getAdminProducts()`, and `tests/tanstack.test.ts` checks that both give the same data.
- Browser side: components read with `useQuery` and change data with `useMutation`. After a change, the matching list is marked out of date and loads again. The cart and wishlist update on screen first, then show what the server saved.
- `app/components/DataTable.tsx` is the shared TanStack Table. Products, inventory, and coupons are sorted in the browser. Customers are sorted in the database by `lib/customers.ts`, because the browser only has one page of them. The sort name must be on a fixed list before it reaches SQL.
- `app/components/form.tsx` holds the shared TanStack Form fields. The form and its API use the same Zod rules (`lib/order-input.ts`, `lib/coupon-input.ts`, `lib/admin-product-input.ts`). The API still checks everything again, because a browser can be bypassed.
- `app/components/AuthContext.tsx` empties the cache at sign-in and sign-out, so one account never sees another account's data on a shared computer.
- Next.js still handles pages, routing, and the API. TanStack Start and TanStack Router are not used.

## Coupons and reviews

- `app/components/useCoupon.ts` holds the one coupon that the cart and the checkout share, and `CouponBox.tsx` draws it in both places. A guest's code stays in the browser tab, so it is applied after sign-in. The coupon is checked again whenever the cart changes.
- `lib/coupons.ts` holds the rules: active, not expired, minimum order met, use limit not reached, and once per customer. The checkout page can preview a discount, but `app/api/orders/route.ts` checks the coupon again while it creates the order. Cancelling an order frees its coupon.
- `lib/order-totals.ts` is shared by the browser and the server, so the displayed total and the charged total use the same calculation.
- `lib/reviews.ts` accepts a review only from a customer with a delivered order containing that product, one review per customer per product. Ratings on products without real reviews are labelled as samples.

## Admin tools and order history

- `lib/order-history.ts` records each status change with its time and the person who made it, in the same transaction as the change. Customers see the times; only staff see the names.
- `lib/analytics.ts` calculates revenue from orders that are paid and not cancelled. A cash order counts only after delivery, because that is when the money arrives.
- `app/api/admin/users/[id]/route.ts` changes team roles. It raises the person's `sessionVersion`, so their old session stops working, and it refuses to change the admin's own role.

## Automated tests

- `npm run test` runs the real API handlers against a temporary SQLite database built from `prisma/migrations`. Stripe calls are replaced with fake responses.
- GitHub Actions runs lint, type checks, tests, and a production build on every push to `main` and every pull request.

## Deployment

`DEPLOYMENT.md` has the Render setup, commands, environment variables, health check, first admin account steps, and backup notes. The current production path uses SQLite on one persistent disk and one app instance. For a multi-instance store, migrate the schema and migration history to managed PostgreSQL before scaling.
