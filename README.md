# NH — Nargiz's Handmade

Responsive crochet product catalogue with a protected admin panel, shared product storage, shopping cart, and WhatsApp order form.

## Run locally

1. Install Node.js 20 or later and PostgreSQL.
2. Create a local PostgreSQL database, then install dependencies in this folder:

   ```powershell
   npm install
   ```

3. Set a private admin password, a random session secret, and the database URL in PowerShell:

   ```powershell
   $env:ADMIN_PASSWORD = "your-long-unique-password"
   $env:SESSION_SECRET = (node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))")
   $env:DATABASE_URL = "postgresql://user:password@localhost:5432/nargiz_handmade"
   ```

   Start the site:

   ```powershell
   npm start
   ```

4. Open `http://localhost:3000`. Use **İdarəetmə** to sign in.

The order tables are created automatically when the server starts. Without `DATABASE_URL`, the site can be previewed, but order checkout and order history are unavailable. Site text, product details, and uploaded JPG images are saved in the `data` folder by default; the cart stays in each customer's browser. Never commit passwords or connection strings.

## Deploy on Railway

1. Create a Railway PostgreSQL service.
2. Create the web service from this project's GitHub repository.
3. In the web service's Variables, add:
   - `ADMIN_PASSWORD`: a unique password with at least 12 characters. There is no preset admin password.
   - `SESSION_SECRET`: a random secret with at least 32 characters; generate it with the command above.
   - `DATABASE_URL`: reference the PostgreSQL service, for example `${{Postgres.DATABASE_URL}}` if its Railway service name is `Postgres`.
   - `DATA_DIR`: `/data`.
   - `NODE_ENV`: `production`.
4. Add a persistent volume to the web service and mount it at `/data`.
5. Deploy. Railway supplies `PORT`; the server listens on that port.
6. Generate a Railway domain in the web service's **Settings → Networking**. Open the domain and sign in using **İdarəetmə**.

PostgreSQL stores order history. The volume stores site text, product data, and uploaded photos so they survive redeployments. The file-based site data is intended for a single Railway web-service instance.

## Shop and admin

The admin panel can edit the homepage and contact text, WhatsApp number, hero image, and products, and view the 100 most recent order requests. Admin access uses the Railway `ADMIN_PASSWORD`; sessions are signed, HttpOnly, SameSite cookies and expire after eight hours.

Customers can select products, enter their name, phone, address, map location, and optional note. Submitting checkout first saves the customer details and a product snapshot to PostgreSQL, then opens WhatsApp with the order filled in. The order history marks the request as awaiting WhatsApp; the site cannot tell whether the customer actually sent the message. These order details are visible only in the protected admin panel. The map uses OpenStreetMap and requires an internet connection. Browser location access also requires customer permission and HTTPS or localhost.
