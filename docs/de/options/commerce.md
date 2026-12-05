# --commerce

*English: [../../options/commerce.md](../../options/commerce.md)*

Für die Full-Stack-Starter (`next`, `nuxt`, `sveltekit`, `astro`). Ein Shop: der Listenpreis und ein Formular „In
den Warenkorb“ auf Produktseiten, eine Warenkorbseite (`/basket`) und der Checkout auf der gehosteten Seite des
Zahlungsanbieters. Fügt `@exponentialcms/commerce` und die Anmeldung der App hinzu (`@exponentialcms/auth`, dieselbe
wie bei `--layouts`, `--auth` und `--realtime`; mit einer davon wird sie einmal hinzugefügt), die einem angemeldeten
Kunden seine eigenen Preise gibt.

```sh
npx github:se7enxweb/create-exponentialcms my-site --sdk-source github --framework next --commerce --url http://localhost:8080 --yes
```

Die Site braucht den Shop in ihrem API-Vertrag: das Feature-Set `commerce` der Kernel-PRs se7enxweb/exponential#420
(Produkte und Preise, die eigenen Bestellungen des Kunden) und #422 (Warenkörbe mit signierten Tokens, Checkout über
die Operationen des Shops zur https-Seite des Zahlungs-Gateways), eingeschaltet mit `rest.ini [ApiOperationSettings]
EnabledSetList[]=commerce`. `@exponentialcms/commerce` spricht es über die typisierten Operationen von
`@exponentialcms/api` (beide sind Abhängigkeiten der App). Ohne das Set wird kein Preis und kein Warenkorbformular
gezeigt, und die Warenkorbseite sagt, dass der Shop nicht verfügbar ist. Den Hauptknoten eines Produkts liest die App
über GraphQL (der Vertrag spricht Produkte über ihren Knoten an).

## Preise

Eine Seite einer Produktklasse (`EXPONENTIAL_PRODUCT_CLASSES`, Standard `product`) fragt die Site als anonymer
Besucher nach ihrem Preis und zeigt ihn mit Mehrwertsteuer, dazu ein Formular „In den Warenkorb“. Dieser Preis ist für
alle gleich und wird mit der Seite gecacht. Jeder Preis kommt von der Site: die App berechnet keinen und nimmt nie
einen vom Browser an.

**Die eigenen Preise eines Kunden.** Ein angemeldeter Kunde bekommt den Rabatt, den die Rabattregeln der Site diesem
Benutzer geben (der Rabatt des Kernels pro Benutzer oder Benutzergruppe, `discountPercent` im Vertrag). Die App fragt
die Site mit dem Token der Sitzung, und die Site bestimmt die Preise aus diesem Benutzer. Nichts in einer Anfrage
wählt sie: die Routen lehnen einen Preis, eine Summe, einen Rabatt, eine Kundengruppe oder eine Preisliste in einer
Anfrage ab (400), und nichts in einer Query oder einem Header ändert sie. Die Warenkorbseite zeigt die eigenen Preise
des Kunden.

**Geschäftskunden (B2B): kein Kernel-PR.** Firmenkonten, Kundenpreislisten, Freigaben und Angebote gibt es weder im
Kernel noch im API-Vertrag. Die Warenkorbseite nennt eine Firma und ihre Preisliste nur bei einer Site, die sie
anbietet (der GraphQL-Vorschlag von `@exponentialcms/commerce`, `createGraphQLCommerceClient`); im Vertrag zeigt sie
keine.

## Der Warenkorb

- **Das Warenkorb-Token erreicht nie den Browser.** Die Site gibt das Token eines anonymen Warenkorbs einmal heraus.
  Die App hält es in einem Speicher auf dem Server unter einer zufälligen ID, und der Browser hat nur diese ID im
  Cookie `__Host-exp_basket`: `HttpOnly` (kein Skript liest es), `Secure`, `SameSite=Lax`, `Path=/` und keine
  `Domain` (ein Nachbar-Host kann es nicht setzen). Keine Seite, kein Skript und kein anderes Cookie trägt das Token.
  Der Speicher liegt im Arbeitsspeicher: mehrere Instanzen brauchen einen gemeinsamen Speicher (Redis, eine
  Datenbank) hinter der Schnittstelle `BasketTokenStore`.
- Der Warenkorb eines angemeldeten Benutzers ist sein eigener auf der Site; ein anonymer Warenkorb desselben Browsers
  wird in ihn übernommen (eine angemeldete Anfrage, die das Token des anonymen Warenkorbs mitschickt; dieser ist
  danach weg).
- Der Warenkorb der Site endet nach `site.ini [Session] SessionTimeout` ohne Nutzung; die App beginnt dann einen neuen.
- `/basket` wird für jede Anfrage gerendert und ist privat (`Cache-Control: private, no-store`).

## Die Routen

`/api/exp-basket` (hinzufügen, Menge ändern, entfernen) und `/api/exp-checkout` prüfen jede Anfrage in dieser
Reihenfolge:

| Prüfung | Antwort |
| --- | --- |
| nur POST | 405 |
| `Origin` = `APP_URL` | 403 |
| ein Formular-Body (`application/x-www-form-urlencoded` oder `multipart/form-data`) | 415 |
| höchstens 16 KiB, am Stream gezählt | 413 |
| nur die Felder der Formulare (nie ein Preis, eine Summe, eine Gruppe) | 400 |
| das CSRF-Token | 403 |

Das CSRF-Token ist ein HMAC mit `COMMERCE_SECRET` (oder `AUTH_SECRET`). Das Formular „In den Warenkorb“ einer
Produktseite wird mit der Seite gecacht, daher ist sein Token an das Produkt gebunden; jedes andere Formular trägt ein
Token, das an das Warenkorb-Cookie dieses Browsers gebunden ist, sodass das Formular eines Browsers mit dem Cookie
eines anderen abgelehnt wird. Beide Routen antworten mit 303 auf `/basket?exp_basket=<Zustand>` (`added`, `updated`,
`removed`, `placed`, `price_changed`, `invalid`, `empty`, `limited`, `running`, `error`): feste Meldungen, nie ein
Wert. `running`: ein Checkout dieses Warenkorbs wartet auf seine Zahlung (die Site lehnt Änderungen solange ab, 409
`checkout_running`).

## Checkout

Das Checkout-Formular fragt nach der Lieferadresse und der Summe, die der Kunde gesehen hat. Die Site legt die
vorläufige Bestellung des Warenkorbs an (`commerce.checkout.start`, mit Versand und Rabatten des Shops; nichts wird
belastet); ist ihre Summe nicht die, die der Kunde gesehen hat, wird der Checkout abgebrochen und die Warenkorbseite
sagt `price_changed`. Sonst führt die Site ihren Checkout aus (`commerce.checkout.confirm`); ein Warenkorb hat eine
vorläufige Bestellung, sodass ein Doppelklick eine Bestellung anlegt. Dann antwortet die Route mit **303 auf die
gehostete Seite des Zahlungsanbieters** (die `redirectUrl` des Gateways): nur einer `https`-Adresse von
`EXPONENTIAL_PAYMENT_HOSTS` wird gefolgt. Anonyme Käufer brauchen auf der Site `shop.ini [ShopSettings]
AllowGuestCheckout=true`. **Die App zeigt, nimmt und speichert nie
Kartendaten**: kein Formular hat ein Kartenfeld, und die Routen lehnen jedes Feld ab, das sie nicht nennen. Eine
Bestellung wird bezahlt, wenn der Anbieter es der Site sagt (Gateway-Callback oder Webhook), nie weil ein Browser
zurückkommt. Eine Bestellung, die hier keine Zahlung braucht (kein Zahlungs-Workflow, Rechnung), antwortet `placed`.

## Variablen

| Variable | |
| --- | --- |
| `COMMERCE_SECRET` | der Schlüssel der CSRF-Tokens, mindestens 32 zufällige Zeichen (leer: `AUTH_SECRET`) |
| `EXPONENTIAL_PRODUCT_CLASSES` | die Klassen, deren Seiten einen Preis zeigen, durch Kommas getrennt (Standard `product`) |
| `EXPONENTIAL_PAYMENT_HOSTS` | die Hosts der gehosteten Zahlungsseiten, durch Kommas getrennt (`checkout.stripe.com`); leer: jede https-Adresse, die die Site nennt |
| `COMMERCE_LOCALE` | die Sprache, in der Preise geschrieben werden (Standard `en-GB`) |
| `APP_URL`, `EXPONENTIAL_OAUTH_CLIENT_ID`, `EXPONENTIAL_OAUTH_CLIENT_SECRET`, `AUTH_SECRET` | die Anmeldung (siehe [--layouts](layouts.md)) |

## Was auf den Kernel wartet

Der Shop in der API kommt mit den Kernel-PRs se7enxweb/exponential#420 (Feature-Set `commerce`: Produkte und Preise,
die eigenen Bestellungen des Kunden) und #422 (Warenkörbe mit signierten Tokens, Checkout zur https-Seite des Gateways,
die Merkliste), die `@exponentialcms/commerce` spricht. Bis sie auf dem main-Branch von Exponential sind, läuft der
e2e-Test gegen @exponentialcms/mock (Option `commerce`, dieselben Operationen und Probleme), und der Live-Job prüft
die Ablehnungen und dass eine Site ohne Shop keinen Preis zeigt (PENDING #420 und #422). Firmen und Preislisten
(B2B) haben keinen Kernel-PR.

## Tests

`scripts/e2e/commerce-check.mjs` (CI `*-commerce` für jeden Starter): der Listenpreis einer Produktseite und kein
Preis auf anderen Seiten; die Ablehnungen beider Routen (GET 405, ein anderer oder kein Origin 403, kein oder ein
falsches CSRF-Token 403, das Token eines anderen Produkts 403, JSON 415, über 16 KiB 413, ein Preis, eine Summe, eine
Gruppe oder eine Preisliste 400), ohne dass etwas zur Site geht; ein anonymer Warenkorb: die Attribute des Cookies,
die Warenkorbseite privat, eine geänderte Menge, das Formular eines Browsers mit einem anderen Cookie abgelehnt, das
Warenkorb-Token nie in einer Seite, einem Cookie oder dem JavaScript; Checkout: abgelehnt von einer anderen Site, ohne
Token und mit einem Kartenfeld, eine eigene Summe von der Site neu berechnet, 303 auf die gehostete Zahlungsseite und
die Bestellung zur Summe der Site, nirgends ein Kartenfeld; zwei Kunden mit den zwei Preisen ihrer Rabattregeln, keine
Firma, unverändert durch eine Gruppe in der Query, einem Header oder dem Formular.
