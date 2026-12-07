# Konto und geräteübergreifender Fortschritt (Supabase)

Die App speichert Fortschritt (Wiederholen), Bestwerte und Einstellungen immer im Browser. Wer sich in den
Einstellungen unter **Konto** anmeldet, bekommt diese Daten zusätzlich in einer Supabase-Datenbank und damit auf
allen Geräten. Ohne Anmeldung ändert sich nichts. Der Code dafür steht in `docs/cloud.js`, das Datenbankschema in
`supabase/schema.sql`. Solange in `docs/cloud.js` keine Zugangsdaten stehen, ist der Konto-Bereich unsichtbar.

## Einrichtung (einmalig, ca. 10 Minuten)

1. **Konto und Projekt anlegen.** Auf https://supabase.com/dashboard anmelden (z. B. mit GitHub) und
   **New project** wählen. Name: `geoquiz`, Region: **Central EU (Frankfurt)**, Datenbank-Passwort generieren
   lassen und sicher ablegen (die App braucht es nicht). Tarif: Free.
2. **Tabelle anlegen.** Links **SQL Editor** → **New query**, den ganzen Inhalt von
   [`supabase/schema.sql`](supabase/schema.sql) einfügen und **Run** klicken. Es sollte „Success. No rows returned“
   erscheinen. Damit gibt es die Tabelle `progress` mit Row Level Security: jeder Nutzer sieht nur seine eigenen Daten.
3. **Weiterleitungen erlauben.** **Authentication** → **URL Configuration**:
   - Site URL: `https://leonbaumgarten00.github.io/geo-quiz/`
   - Redirect URLs: **Add URL** → `https://leonbaumgarten00.github.io/geo-quiz/**`
     (deckt die Hauptversion und `/dev/` ab).
4. **E-Mail-Anmeldung prüfen.** **Authentication** → **Sign In / Providers** → **Email** ist standardmäßig an.
   „Confirm email“ kann an bleiben.
5. **Zugangsdaten an Claude geben.** Oben auf **Connect** (oder **Project Settings** → **API Keys**):
   - **Project URL** (`https://….supabase.co`)
   - **Publishable key** (`sb_publishable_…`), ersatzweise der „anon public“-Key
   Beide sind dafür gedacht, öffentlich im Browser-Code zu stehen; die Sicherheit kommt von Row Level Security.
   **Niemals** den Secret key bzw. `service_role`-Key weitergeben.
   Claude trägt sie in `docs/cloud.js` (`CLOUD.url`, `CLOUD.key`) ein, danach erscheint der Konto-Bereich.

## Optional: Mit Google anmelden

1. In der [Google Cloud Console](https://console.cloud.google.com/) ein Projekt anlegen, unter
   **APIs & Services → OAuth consent screen** einen externen Zustimmungsbildschirm einrichten (App-Name „geoquiz“).
2. **Credentials → Create credentials → OAuth client ID**, Typ **Web application**.
   - Authorized JavaScript origins: `https://leonbaumgarten00.github.io`
   - Authorized redirect URIs: die Callback-URL, die Supabase unter **Authentication → Sign In / Providers → Google**
     anzeigt (`https://<projekt>.supabase.co/auth/v1/callback`).
3. Client ID und Client Secret in Supabase beim Google-Anbieter eintragen und aktivieren.
4. In `docs/cloud.js` `google: true` setzen, dann erscheint der Knopf „Mit Google anmelden“.

## Gut zu wissen

- **Login-Link:** In den Einstellungen E-Mail eingeben → „Login-Link senden“ → Link in der E-Mail öffnen. Den Link am
  besten auf dem Gerät und im Browser öffnen, in dem man angemeldet sein will. Danach bleibt man angemeldet.
- **E-Mail-Limit:** Der eingebaute E-Mail-Versand von Supabase schickt höchstens **2 E-Mails pro Stunde** und Projekt,
  und kostenlose Projekte können die E-Mail-Vorlage nicht ändern. Für einen Nutzer reicht das. Wer mehr braucht:
  eigenen SMTP-Dienst (z. B. Brevo) eintragen; dann lässt sich auch der Code `{{ .Token }}` in die Magic-Link-Vorlage
  aufnehmen und in `docs/cloud.js` `code: true` setzen (Feld „Code aus der E-Mail“, praktisch für Handy-Apps).
- **Pausieren:** Kostenlose Projekte werden nach etwa einer Woche ohne Zugriffe pausiert. Dann im Dashboard
  **Restore project** klicken. Solange es pausiert ist, funktioniert die App normal, nur ohne Abgleich.
- **Was abgeglichen wird:** alle Speicher-Einträge `gq.*` außer gerätebezogenen (Kachel eingeklappt). Wiederholen:
  je Region gilt die zuletzt gegebene Antwort; Bestwerte: der bessere Lauf; Einstellungen: die neuere Wahl.
  Beim ersten Anmelden werden die Daten dieses Browsers mit dem Konto zusammengeführt, nichts geht verloren.
- **Wann:** beim Anmelden und Öffnen der App, 3 Sekunden nach jeder Änderung, beim Wechsel in einen anderen Tab
  und mit „Jetzt abgleichen“. Abmelden lässt die Daten auf dem Gerät.
- **Konto löschen:** Im Dashboard unter **Authentication → Users** den Nutzer löschen; seine Zeilen in `progress`
  werden automatisch mitgelöscht.
