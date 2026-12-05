# --forms

*English: [options/forms.md](../../options/forms.md)*

Für die Full-Stack-Starter (`next`, `nuxt`, `sveltekit`, `astro`). Zeigt die Formulare der Seiten der Site (das
mitgelieferte `feedback_form` oder die Klassen, die Sie nennen) nach dem API-Vertrag der Site an und sendet sie über
eine Route der App. Fügt `@exponentialcms/forms` hinzu, und `@exponentialcms/api` wird eine Laufzeitabhängigkeit.
Funktioniert allein oder zusammen mit `--layouts` und `--auth`; eine Anmeldung ist nicht nötig.

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --forms --url http://localhost:8080 --yes
```

Die Site braucht den Funktionsumfang `forms` des API-Vertrags (`[ApiOperationSettings] EnabledSetList[]=forms`;
se7enxweb/exponential#419). Ohne ihn antwortet die Site auf die Definition mit 404, und es wird kein Formular gezeigt.

## Was eine Seite zeigt

Eine Seite einer Formularklasse fragt die Site nach ihrem Formular (`formsDefinition`) und zeigt genau die Felder der
Antwort:

- **Nie ein verborgenes Feld.** Die Site lässt jedes Feld weg, das graphql.ini verbirgt (`HiddenFieldList[]`,
  `HiddenDatatypeList[]`): Die Empfängeradresse eines Feedback-Formulars erreicht die Seite nie.
  `EXPONENTIAL_HIDDEN_FIELDS` verbirgt in der App weitere (`<Klasse>/<Attribut>` oder `*/<Attribut>`).
- **Im Zweifel nichts.** Ein Formular, das die Site als nicht `apiSubmittable` meldet (ein Pflichtfeld ist verborgen),
  ein Pflichtfeld, das die App verbirgt oder nicht senden kann, ein Formular ohne anonyme Einsendungen oder ein
  Fehler der Site: kein Formular.
- Jede andere Seite kostet nichts: Nur Seiten aus `EXPONENTIAL_FORM_CLASSES` (Standard `feedback_form`) fragen die Site.

Das Formular trägt ein CSRF-Token (ein HMAC mit `FORMS_SECRET` über Knoten- und Inhalts-ID des Formulars; ohne
Besucher und ohne Ablauf, damit die Seite für alle zwischengespeichert bleiben kann) und ein Honeypot-Feld in einem
verborgenen Block.

| Starter | Das Formular | Der Status nach dem Senden |
|---|---|---|
| Next.js | `ExpForm`, eine asynchrone Server-Komponente in `src/exponential/view.tsx`, mit der Seite zwischengespeichert | `form-status.tsx`, eine Client-Komponente (`useSearchParams`) |
| Nuxt | `app/components/ExpForm.vue`, von `/api/exp-form-definition` | in derselben Komponente (`useRoute().query`) |
| SvelteKit | geladen von beiden Varianten von `+page.server.ts`, gezeigt von `src/lib/ExpForm.svelte` | `page.url` aus `$app/state` |
| Astro | in `src/components/ContentView.astro` abgewartet | `Astro.url` |

## Die Formularroute

Der Browser sendet an `/api/exp-form` der App, nie an die Site. Die Route (`handleFormPost` in `forms.ts` im
Serververzeichnis) antwortet in dieser Reihenfolge:

| Antwort | Wann |
|---|---|
| 405 | eine andere Methode als POST |
| 503 | `APP_URL` oder `FORMS_SECRET` fehlt |
| 403 | ein anderer Origin als der von `APP_URL` (SvelteKit und Astro lehnen ein fremdes Formular schon vor der Route ab) |
| 415 | kein Formularversand (`application/x-www-form-urlencoded`, `multipart/form-data`) |
| 413 | ein Body über 64 KiB |
| 403 | kein CSRF-Token, ein falsches oder das eines anderen Formulars |
| 404 | am Knoten des Tokens ist kein Formular mehr |
| 409 | das Formular ist nicht mehr `apiSubmittable` |
| 303 | zurück zur Seite mit `?exp_form=sent`, `invalid&exp_fields=<Feld>:<CODE>,...`, `limited` oder `error` |

Danach werden die Werte geprüft (`validateForm` aus `@exponentialcms/forms`: Pflicht, E-Mail, Zahl, Länge, Option),
und **nur die Felder der Definition** werden mit `formsSubmit` gesendet: Ein Wert für ein anderes Feld (ein
`recipient`, den ein Besucher hinzufügt) wird nie weitergegeben. Die Site wird anonym gefragt, wie ihr eigenes
Formular: nie mit einem Schlüssel. Die Site lehnt einen Wert für jedes Feld, das ihre Definition nicht anbietet, mit 422 `unknown_field` ab; ein
Feld, das die Site nach dem Lesen der Seite verborgen hat, kommt als `exp_fields=<Feld>:UNKNOWN_FIELD` zurück („bitte
laden Sie die Seite neu“). Der Status in der Adresse der Seite enthält Codes, nie einen Wert.

- Ein ausgefüllter Honeypot wird mit `sent` beantwortet, und nichts wird gesendet.
- Sendet derselbe Besucher dieselben Werte innerhalb von zehn Minuten an dasselbe Formular, wird wie beim ersten Mal
  geantwortet; die Site erhält sie einmal.
- Jeder Besucher darf `FORMS_RATE_LIMIT` Formulare je Formular in `FORMS_RATE_WINDOW` Sekunden senden; danach
  `limited`.
- Die Grenzen liegen im Speicher eines Serverprozesses: Eine App auf mehreren Instanzen braucht einen gemeinsamen
  Speicher.
- Die Adresse des Besuchers: Next.js nimmt den ersten Eintrag von `X-Forwarded-For` (eine Route hat keine
  Socket-Adresse), betreiben Sie es also hinter einem Proxy, der den Header setzt; Nuxt die des Sockets
  (`getRequestIP`); SvelteKit `getClientAddress()` (adapter-node: `ADDRESS_HEADER`, `XFF_DEPTH` hinter einem Proxy);
  Astro `clientAddress`.

## Einstellungen

| Variable | Bedeutung |
|---|---|
| `APP_URL` | die Adresse der App, wie der Browser sie sieht: der einzige Origin, von dem ein Formular angenommen wird; Astro liest sie auch beim Build (`security.allowedDomains`) |
| `FORMS_SECRET` | der Schlüssel der CSRF-Tokens: mindestens 32 zufällige Zeichen (`openssl rand -base64 48`); mit `--layouts` oder `--auth` wird `AUTH_SECRET` genommen, wenn er leer ist |
| `EXPONENTIAL_FORM_CLASSES` | die Klassen, deren Seiten ein Formular zeigen, durch Kommas getrennt (Standard `feedback_form`) |
| `EXPONENTIAL_HIDDEN_FIELDS` | Felder, die nie gezeigt werden, zusätzlich zur Liste der Site |
| `FORMS_RATE_LIMIT`, `FORMS_RATE_WINDOW` | die Grenze je Besucher (Standard 5 in 600 Sekunden) |

## Was auf den Kernel wartet

Der Funktionsumfang `forms` (se7enxweb/exponential#419): `formsDefinition` mit `apiSubmittable`, `formsSubmit` mit
seinen Ablehnungen (409 `not_api_submittable` und `already_submitted`, 422 `invalid` und `unknown_field`; der
korrigierte Vertrag ist @exponentialcms/api dab502b). Solange er nicht im Hauptzweig der Site ist, wird kein
Formular gezeigt. Der Starter sendet so oder so nie ein verborgenes Feld: Er sendet nur die Felder der Definition.

Der End-to-End-Test läuft gegen `@exponentialcms/mock` mit der Option `forms` (ein Empfänger, den die Site verbirgt)
und zwei Feedback-Formularen: das Formular von `/contact` (die Felder der Definition, nie der Empfänger, das Token,
der verborgene Honeypot), kein Formular auf anderen Seiten, die Ablehnungen (405, fremder und fehlender Origin 403,
kein, falsches und fremdes Token 403, über 64 KiB 413, JSON 415, ein unbekanntes Formular 404 und 409, nachdem die
Site ein Pflichtfeld verbirgt, dessen Seite dann kein Formular zeigt), eine gespeicherte Einsendung, dieselben Werte
zweimal einmal gespeichert, eine ungültige E-Mail-Adresse mit `exp_fields=email:INVALID_EMAIL` und nichts
gespeichert, ein ausgefüllter Honeypot mit `sent` und nichts gespeichert, ein gesendeter `recipient`, der die Site nie
erreicht, und die Grenze je Besucher. Der Live-Job prüft, dass andere Seiten kein Formular zeigen und die Route einen
Versand ohne Token ablehnt; der Rest wartet auf #419 auf der Demo-Site.
