# --auth

*English: [options/auth.md](../../options/auth.md)*

Für die Full-Stack-Starter (`next`, `nuxt`, `sveltekit`, `astro`). Fügt die Anmeldung für alle über das eigene
Webformular der Site hinzu, eine Kontoseite unter `/account`, die soziale Anmeldung über die Site, Links zu den
Kontoseiten der Site und optional einen externen OpenID-Connect-Anbieter. Fügt `@exponentialcms/auth` hinzu.
Funktioniert allein oder zusammen mit `--layouts`; die Anmeldung wird einmal angelegt und dient beiden.

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --auth --url http://localhost:8080 --yes
```

## Die Kontoseite

`/account` zeigt, wer angemeldet ist, abgefragt bei der Site (GraphQL `currentUser`) mit dem eigenen Token der
Person auf dem Server, dazu einen Anmeldelink und eine Abmeldeschaltfläche. Die Seite ist `private, no-store`, und
kein Token gelangt in die Seite.

## Was auf der Site bleibt

Alles, was ein Passwort oder einen zweiten Faktor berührt, bleibt auf den **eigenen Seiten der Site**. Die Anmeldung
läuft über das Webformular der Site (Authorization Code mit PKCE): **Zwei-Faktor-Anmeldung** und Passkeys finden dort
statt und nie über die API, und kein Passwort und kein Einmalcode geht durch die App. Die Kontoseite verlinkt auf die
Seiten der Site (`accountLinks()` aus `@exponentialcms/auth`):

| Abgemeldet | Angemeldet |
|---|---|
| Registrierung (`user/register`), Passwort zurücksetzen (`user/forgotpassword`) | Passwort ändern (`user/password`), Zwei-Faktor-Anmeldung (`user2fa/setup`), Passkeys (`user/passkeys`), angemeldete Geräte (`user/sessions`) |

Nach der Registrierung auf der Site meldet sich die Person in der App erneut an.

## Soziale Anmeldung über die Site

`EXPONENTIAL_SOCIAL_PROVIDERS` nennt die Anbieter, die die Site eingeschaltet hat (`google,github`; Schlüssel, die
nicht nur aus Buchstaben, Ziffern, `_` und `-` bestehen, werden weggelassen). Jede Schaltfläche führt zu
`/auth/login?provider=<key>&returnTo=/account` und von dort zur Seite `user2fa/oauth/<key>` der Site. Die Site meldet
die Person mit ihrem einen Konto pro Person (und ihrer Zwei-Faktor-Anmeldung) an, setzt die Autorisierung der App
fort, und die Person kommt angemeldet zurück.

## Ein externer OpenID-Connect-Anbieter (optional)

`EXPONENTIAL_OIDC_ISSUER`, `EXPONENTIAL_OIDC_CLIENT_ID` und `EXPONENTIAL_OIDC_CLIENT_SECRET`, mit
`APP_URL/auth/oidc/callback` beim Anbieter registriert (Keycloak, Microsoft Entra, Google ...). Die Routen sind
`/auth/oidc/login`, `/auth/oidc/callback` und `POST /auth/oidc/logout`. Das Discovery-Dokument des Anbieters wird
einmal gelesen (sein `issuer` muss der eingestellte sein), und jedes `id_token` wird geprüft: Signatur mit einem
Schlüssel aus dem JWKS des Anbieters, Aussteller, Zielgruppe, Ablauf und die Nonce der Anmeldung. Seine Sitzung ist
ein eigenes verschlüsseltes Cookie. Er meldet eine Person **nur bei der App** an, nicht bei Exponential. Solange die
Variablen fehlen, antwortet `/auth/oidc/*` mit 503.

## Einstellungen

1. Registrieren Sie die App in Exponential (Setup, oAuth admin) als vertraulichen Client mit `APP_URL/auth/callback`
   als Endpunkt.
2. Setzen Sie die Variablen in `.env.local` (Nuxt: `.env`):

| Variable | Bedeutung |
|---|---|
| `APP_URL` | die Adresse der App, wie der Browser sie sieht (https; http nur auf localhost); Astro liest sie auch beim Build |
| `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET` | die registrierte Anwendung |
| `AUTH_SECRET` | der Schlüssel der Sitzungs-Cookies: mindestens 32 zufällige Zeichen (`openssl rand -base64 48`) |
| `EXPONENTIAL_SOCIAL_PROVIDERS` | optional: die sozialen Anbieter der Site, durch Kommas getrennt |
| `EXPONENTIAL_OIDC_ISSUER`, `EXPONENTIAL_OIDC_CLIENT_ID`, `EXPONENTIAL_OIDC_CLIENT_SECRET` | optional: der externe Anbieter |

Solange die ersten vier fehlen, antwortet `/auth/*` mit 503, und die Kontoseite zeigt nur die Links der Site.

## Sicherheit

- **Kein Token im Browser.** Die Tokens bleiben in verschlüsselten HttpOnly-Cookies auf dem Server (Namen mit
  `__Host-` unter https). Die Kontoseite fragt die Site auf dem Server.
- **Abmelden ist ein POST vom selben Ursprung.** `/auth/logout` und `/auth/oidc/logout` lehnen einen POST eines anderen
  Ursprungs ab (mit oder ohne `Sec-Fetch-Site`); ein POST vom selben Ursprung nur mit `Origin`-Header geht durch.
- **Kein Passwortfeld in der App.** Registrierung, Passwort-Zurücksetzen und Zwei-Faktor-Anmeldung sind Seiten der Site.
- `/auth` und `/account` sind reservierte Pfade der App: Inhalte unter diesen URL-Aliasen sind nicht erreichbar.

## Was auf den Kernel wartet

Exponential als OpenID-Connect-Anbieter (Discovery, JWKS, `id_token`, UserInfo), eine Liste der sozialen Anbieter
der Site (`idp_hint`), eine Registrierung, die angemeldet endet (`prompt=create`), und das Widerrufen von Tokens beim
Abmelden (siehe `docs/design.md` Abschnitt 4 von `@exponentialcms/auth`). Bis dahin fragt die Kontoseite
`currentUser`, die Anbieter kommen aus der Umgebung, und Abmelden beendet die Sitzung der App (die eigene Sitzung der
Site endet auf ihrer Abmeldeseite).

Der End-to-End-Test läuft gegen `@exponentialcms/mock`: die Kontoseite abgemeldet (die Links der Site, die
Schaltflächen der Anbieter, kein Passwortfeld), die soziale Anmeldung über die Seite `user2fa/oauth/<key>` der Site (des Mocks)
mit PKCE und angemeldet zurück zu `/account`, die Anmeldung über das Formular des Mocks zurück zu `/account`, die
Person aus `currentUser` und die Abmeldung (fremder Ursprung abgelehnt, nur `Origin` geht durch). Die externe Anmeldung
läuft bis zum Ende gegen den OpenID-Connect-Anbieter des Mocks (Issuer `<mock>/oidc`): Discovery, Scope `openid` mit
PKCE S256, eine Nonce und ein State, das RS256-`id_token` über das JWKS des Anbieters geprüft, das Subjekt auf
`/account`, kein Token in der Seite, ein wiederholter Callback abgelehnt und die Abmeldung beim Anbieter (fremder
Ursprung abgelehnt). Ein `id_token` mit falscher Signatur (ein Schlüssel, den das JWKS nicht veröffentlicht), anderer
Nonce, anderer Audience, anderem Issuer oder abgelaufen wird jeweils abgelehnt: der Callback antwortet 400, setzt keine
Sitzung, und `/account` bleibt abgemeldet. Der Live-Job prüft die abgemeldete Kontoseite und die 503 von
`/auth/oidc/*` ohne `EXPONENTIAL_OIDC_*`; der angemeldete Weg dort wartet auf eine für die Test-App registrierte
Anwendung auf der Demo-Site.
