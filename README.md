# On Call

A first-person co-op game for 1–8 engineers. Keep a fictional retailer alive while your coworkers ship code, customers complain and management discovers the word “alignment.”

## Play

On Windows, extract the entire portable ZIP into a writable folder and double-click **Play On Call.cmd**. The game opens at [localhost:3210](http://localhost:3210). The host needs Node.js 24.10 or newer and Git on PATH. The portable package includes the compiled client and server. No npm install or API key is required. On macOS or Linux, run `node game.mjs` in the extracted folder.

Use **Stop On Call.cmd** to save and stop the local server, or press Ctrl+C in its terminal. Closing the browser leaves the company running. Time advances only while the server is running. The active game autosaves to `data`. Keep that directory private, especially `host-key.txt`, saved topics, and game history. Choose **Use a one-time invite or host key** and enter the key to recover an existing host login in a new browser. This rotates the host session.

## Internship and first-week onboarding

Choose **Internship** from the title screen or **Game menu → Start a guided internship** from an existing host game. Accepting creates a separate save and disconnects the current team. The host can return to the old company from Saved games. To interview first, choose **Interview Mode → Intern interview**. The intern track covers a student project, clarifying an ambiguous request, tracing a loop with free hints and asking a teammate for help. A successful interview leads to the same employer’s internship offer. The interview is optional.

On Monday, **Nina Patel**, your senior engineer, waves beside your monitor. Aim at her and press **E**, click her, or use the Nina button. Take the five-stop office tour and open your first-week guide. You can return from any app via **Guide** or **Internship**. The in-app task strip offers contextual hints. You can also ask Nina for help in Slack.

| Workday | What you practice |
| --- | --- |
| Monday | Find your own Trello card and turn an ambiguous request into something a teammate can verify. |
| Tuesday | Replay one checkout safely. Use the receipt number to query its database row and match the trace. |
| Wednesday | Bring evidence to a mentor, read a TypeScript conditional and trace a first attempt. |
| Thursday | Change a single timeout, compare six test carts and ask Nina for a pull request review. |
| Friday | Present a demo with a remaining risk, close the ticket and read the manager’s feedback. |

Finish each practical task and answer its knowledge check. Wrong answers receive coaching and can be retried without a penalty. Your progress, feedback and final evaluation are individual even in a shared office. The five days advance with your work, independently of the store clock. Midpoint feedback arrives after four lessons. The final handoff is shared in simulated Slack and Trello. Surprise faults and autonomous releases are off. Intern contributions stay on review branches.

The curriculum draws on [Shopify’s account of pairing and mentor PR reviews](https://shopify.engineering/the-developer-intern-experience), [Asana’s guide to intern mentorship and midpoint feedback](https://asana.com/inside-asana/engineering-guide-to-intern-mentorship) and [Microsoft’s student hiring guide](https://careers.microsoft.com/v2/global/en/hiring-tips/student-interviewing). The five-day schedule and scoring are game mechanics.

Open **Internship → Tutorial library** on your computer for a walkthrough of each first-week task. Choose **Incident practice** to investigate seven cases. Read the page, acknowledge it, pick a response and check the evidence before resolving. You can retry each decision. Practice leaves shared production, phone alerts and the eight graded lessons alone. Your browser remembers completed exercises.

## Sandbox

Choose **Sandbox** on the title screen or select it while hosting a room. The **Code & outages** button in the office and **Sandbox** on the computer open the controls. There are no quotas, surprise failures, automatic coworker releases or phone alerts.

- Use **Open Studio** to edit the main branch, then **Deploy to sandbox** to try changes without review. A supported change can go live even when its business tests fail. Try a very short payment deadline and watch Incidents, Service logs and Storefront.
- Import the game’s TypeScript policies (`checkout.ts`, `pricing.ts`, `inventory.ts`) or a saved JSON pack. Export a pack to move a set of rules to another Sandbox. The interpreter checks the supported function signatures and expressions. It cannot execute arbitrary repositories or install packages.
- Under **Outages**, the host can trigger a provider slowdown, a database connection leak, a bad stock import, a traffic surge or a stalled worker. Investigate, repair and verify with the regular game tools. Everyone in the room shares changes. For a custom outage, open **Custom outage** and adjust the payment delay, traffic, checkout servers, database connections or fulfillment worker. You can combine multiple failures and repair them one at a time.
- **Reset code** returns the policies to their starting versions. **Restore sandbox** also restores service configuration, restocks empty shelves and closes the active incident. Only the host can restore the whole sandbox. Prior orders, incident history and Git history remain available.

## Your first shift

- **Interview Mode → Junior engineer interview** starts a four-round hiring loop before you accept a job. Review a change, run real SQL against example and hidden datasets, and handle an outage. Score at least 75/100 to earn an offer. No job is required to practice.
- **New game** rolls a company from twelve retail niches. Reroll to change its name, products, prices, first assignment, Git repository and code policies. A save preserves the generated business. Random traffic and events continue to vary.
- **Career** has no deadline. **Rush hour** gives you 30 simulated minutes for four objectives. **Nightmare** gives you 15 minutes for all five. The clock supports pause, 1×, 4× and 12×. Open incidents prevent victory. Finish early for bonus points. After the verdict you can keep playing.
- Move with **WASD**, run with **Shift**, and move the mouse to look. **Hold Alt** to point and click freely, then release it to look again. Press **E** at a workstation. Clicking empty office space lets the browser capture the mouse for continuous turning. Press Esc to release capture. Arrow keys also turn the camera. Use **Q** to call out to the team. On touchscreens, drag on the lower left to walk and on the right to look. If WebGL is unavailable, the directory still opens the game tools.
- Aim at your monitor and press **E** or select **Computer**. Follow **Start here** for one suggested task. Interns get Nina’s current lesson. When an incident is active, the next step points to the response.
- Choose **Desktop** to minimize the current app or **Ctrl+K** to search for tools by name or task. The yellow **Back to office** button on the monitor works from every app. **Esc** closes an open dialog first, then returns you to the office. Reopen **Computer** to resume your work. The office and simulation keep running while you work.
- Click the **quota panel** to jump to an objective. Open **Game menu → Title screen and saved games** to resume a different company. Switching games disconnects the team and preserves the former save. Only the active company runs.
- To learn the workflow, open the onboarding card in **Trello**, claim it and verify the requested value. Try an order, look it up with SQL, and check the receipt. Slack DMs and public channels are separate.
- In **IDE**, edit an inventory, pricing or timeout policy. Run checks and replay carts, then commit and open a PR. In **GitHub**, ask for review and merge the approved change. Deploy it when you’re ready. The editor accepts the limited TypeScript syntax documented in the generated repository. Only approved policy expressions affect checkout. Arbitrary scripts never run as game code. People with local filesystem access can use GitHub → Clone, edit in a separate working copy, push a feature branch and select Sync Git.
- For chaos on demand, use **Overview → Start drill**, or ask Alex to open a PR. Automatic coworker deployment is opt-in under Simulation settings. An approval does not guarantee a safe change.

## Studio and Patch

Press **I** in the office, use the laptop at your desk, or choose **Open IDE** in GitHub. Choose a branch in Studio, then open `checkout.ts` for payment timing, `pricing.ts` for VIP discounts or `inventory.ts` for stock and purchase limits. The generated repository’s README explains your employer’s launch rules. The order type and smoke tests are available for reference.

Studio keeps a local draft in this browser for each player and branch. Saving preserves your draft. Teammates see your work once you commit it to a pull request. Keep a separate clone or commit work you want to retain before clearing browser storage or switching computers.

| Shortcut | In Studio |
| --- | --- |
| **Ctrl+I** | Ask Patch about the selected code. |
| **Ctrl+Enter** | Run the draft checks. |
| **Ctrl+S** | Save the local draft. |
| **Ctrl+backtick** | Toggle the terminal. |
| **Ctrl+Space** | Show completions. |
| **Tab** | Accept a completion or inline suggestion. |

The simulated terminal supports `help`, `ls`, `cat checkout.ts`, `git diff`, `npm test`, `replay` and `ask <question>`. It operates on game files and has no access to a host shell.

### A first change with Patch

1. **Ask** about a line such as `order.attempts > 1`. Try “Explain this selection in plain English.” The built-in assistant reads the draft and uses the repository’s actual checks and cart replays.
2. Use **Plan** for “Help with my internship ticket” or **Review** for “Find bugs and compare with production.” A passing smoke test can still miss a payment deadline.
3. In **Edit**, try “Increase baseMs by 100 ms.” Outside the internship, try “Set the VIP discount to 15%” or “Set the guest limit to 5 units.” Inspect the proposed diff before applying. Applying a change updates the draft and starts a new test run.
4. Check all six carts against production. On the internship ticket, each deadline should gain exactly 100 ms with identical totals and reservation decisions. Commit the change and open the pull request in the game’s GitHub. Request Nina’s review. Interns keep the branch open for their demo. In other modes, merging and deploying are separate actions.

Patch works offline with rules for this game’s three policy files. It can explain code, diagnose common failures, follow up on recent questions and propose specific edits. It cannot execute arbitrary programs, commit a patch, send messages or deploy. The game parses candidate policies in its restricted interpreter and runs the checks before returning an edit. Inspect replay warnings even when all checks pass.

### Optional coding model

For broader coding questions, the host can configure an OpenAI-compatible chat completions endpoint. Set these environment variables in the shell that launches the game. A PowerShell example for a locally hosted model follows.

```powershell
$env:CODE_MODEL_URL = "http://127.0.0.1:8080/v1/chat/completions"
$env:CODE_MODEL = "your-model-name"
node game.mjs
```

Replace the example endpoint and model name with your provider’s values. Set `CODE_MODEL_KEY` privately if the provider requires a bearer token. For a source checkout, use `npm start` after building. HTTPS is required except on loopback. The coding model is configured separately from coworker chat.

The model option is opt-in for each request. Enabling it sends the mode, current prompt (up to 2,000 characters), filename, selection (up to 1,800 characters), all three editable draft policies (up to 8,192 characters each), and a check and replay summary to that endpoint. Source comments and selections may contain sensitive information. Only use an endpoint you trust and keep secrets out of the game. The request excludes chat history, the internship journal, host paths, login credentials and other game records unless you include them in the prompt or code. A provider may charge for requests. A timeout or unusable response falls back to the local assistant.

## Responding to a page

Acknowledge within five simulated minutes. Use the incident channel to coordinate. Compare the last deployment, failed receipts, trace IDs, logs, and database state. Post public updates to the fake storefront. A release freeze blocks deployments and allows rollbacks. Verify at least 20 simulated seconds of healthy probes before resolving. File a blameless retrospective to create a prevention ticket.

The desktop SQL console queries the live SQLite game database. Reads are restricted to approved tables and operations. Allowed stock and runtime updates show a confirmation preview. Amounts are in cents. For example:

```sql
SELECT id, status, amount FROM orders ORDER BY id DESC LIMIT 10;
```

The five injected faults have different remedies in Service logs. For regressions, use Deployments to roll back or ship a fix. No real cards, customers, purchases or GitHub/Slack/Trello accounts are involved.

## Real phone alerts

1. Install [ntfy](https://ntfy.sh/) on the phone and allow notifications.
2. Open **Computer → On call**. Copy your randomly generated topic into the phone app as a subscription on ntfy.sh.
3. Switch on mobile pages, verify the time zone and quiet hours, save settings and send a test page. Check your phone. An accepted request confirms server delivery to ntfy, not display by the device.

The default is off. Enabled pages transmit simulated incident IDs and symptoms to the public ntfy service over HTTPS. Anyone with the topic can read or post to it. Do not share it. Equal start and end hours allow overnight alerts. A manual test bypasses quiet hours. Other pages respect real-world quiet hours and a 15-second rate limit. Escalation timers use game time. Primary coverage rotates every simulated day.

## Playing together

1. Choose **Host room** on the title screen or in **Multiplayer**. Name the room, enter a player name, choose the company and mode, then select **Create room**. Each room has its own Git history, company database, chat and clock. Your ordinary save stays separate.
2. For friends on different networks, select **Enable internet play → Go online**. Copy the **16-character internet code** and send it privately. Keep the hosting tab open. No IP address, port forwarding or VPN is required.
3. Guests select **Ready**. The host chooses **Start shift** when ready. A room holds eight players including the host. Late arrivals can join an unlocked room. **Lock room** blocks new arrivals while letting current players reconnect.
4. Open the people button for the roster, code and leave controls. Closing a tab keeps a seat. **Leave room** releases a guest seat. The host keeps their room. Use **Your rooms** in the same browser to return. Room clocks pause when nobody is connected. Keep the original host browser profile and its cookies.

### Joining from anywhere

Open **Join room** in an updated copy of On Call and enter the four groups of characters and a display name. Spaces and hyphens are optional. Friends without the game can use **Download guest file** in the host lobby. The host sends them the resulting `Join On Call.html` once. Save that file and open it in a current desktop browser such as Chrome or Edge. It contains the playable guest client and no invitation, saves or server credentials. Guests need no Node.js, Git or account. Keep the same browser profile and file location to reclaim a seat after a disconnect. Only open a guest file from a trusted source.

Internet play is opt-in per room. **Stop internet play** disconnects internet guests and leaves local play running. Refreshing the host tab resumes sharing. The same browser remembers that room’s code when you go online again. Create a new room for a fresh code. Treat the code as a password. Anyone with it can join an unlocked room and play with the shared company, including editing the simulated code and database. Hosting, external integrations and phone setup stay local.

PeerJS Cloud introduces browsers using a one-way digest of the code. Google and Cloudflare STUN servers help find usable network addresses. These services can see connection metadata. Direct connections can reveal IP addresses to other players. The browsers verify the room secret and exchange game data through encrypted WebRTC channels. The host’s game server and files stay on the host machine.

If a join fails, check that the host tab is open, the room has a free seat and the host still shows **Internet**. A firewall or a restrictive router can prevent direct WebRTC connections even when discovery works. Try another network or use an optional TURN relay. To use your own relay, set `ON_CALL_TURN_URLS` (comma-separated TURN addresses), `ON_CALL_TURN_USERNAME` and `ON_CALL_TURN_CREDENTIAL` in the local host server’s environment before starting. A relay address looks like `turns:relay.example.org:5349?transport=tcp`. Only the authenticated room host on a loopback-bound server receives these credentials. The standalone file needs no changes. Some managed networks block WebRTC entirely.

### Local play and private servers

On the same game server, enter the **eight-character local code** or paste the local room link into **Join room**. On one computer, use different browser profiles for different players. For devices on the same trusted private Wi-Fi or Ethernet, the host can choose **Enable LAN play**, review the warning and confirm. Copy the new link after enabling. The game shares only enabled rooms on the selected private address. Traffic is unencrypted. No firewall settings are changed. **Turn off LAN** disconnects network players in this room. Network sharing is off again after a server restart.

The original solo save still supports **Create invite** for one-time guests. Those invitations expire after 30 minutes. Reusable room codes are separate.

For a centrally managed private server, use a trusted private network or an HTTPS reverse proxy with WebSocket forwarding. Set **PUBLIC_URL** to the exact reachable origin before starting. Preserve the Host and Origin headers and forward `/live` and `/bridge` upgrades. The default bind is 127.0.0.1. Only set HOST_BIND to a private interface when needed. Keep the server behind access controls. Do not expose the game or an internal database directly to the public internet.

Example for a reverse proxy on the same machine, in PowerShell:

```powershell
$env:PUBLIC_URL = "https://your-private-game.example"
node game.mjs
```

On a privately hosted server, the host enters the key from the data directory on the job offer form. Sign in as the server host to create rooms on a remotely configured server. One solo company and multiple independent rooms can run at once. For private PeerJS discovery, set `ON_CALL_SIGNAL` on both full installations to the same HTTPS PeerServer base URL. The standalone file always uses public PeerJS discovery.

## Source build and services

The source project uses Next.js static export, React, Three.js, Node, WebSockets and Git. Run `npm ci`, `npm run build` and `npm start`. Use `npm test` and `npm run check` for tests and type checks. Run `node make-portable.mjs ../portable` after building for a ready-to-play directory. Edit the generated repository from a separate clone, not the seed template.

Run `node monitor-smoke.mjs ../portable` from the source directory to test the workstation. The script starts a separate loopback server, creates a temporary company and checks the desktop, all 13 apps and the return controls on desktop and phone layouts. It uses Chrome or Edge on Windows. Set `CHROMIUM_PATH` to the browser executable on other systems. Test screenshots and an isolated save are written to the temporary folder printed at launch.

The optional Compose profile includes the game, a mock payment authorization service, Redis telemetry queue, PostgreSQL analytics worker and Prometheus. Set WAREHOUSE_PASSWORD to a private random value and run `docker compose up --build -d`. Retrieve the first host key privately with `docker compose exec game cat /app/data/host-key.txt`. Open http://localhost:3210. Prometheus is on http://localhost:9090 and exposes the parcel_production metric. Stopping the payments container breaks checkout after its authorization probe fails. Restart it to restore the provider. The game database remains SQLite. PostgreSQL stores sampled metrics and recent receipts for analytics, not the authoritative transaction ledger. Local play simulates payment and worker behavior in process.

To check the multiplayer, tutorial and Sandbox flows, build a separate test copy with `node make-portable.mjs ../rooms-test-build`. Then run `node rooms-smoke.mjs`, `node tutorial-smoke.mjs` or `node sandbox-smoke.mjs --studio`. For internet play, use `node make-portable.mjs ../internet-test-build` and `node internet-smoke.mjs`. It uses two isolated game servers and a loopback signaling fixture with real WebRTC channels. The tests use temporary saves and separate player profiles. Set `CHROMIUM_PATH` to override the browser location and `ON_CALL_TEST_OUTPUT` to choose an existing folder for evidence. The production build also generates `out/Join-On-Call.html`.

Coworkers use stateful, role-specific scripts by default. To enrich chat replies, set TEAM_MODEL_URL to a trusted OpenAI-compatible chat completions endpoint, TEAM_MODEL to the model name and optionally TEAM_MODEL_KEY. HTTPS is required except for localhost. This sends up to eight messages in the relevant conversation, including names and private messages in that conversation, with role and incident context. Obtain participants’ agreement before enabling it. Model output is chat text only. Code contributions use bounded templates.

## Design notes

- [Slack’s incident commander account](https://slack.engineering/slacks-incident-on-2-22-22/) informed incident roles, handoffs and parallel customer reports.
- [A merchant’s checkout outage report](https://community.shopify.com/t/why-wont-my-checkout-page-open-on-my-ecommerce-site/182199/1) informed lost sales, traceable complaints and storefront updates.
- [Cloudflare’s rollback postmortem](https://blog.cloudflare.com/5-december-2025-outage/) informed production freezes, rollback and the stability check.
- [Stripe’s retry guidance](https://stripe.com/blog/idempotency) informed idempotent checkout. Replay an existing receipt and verify no second charge occurs.
- [Scam With Your Friends](https://store.steampowered.com/app/4954910/Scam_With_Your_Friends/) inspired the shared office, quota pressure and performance review. The office geometry, characters, dialogue and challenges were built for this game.

## Browser guest site

Send friends [Join On Call](https://join-on-call-tmd6e.silveryshrew.chatgpt.site) and share the internet code privately. Keep the host tab open. To rebuild the public guest page, run `node make-guest.mjs out/index-guest.html` and publish that file as index.html on HTTPS.
