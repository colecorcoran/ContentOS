# ContentOS

Free, open-source video editor for turning a long recording into shorter clips. No course purchase required.

## Start here · Episode 3

[Download source ZIP](https://github.com/colecorcoran/ContentOS/archive/refs/heads/main.zip) · [Setup instructions and copy-paste prompts](docs/setup.md) · [Screenshot tour of all 10 sections](docs/tour.md)

Extract the ZIP. Open **ContentOS.html** in desktop Chrome for a quick test, or follow the [desktop setup](docs/setup.md) for Mac and Windows. Start with a short MP4 and check that your first export plays with sound. Keep your original footage.

[![ContentOS editor with a sample project](docs/screens/editor.jpg)](docs/tour.md)

**How it works** — Edit one recording, create short and medium drafts in Remix, review them and plan posts in Scheduler. Publishing is manual.

**Beta status** — Hands-on Windows ChatGPT sign-in and Intel Mac operation still need verification. If your system blocks launch, keep protections on and use the browser option.

## Desktop preview with ChatGPT

With Node.js 24 and npm installed, run these commands from the extracted source folder.

    npm run setup
    npm test
    npm start

Setup installs Electron. This build implements the published OpenAI local OAuth protocol independently. No OpenAI devkit is installed. The app uses a temporary port on 127.0.0.1 during sign-in. Use Test a sample edit to verify plan access after login. Live access depends on account eligibility.

1. Open Settings and select Sign in with ChatGPT. Approve eligible plan usage in your browser.
2. Import a video and timed subtitles. Open AI Chat and choose Ask ChatGPT to edit.
3. Review the prompt and selected transcript. Send it, inspect the suggested cuts and add the drafts you want. Requests count toward your plan limits. You can disconnect in Settings and manage permissions in ChatGPT.

ChatGPT receives the reviewed text, including selected subtitles, timing and any included style notes. The desktop process uses OS-backed credential encryption. No API key is required for this route. ChatGPT sign-in is unavailable in the standalone HTML.

OpenRouter is a separate optional service. Automated transcription sends selected audio through OpenRouter to a transcription provider and uses your own credits. To avoid this, import subtitles. No account or credit is included with the app.

## Development

Run npm test for offline tests, including simulated provider responses. Run npm run portable after changes to regenerate ContentOS.html. Never commit footage, account data, personal project files or credentials.
