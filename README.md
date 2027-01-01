# ContentOS

Free, open-source video editor for turning a long recording into shorter clips. No course purchase required.

**Desktop development preview 0.10** · The desktop app is the Mac and Windows target. ChatGPT login has been tested on Apple silicon. Windows runtime testing is pending. There is no notarized Mac installer or signed Windows release yet.

The desktop app includes the editor and ChatGPT connection. Use the same app for both. The standalone HTML is a development artifact without desktop sign-in. Projects in other builds are separate. Keep original footage and use Save edit file before switching builds.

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
