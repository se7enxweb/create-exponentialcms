// The account page: who is signed in (asked from the site with the user's own token, on the server), sign-in and
// sign-out, social sign-in through the site, and links to the SITE's own pages for registration, password reset,
// two-step sign-in, passkeys and sessions. src/proxy.ts refreshes the session cookies before this page renders; the
// page is rendered for every request and never cached (Cache-Control: private, no-store).
import { Suspense } from 'react';
import { connection } from 'next/server';
import { headers } from 'next/headers';
import { loadAccount, type AccountView } from '../../exponential/account';
import { accountEnv, optionalAuth } from '../../exponential/session';

async function Account() {
  await connection();
  const request = new Request(`${process.env['APP_URL'] ?? 'http://localhost:3000'}/account`, { headers: await headers() });
  const view: AccountView = await loadAccount(request, optionalAuth(), accountEnv());
  const { user, links } = view;
  return (
    <main data-exp-account={view.signedIn ? 'signed-in' : 'signed-out'}>
      <h1>Account</h1>
      {view.signedIn ? (
        <>
          <p>
            Signed in as <strong>{user ? (user.name ?? user.login) : 'a user of the site'}</strong>.
          </p>
          <form method="post" action="/auth/logout">
            <button type="submit">Sign out</button>
          </form>
        </>
      ) : (
        <>
          <p>
            <a href="/auth/login?returnTo=/account">Sign in</a> on the site&apos;s own form (two-step sign-in and passkeys happen there).
          </p>
          {view.providers.length > 0 && (
            <ul className="providers">
              {view.providers.map((p) => (
                <li key={p.key}>
                  <a href={p.href} data-exp-provider={p.key}>Sign in with {p.key}</a>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {links && (
        <>
          <h2>On the site</h2>
          <ul className="account-links">
            {view.signedIn ? (
              <>
                <li><a href={links.changePassword}>Change the password</a></li>
                <li><a href={links.twoFactor}>Two-step sign-in</a></li>
                <li><a href={links.passkeys}>Passkeys</a></li>
                <li><a href={links.sessions}>Signed-in devices</a></li>
              </>
            ) : (
              <>
                <li><a href={links.register}>Create an account</a></li>
                <li><a href={links.forgotPassword}>Forgot your password?</a></li>
              </>
            )}
          </ul>
        </>
      )}
      {view.oidc.configured && (
        <section data-exp-oidc={view.oidc.subject ? 'signed-in' : 'signed-out'}>
          <h2>External sign-in</h2>
          {view.oidc.subject ? (
            <form method="post" action="/auth/oidc/logout">
              <p>Signed in with the external provider ({view.oidc.subject}).</p>
              <button type="submit">Sign out of the external provider</button>
            </form>
          ) : (
            <p><a href="/auth/oidc/login?returnTo=/account">Sign in with the external provider</a></p>
          )}
        </section>
      )}
    </main>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<main>Loading ...</main>}>
      <Account />
    </Suspense>
  );
}
