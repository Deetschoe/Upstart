# Rooms of friends on Cloudflare

Free plan, no card. When a day is used up, friends cannot see each other until midnight UTC and the
game goes on alone. There is no bill.

1. Make an account at https://dash.cloudflare.com/sign-up. Stay on the Free plan.
2. In `wrangler.jsonc`, put the address of the game into `ALLOWED_ORIGINS`: `https://` and the name,
   no slash at the end, a comma between two.
3. From this folder: `npx wrangler login`, then `npx wrangler deploy`. It prints an address like
   `https://upstart-rooms.NAME.workers.dev`.
4. From the top folder, build the game with that address and publish it:
   `VITE_ROOMS_URL=wss://upstart-rooms.NAME.workers.dev/ws pnpm build:static`, then
   `npx wrangler pages deploy deploy/site --project-name playupstart --branch main`
5. Try it: Online Mode, pause, Invite, and open the link on another computer.

To take it down: `npx wrangler delete`, and build without that address. The Invite button is then gone.
How much of a day is used: dashboard, Workers & Pages, upstart-rooms, Metrics.
What it can do and what it cannot is in `docs/ARCHITECTURE.md`, section 8.
