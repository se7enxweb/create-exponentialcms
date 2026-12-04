# --ai-tools

Adds `ai/tools.ts`, `@exponentialcms/ai-tools` and `@exponentialcms/query`, and the script `ai`: the read tools for
AI agents on the GraphQL client.

| Tool | What it does |
|---|---|
| `exp_get_node` | a node by id, URL alias or remote id |
| `exp_list_children` | the content below a node (depth, classes, sort, paging) |
| `exp_search` | a search |
| `exp_content_classes` | the content classes (needs a signed-in key) |

```sh
EXPONENTIAL_URL=http://localhost:8080 EXPONENTIAL_API_KEY=expk_... npm run ai     # Node 22.18+
```

The example prints the tool names (what an agent framework sees), then calls two tools. Adapters for the Vercel AI
SDK, LangChain.js and Mastra are in the same package (`toVercelAiTools`, `toLangChainTools`, `toMastraTools`).

The tools run on a **server**, with a key of a user who may only read (or anonymously): never in the browser bundle,
never with an editor or admin key. Writes for agents go through Exponential Tron, the site's MCP server, where every
call runs as a real user and is audited.
