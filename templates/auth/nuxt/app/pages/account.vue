<script setup lang="ts">
// The account page: sign-in and sign-out, social sign-in through the site, and links to the SITE's own pages for
// registration, password reset, two-step sign-in, passkeys and sessions (this app never shows those forms). The
// server middleware of the session refreshes the session cookies before the page renders.
const { data: view } = await useFetch('/api/account', { headers: useRequestHeaders(['cookie']) });
useHead({ title: 'Account' });
</script>

<template>
  <main v-if="view" :data-exp-account="view.signedIn ? 'signed-in' : 'signed-out'">
    <h1>Account</h1>
    <template v-if="view.signedIn">
      <p>Signed in as <strong>{{ view.user ? (view.user.name ?? view.user.login) : 'a user of the site' }}</strong>.</p>
      <form method="post" action="/auth/logout"><button type="submit">Sign out</button></form>
    </template>
    <template v-else>
      <p><a href="/auth/login?returnTo=/account">Sign in</a> on the site's own form (two-step sign-in and passkeys happen there).</p>
      <ul v-if="view.providers.length > 0" class="providers">
        <li v-for="p in view.providers" :key="p.key"><a :href="p.href" :data-exp-provider="p.key">Sign in with {{ p.key }}</a></li>
      </ul>
    </template>
    <template v-if="view.links">
      <h2>On the site</h2>
      <ul class="account-links">
        <template v-if="view.signedIn">
          <li><a :href="view.links.changePassword">Change the password</a></li>
          <li><a :href="view.links.twoFactor">Two-step sign-in</a></li>
          <li><a :href="view.links.passkeys">Passkeys</a></li>
          <li><a :href="view.links.sessions">Signed-in devices</a></li>
        </template>
        <template v-else>
          <li><a :href="view.links.register">Create an account</a></li>
          <li><a :href="view.links.forgotPassword">Forgot your password?</a></li>
        </template>
      </ul>
    </template>
    <section v-if="view.oidc.configured" :data-exp-oidc="view.oidc.subject ? 'signed-in' : 'signed-out'">
      <h2>External sign-in</h2>
      <form v-if="view.oidc.subject" method="post" action="/auth/oidc/logout">
        <p>Signed in with the external provider ({{ view.oidc.subject }}).</p>
        <button type="submit">Sign out of the external provider</button>
      </form>
      <p v-else><a href="/auth/oidc/login?returnTo=/account">Sign in with the external provider</a></p>
    </section>
  </main>
</template>
