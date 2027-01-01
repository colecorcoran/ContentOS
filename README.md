# ContentOS

Free, open-source video editor for turning a long recording into shorter clips. No course purchase required.

## Get the desktop beta

Download one ZIP from [GitHub Releases](https://github.com/colecorcoran/ContentOS/releases). Skip the automatically generated source archives unless you plan to build the app.

- **Mac** — In About This Mac, choose Apple Silicon for an M-series chip or Intel for an Intel processor. Unzip and move ContentOS.app to Applications.
- **Windows x64** — Choose Extract All, keep the folder together and open ContentOS.exe.

The Mac beta is locally signed and has no Apple notarization. Windows is unsigned. If the system blocks launch, keep security protections on and report the message. Automated Windows tests use a hosted runner. Real Windows ChatGPT sign-in and Intel Mac operation still need hands-on testing.

## First edit

Start with a short MP4. Click Quick start for the steps. Save an edit file and keep your original recordings. There is no cloud backup. ChatGPT is optional. No API key is needed for eligible ChatGPT plans. Automatic transcription is a separate paid OpenRouter feature. You can import SRT or VTT for free.

## Desktop preview with ChatGPT

For testers with Git and Node.js 22.12+ (including npm). From the extracted source folder run:

    npm run setup
    npm start

Setup installs Electron. This build implements the published OpenAI local OAuth protocol independently. No OpenAI devkit is installed. The app uses a temporary port on 127.0.0.1 during sign-in. Use Test a sample edit to verify plan access after login. Live access depends on account eligibility.

1. Open Settings and select Sign in with ChatGPT. Approve eligible plan usage in your browser.
2. Import a video and timed subtitles. Open AI Chat and choose Ask ChatGPT to edit.
3. Review the prompt and selected transcript. Send it, inspect the suggested cuts and add the drafts you want. Requests count toward your plan limits. You can disconnect in Settings and manage permissions in ChatGPT.

ChatGPT receives the reviewed text, including selected subtitles, timing and any included style notes. The desktop process uses OS-backed credential encryption. No API key is required for this route. ChatGPT sign-in is unavailable in the standalone HTML.

OpenRouter is a separate optional service. Automated transcription sends selected audio through OpenRouter to a transcription provider and uses your own credits. To avoid this, import subtitles. No account or credit is included with the app.

## Development

Run npm test for offline tests, including simulated provider responses. Run npm run portable after changes to regenerate ContentOS.html. Never commit footage, account data, personal project files or credentials.
