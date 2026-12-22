# GuideYou MCP

Connect GuideYou Creator Studio to a compatible desktop AI app. The local demo creates a practice draft with sample tour data. The Studio preview lets an approved publisher connect, prepare a new draft, and save it for review in Studio.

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

## Connect to Studio

The Studio preview requires a temporary test publisher account and a local Creator Studio setup provisioned for the preview. Never enter production credentials. This preview expects the test API on 127.0.0.1 port 3126 and local Studio on localhost port 3084. With that setup running, open **Start GuideYou.command** or run `pnpm start` from the extracted folder after installing dependencies. Add a **Streamable HTTP** server at `http://127.0.0.1:3150/mcp` and authenticate in your browser. Select your publisher, choose any source pictures, and approve access.

Your AI can prepare a new draft. The browser asks for a separate approval before saving it to Studio. Open the saved draft in Studio to check its route and playback and publish it when ready. Both endpoints are local previews for clients running on the same computer. Hosted AI connector access is pending.

Optional local English narration generation uses the macOS Samantha voice and FFmpeg. You can also upload your own recordings in Studio.

- [Build a tour manually in Creator Studio](docs/manual-tutorial.md)
- [Build a draft with a desktop AI app](docs/ai-tutorial.md)
