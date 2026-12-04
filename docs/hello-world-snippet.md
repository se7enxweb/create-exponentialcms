# Hello World snippet

The golden path of the Exponential TypeScript SDK, ready to paste into other READMEs: Exponential 6, the client and
React or Vue on Vite, a typed query rendered in about ten lines. It is exactly what `create-exponentialcms` writes.

## The five minutes

```sh
# 1. Exponential 6 with Velocity in a container (Docker), the GraphQL API switched on
npx github:se7enxweb/create-exponentialcms server

# 2. A React app (or --framework vue) that reads it
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework react --url http://localhost:8080 --siteaccess site --yes

# 3. Run it
cd my-site
npm install
npm run dev
```

Open http://localhost:5173: the page shows the name of the site's front page and the names of the content below it.

> `--sdk-source github` pins the SDK packages to their GitHub commits until they are on npm. After the npm release,
> step 2 is `npm create exponentialcms@latest my-site -- --framework react --url http://localhost:8080 --siteaccess site --yes`.

## React

```tsx
// src/App.tsx
import { gql } from '@exponentialcms/client';
import { useQuery } from '@exponentialcms/react';

type Item = { id: number; name: string };
const Home = gql<{ node: (Item & { children: { nodes: Item[] } }) | null }, { alias: string }>`
  query Home($alias: String) { node(urlAlias: $alias) { id name children { nodes { id name } } } }`;

export default function App() {
  const { data, loading, error } = useQuery(Home, { alias: '' });
  if (loading && !data) return <p>Loading</p>;
  if (error || !data?.node) return <p>Could not load the page: {error?.message ?? 'not found'}</p>;
  return (
    <main>
      <h1>{data.node.name}</h1>
      <ul>{data.node.children.nodes.map((child) => <li key={child.id}>{child.name}</li>)}</ul>
    </main>
  );
}
```

```tsx
// src/main.tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ExponentialProvider } from '@exponentialcms/react';
import { client } from './exponential';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ExponentialProvider client={client}>
      <App />
    </ExponentialProvider>
  </StrictMode>,
);
```

## Vue

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { computed } from 'vue';
import { gql } from '@exponentialcms/client';
import { useExponentialQuery } from '@exponentialcms/vue';

type Item = { id: number; name: string };
const Home = gql<{ node: (Item & { children: { nodes: Item[] } }) | null }, { alias: string }>`
  query Home($alias: String) { node(urlAlias: $alias) { id name children { nodes { id name } } } }`;

const { data, pending, error } = useExponentialQuery(Home, { alias: '' });
const page = computed(() => data.value?.node);
const problem = computed(() => (error.value instanceof Error ? error.value.message : 'not found'));
</script>

<template>
  <p v-if="pending && !data">Loading</p>
  <p v-else-if="error || !page">Could not load the page: {{ problem }}</p>
  <main v-else>
    <h1>{{ page.name }}</h1>
    <ul><li v-for="child in page.children.nodes" :key="child.id">{{ child.name }}</li></ul>
  </main>
</template>
```

```ts
// src/main.ts
import { createApp } from 'vue';
import { createExponential } from '@exponentialcms/vue';
import { client } from './exponential';
import App from './App.vue';

createApp(App).use(createExponential(client)).mount('#app');
```

## The client (both)

```ts
// src/exponential.ts
import { anonymous, apiKey, createClient } from '@exponentialcms/client';

const { VITE_EXPONENTIAL_URL: url, VITE_EXPONENTIAL_SITEACCESS: siteaccess, VITE_EXPONENTIAL_PUBLIC_KEY: publicKey } = import.meta.env;

if (!url) {
  throw new Error('VITE_EXPONENTIAL_URL is not set: copy .env.example to .env.local and fill it in');
}

export const client = createClient({
  url,
  ...(siteaccess ? { siteaccess } : {}),
  auth: publicKey ? apiKey(publicKey) : anonymous(),
});
```

```sh
# .env.local
VITE_EXPONENTIAL_URL=http://localhost:8080
VITE_EXPONENTIAL_SITEACCESS=site
VITE_EXPONENTIAL_PUBLIC_KEY=
```

Everything that starts with `VITE_` ships to the browser: the only key that may go there is a **public read key**
(of a dedicated reader user, see the [API keys guide](https://github.com/se7enxweb/exponential/blob/main/doc/eng-us/guides/api-keys.md)). Empty means anonymous reads.

## Without Node: the container alone

```sh
docker run -d --name exponential-dev -p 127.0.0.1:8080:8080 \
  -e EXP_DB=sqlite -e EXP_ADMIN_EMAIL=admin@example.com -e EXP_SITE_URL=localhost:8080 \
  ghcr.io/se7enxweb/exponential:edge-velocity
# wait until "docker ps" shows it healthy (a minute or two), then:
docker exec exponential-dev php bin/php/console exp:graphql:enable --siteaccess=site --origin=http://localhost:5173 --apply
docker exec exponential-dev cat var/log/initial-admin-password    # the password of the user admin
```
