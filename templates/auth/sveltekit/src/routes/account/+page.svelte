<script lang="ts">
  // The account page: sign-in and sign-out, social sign-in through the site, and links to the SITE's own pages for
  // registration, password reset, two-step sign-in, passkeys and sessions (this app never shows those forms).
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
  const view = $derived(data.view);
</script>

<svelte:head><title>Account</title></svelte:head>

<main data-exp-account={view.signedIn ? 'signed-in' : 'signed-out'}>
  <h1>Account</h1>
  {#if view.signedIn}
    <p>Signed in as <strong>{view.user ? (view.user.name ?? view.user.login) : 'a user of the site'}</strong>.</p>
    <form method="post" action="/auth/logout"><button type="submit">Sign out</button></form>
  {:else}
    <p><a href="/auth/login?returnTo=/account" data-sveltekit-reload>Sign in</a> on the site's own form (two-step sign-in and passkeys happen there).</p>
    {#if view.providers.length > 0}
      <ul class="providers">
        {#each view.providers as p (p.key)}
          <li><a href={p.href} data-exp-provider={p.key} data-sveltekit-reload>Sign in with {p.key}</a></li>
        {/each}
      </ul>
    {/if}
  {/if}
  {#if view.links}
    <h2>On the site</h2>
    <ul class="account-links">
      {#if view.signedIn}
        <li><a href={view.links.changePassword}>Change the password</a></li>
        <li><a href={view.links.twoFactor}>Two-step sign-in</a></li>
        <li><a href={view.links.passkeys}>Passkeys</a></li>
        <li><a href={view.links.sessions}>Signed-in devices</a></li>
      {:else}
        <li><a href={view.links.register}>Create an account</a></li>
        <li><a href={view.links.forgotPassword}>Forgot your password?</a></li>
      {/if}
    </ul>
  {/if}
  {#if view.oidc.configured}
    <section data-exp-oidc={view.oidc.subject ? 'signed-in' : 'signed-out'}>
      <h2>External sign-in</h2>
      {#if view.oidc.subject}
        <form method="post" action="/auth/oidc/logout">
          <p>Signed in with the external provider ({view.oidc.subject}).</p>
          <button type="submit">Sign out of the external provider</button>
        </form>
      {:else}
        <p><a href="/auth/oidc/login?returnTo=/account" data-sveltekit-reload>Sign in with the external provider</a></p>
      {/if}
    </section>
  {/if}
</main>
