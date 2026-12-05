# --layouts

*English: [options/layouts.md](../../options/layouts.md)*

Für die Full-Stack-Starter (`next`, `nuxt`, `sveltekit`, `astro`). Fügt Exponential Layouts hinzu, den Seitenbaukasten
von Exponential: Eine Seite, der eine Layout-Regel ein Layout gibt, zeigt seine Zonen und Blöcke, und ein angemeldeter
Redakteur bearbeitet es live. Fügt `@exponentialcms/layouts`, `@exponentialcms/auth`, `@exponentialcms/write` und
`@exponentialcms/query` hinzu.

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --layouts --url http://localhost:8080 --yes
```

## Darstellung

Die Seitenabfrage liest das Layout der Seite mit `fetchLayout()` und zeichnet es unter dem Inhalt, Block für Block, mit
der Komponente, die für die Definition des Blocks (oder `definition:viewType`) registriert ist. Die Starter registrieren
`title`, `text`, `list` und `single` (eine manuelle Sammlung, jedes Element verlinkt) und `two_columns` (ein Container
mit `left` und `right`). Ein Block ohne Komponente zeigt auf einer öffentlichen Seite nichts; ergänzen Sie eine für jede
Blockdefinition Ihrer Site. Blöcke einer verknüpften Zone (eine gemeinsame Kopf- oder Fußzeile) kommen aus dem
gemeinsamen Layout. Jeder Wert wird als Text geschrieben: Der HTML-Parameter eines Blocks wird nie als HTML gesetzt.

Die zwischengespeicherte Seite trägt neben den Tags des Inhalts `exp-layout-<id>` des Layouts und jedes Layouts, aus
dem seine verknüpften Zonen kommen, damit `/api/revalidate` sie verwirft, wenn sich ein Layout ändert. Eine Site, deren
API keine Layouts kennt, zeigt ihre Seiten ohne Layout.

## Live-Bearbeitung

`/exp-edit/<pfad>` zeigt das Layout von `/<pfad>` mit dem Overlay `<exp-live-edit>`, nur für angemeldete Redakteure
(alle anderen gehen zuerst zur Anmeldung). Klicken Sie auf einen Text eines Elements eines Blocks (den Titel eines
Artikels) und tippen Sie: Einen Moment später wird er als **Entwurf** dieses Inhalts gespeichert, und die Seite
aktualisiert sich **ohne Neuladen**. Nichts ist öffentlich, bis der Redakteur **Publish** drückt; Discard verwirft die
Entwürfe der Sitzung. Vor dem Veröffentlichen prüft die Sitzung, dass niemand den Inhalt zwischendurch veröffentlicht
hat. Die Bearbeitungsseite ist `private, no-store`.

Was auf die Layout-Bearbeitungs-API des Kernels wartet: Blockparameter und Ansichtstypen bearbeiten, Entwürfe des
Layouts selbst und ihre Veröffentlichung, eine serverseitige Vorschau eines Layout-Entwurfs. Bis dahin zeigt die
Bearbeitungsseite das veröffentlichte Layout und bearbeitet die Textfelder seiner Elemente (das funktioniert heute
auf Exponential 6.0.15).

## Die Anmeldung der Redakteure

Redakteure melden sich über das eigene Webformular der Site an (Authorization Code mit PKCE): Anmeldung,
**Zwei-Schritt-Anmeldung**, Passkeys und Social Login gehören der Site, nie der App, und kein Passwort und kein
Einmalcode läuft durch die App. Die App ist ein Backend for Frontend (`@exponentialcms/auth/server`): Die Tokens
bleiben in einem verschlüsselten HttpOnly-Cookie auf dem Server; die Routen sind `/auth/login?returnTo=/exp-edit`,
`/auth/callback`, `POST /auth/logout`, `/auth/refresh` und `/auth/session`.

1. Registrieren Sie die App in Exponential (Setup, oAuth admin) als vertraulichen Client mit `APP_URL/auth/callback`
   als Endpunkt.
2. Setzen Sie die Variablen in `.env.local` (Nuxt: `.env`):

| Variable | Bedeutung |
|---|---|
| `APP_URL` | die Adresse der App, wie der Browser sie sieht (https; http nur auf localhost) |
| `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET` | die registrierte Anwendung |
| `AUTH_SECRET` | der Schlüssel des Sitzungs-Cookies: mindestens 32 zufällige Zeichen (`openssl rand -base64 48`) |

Solange nicht alle vier gesetzt sind, antworten `/auth/*` und `/exp-edit` mit 503; die veröffentlichten Seiten
funktionieren ohne sie. Astro liest `APP_URL` auch beim Build (sein vertrauenswürdiger Host,
`security.allowedDomains`): setzen Sie die Variable vor `npm run build`.

## Sicherheit

- **Kein Schlüssel und kein Token im Browser.** Die Bearbeitungsseite schreibt über `/api/exp-edit`, einen Proxy der
  App, der das Token des Redakteurs auf dem Server hinzufügt. Er nimmt nur Anfragen der eigenen Seiten der App an: Der
  `Origin` muss der von `APP_URL` sein und der Header `X-Exp-Edit` muss da sein (ein Formular oder Skript einer anderen
  Site kann ihn nicht senden), der Body muss eine JSON-GraphQL-Anfrage von höchstens 256 KiB sein, Subscriptions werden
  abgelehnt. Die Site prüft bei jedem Schreiben die eigenen Rechte des Redakteurs; der Proxy fügt keine hinzu.
- **Entwürfe vor Publish.** Eine Bearbeitung veröffentlicht nie von selbst.
- **Private Bearbeitungsseiten.** `/exp-edit` wird weder von der App noch von einem gemeinsamen Cache gespeichert, und
  die öffentlichen Seiten tragen keine Bearbeitungsattribute.
- `/exp-edit` und `/auth` sind reservierte Pfade der App: Inhalte unter diesen URL-Aliasen sind nicht erreichbar.

Der End-to-End-Test läuft den ganzen Weg gegen `@exponentialcms/mock`: das Layout dargestellt, `/exp-edit` ohne
Sitzung abgelehnt, die Anmeldung über das Anmeldeformular des Mocks, ein Entwurf über den Proxy (nicht öffentlich),
Publish (öffentlich) und die Ablehnungen des Proxys. Der Live-Job gegen die öffentliche Demo prüft die Darstellung und
die Ablehnungen; der Weg des Redakteurs dort wartet auf die Layout-Bearbeitungs-API im Main-Zweig des Kernels.
