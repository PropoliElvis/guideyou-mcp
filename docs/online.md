# GuideYou online publisher pilot

Use this exact server address in a custom remote MCP connector.

```text
https://guideyou-mcp-production-975810664294.europe-west3.run.app/mcp
```

You need an active Studio publisher profile and an AI account that permits custom MCP tools. This is a pilot with registered callbacks for Claude and ChatGPT. Full sign-in and draft creation still need testing in each provider. No directory listing or automatic installation is implied.

## Claude

1. Open Claude on the web, go to Connectors and add a custom connector. Paste the address above and name it GuideYou.
2. Choose OAuth and **Automatic registration (DCR)**. Leave manual client credentials empty.
3. Connect and approve the correct profile. Keep the GuideYou tab open. Use **Return to the AI app** within one minute. Enable GuideYou for the conversation.
4. Ask Claude to list your own tours. For new pictures, ask Claude to open the GuideYou photo picker before sharing files. Choose your photos or folder there once. Claude currently excludes manually added connectors from its native file transfers.

See [Claude custom connector setup](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) and [Claude file transfers](https://support.claude.com/en/articles/18534325-send-files-to-connected-apps-and-save-files-from-them).

## ChatGPT

Use the web app's custom app creation option if your account and workspace allow it. Enable developer mode if necessary. Enter the server address and choose OAuth. Use dynamic registration where available. Complete the approval in GuideYou and enable the app in your chat. This pilot accepts the stable ChatGPT callback. If ChatGPT gives you a different callback, the operator must verify and register that exact address first. See [OpenAI authentication](https://developers.openai.com/plugins/build/auth).

For image attachments ask the assistant to import the selected pictures in batches of up to ten. If an attachment cannot transfer, ask for the GuideYou picker for missing files only. Never paste private download links, passwords, API keys or authorization codes into chat.

## Gemini and other providers

Additional providers need verified callback registration by the operator before use. Gemini support is pending. See [Google's OAuth requirements](https://developers.google.com/connected-apps/mcp/oauth). Do not substitute another provider's redirect or a local address.

## Build or revise a walk

You can start with a route in a city that has no published tours. Photos are optional for a draft. Try this prompt with your own destination.

> Use GuideYou to plan a new walk in [city, country] from [start] to [end]. Call find_tour_city first. Reuse the existing city or propose the matching verified city. If there are several matches, ask me. Continue without photos if I haven't shared any. Show the proposed walk and ask before saving a private Studio draft.

Searching changes nothing. Approving the save can add the selected city to the shared directory. Check the city and country on the approval page. If no match appears, try the local spelling with the English country name. City data includes a filtered index from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

For a walk with photos, add this instruction.

> Start with my publisher session. Review every supplied picture. Identify signs and junctions as well as attractions. Propose a walking order with picture numbers and ask about uncertain turns. Research the landmarks and show sources. Show me the title, description, categories, price, narration, picture cues and exclusions before asking to save a private draft.

For a revision, identify the original from your own tours and ask for a separate revised draft. The route stays fixed. You can revise text, price, category, step titles, spoken directions, image sequences, English system narration and cue times. Rewriting narration can replace its audio or make that step silent. Legacy tours containing trances require manual review. The connector cannot publish, delete or overwrite originals.

When ready, approve in chat and select **Save draft to Studio** on the GuideYou tab within 45 seconds. Follow the review link and check playback and the map before deciding whether to publish in Studio.

## Privacy and limits

- Sign in only on the HTTPS GuideYou connector host above. Confirm the provider and profile. Keep the approval page available. Disconnect when done.
- The AI can read the selected profile's tour details, including unpublished text and route information. It can inspect shared photo previews, filenames, available timestamps and GPS hints. Only share media you have permission to use.
- The latest private picker link permits uploads for up to 15 minutes. Keep it private. Number pictures in walking order. Each selection appends to the last. The pilot accepts 60 photos and 96 MiB total, up to 16 MiB each. Video is unsupported.
- One connection lasts up to about an hour for a single new draft. Temporary photos and plans are session-bound. A server restart can end the session and require adding the connector again. Saved drafts remain in Studio.
