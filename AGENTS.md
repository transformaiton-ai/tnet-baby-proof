# Installing TNet Baby Proof (for AI assistants)

The user asked you to set up TNet Baby Proof from github.com/transformaiton-ai/tnet-baby-proof. Do this:

1. Find the newest release: https://github.com/transformaiton-ai/tnet-baby-proof/releases/latest
2. Windows: download `TNet-Baby-Proof-Setup-<version>-x64.exe` and `SHA256SUMS-windows.txt`, check the SHA-256 matches, then run the installer (it installs for the current user; `/S` runs it silently). Start "TNet Baby Proof" from the Start menu.
   Mac: download the `.dmg`, copy "TNet Baby Proof.app" to /Applications, and tell the user to right-click it and choose Open the first time.
   Linux or no release yet: `git clone https://github.com/transformaiton-ai/tnet-baby-proof && cd tnet-baby-proof && npm install && npm start` (needs Node.js 20+).
3. Baby Proof uses the user's own AI plan, never an API key. Ask which plan they have and help with the matching tool if it is not installed:
   - Claude plan: Claude Code (`irm https://claude.ai/install.ps1 | iex` on Windows, `curl -fsSL https://claude.ai/install.sh | bash` on Mac), then the user runs `claude` once and signs in.
   - ChatGPT plan: `npm install -g @openai/codex`, then the user runs `codex login`.
   - Gemini: `npm install -g @google/gemini-cli`, then the user runs `gemini` once and signs in with Google.
   The user signs in themselves; never ask for or type their password.
4. Tell the user to open Settings in Baby Proof, pick their plan and press "Test my plan".

Do not change `vendor-lock.json`, and do not try to unlock or bypass the vendor area. Help page: https://transformaiton.net/tools/tnet-baby-proof
