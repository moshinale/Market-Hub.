# MarketHub: online shop internship project

A full-stack online shop built with Next.js App Router, TypeScript, TanStack (Query, Table, and Form), Prisma 7, and SQLite.

| Who | What they can do |
| --- | --- |
| Guest | Browse, search, and filter products, read reviews, and fill a cart without signing in |
| Customer | Check out with coupons, track, edit, or cancel orders, keep a wishlist, and review products they received |
| Staff | Move orders through fulfillment, cancel orders before shipping, and manage tasks |
| Admin | Everything staff can do, plus sales analytics, products, stock, coupons, customers, and team roles |

## Requirements

- Node.js 22.13 or newer (use an LTS release: 22, 24, or 26)
- npm
- Internet access on the first local visit when the empty development catalog imports its demo products from DummyJSON

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the Render deployment steps and production environment variables.
See [INSTRUCTOR_GUIDE.md](./INSTRUCTOR_GUIDE.md) for the backend logic and source-file map.

## Run locally on Windows PowerShell

Open PowerShell in this folder (`next-api-demo`) and run:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd install
npm.cmd run db:generate
npm.cmd run db:migrate
```

The database is stored in `dev.db` in this project folder. Keep `.env` and `dev.db` local; `.env` contains secrets and both are ignored by Git.

If you already have a `.env`, keep it and check that `DATABASE_URL="file:./dev.db"` is present. NextAuth also needs a private `AUTH_SECRET`. Generate one in PowerShell:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Copy the generated value into `.env` as `AUTH_SECRET="the-generated-value"`. For deployment, set it in the hosting provider's private environment settings. Never commit `.env` or use the example placeholder as a real secret.

After saving the secret in `.env`, start the site:

```powershell
npm.cmd run dev
```

Then open [http://localhost:3000](http://localhost:3000).

Each `npm.cmd run dev` start creates a fresh local session ID, so signing in again is required after restarting the development server. Production sessions keep their configured seven-day lifetime.

## First use

1. Open `/signup` and create an account with a name, email, and password of at least eight characters.
2. Verify the email address. With Resend configured, open the emailed link. In local development without email settings, open the one-time link shown after signup.
3. Open `/login` and sign in. NextAuth checks the verified account in SQLite, verifies the bcrypt password hash, and creates a protected session.
4. Open `/shop`. No account is needed to browse. The first local visit imports demo products into SQLite if the catalog is empty. Search by product, brand, or SKU; filter by category, stock, and sale status; sort results; or open product details. A guest's cart is kept in the browser and joins the account's saved cart at sign-in, so the cart follows the customer to other devices.
5. Add delivery addresses from `/account`, or enter one during checkout. Choose cash on delivery, or choose card checkout after Stripe is configured. Enter a coupon code in the cart or at checkout to get its discount. A guest's code is kept and applied after they sign in.
6. After an order, open `/orders/{id}` to track it. Each step shows when it happened. Cash-on-delivery orders can be edited while placed. Customers can cancel a paid card order until staff confirm it, which requests a Stripe refund.
7. Staff or admin accounts can confirm, process, ship, and deliver orders, or cancel them any time before shipping. Cancelling a paid card order refunds it through Stripe, and delivering a cash order marks it paid. Customers receive an email after checkout and when the status changes to shipped or delivered, if email delivery is configured.
8. `/account` lets a customer update their name or password, manage saved delivery addresses, and view recent order history. A password change signs out existing sessions.
9. Select the heart on a product to save it to `/wishlist`. After an order is delivered, its customer can rate and review the products in it.
10. Sign out from the marketplace to end the current NextAuth session.

New signups are customers by design. To make a local admin account, first create an account at `/signup`, then run `npm.cmd run db:make-admin -- you@example.com` with that account's email. Sign out and back in so the admin role is loaded into the session. After that, invite staff and other admins from `/dashboard/admin/team`. This helper is a local command, not a public endpoint; never expose a public role selector or allow self-selected roles in a real app.

## Manage products and inventory

1. Sign in with an account whose database role is `admin`.
2. Open `/dashboard/admin/products` (also linked from the admin dashboard).
3. If the catalog is empty, choose **Import sample products** to copy sample listings from DummyJSON into the local database, or create your own product with the form.
4. Add or edit the product details, then choose the main product image from your computer. JPEG, PNG, WebP, and GIF files up to 5 MB are accepted. Optional additional image URLs can be listed for a product gallery.
5. Use the stock column to see inventory levels. Archiving hides a product from the customer catalog but keeps it and its previous order snapshots in the database; an archived product can be restored later.

The product catalog is stored in the SQLite `Product` table. In development, the first customer visit imports the sample catalog if the database has no products; an admin can also import it from the product page. Customer pages and checkout then read the local catalog. At checkout, the server rechecks the saved product price, minimum order quantity, and available stock, then decreases stock and saves the order in one database transaction. Editing an unprocessed order adjusts stock by the quantity difference. Cancelling an order returns its reserved stock.

## Run the store as an admin

- `/dashboard/admin/analytics` shows revenue, paid orders, average order, best sellers, and categories for 7, 30, or 90 days or 12 months. Revenue counts paid orders that were not cancelled, grouped by order date in UTC.
- `/dashboard/admin/coupons` creates percentage or fixed-amount codes with an optional minimum order, use limit, and last day. Each customer can use a code once.
- `/dashboard/admin/customers` finds a customer by name or email and shows their orders and total spent.
- `/dashboard/admin/team` invites team members, switches them between staff and administrator, or removes their access. A role change signs that person out, and admins cannot change their own role.

## Customer account and security

`/account` is available to any signed-in user. Name and password changes are checked on the server. Passwords are stored as bcrypt hashes. Saved delivery addresses belong to their account; only the signed-in owner can add, update, set a default, or remove them. Recent orders link to their tracking pages.

New accounts must verify their email before login. Verification and password-reset links contain random one-time tokens; the database stores only each token's SHA-256 hash. Verification links expire after 24 hours and password-reset links after one hour. Forgot-password responses do not disclose whether an email exists. Within a 15-minute window, login is blocked after five failures for one account, or 30 failures from one IP address, so one person cannot lock out a shared network. Emails and IP addresses are stored as hashes. Changing a password increments the account's session version, invalidating sessions from other devices.

Set `RESEND_API_KEY`, `EMAIL_FROM`, and the public `APP_URL` (for example, `https://shop.example.com`) to send email through Resend. Configure a verified sending domain before sending production email. Local development without Resend displays verification and reset links on screen.

## Card payments and order notifications

Also enable Stripe webhook events `refund.created`, `refund.updated`, and `refund.failed` so the tracking page can show whether a requested refund is pending, complete, or failed.

The card choice uses Stripe-hosted Checkout. The browser never sends card numbers to this app. The server calculates the order amount from saved product prices, reserves stock, and creates a pending order. The signed Stripe webhook at `/api/payments/stripe/webhook` confirms the payment and changes the order to placed. Expired checkout sessions release reserved stock. Cancelling a paid card order asks Stripe for a refund before the app releases that stock.

Set `APP_URL`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET` on the server. The card choice stays disabled until those values are present. Start with Stripe test keys, configure a webhook for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `checkout.session.expired`, and point it to `/api/payments/stripe/webhook`. Keep live keys and webhook secrets private in the hosting provider. Cash on delivery works without Stripe.

Order confirmation is sent for cash-on-delivery checkout and after card payment is confirmed. Shipped and delivered changes send status emails. Email failures do not undo a valid order or fulfillment update.

## Production data and backups

This project uses SQLite. In production, set `DATABASE_URL` to a file on the host's persistent disk (for example, `file:/data/markethub.sqlite`), not the app's temporary deployment directory. Deploy schema changes with `npm run db:deploy`. Use one app instance with a persistent mounted volume; ephemeral filesystems lose the database on redeploy, and multiple instances must not each write to separate SQLite files.

Set `DATABASE_BACKUP_DIR` to a persistent backup location. The deployment command `npm run start:managed` creates a startup backup and repeats it every 24 hours; `npm run db:backup` creates one manually. The script uses SQLite's online backup API and removes generated backups older than `DATABASE_BACKUP_RETENTION_DAYS` (30 by default). Keep another copy outside the database host and practice restoring it. For multiple instances or a larger store, migrate to managed PostgreSQL and use its managed backups and point-in-time recovery; the current Prisma migration history is SQLite-specific.

## TanStack

| Library | Where it is used | What it does |
| --- | --- | --- |
| TanStack Query | Every screen: shop, product page and reviews, wishlist, account, cart, order tracking, tasks, and all admin pages | Each screen loads its data from the API into one shared cache, loads it again after a change, and refreshes open orders |
| TanStack Table | Products, inventory, customers, and coupons | Sorting, searching, and paging |
| TanStack Form | Checkout, product form, and coupon form | Form values and one error message per field |

A server page only fills the cache with the same answer the API would give, and sends it with the page, so the browser does not ask for it twice. The screens never receive their data as props. During development, the round TanStack button opens the Query developer tools. It is in the bottom-left corner of the shop and product pages, and in the bottom-right corner of the other pages. Production builds leave it out.

After pulling this version for the first time, run `npm.cmd install` to get the new packages. The database does not change.

## Useful commands

| Command | What it does |
| --- | --- |
| `npm.cmd run dev` | Start the development server |
| `npm.cmd run build` | Create a production build with the Windows-compatible Webpack builder |
| `npm.cmd run start` | Serve the production build |
| `npm.cmd run start:managed` | Serve the production build and create scheduled SQLite backups |
| `npm.cmd run lint` | Run ESLint |
| `npm.cmd run typecheck` | Check TypeScript types |
| `npm.cmd run test` | Run the automated tests against a temporary database (never `dev.db`) |
| `npm.cmd run db:generate` | Generate Prisma Client from the schema |
| `npm.cmd run db:migrate` | Create/apply local database migrations |
| `npm.cmd run db:studio` | Open Prisma Studio (the current Studio release may reject this SQLite URL) |
| `npm.cmd run db:deploy` | Apply already-created migrations in a deployment |
| `npm.cmd run db:backup` | Create a timestamped SQLite backup and prune old generated backups |
| `npm.cmd run db:make-admin -- you@example.com` | Promote an existing local account to admin |

After changing `backend/database/schema.prisma`, run `npm.cmd run db:migrate`, then `npm.cmd run db:generate` if Prisma did not regenerate the client. Restart the dev server after changing `.env`.

## Main routes

### Pages

- `/account` (profile, password, saved addresses, and order history)
- `/forgot-password`, `/reset-password`, `/verify-email`
- `/` redirects to `/shop`
- `/shop` (public marketplace with search, filters, cart, and checkout; staff and admins see a preview without a cart)
- `/wishlist` (a customer's saved products)
- `/signup`, `/login`
- `/dashboard/customer` redirects to `/shop`
- `/orders/1` (track and edit your order; read-only for staff and admins)
- `/products/1` (public product information, photos, specifications, verified-buyer reviews, and quantity-aware add to cart)
- `/dashboard/admin` (shop overview, inventory alerts, and recent orders)
- `/dashboard/staff` (staff task manager)
- `/dashboard/admin/products` (admin-only product catalog and inventory)
- `/dashboard/staff/orders` (staff/admin order fulfillment)
- `/tasks` (task manager page; requires sign-in)
- `/dashboard/admin/inventory`, `/dashboard/admin/orders` (stock levels, and the order queue inside the admin area)
- `/dashboard/admin/analytics`, `/dashboard/admin/coupons`, `/dashboard/admin/customers`, `/dashboard/admin/customers/1` (admin only)
- `/dashboard/admin/team` (invite staff and administrators, and change roles)
- `/dashboard/admin/account` (the administrator's own profile and password)

### API

- `GET/PATCH /api/account` and `GET/POST /api/account/addresses` (profile and recent orders, password, and saved delivery addresses)
- `/api/auth/verify-email` and `/api/auth/password-reset` (one-time account links)
- `POST /api/payments/stripe/webhook` (signed Stripe Checkout events)
- `POST /api/auth/signup` — create a customer account
- `GET/POST /api/auth/[...nextauth]` — NextAuth sign-in, callback, session, and sign-out handlers
- `GET /api/auth/me` — return the signed-in user's public profile
- `GET /api/tasks` — list tasks visible to the signed-in user
- `POST /api/tasks` — create a task
- `PATCH /api/tasks` — update `{ "id": 1, "title": "..." }`
- `DELETE /api/tasks?id=1` — delete a task
- `GET /api/products` - public product search with filters, sorting, and pages
- `GET /api/shop` - everything the shop page shows: products, categories, and the biggest discount
- `GET /api/products/{id}` - one active product
- `GET/POST /api/products/{id}/reviews` - read the reviews (a signed-in customer also learns if they may review and what they wrote), or save your own review after delivery
- `DELETE /api/reviews/{id}` - delete your own review, or any review as an admin
- `GET/PUT/POST /api/cart` - read the signed-in customer's saved cart, set one product's quantity (0 removes it), or merge a guest cart into it
- `GET /api/wishlist` - the signed-in customer's saved product IDs
- `GET /api/wishlist/products` - the saved products themselves
- `PUT/DELETE /api/wishlist/{productId}` - save or remove a product
- `POST /api/coupons/check` - check a code against the cart
- `GET/POST /api/admin/coupons`, `PATCH /api/admin/coupons/{id}` - admin-only coupon list and creation, and switching a code on or off
- `GET /api/admin/customers` - admin-only customer list with `search`, `sort`, `dir`, and `page`; `GET /api/admin/customers/{id}` - one customer with their orders
- `GET /api/admin/overview` and `GET /api/admin/analytics?range=7d` - admin-only dashboard numbers and sales analytics
- `GET/POST /api/admin/users`, `PATCH /api/admin/users/{id}` - admin-only team list, invitation, and role change
- `GET /api/admin/products`, `POST /api/admin/products` - admin-only listing and product creation
- `PATCH /api/admin/products/{id}`, `DELETE /api/admin/products/{id}` - edit or archive a product
- `POST /api/admin/products/import-samples` - import samples into an empty catalog
- `PATCH /api/admin/inventory` - admin-only stock change for one product
- `POST /api/admin/products/images` - admin-only product image upload; `GET /api/product-images/{filename}` shows the image
- Product detail pages read the selected active item from SQLite by product ID.
- `GET /api/orders` — list the signed-in customer's recent orders
- `POST /api/orders` — validate prices and inventory, then create a COD order or start Stripe checkout
- `GET /api/orders/1` and `PATCH /api/orders/1` — view or edit your own placed order
- `POST /api/orders/1/cancel` — cancel your own order before fulfillment starts
- `GET/PATCH /api/staff/orders` — staff/admin fulfillment queue and status updates
- `GET /api/hello` — health-style example endpoint
- `GET /api/health` — database-aware hosting health check

Authenticated APIs read sessions through `auth()` and `getCurrentUser`; role and ownership checks happen on the server. Client components share sign-in, session state, and sign-out through `AuthProvider` and `useAuth()`. Checkout accepts product IDs and quantities from the browser, then recalculates prices and checks stock on the server. A guest's cart is stored in the browser; a customer's cart, wishlist, reviews, user profiles, addresses, products, orders, payment state, tracking codes, and order-line snapshots are stored in SQLite.

## Project layout

The code is in three folders, so the screens and the server are kept apart:

```text
frontend/            Everything that runs in the browser
  pages/             One screen per page (shop, checkout, account, admin pages)
  components/        Parts used by several screens (cart, tables, form fields)
  data/              TanStack Query: what each screen loads from the API, and the cache
  hooks/             Small helpers such as the cart and the wishlist
  styles/            The stylesheet
backend/             Everything that runs on the server
  api/               The API: one file per address, such as backend/api/orders/route.ts
  services/          The shop's rules: prices, stock, coupons, orders, emails, payments
  auth/              Sign-in, sessions, and who may do what
  database/          Prisma client, schema.prisma, and migrations
shared/              Used by both sides: Zod rules for forms, prices, dates, and data types
app/                 Only page addresses. Next.js needs this folder; each file passes
                     data from backend/ to a screen in frontend/
auth.ts              NextAuth Credentials provider and session callbacks
scripts/             Admin helper, safe SQLite backup, and managed production start
tests/               Automated tests for orders, access, forms, shop features, and analytics
public/              Static assets
```

`npm run lint` stops with an error if a file in `frontend/` imports from `backend/` (or the other way round). Code that both sides need goes in `shared/`.

## Troubleshooting

- **`DATABASE_URL` or database errors:** Make sure `.env` exists in this folder and contains `DATABASE_URL="file:./dev.db"`; run `npm.cmd run db:migrate`.
- **Prisma Client cannot be found:** Run `npm.cmd run db:generate`, then restart `npm.cmd run dev`.
- **Address already in use:** Stop the other server using port 3000, or run `npm.cmd run dev -- --port 3001` and open port 3001.
- **The product catalog is empty:** In development, refresh `/shop` with internet access to load the demo catalog. An admin can also import samples or add products manually. After products are saved, customer pages and checkout use the local database.
- **Prisma Studio says the `file:` protocol is unsupported:** Use `npm.cmd run db:make-admin -- you@example.com` to promote your existing local account. This project includes a local helper so admin setup does not depend on Studio.
- **Authentication secret error:** Set `AUTH_SECRET` in `.env` locally and in the hosting provider's private environment settings. Generate a new random value for production.
- **Card checkout is unavailable:** Set `APP_URL`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET`; configure the Stripe webhook path and events described above. Keep the keys server-only.
- **Verification or password-reset email does not arrive:** Configure `RESEND_API_KEY`, `EMAIL_FROM`, and `APP_URL`. In local development, use the one-time link displayed on screen.
- **Build fails when deployed:** Set `DATABASE_URL`, `AUTH_SECRET`, and `APP_URL` in the hosting provider. Use a persistent volume for the SQLite file, then apply migrations with `npm run db:deploy`.
- **Backups:** Set `DATABASE_BACKUP_DIR` to a persistent backup location. `npm.cmd run start:managed` creates backups on startup and every 24 hours; `npm.cmd run db:backup` creates one manually. Keep a separate off-host copy.

## Notes

This is an educational internship project. It uses NextAuth Credentials with JWT sessions, email verification and password recovery, login throttling, Stripe Checkout, and SQLite. A small single-instance deployment can use SQLite on persistent storage with scheduled backups. A multi-instance shop should migrate to managed PostgreSQL and its managed backup tools before scaling.
