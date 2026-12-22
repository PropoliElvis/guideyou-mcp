# Build a draft with a desktop AI app

Using Codex desktop? [Start with one prompt](codex.md) and skip the manual connection steps below.

## 1. Start with the practice tour

1. Follow the [installation instructions](../README.md#try-the-demo-on-your-mac), then open **Try Demo.command**. The demo uses sample data and works without a Studio account.
2. In your desktop AI app, add an MCP server using **Streamable HTTP** at `http://127.0.0.1:3151/mcp`. Authenticate when prompted, approve the **Demo Publisher** in the browser, and select **Return to the AI app**. Keep the approval tab open.
3. Paste a practice prompt into the AI app.

   > Use GuideYou MCP to prepare a practice draft called Blue Gate Walk in Example Bay. Start at the meeting point at latitude 1, longitude 2 and walk to the blue gate at latitude 1.001, longitude 2. Use the provided demo picture as the cover and as an orientation picture in the one step. Make it a free English-language draft. Treat this as a fictional walk and skip web research and audio generation. Show me the draft summary and wait for my approval.

4. Review the summary in the AI app. If it matches your request, tell the AI to request browser approval for saving the draft. When the browser shows **Save this unpublished draft?**, review the title, step order, and picture. Select **Save temporary demo**, then **Review fictional walk**. Demo drafts are temporary and disappear on disconnect, session expiry or shutdown.

## 2. Prepare a real Studio draft

1. Use only a temporary test account. With the local Studio preview running, open **Start GuideYou.command** and add a **Streamable HTTP** server at `http://127.0.0.1:3150/mcp`. Choose **Authenticate** in your desktop AI app.
2. Sign in on the browser approval page, choose your publisher, and optionally choose the photos in walking order. Select **Allow access and connect** and follow the prompt to return to your AI app. Keep the browser tab open.
3. Describe the city, meeting point, start, finish, stops, and intended audience. Include confirmed pins or landmarks if you have them. State the language and which photos belong to each step. Ask the AI to check uncertain placements with you before preparing the draft.
4. Review the AI’s proposed draft, then ask it to request browser approval. Read the proposed steps and media in the browser. Use **Save draft to Studio** when the draft is ready to review, or **Decline** if you want to revise it first.
5. Choose **Review draft in Studio**. Check the walking path, narration, audio, and picture timing. Make any changes in Studio and publish there when ready.

Choose **Disconnect AI** on the approval page to end the connection when you’re finished.
