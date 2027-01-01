# Episode 3 · Set up your copy

[Workspace tour](tour.md) · [Back to ContentOS](../README.md)

**Your first win is a short MP4 that plays with sound.** Use a copy of a 30–60 second recording with speech. Leave your full episode for later.

## 1. Download once

[Download the source ZIP](https://github.com/colecorcoran/ContentOS/archive/refs/heads/main.zip). Double-click it on Mac or right-click → **Extract All** on Windows. Move the extracted folder somewhere permanent. Open the folder containing `package.json`.

- **Try it first** — Open `ContentOS.html` in desktop Chrome. You can edit without an account. Skip to step 3. Desktop ChatGPT sign-in is unavailable here.
- **Follow the desktop lesson** — Continue below. Use this route for desktop features and code changes. Start a new project when switching versions. They use separate local storage.

## 2. Launch the desktop app

Install [Node.js 24 LTS](https://nodejs.org/en/download) with npm if needed. Reopen your terminal or coding assistant after installation. Internet access is needed for the first install and launch.

### With Codex or Claude Code

Open the extracted folder in your coding assistant. Paste this into a session that can run commands on your computer.

```text
Help me open this existing ContentOS project. Do not rebuild it or change source files.
Check my OS, the README, package.json, main.cjs, node -v and npm -v.
If anything is missing, tell me the smallest next step and wait.
Check that the setup script installs dependencies and start runs Electron.
Run npm run setup, then npm test. Stop on errors. If tests pass, run npm start.
On Windows use npm.cmd if PowerShell blocks npm.ps1. Keep security settings on.
Leave the app running. Ask me to confirm I can see the welcome screen.
Don't access my videos, sign me in, request keys or use paid services.
Tell me how to reopen it tomorrow.
```

### With a terminal

Open Terminal on Mac or Command Prompt on Windows in the extracted folder. Run each command separately. Stop if a command fails.

```sh
npm run setup
npm test
npm start
```

The first launch downloads Electron and can take a few minutes. Keep the terminal open. Next time, open that same folder in a terminal and run just `npm start`.

## 3. Prove it works

1. Choose **Import a video** and play your sample. Confirm the sound works.
2. Pause after a complete sentence. Click **Split**, select the section on the right and choose **Remove section**. Replay the cut.
3. Choose **Export MP4 → Encode MP4**. Open the exported file outside ContentOS. Check the sound and ending.
4. Choose **Save edit file**. Keep the edit file and original footage together. Reopen using **Open edit file** and relink originals if prompted.
5. On a longer recording, open **Remix**, select one draft and click **Create selected drafts**. Watch it in **Remix Approval → Open edit**. Approve it and check **Scheduler**. You still publish the exported video yourself.

## If something breaks

```text
Help me troubleshoot ContentOS. My OS is ___. I used desktop / Chrome.
I tried ___ and expected ___. The first error was ___.
Check the relevant project files and versions first. Explain the likely cause
in one sentence and try one reversible fix at a time. Ask before changing files.
Keep my media, edits, credentials and security settings intact.
Repeat the failed step and tell me what you verified.
```

Remove personal paths, tokens and account details before sharing errors. If MP4 export fails, try **Settings → Check this computer**, then **Live export**. If your OS blocks launch, keep protections enabled and use the Chrome route.

## Customize after the first export

```text
In this existing ContentOS folder, help me change one default.
My preferred platforms for Shorts are ___. Check where defaults are set
and how Scheduler counts posts. Show me the proposed change first.
After I approve, make a backup and update new Shorts only. Preserve old edits.
Run npm test and show me how to check a new Short in Scheduler and undo the change.
If I use ContentOS.html, run npm run portable to refresh it as well.
```

Use sample footage for testing. Keep your customized folder separate from future downloads.
