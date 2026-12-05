# --realtime

*English: [../../options/realtime.md](../../options/realtime.md)*

Für die Full-Stack-Starter (`next`, `nuxt`, `sveltekit`, `astro`). Zeigt auf `/live` die Live-Ereignisse des
angemeldeten Benutzers, gestreamt von der Site über eine Route der App, die das Token des Benutzers auf dem Server
hinzufügt. Fügt `@exponentialcms/realtime` und die Anmeldung der App hinzu (`@exponentialcms/auth`, dieselbe wie bei
`--layouts` und `--auth`; mit einer davon nur einmal).

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --realtime --url http://localhost:8080 --yes
```

## So funktioniert es

1. Der Browser öffnet `GET /api/exp-live` der App (ein Event-Stream; @exponentialcms/realtime verbindet sich mit
   Backoff neu und setzt mit `Last-Event-ID` fort). Er sendet kein Token und kann nicht wählen, was er abonniert.
2. Die Route prüft die Anfrage (nur GET: 405; eine andere Site nach `Sec-Fetch-Site` oder `Origin`: 403), liest das
   Sitzungs-Cookie (keine Sitzung: 401) und öffnet `/api/graphql/subscribe` der Site mit **dem eigenen Token des
   Benutzers**, auf dem Server hinzugefügt, und dem in `live-proxy.ts` festgelegten Abonnement (`LIVE_SUBSCRIPTION`).
3. Der Stream der Site wird unverändert durchgereicht, mit `Content-Type: text/event-stream`,
   `Cache-Control: no-store` und `X-Accel-Buffering: no`. Verlässt der Browser die Seite, endet auch der Stream zur Site.

Die Site sendet jedem Abonnenten nur die Ereignisse, die er lesen darf, und ein Ereignis nur für einen Empfänger nur
diesem. Ein Benutzer sieht nie die Ereignisse eines anderen, und kein Token erreicht je den Browser.

Setzen Sie `APP_URL`, `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET` und `AUTH_SECRET` (die
Anmeldung; siehe [--layouts](layouts.md)). Ohne sie antwortet `/api/exp-live` mit 503.

## Ungepufferte Ausgabe

Ein Event-Stream funktioniert nur, wenn ihn zwischen Site und Browser nichts zurückhält.

**Vor der App** (nginx, Apache, ein CDN):

- `text/event-stream` nicht puffern: nginx beachtet `X-Accel-Buffering: no` (oder `proxy_buffering off;` für die
  Location); Apache `mod_proxy`: `ProxyPass ... flushpackets=on`.
- Nicht komprimieren: Apache `SetEnvIfExpr "%{CONTENT_TYPE} =~ m#^text/event-stream#" no-gzip`, nginx `gzip off;` für
  die Location, die Kompression des CDN für den Pfad aus.
- Leerlaufende Verbindungen länger offen halten als den Heartbeat (15 s): nginx `proxy_read_timeout 300s;`, das
  Leerlauf-Timeout des CDN.

**Die Site hinter PHP-FPM** (Exponential sendet dieselben Header und schreibt jedes Ereignis sofort aus):

- PHP `output_buffering` aus für `/api/graphql/subscribe` (eine Einstellung pro Verzeichnis: `.user.ini`, oder
  `php_admin_value[output_buffering] = 0` im Pool) und `zlib.output_compression` aus.
- Der FastCGI-Proxy darf nicht puffern: Apache `mod_proxy_fcgi` mit `flushpackets=on`; nginx `fastcgi_buffering off;`
  (was `X-Accel-Buffering: no` je Antwort ebenfalls bewirkt).
- `request_terminate_timeout` des Pools und PHPs `max_execution_time` länger als ein Stream (graphql.ini
  `SubscriptionMaxDuration`, 280 s); jeder offene Stream belegt einen FPM-Prozess, halten Sie `MaxSubscriptions` also
  unter dem, was `pm.max_children` für Seiten übrig lässt (unter Velocity: was dessen `StreamShare` übrig lässt).

## Benachrichtigungen

`EXPONENTIAL_LIVE_NOTIFICATIONS=true` nimmt die eigenen Benachrichtigungen des Benutzers in den Stream auf: die Art
`notification.created` des Feature-Sets notifications (Felder `id`, `type`, `source`, `reference`). Die Site
deklariert sie für einen Empfänger (`'recipient' => true`): nur dieser Benutzer hört sie, über
`/api/graphql/subscribe` und `events.feed`, nie ein anderer, und kein Webhook trägt sie. Der Empfänger ist nie ein Feld
des Ereignisses. Lassen Sie die Variable für eine Site ohne diese Art leer: die Site würde das ganze Abonnement
ablehnen.

## Was auf den Kernel wartet

Ereignisarten nur für einen Empfänger und `notification.created` kommen mit dem Kernel-PR se7enxweb/exponential#441
(`headless-notifications-stream`), noch nicht auf dem main-Branch von Exponential. Bis er dort (und auf der Site) ist,
lassen Sie `EXPONENTIAL_LIVE_NOTIFICATIONS` leer; die Site sendet dann die Ereignisse, die jeder angemeldete Benutzer
lesen darf. Der e2e-Test prüft den Weg pro Benutzer gegen @exponentialcms/mock (`mock.notify(userId, ...)`, die Art
so, wie #441 sie deklariert); der Live-Job prüft nur die Seite und die Ablehnungen (PENDING #441).

## Tests

`scripts/e2e/realtime-check.mjs` (CI `*-realtime` für jeden Starter): `/live` 200 ohne Token; `/api/exp-live`
abgelehnt ohne Sitzung (401, nichts bei der Site geöffnet), für eine andere Site und einen anderen Origin (403), für
POST (405); zwei Benutzer, über das Formular der Site angemeldet, jeder mit einem Stream über den Proxy: die Header
eines ungepufferten Streams, kein Token in Headern oder Stream, die Site mit dem eigenen Token jedes Benutzers
gefragt, ein Ereignis für alle bei beiden, ein Ereignis nur für einen Empfänger nur bei diesem und nie beim anderen,
und ein Neuverbinden mit `Last-Event-ID`, das mit dem Verpassten fortsetzt.
