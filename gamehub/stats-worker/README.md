# Host the GameHub stats service

Copy `wrangler.example.toml` to a deployment configuration. Create a KV namespace and set its ID in the `STATS` binding. Configure `CATALOG_URL` to the published Hub's HTTPS `catalog.json` and `HUB_ORIGINS` to a comma-separated list of exact origins, with no trailing slashes. Use the origin that serves the Hub document when the lobby is embedded. Include the exact loopback origin if testing a local Hub with this service.

```sh
npx wrangler kv namespace create gamehub-stats
npx wrangler secret put IP_HASH_SECRET --config wrangler.toml
npx wrangler deploy --config wrangler.toml
```

Use at least 32 random characters for `IP_HASH_SECRET`. Set `GA_HUB_STATS` to the deployed HTTPS origin and rebuild the Hub. Configure the hosted CLI or environment client separately when it should report to the same origin.

`POST /event` accepts `play`, `download` and `agent-run` with a game ID from the live catalog. For example, send `{"game":"pond","kind":"download"}` on a download click. For AI plays, send `{"game":"pond","kind":"agent-run","caller":"agent"}` with `agent` or `human` as the caller value. Both newly recorded and duplicate events return `204`. `GET /stats` returns `totals` and `games` with `plays`, `downloads` and `agentRuns`. It includes zeroes for current cards without activity. Browser requests may use the configured origins, and SDK requests omit `Origin`.

The handler reads the deployment header `CF-Connecting-IP` in memory. Each KV key represents one game, event kind and source IP per UTC day, keyed with a daily scoped HMAC. KV stores the resulting digest with an empty value. The raw IP, caller classification and cookies are absent from KV. Avoid enabling request-header logging on this route. [Deployment header documentation](https://developers.cloudflare.com/fundamentals/reference/http-headers/#cf-connecting-ip)

The reference keeps the hashed event keys to retain lifetime counts for listed games. It reads them with paginated KV listings and caches stats responses for a minute. Counts can lag across edge locations, and an IP shared by multiple users produces one count per game and kind per day. For a high-volume deployment, the host’s stats service can provide pre-aggregated counts through the same routes. [KV pagination](https://developers.cloudflare.com/kv/api/list-keys/) · [KV consistency](https://developers.cloudflare.com/kv/concepts/how-kv-works/)

From the repo root, run `node --test harness/cli/test/hub-stats.test.mjs` to exercise the handler with fake KV and catalog responses.
