<p align="center"><img src="assets/icon.png" width="120" alt="TNet Baby Proof"></p>
<h1 align="center">TNet Baby Proof</h1>
<p align="center"><b>Photograph each room. Your own AI finds every baby hazard, marks where each fix goes, and gives you the exact Amazon list, cost and install guide.</b><br>
Free, open source, by <a href="https://transformaiton.net/tools/tnet-baby-proof">Transform<b>ai</b>ton</a>. No API key. No account with us.</p>

```
Setup github.com/transformaiton-ai/tnet-baby-proof
```
<p align="center">Paste that line into Claude, ChatGPT or any AI assistant that can run commands, and it installs Baby Proof for you. Or download the installer from <a href="https://github.com/transformaiton-ai/tnet-baby-proof/releases/latest">Releases</a>.</p>

![Marked photo: every red dot is a fix](docs/img/marked-photo.jpg)

## What it does

| | |
|---|---|
| 📸 **Room by room** | Add a room, take a few photos from different corners, add notes ("crawling, 9 months"). |
| 🧠 **Your own AI plan** | Claude, ChatGPT or Gemini, signed in with the plan you already have. No API key, nothing to pay us. |
| 📍 **Marked photos** | Red numbered dots on your real photo show exactly where each product goes. |
| ✨ **AI makeover** | With a ChatGPT plan, Baby Proof redraws the room with every product installed. |
| 🛒 **One-click Amazon cart** | The whole house, every product and quantity, in one Amazon cart. You check out yourself. |
| 🛠️ **Installation mode** | Room-by-room checklist with steps for every product. Alo dances when a room is done. |
| 📦 **Inventory** | 50 top baby-proofing products to start. Add any product by pasting its Amazon link, edit, delete, sync prices. |
| 💼 **Vendor area** | For baby-proofing pros: customers, many houses, markup %, consultation fee, branded proposals, Stripe payment links. Opens with the vendor code. |

![Shopping list](docs/img/room-list.jpg)
![House report](docs/img/house-report.jpg)

## Install

**Easiest:** paste `Setup github.com/transformaiton-ai/tnet-baby-proof` into your AI assistant.

**Windows:** download `TNet-Baby-Proof-Setup-x.y.z-x64.exe` from [Releases](https://github.com/transformaiton-ai/tnet-baby-proof/releases/latest) and run it. If Windows says "unknown publisher", press **More info**, then **Run anyway**.

**Mac:** download the `.dmg`, drag Baby Proof to Applications, then right-click it and choose **Open** the first time.

**From source (any computer with Node.js 20+):**
```
git clone https://github.com/transformaiton-ai/tnet-baby-proof
cd tnet-baby-proof
npm install
npm start
```

## Set up your AI plan (one time)

Pick the plan you have in Baby Proof's Settings. It shows these same two lines with Copy buttons.

| Plan | Step 1: install | Step 2: sign in | After picture |
|---|---|---|---|
| Claude (Pro, Max, Team) | Windows PowerShell: `irm https://claude.ai/install.ps1 \| iex` · Mac: `curl -fsSL https://claude.ai/install.sh \| bash` | type `claude` and sign in | Marked photo |
| ChatGPT (Plus, Pro, Team) | `npm install -g @openai/codex` | `codex login` | Marked photo + AI makeover |
| Gemini (Google account) | `npm install -g @google/gemini-cli` | type `gemini` and sign in with Google | Marked photo |

Then press **Test my plan**. Your photos stay on your computer and go only to the AI plan you picked.

## How to use

1. **My house:** press **Add a room**, pick the type.
2. Add 1 to 12 photos (press the box or drop files on it). Add notes if you like.
3. Press **Scan this room**. Red dots appear on the photo; the shopping list fills in with counts, packs, prices and install steps.
4. Missing something? **+ Add product** picks any product from the inventory with your own note.
5. Repeat for every room, then open **House report**: totals per room and for the house.
6. Press **Add all to Amazon cart**. Amazon opens in your browser with everything in the cart; sign in and order.
7. When the box arrives, open **Installation** and tick each item as you install it.

## Vendor area

Press **VENDOR LOGIN** at the top right and type the vendor code. Then you get:

- **Customers:** many customers, each with one or more houses and their rooms.
- **Pricing:** markup % (100% means double: a $10.00 item shows as $20.00) and a consultation fee added once per house.
- **Proposal:** a branded page and PDF with the plan room by room, the price per room and the total. Your cost and markup never show.
- **Stripe:** paste your own restricted Stripe key (Products, Prices and Payment Links: Write; Checkout Sessions: Read). Baby Proof makes a payment link for the exact total. The key is encrypted on your computer and sent only to Stripe. Or use a pay-what-you-want Stripe link instead.

### Vendor codes (owner only)

Codes are never stored anywhere. `vendor-lock.json` holds only salted scrypt hashes: the owner's code plus one code for each vendor. Every copy of the app reads the newest `vendor-lock.json` from this repo at vendor login and at each start, so changes work right away.

```
npm install
npm run vendor-codes -- add 5          # make 5 new vendor codes (shown once, save them)
npm run vendor-codes -- list           # see which codes exist (no codes shown)
npm run vendor-codes -- remove vendor-03   # switch one vendor's code off
npm run vendor-codes -- set-owner      # change the owner's code
git add vendor-lock.json
git commit -m "Vendor codes"
git push
```

Each computer remembers the code that unlocked it. A removed code locks that computer again at its next start. The app works without a server, so it cannot stop someone from typing the same code on a second computer; remove the code if that happens. The app is open source, so use long codes: a short number can be guessed from its hash with enough computer time.

## Prices and the weekly update

`catalog/catalog.json` is the product list every app reads when you press **Sync prices**. The starter prices came from review pages (each product says where and when). Amazon does not let software read its pages, so prices are refreshed by `scripts/update-prices.mjs` from a data source:

- **Keepa** (keepa.com, paid API): add the repository secret `KEEPA_KEY`.
- **Amazon Creators API** (needs an Associates account with qualifying sales): add `CREATORS_CLIENT_ID`, `CREATORS_CLIENT_SECRET` and `ASSOCIATE_TAG`.

The GitHub Action **Weekly price update** runs every Monday and commits new prices. With no secret set it changes nothing.

## Amazon affiliate tag

`catalog/catalog.json` has `"amazon": { "associateTag": "transformaito-20", "tagEnabled": false }`. When `tagEnabled` is `true`, product links and the cart link carry the tag, and every copy of the app picks that up at its next Sync. It ships switched off on purpose: the Amazon Associates Program Participation Requirements (section 5) do not allow Associates links in installable software except Approved Mobile Applications, so check with Amazon before turning it on.

## Privacy

Everything is saved in a folder on your own computer. Photos go only to the AI plan you choose. There is no server, no tracking and no account with us.

## Safety note

Baby Proof suggests products; it is not a professional safety inspection. Only a screw-mounted gate is suggested for the top of stairs. Always follow each maker's instructions, check recalls at [cpsc.gov](https://www.cpsc.gov/Recalls), and supervise your child.

## More free tools

Made by [Transformaiton](https://transformaiton.net). More free tools at [transformaiton.net/tools](https://transformaiton.net/tools). MIT license.
