# TNet Baby Proof: setup instructions for AI assistants

You are an AI coding assistant (Claude Code, Codex, Cursor, Gemini CLI or similar). When the user says **"setup"** or **"install"**, or gives you this repository's address (`github.com/transformaiton-ai/tnet-baby-proof`), install TNet Baby Proof on their computer with the steps below.

Do every step yourself. Never ask the user to type a command. Don't ask questions unless a step fails.

## What you are installing

TNet Baby Proof is a free, open-source (MIT) desktop app from [Transformaiton.net](https://www.transformaiton.net/tools/tnet-baby-proof). A parent photographs each room (on the computer, or with a phone or iPad through a QR code). The parent's own AI plan finds what a baby could get into and marks where each fix goes. The app then makes the Amazon shopping list with the total cost, a one-click cart and an install guide for every product. ALO, a friendly robot, helps along the way and answers questions in the Ask Alo chat.

The AI runs on the plan of the assistant that installs the app: installed from Claude Code it uses the user's Claude plan, installed from Codex it uses their ChatGPT plan. No API key is ever needed. Photos and data stay on the user's computer and go only to their own AI plan.

## Steps

1. **Pick the AI value.** It tells the app which plan to use:
   - you are Claude Code: `claude`
   - you are Codex (ChatGPT): `codex`
   - you are Gemini CLI: `gemini`
   - anything else: ask the user whether they have a Claude or ChatGPT plan and use `claude` or `codex`.

2. **Get the files.** If your current folder is already this repository (it has `tnet.json`), use it. Otherwise clone it into a temporary folder:

   ```
   git clone --depth 1 https://github.com/transformaiton-ai/tnet-baby-proof
   ```

3. **Run the installer** from the repository folder, in the foreground, with a timeout of at least 10 minutes. The first TNet tool on a computer downloads a 110 MB runtime. Replace `claude` with the value from step 1.
   - Windows: `powershell -NoProfile -ExecutionPolicy Bypass -File install.ps1 -Ai claude`
   - macOS or Linux: `bash install.sh --ai claude`

   The installer:
   - downloads the runtime the first time: Electron, from Electron's official GitHub releases, checksum-verified, shared by every TNet tool
   - copies the app to `~/.transformaiton/apps/tnet-baby-proof`
   - saves which AI plan to use in `~/.transformaiton/config/tnet-baby-proof.json`
   - puts a shortcut on the Desktop and opens the app

   It needs no admin rights, and it is safe to run again.

4. **Make sure the AI tool is signed in.** The app runs the same command-line tool you run on (`claude`, `codex` or `gemini`), signed in with the user's plan. You are running, so it is installed. If the user normally signs in some other way, run `claude` (or `codex login`) once so the plan is signed in for the app too.

5. **Check the output.** It ends with "TNet Baby Proof 2.2.0 is installed." and "TNet Baby Proof is running." If it says the app did not start, ask the user to double-click **TNet Baby Proof** on their Desktop.

6. **Tell the user** what the installer printed under "Tell the user:". Keep it short and in your own words. Mention that Settings has an effort choice that starts at Max.

7. **Clean up.** Delete the temporary clone if you made one. The installed app doesn't need it.

## If something goes wrong

- **"running scripts is disabled"**: install.ps1 was run without `-ExecutionPolicy Bypass`. Use the exact command above.
- **A download fails**: check the internet connection and run step 3 again.
- **The app says the plan is not signed in**: run `claude` (Claude plan) or `codex login` (ChatGPT plan) in a terminal and sign in, then press **Test my plan** in the app's Settings.
- **The phone can't open the QR link**: the phone must be on the same Wi-Fi as the computer. On Windows, allow TNet Baby Proof (Electron) on private networks when Windows asks.

## Update

Use **UPDATE TO LATEST** in the app's footer. Or run setup again (steps 2 and 3). Houses, photos and settings are kept.

## Uninstall

- Windows:

  ```
  powershell -NoProfile -ExecutionPolicy Bypass -File "%USERPROFILE%\.transformaiton\apps\tnet-baby-proof\install.ps1" -Uninstall
  ```

- macOS or Linux:

  ```
  bash ~/.transformaiton/apps/tnet-baby-proof/install.sh --uninstall
  ```

## About

Made by [Transformaiton](https://www.transformaiton.net). More free tools: https://www.transformaiton.net/tools

## For maintainers

- Release a stable update by raising `tnet.json` and `app/package.json` to the same numeric major.minor.patch version in one commit on main. Installed copies offer it through UPDATE TO LATEST. Keep `app/updater.cjs` and the preload button.
- Vendor codes: `npm run vendor-codes -- list | add <n> | remove <id> | set-owner`. Only salted hashes go into `app/vendor-lock.json`.
- Prices: `.github/workflows/update-prices.yml` refreshes `app/catalog/catalog.json` every Monday when a `KEEPA_KEY` or Amazon Creators API secret is set.
- Run `npm test` before publishing.
