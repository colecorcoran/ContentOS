# ContentOS

Free, open-source video editor for turning a long recording into shorter clips. No course purchase required.

**Development preview 0.9** · Live ChatGPT sign-in and Windows operation still need testing. No signed installer is available.

## Start in Chrome

Download the repository ZIP, extract it and open ContentOS.html in desktop Chrome. No installation or AI account needed for manual editing. Run **Check this computer**, then import a short H.264 MP4 with AAC audio. Split a clip, export it and check playback. Keep original footage and save an edit file before moving the app or clearing browser data. Browser and desktop workspaces are separate.

Import SRT or VTT subtitles for speech-based highlights. Choose Remix, review the proposed cuts, then export approved clips. The scheduler exports a CSV for planning. It does not publish to social networks.

## Desktop preview with ChatGPT

For testers with Git and Node.js 22.12+ (including npm). From the extracted source folder run:

    npm run setup
    npm start

Setup downloads Electron and the current [OpenAI development kit](https://github.com/openai/sign-in-with-chatgpt-devkit) and builds its local SDK. The kit is not bundled or pinned in this preview. Review third-party code before installation. If setup fails, manual browser editing remains available.

1. Open Settings and select Sign in with ChatGPT. Approve eligible plan usage in your browser. Keep local port 8787 free during sign-in.
2. Import a video and timed subtitles. Open AI Chat and choose Ask ChatGPT to edit.
3. Review the prompt and selected transcript. Send it, inspect the suggested cuts and add the drafts you want. Requests count toward your plan limits. You can disconnect in Settings and manage permissions in ChatGPT.

ChatGPT receives the reviewed text, including selected subtitles, timing and any included style notes. The desktop process uses OS-backed credential encryption. No API key is required for this route. ChatGPT sign-in is unavailable in the standalone HTML.

OpenRouter is a separate optional service. Automated transcription sends selected audio through OpenRouter to a transcription provider and uses your own credits. To avoid this, import subtitles. No account or credit is included with the app.

## Development

Run npm test for offline tests, including simulated provider responses. Run npm run portable after changes to regenerate ContentOS.html. Never commit footage, account data, personal project files or credentials.
