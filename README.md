# FreshPress Laundry Shop — Pick-Up & Order Tracker

A full-stack laundry pick-up, booking, order tracking, and shop operations web application built with **React**, **TypeScript**, **Tailwind CSS v4**, **Framer Motion**, and **Supabase** (PostgreSQL, Auth, Storage, and Row Level Security). Designed with an Apple macOS Sequoia / visionOS-inspired interface featuring a **3-Mode Theme Switcher** (Light, Dark, and Glass), real-time KPI analytics, and an end-to-end GCash receipt verification workflow.

---

## Live Deployment & Repository

- **Live Deployment URL:** https://laundry-shop-tracker-shz3.vercel.app
- **GitHub Repository:** https://github.com/FernanBajador/laundry-shop-tracker

---

## Key Features

- **Multi-Role RBAC (Admin & Customer):** Email/password authentication via Supabase Auth with role-gated routing (`ProtectedRoute`) separating public landing pages, Customer portals (`/customer`, `/customer/book`, `/orders/:id`, `/profile`), and Admin consoles (`/admin`, `/admin/orders`, `/admin/services`).
- **Multi-Service Booking Cart:** Customers choose between **Pick-Up & Delivery** or **Walk-In** service modes, browse categorized laundry services (`kg`, `piece`, `load`), adjust live quantities in a sticky order summary cart, and submit multi-item bookings in one flow.
- **Interactive Transparent 3D Exploded Washer Hero:** Scroll-linked and slider-controlled interactive exploded-view washing machine showcase (`InteractiveWasherHero.tsx`) with clickable callouts, smooth Framer Motion spring physics, reduced-motion support, and studio backlighting in Dark Mode.
- **3-Mode Theme Switcher (Light / Dark / Glass):** Persistent global theming (`ThemeContext` + `localStorage['freshpress-theme']`) with zero-flash pre-paint initialization in `index.html`, spring-animated segmented toggle (`ThemeSwitcher.tsx`) in desktop and mobile navigation, visionOS frosted vibrancy orbs in Glass mode, clean elevated surfaces in Light mode, and OLED-contrast surfaces in Dark mode.
- **Live Order Tracker & Status Audit Timeline:** Dedicated order detail tracker (`/orders/:id`) with a step-by-step progress pipeline (`pending` → `picked_up` → `washing` → `drying` → `folding` → `out_for_delivery` → `completed` / `cancelled`), automatic database-triggered audit log history (`order_status_logs`), printable claim stub modal (`ClaimStubModal.tsx`), and post-completion star ratings/reviews (`OrderReviewCard.tsx`).
- **GCash QR Checkout, Private Receipt Upload & Admin Payment Verification:** Selecting **GCash** at checkout expands a QR panel (permanently wrapped in a pure-white scanner-safe frame across all themes), optional reference number input, and validated image upload (`.jpg`, `.jpeg`, `.png`, `.webp`, max 5 MB) to Supabase Storage's private `payment-receipts` bucket. Admins review receipts via time-limited signed URLs (`ReceiptViewerModal.tsx`) and approve payments in one click (`Unpaid` → `Paid`, displaying `"Pending Verification"` while awaiting review). **COD (Cash on Delivery)** and walk-in cash are also supported.
- **Real-Time SQL View KPI Dashboard (`laundry_dashboard_summary`):** Admin overview (`/admin`) queries the PostgreSQL `laundry_dashboard_summary` view for live pending pickups, active loads, out-for-delivery counts, completed orders, unpaid orders, total orders, completed PHP (`₱`) revenue, and average customer rating, paired with clickable pipeline filters and an interactive Order Queue & Services Manager.
- **375px Mobile Responsiveness:** Responsive layouts with zero horizontal overflow at 375px mobile width across all public, customer, and admin routes, including mobile card layouts for order queues and a slide-over mobile navigation drawer.

---

## Tech Stack

| Layer | Technology | Version / Role |
| :--- | :--- | :--- |
| **Frontend Framework** | React + Vite | React `^19.3.1`, Vite `^8.4.2`, React Router `^7.18.7` |
| **Language** | TypeScript | `^7.0.2` (strict type-checking via `tsc -b`) |
| **Styling** | Tailwind CSS | `^4.3.5` (`@tailwindcss/vite`) + custom 3-mode CSS variables |
| **Motion & Icons** | Framer Motion & Lucide React | `framer-motion ^15.0.2`, `lucide-react ^1.89.0` |
| **Backend & Database** | Supabase | `@supabase/supabase-js ^2.120.0` (PostgreSQL, Auth, Private Storage, RLS) |
| **Hosting & Routing** | Vercel | Static SPA deployment with `vercel.json` client-side rewrites |

---

## Database Architecture Summary

The complete PostgreSQL schema lives in [`supabase/schema.sql`](./supabase/schema.sql) and follows **Third Normal Form (3NF)** across **7 core tables**, a reporting **SQL View**, **2 triggers**, and **Row Level Security (RLS)** on every table plus private Storage:

### Normalized Tables (3NF)
1. **`public.profiles`** — 1:1 extension of `auth.users` storing `full_name`, `phone`, `default_address`, and `role` (`'admin' | 'customer'`).
2. **`public.service_categories`** — Laundry service groupings (e.g., Regular Laundry, Dry Cleaning, Bulky Items, Express Service).
3. **`public.services`** — Catalog items linked to `service_categories` with `unit_type` (`'kg' | 'piece' | 'load'`), `price_per_unit`, and `is_active`.
4. **`public.orders`** — Order header with auto-generated `LND-...` `tracking_code`, `service_mode`, `pickup_address`, `pickup_date`, `status`, `payment_method` (`'cod' | 'gcash' | 'cash_walkin'`), `payment_status` (`'unpaid' | 'paid'`), `payment_receipt_url`, `payment_reference`, `total_amount`, `assigned_rider`, and `special_instructions`.
5. **`public.order_items`** *(M:N Junction Table)* — Resolves the many-to-many relationship between `orders` and `services`, storing `quantity`, snapshot `unit_price`, and a PostgreSQL `GENERATED ALWAYS AS (ROUND(quantity * unit_price, 2)) STORED` `subtotal` column.
6. **`public.order_status_logs`** — Chronological audit timeline recording every status transition with `updated_by`, `location_note`, `notes`, and `changed_at`.
7. **`public.order_reviews`** — 1:1 customer rating (`1–5`) and review comment per completed order.

### Views, Triggers & Security
- **SQL View — `public.laundry_dashboard_summary`:** Aggregates live shop KPIs (`pending_pickups`, `active_loads`, `out_for_delivery`, `completed_orders`, `unpaid_orders`, `total_orders`, `total_completed_revenue`, `average_rating`) with `WITH (security_invoker = true)` so RLS is always respected.
- **Auth Trigger — `public.handle_new_user()` (`on_auth_user_created`):** Automatically inserts a `public.profiles` record with default `role = 'customer'` whenever a new user signs up via Supabase Auth.
- **Audit Trigger — `public.log_order_status_change()` (`trg_log_order_status_change`):** Automatically appends tracking updates to `order_status_logs` on order insert or status update.
- **Row Level Security (RLS):** Enabled on all 7 tables using a `SECURITY DEFINER` helper (`public.is_admin()`). Customers can only read/manage their own profiles, pending orders, order items, status logs, and reviews; Admins have full shop management access; public/anonymous visitors can only read active service categories and services.
- **Private Storage Bucket (`payment-receipts`):** Stores uploaded GCash payment receipts under `${user.id}/${timestamp}-${filename}` with Storage RLS policies restricting uploads/reads to the owning customer and admins; receipts are rendered exclusively via temporary signed URLs (`createSignedUrl`).

---

## Project Structure

```text
.
├── index.html                  # Pre-paint theme script + app shell
├── package.json                # Dependencies and Vite/TypeScript scripts
├── vercel.json                 # Vercel SPA rewrite rules
├── vite.config.ts              # Vite + React + Tailwind v4 + manual chunk splitting
├── .env.example                # Placeholder environment variables template
├── public/
│   └── images/                 # Transparent washer renders & GCash QR image
├── supabase/
│   └── schema.sql              # 3NF tables, indexes, triggers, SQL view, RLS, seed data
└── src/
    ├── App.tsx                 # Route definitions, RBAC guards, ambient mesh canvas
    ├── index.css               # 3-mode CSS variables (Light/Dark/Glass) & print styles
    ├── context/                # AuthContext & ThemeContext
    ├── lib/supabase.ts         # Supabase client initialization
    ├── types/database.ts       # TypeScript definitions matching Supabase schema
    ├── utils/                  # Framer Motion presets & order/payment formatting helpers
    ├── components/             # Navbar, ProtectedRoute, Washer Hero, Modals, UI primitives
    └── pages/                  # Landing, Auth, Customer Portal, Order Tracker, Admin Suite
```

---

## Environment Variables

Create a `.env.local` file in the project root (copied from [`.env.example`](./.env.example)) and configure the exact same variables in Vercel:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `VITE_SUPABASE_URL` | Yes | Your Supabase project API URL (e.g., `https://your-project-ref.supabase.co`). |
| `VITE_SUPABASE_ANON_KEY` | Yes | Your Supabase client-side `anon` / publishable key (safe for browser use with RLS enabled). |

> **Security Notice:** Never expose a Supabase `service_role` key in any `VITE_*` variable or client-side code, and never commit `.env` or `.env.local` to Git (both are explicitly excluded in [`.gitignore`](./.gitignore)).

---

## Local Setup Instructions

### Prerequisites
- **Node.js** 18+ and **npm**
- A **Supabase** project initialized with [`supabase/schema.sql`](./supabase/schema.sql) and a private Storage bucket named `payment-receipts`

### Steps

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/FernanBajador/laundry-shop-tracker.git
   cd laundry-shop-tracker
   npm install
   ```

2. **Configure environment variables:**
   ```bash
   # macOS / Linux
   cp .env.example .env.local

   # Windows PowerShell
   Copy-Item .env.example .env.local
   ```
   Open `.env.local` and fill in your `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

3. **Start the local development server:**
   ```bash
   npm run dev
   ```

4. **Create a production build (type-check + Vite bundle):**
   ```bash
   npm run build
   ```
   *(Optional)* Preview the production bundle locally with `npm run preview`.

---

## Deployment Notes (Vercel + Supabase)

1. **Import to Vercel:** Connect the GitHub repository (`FernanBajador/laundry-shop-tracker`) in Vercel. Vercel auto-detects **Vite** (`Build Command: npm run build`, `Output Directory: dist`).
2. **Environment Variables:** In **Vercel Project Settings → Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for Production and Preview environments.
3. **SPA Rewrites (`vercel.json`):** The root [`vercel.json`](./vercel.json) routes all client-side React Router paths (`/admin`, `/admin/orders`, `/admin/services`, `/customer`, `/customer/book`, `/orders/:id`, `/profile`, `/login`, `/register`) to `/index.html` while still serving static assets from `/public` and `/dist/assets`:
   ```json
   {
     "rewrites": [
       { "source": "/(.*)", "destination": "/index.html" }
     ]
   }
   ```
4. **Supabase Auth URL Configuration:** After your first deployment, open **Supabase Dashboard → Authentication → URL Configuration** and add your live Vercel domain:
   - **Site URL:** `https://<your-project>.vercel.app`
   - **Redirect URLs:** `https://<your-project>.vercel.app/**` (and `http://localhost:5173/**` for local development)
5. **Static Assets Check:** Ensure `public/images/washer-assembled.png`, `public/images/washer-exploded.png`, and `public/images/gcash-qr.png` are committed in `public/images/` with exact lowercase filenames for Linux-based Vercel builds.
