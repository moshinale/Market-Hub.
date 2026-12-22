# Deployment guide

This guide prepares the project for a small, single-instance deployment on Render. The site uses server-rendered pages, API routes, and SQLite, so create a **Node Web Service**, not a static site. Render documents Web Services for Next.js apps that use server-side logic, and files outside a mounted persistent disk are temporary. See [Render's Next.js guide](https://render.com/docs/deploy-nextjs-app) and [persistent disk guide](https://render.com/docs/disks).

## 1. Put the project in a Git repository

The app is in the `next-api-demo` folder of the repository. `render.yaml` tells Render to build and start the app in that folder (`rootDir`). If you publish `next-api-demo` as a repository of its own, remove the `rootDir` line.

Do not upload `.env`, `dev.db`, or `backups/`. The `.gitignore` file excludes these local secrets and database files. Keep `.env.example` as the safe list of required settings.

## 2. Create the Render service

In Render, choose **New → Blueprint** and connect the GitHub repository. Set **Blueprint Path** to `next-api-demo/render.yaml`, because Render looks for the file in the top folder by default. Render reads [`render.yaml`](./render.yaml), which sets the Node runtime, build/start commands, health check, persistent disk, and non-secret environment values. Review the plan and disk before creating the service. A paid service is required for a persistent disk. Keep this app at one instance while it uses SQLite; Render does not allow a disk-backed service to scale to multiple instances. Redeploys briefly stop the app while Render switches the disk to the new instance.

## 3. Add private environment settings

Enter these in Render's Environment settings. Replace example values with your own; never put real keys in source files or GitHub.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | `file:/var/data/markethub.sqlite` |
| `DATABASE_BACKUP_DIR` | `/var/data/backups` |
| `DATABASE_BACKUP_RETENTION_DAYS` | `30` |
| `PRODUCT_UPLOAD_DIR` | `/var/data/uploads/products` |
| `AUTH_SECRET` | A new random secret; use Render's generated secret option |
| `AUTH_TRUST_HOST` | `true` (already set by the Blueprint for Render's reverse proxy) |
| `APP_URL` | The public HTTPS URL Render assigns to this service |
| `RESEND_API_KEY` | Your Resend API key |
| `EMAIL_FROM` | A sender address on a domain verified with Resend |
| `STRIPE_SECRET_KEY` | A Stripe test secret key while testing |
| `STRIPE_WEBHOOK_SECRET` | The signing secret for this service's Stripe webhook |

The service URL is known after Render creates the Blueprint. Set `APP_URL` to that exact HTTPS URL, then redeploy. Product images uploaded by an administrator are saved under `PRODUCT_UPLOAD_DIR`, which points into the persistent disk so they remain available after a deployment. Leave email and Stripe keys empty until you have configured those providers; signup stays unavailable until email delivery is configured, and card checkout stays disabled until Stripe is configured.

## 4. Configure email and card payments

In Resend, verify a sending domain and use its sender address for `EMAIL_FROM`. Send a verification email and a password-reset email to confirm delivery.

In Stripe, start with test mode. Add a webhook endpoint at:

```text
https://YOUR-SITE-URL/api/payments/stripe/webhook
```

Enable `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `refund.created`, `refund.updated`, and `refund.failed`. Copy the endpoint's signing secret into `STRIPE_WEBHOOK_SECRET`. The application confirms payments from signed webhooks, not the customer's return page. Stripe documents Checkout and webhook-based fulfillment in its [Checkout guide](https://docs.stripe.com/payments/existing-customers?platform=web&ui=stripe-hosted).

## 5. Create the first admin account

After email delivery works, sign up on the deployed site and verify the email. In the Render service Shell, from the project directory, run:

```sh
npm run db:make-admin -- your-email@example.com
```

Sign out and sign back in, then open `/dashboard/admin/products` to add products or import the sample catalog. Public sign-up intentionally creates customer accounts only.

## 6. Verify and back up

Open `/api/health`; it should return `{"status":"ok"}`. Then check sign-up and verification, login, account settings, saved addresses, checkout with cash on delivery, and order tracking. Test card payments with Stripe test mode before switching to live keys.

`start:managed` runs the app and creates a SQLite backup at startup and every 24 hours. `npm run db:backup` also creates a backup manually. The script retains the newest 30 days by default. Keep a copy outside the service disk as well; a backup on the same disk does not protect against losing that disk.

## Database limit

This deployment keeps SQLite on one persistent disk and one app instance. That is suitable for a small learning/demo deployment. For a multi-instance or higher-traffic store, migrate the Prisma schema and migration history to managed PostgreSQL before scaling; this codebase's current migrations are SQLite-specific. Render also documents that attaching a persistent disk removes zero-downtime deploy behavior.
