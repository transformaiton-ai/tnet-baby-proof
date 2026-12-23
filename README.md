<p align="center"><img src="app/build/icon.png" width="120" alt="TNet Baby Proof"></p>
<h1 align="center">TNet Baby Proof</h1>
<p align="center"><b>Photograph each room. Your own AI finds every baby hazard, marks where each fix goes, and gives you the exact Amazon list, cost and install guide.</b><br>
Free, open source, by <a href="https://transformaiton.net/tools/tnet-baby-proof">Transform<b>ai</b>ton</a>. No API key. No account with us.</p>

```
Setup github.com/transformaiton-ai/tnet-baby-proof
```
<p align="center">Paste that line into <b>Claude Code</b> or <b>Codex</b>. It installs Baby Proof, puts it on your Desktop, and the AI runs on that plan: your Claude plan from Claude Code, your ChatGPT plan from Codex.</p>

![Marked photo: every red dot is a fix](docs/img/marked-photo.jpg)

## What it does

| | |
|---|---|
| 📸 **Room by room** | Add a room, take a few photos from different corners, add notes ("crawling, 9 months"). |
| 🧠 **Your own AI plan** | The plan of the assistant that installed it: Claude Opus 5.6 on a Claude plan, GPT-6.3 Astra on a ChatGPT plan. No API key, nothing to pay us. |
| 🎚️ **Effort** | Starts at Max for the most careful scan. Lower it in Settings to save time and plan usage. |
| 📱 **Phone and iPad photos** | Press **Phone photos**, scan the QR code, and take room photos with your phone on the same Wi-Fi. They land in the room on your computer. |
| 💬 **Ask Alo** | Chat with Alo about baby-proofing, your list or how to install something. |
| 📍 **Marked photos** | Red numbered dots on your real photo show exactly where each product goes. |
| ✨ **AI makeover** | With a ChatGPT plan, Baby Proof redraws the room with every product installed. |
| 🛒 **One-click Amazon cart** | The whole house, every product and quantity, in one Amazon cart. You check out yourself. |
| 🛠️ **Installation mode** | Room-by-room checklist with steps for every product. Alo dances when a room is done. |
| 📦 **Inventory** | 50 top baby-proofing products to start. Add any product by pasting its Amazon link, edit, delete, sync prices. |
| 💼 **Vendor area** | For baby-proofing pros: customers, many houses, markup %, consultation fee, branded proposals, Stripe payment links. Opens with the vendor code. |

![Phone photos: scan the QR code with your phone](docs/img/phone-qr.jpg)
![Shopping list](docs/img/room-list.jpg)
![House report](docs/img/house-report.jpg)

## Install

Paste this into **Claude Code** or **Codex** (or Gemini CLI):

```
Setup github.com/transformaiton-ai/tnet-baby-proof
```

Your assistant follows [AGENTS.md](AGENTS.md): it downloads the app, tells it which AI plan to use, puts **TNet Baby Proof** on your Desktop and opens it. There is no EXE to download. For new versions, press **UPDATE TO LATEST** at the bottom of the app.

Without an assistant, in a terminal:

**Windows** · PowerShell (`claude` for a Claude plan, `codex` for a ChatGPT plan)

```powershell
$env:TNET_AI='claude'; irm https://raw.githubusercontent.com/transformaiton-ai/tnet-baby-proof/main/install.ps1 | iex
```

**macOS and Linux** · Terminal

```sh
curl -fsSL https://raw.githubusercontent.com/transformaiton-ai/tnet-baby-proof/main/install.sh | bash -s -- --ai claude
```

## Your AI plan

Baby Proof runs the same command-line tool your assistant runs, signed in with your plan. It asks for the strongest model first and steps down only if your plan doesn't offer it, and then tells you which one it used.

| Installed from | Plan it uses | Model it asks for | After picture |
|---|---|---|---|
| Claude Code | Your Claude plan (Pro or higher) | Claude Opus 5.6 | Marked photo |
| Codex | Your ChatGPT plan | GPT-6.3 Astra | Marked photo + AI redraw of the room |
| Gemini CLI | Your Google account | Your plan's default | Marked photo |

![Settings: your plan, the model it asks for, and the effort setting](docs/img/ask-alo.jpg)

Settings shows the plan, lets you switch, and has **Test my plan**. Effort goes from Low to Max and starts at Max. Your photos stay on your computer and go only to your AI plan.

## How to use

1. **My house:** press **Add a room**, pick the type.
2. Add 1 to 12 photos: press the box or drop files on it, or press **Phone photos** and scan the QR code with your phone or iPad (same Wi-Fi). Add notes if you like.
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

Codes are never stored anywhere. `app/vendor-lock.json` holds only salted scrypt hashes: the owner's code plus one code for each vendor. Every copy of the app reads the newest `app/vendor-lock.json` from this repo at vendor login and at each start, so changes work right away.

```
npm install
npm run vendor-codes -- add 5          # make 5 new vendor codes (shown once, save them)
npm run vendor-codes -- list           # see which codes exist (no codes shown)
npm run vendor-codes -- remove vendor-03   # switch one vendor's code off
npm run vendor-codes -- set-owner      # change the owner's code
git add app/vendor-lock.json
git commit -m "Vendor codes"
git push
```

Each computer remembers the code that unlocked it. A removed code locks that computer again at its next start. The app works without a server, so it cannot stop someone from typing the same code on a second computer; remove the code if that happens. The app is open source, so use long codes: a short number can be guessed from its hash with enough computer time.

## Prices and the weekly update

`app/catalog/catalog.json` is the product list every app reads when you press **Sync prices**. The starter prices came from review pages (each product says where and when). Amazon does not let software read its pages, so prices are refreshed by `scripts/update-prices.mjs` from a data source:

- **Keepa** (keepa.com, paid API): add the repository secret `KEEPA_KEY`.
- **Amazon Creators API** (needs an Associates account with qualifying sales): add `CREATORS_CLIENT_ID`, `CREATORS_CLIENT_SECRET` and `ASSOCIATE_TAG`.

The GitHub Action **Weekly price update** runs every Monday and commits new prices. With no secret set it changes nothing.

## Amazon affiliate tag

`app/catalog/catalog.json` has `"amazon": { "associateTag": "transformaito-20", "tagEnabled": false }`. When `tagEnabled` is `true`, product links and the cart link carry the tag, and every copy of the app picks that up at its next Sync. It ships switched off on purpose: the Amazon Associates Program Participation Requirements (section 5) do not allow Associates links in installable software except Approved Mobile Applications, so check with Amazon before turning it on.

## Privacy

Everything is saved in a folder on your own computer. Photos go only to the AI plan you choose. Phone photos travel only over your home Wi-Fi: the app opens a local page with a long random key only while the QR window is open, and closes it when you press Done or after 30 minutes. There is no server, no tracking and no account with us.

## Safety note

Baby Proof suggests products; it is not a professional safety inspection. Only a screw-mounted gate is suggested for the top of stairs. Always follow each maker's instructions, check recalls at [cpsc.gov](https://www.cpsc.gov/Recalls), and supervise your child.

## Uninstall

- Windows: `powershell -NoProfile -ExecutionPolicy Bypass -File "%USERPROFILE%\.transformaiton\apps\tnet-baby-proof\install.ps1" -Uninstall`
- macOS or Linux: `bash ~/.transformaiton/apps/tnet-baby-proof/install.sh --uninstall`

## More free tools

Made by [Transformaiton](https://transformaiton.net). More free tools at [transformaiton.net/tools](https://transformaiton.net/tools). MIT license.
