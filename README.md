# GuideYou MCP

## Connect your AI to live Creator Studio

Approved publishers can use this remote connector with a compatible AI assistant. No download or terminal is required for the online pilot.

**Streamable HTTP server URL**

```text
https://guideyou-mcp-production-975810664294.europe-west3.run.app/mcp
```

1. Add the URL as a custom connector in your AI app. Choose OAuth and automatic registration (DCR) if prompted. [Read the connection guide](docs/online.md) for Claude, ChatGPT and compatibility details.
2. Sign in on the GuideYou connector page. Confirm the publisher profile and the AI provider, approve access and return to your assistant. Keep your approval tab open.
3. Ask your assistant to list your own tours. Pick a tour and review the proposed changes. A save needs separate confirmation in the browser and creates an unpublished copy. Your original stays unchanged.

> Use GuideYou to list my own tours. Let me choose one. Read its steps, propose improved directions and narration, and show me the revised photo order and price before saving anything.

For a new walk, give the assistant access to the pictures once. Use attachments when the assistant can transfer them, or ask for the GuideYou photo picker. The assistant chooses the step and cue for each image. You can review exclusions and correct directions before a save.

## Optional desktop practice

The files in this repository run a local practice tour or a separate local test Studio. Only the remote URL above connects to live Studio.

### Practice in Codex desktop

On a Mac with Node.js 20.12+ and npm, paste this into a local Codex chat.

> Download and review https://github.com/PropoliElvis/guideyou-mcp. Follow docs/codex.md to start the demo here. After I approve the connection, plan a free Blue Gate Walk in fictional Example Bay, from 1, 2 to 1.001, 2. Use the sample picture. Ask before saving.

[How to approve access and review your draft](docs/codex.md). This connection lasts for one session. Live Studio access is not included.

## Try the demo on your Mac

1. Install Node.js 20.12 or later and pnpm 10.5.2.
2. [Download GuideYou MCP](https://github.com/PropoliElvis/guideyou-mcp/archive/refs/heads/main.zip) and extract it. Open **Try Demo.command** and leave the window running. If you prefer Terminal, open it in the extracted folder and run these commands.

   ```sh
   pnpm install --frozen-lockfile
   pnpm demo
   ```

3. In your desktop AI app’s MCP settings, add a server named **GuideYou Demo** using **Streamable HTTP** and `http://127.0.0.1:3151/mcp`. In Codex desktop, the connection page directs you to **Settings → MCP servers**. Save the server and restart the client if prompted.
4. Choose **Authenticate** when prompted. In the browser, approve the **Demo Publisher** and select **Return to the AI app**. Keep the browser tab open for the draft approval.
5. Follow the [AI walkthrough](docs/ai-tutorial.md) to create and approve a sample draft.

The demo uses an in-memory publisher, city, and picture. It needs no Studio account or separate Studio installation, and its drafts disappear when the demo stops.

## Local Studio test only

The Studio preview requires a temporary test publisher account and a local Creator Studio setup provisioned for the preview. Never enter production credentials. This preview expects the test API on 127.0.0.1 port 3126 and local Studio on localhost port 3084. With that setup running, open **Start GuideYou.command** or run `pnpm start` from the extracted folder after installing dependencies. Add a **Streamable HTTP** server at `http://127.0.0.1:3150/mcp` and authenticate in your browser. Select your publisher, choose any source pictures, and approve access.

Your AI can prepare a new draft. The browser asks for a separate approval before saving it to Studio. Open the saved draft in Studio to check its route and playback and publish it when ready. Both endpoints are local previews for clients running on the same computer. For live access, follow the [online guide](docs/online.md).

Optional local English narration generation uses the macOS Samantha voice and FFmpeg. You can also upload your own recordings in Studio.

- [Build a tour manually in Creator Studio](docs/manual-tutorial.md)
- [Build a draft with a desktop AI app](docs/ai-tutorial.md)
