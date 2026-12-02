# Changelog

## 2026-12-02 – Einstellungen als Zahnrad im Benutzerbereich

**Typ:** refactor

**Zusammenfassung:** Die Einstellungen öffnen sich jetzt über einen Zahnrad-Button unten links neben "Abmelden". Der Eintrag in der Hauptnavigation entfällt. In der eingeklappten Sidebar bleibt der Zahnrad-Button sichtbar.

**Geänderte Dateien:**

- `src/renderer/src/App.tsx` – Nav-Eintrag entfernt, Zahnrad-Button im Benutzerbereich
- `src/renderer/src/assets/main.css` – `.user-menu.is-active`, eingeklappte Sidebar mit Spalte und sichtbarem Zahnrad
  **Hinweise:** In der eingeklappten Sidebar ist "Abmelden" weiterhin ausgeblendet (war schon vorher so).

## 2026-12-02 – Einstellungen mit Theme- und Akzentfarbe

**Typ:** feat

**Zusammenfassung:** Jeder Benutzer hat jetzt eine eigene Theme- und Akzentfarbe, die nach der Anmeldung die ganze App einfärbt, auch mit dunklen Farben. Eine neue Einstellungsansicht ändert Benutzername, E-Mail, Passwort und beide Farben, mit Live-Vorschau und Kontrastwarnung.

**Geänderte Dateien:**

- `openapi/openapi.yaml`, `src/renderer/src/api/generated/schema.d.ts` – `themeColor` und `accentColor` im Benutzer und in `PATCH /users/{id}` (vom Entwickler generiert)
- `src/shared/auth.ts` – `themeColor` und `accentColor` in `AuthenticatedUser`, Guard `isHexColor`
- `src/main/auth.ts` – Farben der Anmeldeantwort prüfen und durchreichen
- `src/renderer/src/theme.ts` – neu: `applyTheme` / `resetTheme`, Ableitung aller Flächen-, Rahmen-, Text- und Akzent-Tokens aus zwei Farben mit Kontrastkorrektur
- `src/renderer/src/components/SettingsView.tsx` – neu: Bereiche Profil, Darstellung, Sicherheit
- `src/renderer/src/App.tsx` – Theme per Effekt anwenden, Ansicht `settings`, Sidebar-Eintrag, `onUserUpdated`
- `src/renderer/src/assets/main.css` – Abschnitt "Einstellungen", Tokens `--accent-contrast` und `--danger-contrast`; Primärbutton, Fokusring, Fehlerbox und rote Buttons folgen dem Theme
  **Hinweise:**
  - Das Backend muss die Farben liefern, sonst schlägt die Anmeldung mit "ungültige Anmeldeantwort" fehl.
  - Nicht tokenisiert und damit theme-unabhängig: Select-Pfeil, Schatten, Label-Chips, Altlasten am Anfang von `main.css`, Login-Seite.
  - Kein Feld für das alte Passwort, weil die Spec keins vorsieht.
  - Nicht im laufenden Betrieb geprüft (Typecheck und Biome für `src` bestanden).

## 2026-12-02 – Projektmitglieder und Einladungen

**Typ:** feat

**Zusammenfassung:** Projekte haben jetzt einen Eigentümer und Mitglieder. Der Eigentümer lädt Freunde ein, entfernt Mitglieder und kann das Projekt übertragen. Eingeladene sehen ihre Einladungen in der Sidebar und arbeiten nach dem Annehmen im Projekt mit. Mitglieder können ein Projekt verlassen. "Zugewiesen an" listet nur noch Projektmitglieder, `GET /users` wird nicht mehr geladen.

**Geänderte Dateien:**

- `openapi/openapi.yaml`, `src/renderer/src/api/generated/schema.d.ts` – neue Spec mit Projektrolle, Mitgliedern und Einladungen (vom Entwickler übernommen und generiert)
- `src/renderer/src/hooks/useProjectMembers.ts` – neu: Mitglieder und Einladungen des aktiven Projekts, Aktionen mit deutschen Fehlermeldungen
- `src/renderer/src/hooks/useProjectInvitations.ts` – neu: eigene Einladungen, Polling 15 s, Annehmen/Ablehnen
- `src/renderer/src/components/ProjectMembersDialog.tsx` – neu: Mitgliederliste, Einladen, Zurückziehen, Entfernen, Übertragen
- `src/renderer/src/App.tsx`:
  - Einladungsblock in der Sidebar
  - Projektmenü und Kopf nach Rolle, Dialogmodus "Projekt verlassen"
  - Mitglieder-Dialog eingebunden
  - "Zugewiesen an" aus Mitgliedern, `GET /users` und State `users` entfernt
- `src/renderer/src/components/chat/ChatView.tsx` – Icon `Contact` statt `Users` für Freunde
- `src/renderer/src/assets/main.css` – Regeln für Einladungen in der Sidebar, `.members-button`, Unterabschnitt "Mitglieder-Dialog"
- `docs/PROJECT_STRUCTURE.md`, `docs/API.md`, `docs/decisions/0002-chat-polling.md` – aktualisiert

**Hinweise:**

- "Mitglieder" und "Projekt verlassen" im Sidebar-Menü wählen das Projekt aus.
- Projekte werden nicht live aktualisiert. Entfernen oder Eigentümerwechsel sieht der andere erst nach dem nächsten Neuladen.
- Nicht gegen das echte Backend getestet und nicht visuell geprüft.
- `bun run check` meldet weiterhin den fehlenden Zeilenumbruch am Ende von `README.md`.

## 2026-12-01 – E-Mail bei der Registrierung

**Typ:** feat

**Zusammenfassung:** Laut neuer Spec verlangt `POST /auth/register` eine E-Mail, und die Auth-Antworten enthalten `user.email` (`string | null`). Das Registrierformular hat jetzt ein E-Mail-Feld. Der Login läuft weiter über Benutzername und Passwort. Außerdem ist der Typecheck wieder grün, der wegen des fehlenden `email` in `AuthenticatedUser` fehlschlug.

**Geänderte Dateien:**

- `openapi/openapi.yaml`, `src/renderer/src/api/generated/schema.d.ts` – neue Spec mit `email` (vom Entwickler übernommen und generiert)
- `src/shared/auth.ts` – `email: string | null` in `AuthenticatedUser`
- `src/main/auth.ts` – `register(username, email, password)`: E-Mail prüfen und normalisieren, in den Body übernehmen; `user.email` in der Antwort prüfen und weitergeben
- `src/main/index.ts` – IPC-Handler `auth:register` mit Argument `email`
- `src/preload/index.ts`, `src/preload/index.d.ts` – `auth.register(username, email, password)`
- `src/renderer/src/components/Login.tsx` – E-Mail-Feld (Icon `Mail`) nur im Modus "Konto erstellen"

**Hinweise:** Die IPC-Signatur von `auth:register` hat sich geändert. Eine Anmeldung per E-Mail unterstützt der Login-Endpunkt noch nicht. Offen und nicht Teil dieser Änderung: `biome check .` meldet in `README.md` einen fehlenden Zeilenumbruch am Dateiende, und die Scripts `typecheck`/`build` in `package.json` rufen intern `npm run` auf.

## 2026-12-01 – Freunde und 1:1-Chats

**Typ:** feat

**Zusammenfassung:** Benutzer können sich per exaktem Benutzernamen als Freunde hinzufügen und mit Freunden 1:1 chatten. Neue Nachrichten kommen per Polling (4 s offener Chat, 15 s Liste und Badge). Die Oberfläche wurde mit `unslop` im Polish-Modus überarbeitet. Außerdem ist der Typecheck nach der neuen Spec (Pflichtfeld `role`) wieder grün.

**Geänderte Dateien:**

- `openapi/openapi.yaml`, `src/renderer/src/api/generated/schema.d.ts` – neue Spec mit `/friends`, `/conversations` und `role` (vom Entwickler übernommen und generiert)
- `src/shared/auth.ts` – `UserRole`, `isUserRole`, `role` in `AuthenticatedUser`
- `src/main/auth.ts` – `role` aus der Login-Antwort prüfen und weitergeben
- `src/renderer/src/hooks/useChat.ts` – neu: State, API-Aufrufe, Polling, optimistisches Senden
- `src/renderer/src/components/chat/ChatView.tsx` – neu: Chatliste, Umschalter "Freunde", Leerzustand, Fehlermeldung
- `src/renderer/src/components/chat/MessageThread.tsx` – neu: Verlauf, Gruppierung, Tagestrenner, ältere Nachrichten, Eingabe
- `src/renderer/src/components/chat/FriendsPanel.tsx` – neu: Freund hinzufügen, Anfragen, Freundesliste, Entfernen-Dialog
- `src/renderer/src/App.tsx` – Sidebar-Eintrag "Chats" mit Badge, `view`-Umschaltung, `showBoard()`
- `src/renderer/src/assets/main.css`:
  - Token `--font-mono`, genutzt von `.ticket-id` und Code im Seiteneditor
  - `.nav-count.is-unread`
  - neuer Abschnitt "Chats"
- `docs/PROJECT_STRUCTURE.md`, `docs/API.md` – aktualisiert
- `docs/decisions/0002-chat-polling.md` – neu

**Hinweise:**

- Das Backend muss `role` bei Login und Registrierung liefern, sonst schlägt die Anmeldung mit "ungültige Anmeldeantwort" fehl.
- Der aktive Chat in der Liste ist absichtlich neutral, nicht im Akzent wie Projekte und Seiten.
- Nicht gegen das echte Backend getestet und nicht visuell geprüft.
- `bun run check` meldet den fehlenden Zeilenumbruch am Ende von `README.md` (Änderung des Entwicklers, nicht Teil dieser Aufgabe).

## 2026-11-29 – Typecheck- und Biome-Meldungen behoben

**Typ:** fix

**Zusammenfassung:** Der `baseUrl`-Fehler, den VS Code mit TypeScript 6 meldete, ist behoben. `bun run check` läuft jetzt ohne Fehler, Warnungen und Infos (vorher 4 Fehler, 15 Warnungen, 2 Infos). Am Aussehen ändert sich nichts.

**Geänderte Dateien:**

- `tsconfig.web.json` – `baseUrl` entfernt, `paths` relativ mit `./`
- `CLAUDE.md`, `docs/*.md` – Markdown mit `biome format --write` formatiert (nur Tabellen und Leerzeilen)
- `src/renderer/index.html` – `lang="de"`
- `src/main/index.ts` – `process.env.ELECTRON_RENDERER_URL` statt Index-Zugriff
- `src/renderer/src/App.tsx`:
  - Nav-Eintrag "Board" als Button mit `aria-current`
  - `autoFocus` durch Refs mit `useEffect` ersetzt
  - `biome-ignore` mit Begründung an Menü-Containern, Kanban-Spalten und Backdrops
- `src/renderer/src/components/PageEditor.tsx` – `biome-ignore` am Backdrop des Lösch-Dialogs
- `src/renderer/src/assets/main.css`:
  - `.nav-link` mit Button-Reset
  - Selektoren für Kontextmenü-Icons und `.has-toggle input` vereinfacht
  - doppelte `.login-error`-Regel zusammengeführt
  - `biome-ignore` für `!important` bei reduzierter Bewegung
- `src/renderer/src/assets/logo.svg` – `<title>` ergänzt
- `docs/PROJECT_STRUCTURE.md` – Konventionen zu Biome, Barrierefreiheit und tsconfig, offene Punkte aktualisiert

**Hinweise:**

- `.login-error` nutzt weiterhin feste Farbwerte statt Tokens.
- Dialoge schließen nicht per Escape.

## 2026-11-29 – Auswahlfelder vereinheitlicht

**Typ:** style
**Zusammenfassung:** Die Auswahlfelder in den Ticket-Dialogen und auf den Karten nutzen denselben Pfeil und denselben Einzug. "Zugewiesen an" ist ein Select statt eines Freitextfelds mit Vorschlägen.
**Geänderte Dateien:**
- `src/renderer/src/assets/main.css`:
  - `.form-field select` ohne nativen Pfeil, lucide-Chevron 16px, 12px vom Rand, Text bündig mit den Eingabefeldern
  - `.status-select-label select` mit demselben Pfeil (14px), Hover setzt `background-color`
- `src/renderer/src/App.tsx` – "Zugewiesen an" als `<select>` aus aktiven Benutzern, `datalist` entfernt
- `docs/PROJECT_STRUCTURE.md` – Dialoge, Board, Konvention für Selects
  **Hinweise:**
- Ein gelöschter oder unbekannter Benutzer bleibt bei bestehenden Tickets als Option erhalten.
- Vorschlag: Startwert für neue Tickets auf den ersten aktiven Benutzer setzen (derzeit erster geladener Benutzer).

## 2026-11-29 – Seiteneditor mit unslop poliert

**Typ:** style
**Zusammenfassung:** Der Dokumentationseditor wurde mit dem Skill `unslop` im Polish-Modus überarbeitet. Autosave und Aufbau bleiben, das CSS steht in einem eigenen Abschnitt.
**Geänderte Dateien:**
- `src/renderer/src/components/PageEditor.tsx`:
  - Toolbar mit lucide-Icons (`Heading1`, `Heading2`, `Bold`, `Italic`, `List`, `ListOrdered`, `TextQuote`, `Code`) statt Textkürzeln, `title` als Tooltip
  - Editor-Breadcrumb und Markdown-Hinweis entfernt, Prop `projectName` entfällt
  - Kürzere Texte: "Gespeichert", "Nicht gespeichert", "Speichern", "Neue Unterseite", Platzhalter "Text eingeben"
  - Seite löschen über einen App-Dialog statt `window.confirm`
- `src/renderer/src/App.tsx` – Prop `projectName` am `PageEditor` entfernt
- `src/renderer/src/assets/main.css`:
  - Editor-Regeln in den Abschnitt "Seiteneditor" verschoben, doppelte `.page-delete-button`-Regel zusammengeführt
  - Abstände auf 4px-Raster, Farben aus Tokens, violetten Toolbar-Zustand ersetzt
  - Bedienelemente 12px statt 9 bis 10px, Titel und Überschriften 600
  - Kopf-Buttons einheitlich 32px, Toolbar-Radius 8px, Code in `Cascadia Mono`
  - Aufzählungszeichen und Nummern in Editor-Listen wieder sichtbar
- `docs/PROJECT_STRUCTURE.md` – Beschreibung von `PageEditor`, Aufbau von `main.css`, offene Punkte
  **Hinweise:**
- Die fehlenden Aufzählungszeichen waren ein bestehender Fehler (Reset in `base.css` und Tailwind-Preflight).
- Vorschlag: "Seite löschen" sperren, solange die Seite Unterseiten hat. Dafür braucht `PageEditor` eine Prop wie `hasChildren` aus `App.tsx`. Das Backend antwortet in diesem Fall mit 409.

## 2026-11-29 – Dialoge mit unslop poliert

**Typ:** style
**Zusammenfassung:** Ticket- und Projektdialoge wurden mit dem Skill `unslop` im Polish-Modus überarbeitet. Aufbau und Felder bleiben, das CSS steht in einem einzigen Abschnitt.
**Geänderte Dateien:**
- `src/renderer/src/App.tsx`:
  - Schließen-Zeichen durch lucide `X` ersetzt, `type="button"` an den Schließen-Buttons
  - Eyebrows "PROJEKTVERWALTUNG" und "PROJEKT LÖSCHEN" entfernt, Projektname im Ticket-Dialog in normaler Schreibung
  - Überschrift "Bist du sicher?" heißt "Projekt löschen", alle Platzhalter entfernt
  - "Status" und "Label" in einer gemeinsamen Formularzeile
  - Gekürzte Ticket-ID in Mono im Dialog "Ticket bearbeiten"
  - "Projekt löschen" gesperrt, solange das Projekt Dokumentationsseiten hat
- `src/renderer/src/assets/main.css`:
  - Dialog-Regeln aus vier Design-Durchgängen in den Abschnitt "Dialoge" zusammengeführt (2145 auf etwa 2030 Zeilen)
  - Abstände auf 4px-Raster, Farben aus Tokens, neutraler Backdrop
  - Lösch-Button rot über `--danger`, gesperrte Dialog-Buttons blass
  - Überschrift 600, Labels 500, Dialog-Radius 12px, Lösch-Text in `--font-size-md`
- `docs/PROJECT_STRUCTURE.md` – Aufbau von `main.css`, offene Punkte
  **Hinweise:**
- `.secondary-button` gilt auch im Seiteneditor, dort ist optisch nichts verändert.
- Offen: Seiteneditor als nächster Kandidat für unslop.

## 2026-11-29 – Board und Sidebar mit unslop poliert

**Typ:** style
**Zusammenfassung:** Board-Seite und Sidebar wurden mit dem Skill `unslop` im Polish-Modus überarbeitet. Palette, Spalten- und Kartenaufbau bleiben, behoben wurden die Befunde aus dem Audit.
**Geänderte Dateien:**
- `src/renderer/src/App.tsx`:
  - Sidebar-Labels in normaler Schreibung, Spalte "Done" heißt "Erledigt", Platzhalter "Suchen"
  - Beschreibung unter dem Titel zeigt "X Tickets, Y in Arbeit" aus den Projektdaten
  - "Gemeinsames Board" als Text ohne Icon
  - Suche in die Kopfzeile neben "Ticket erstellen" verschoben, eigene Toolbar-Zeile entfernt
  - "+"-Button im Spaltenkopf entfernt (gleiche Funktion wie "Ticket hinzufügen")
  - Icons in der Chrome einheitlich 16px
- `src/renderer/src/assets/main.css`, Abschnitt Board und Sidebar:
  - Etwa 40 Abstände auf das 4px-Raster, Nav- und Projektzeilen 32px hoch
  - Akzent bei aktiver Nav, Avataren und Projektkachel durch neutrale Flächen ersetzt
  - Gewichte 500, Projekttitel 600, keine Sperrung bei Labels
  - Zähler als Text statt Pills, Spaltenradius 12px, Markenname 18px, Initialen 11px
  - `.board-toolbar`, `.toolbar-actions` und `.column-add` entfernt, Kopfzeile bricht bei wenig Platz um
- `docs/PROJECT_STRUCTURE.md` – Beschreibung von Board und CSS-Abschnitt
  **Hinweise:**
- Der Statuswert `done` bleibt, nur die Anzeige ist deutsch.
- Vorschlag: Strichstärke 1.5 für alle lucide-Icons (App-weit, eigene Aufgabe).
- Offen: Dialoge, Formulare und Seiteneditor als nächste Kandidaten für unslop.

## 2026-11-29 – Login-Seite mit unslop poliert

**Typ:** style
**Zusammenfassung:** Die Login-Seite wurde mit dem Skill `unslop` im Polish-Modus überarbeitet. Palette, Aufteilung und Komponenten bleiben, behoben wurden nur die Befunde aus dem Audit.
**Geänderte Dateien:**
- `src/renderer/src/components/Login.tsx`:
  - Eyebrows, Footer "Sichere Anmeldung" und Feature "KI-Assistent für Tickets" (samt `Sparkles`) entfernt
  - Neue Überschrift "Tickets und Doku für jedes Projekt an einem Ort"
  - Beschreibung "Mit deinem SowaBoard-Konto" bzw. "Neues SowaBoard-Konto anlegen"
  - Platzhalter beim Login entfernt
- `src/renderer/src/assets/main.css`, Abschnitt Login:
  - Abstände auf dem 4px-Raster, Feld und Button 40px hoch
  - Radialer Farbschleier entfernt, Feature-Icons gedämpft
  - Gewichte 500 statt 600/650
  - `.login-eyebrow`, `.login-aside-footer` und `.login-status-mark` entfernt
  - Intro links vertikal mittig statt am unteren Rand
- `docs/PROJECT_STRUCTURE.md` – Beschreibung des Logins, Biome-Stand
  **Hinweise:**
- Offen: Die Fehlermeldung beim Login enthält weiterhin das IPC-Präfix und den englischen Backend-Text.
- Vorschlag für später: Statt der Feature-Liste eine in Code gebaute Board-Vorschau als Moment auf der linken Seite.

## 2026-11-26 – KI-Chat entfernt

**Typ:** chore
**Zusammenfassung:** Der Gemini-Chat ist vollständig ausgebaut: UI, IPC-Kanäle, Main-Prozess-Anbindung und CSS. Er soll später neu gebaut werden.
**Geänderte Dateien:**
- `src/renderer/src/App.tsx` – Einbindung von `AIChat` entfernt
- `src/main/index.ts` – Handler `ai:has-api-key`, `ai:save-api-key`, `ai:ask` entfernt
- `src/preload/index.ts`, `src/preload/index.d.ts` – `ai`-API entfernt
- `src/main/ai.ts`, `src/shared/ai.ts`, `src/renderer/src/components/AIChat.tsx`, `src/renderer/src/components/aiActions.ts` – gelöscht
- `src/renderer/src/assets/main.css` – Abschnitt KI-Chat entfernt (2756 auf 2204 Zeilen)
- `README.md` – Abschnitt KI-Chat entfernt
- `docs/PROJECT_STRUCTURE.md`, `docs/API.md` – KI-Chat und Gemini-API entfernt
  **Hinweise:**
- Die KI-Dateien waren nie committet und sind nicht in der Git-Historie.
- Ein früher gespeicherter Schlüssel liegt weiter unter `userData/gemini-api-key.enc` und wird nicht mehr gelesen.

## 2026-11-26 – Code nach Unslop-Regeln bereinigt

**Typ:** refactor
**Zusammenfassung:** Template-Kommentare, toter Code, lose Casts, eine Non-null Assertion und doppelte Hilfsfunktionen entfernt. Das Verhalten bleibt gleich.
**Geänderte Dateien:**
- `src/main/index.ts` – Template-Kommentare entfernt
- `src/preload/index.ts` – Template-Kommentar und nie genutzten Zweig ohne Context Isolation entfernt
- `src/renderer/src/App.tsx` – `as`-Casts durch `isTicketStatus`, `isTicketPriority` und `isOutside` ersetzt
- `src/renderer/src/components/PageEditor.tsx` – `relatedTarget`-Cast durch `instanceof`-Prüfung ersetzt
- `src/renderer/src/main.tsx` – `!` durch Guard Clause ersetzt
- `src/shared/guards.ts` – neu, gemeinsames `isRecord`
- `src/main/api.ts`, `src/main/auth.ts`, `src/main/ai.ts` – lokale `isRecord`-Kopien entfernt
- `src/renderer/src/components/Versions.tsx` – gelöscht
  **Hinweise:**
- `isRecord` schließt jetzt überall Arrays aus. Vorher galt das nur in `ai.ts`.
- Offen: Biome-Fehler aus Format und Import-Sortierung (automatisch behebbar), Zod für die IPC-Validierung, Aufteilung von `App.tsx`.

## 2026-11-25 – Login-Seite überarbeitet

**Typ:** style
**Zusammenfassung:**
- Die Login-Seite passt zum überarbeiteten Board: Tokens, Akzentfarbe, Fokusringe und lucide-Icons.
- Das Login-CSS steht in einem einzigen Abschnitt.
- Neu sind ein Button "Passwort anzeigen", ein Ladezustand im Anmelde-Button, eine Feature-Liste auf der linken Seite und ein verständlicherer Hinweistext.

**Geänderte Dateien:**
- `src/renderer/src/assets/main.css` – Abschnitt "Login" konsolidiert und überarbeitet, Tokens `--brand-navy*` und `--radius-xl`, Ausblenden des Markennamens unter 780 px auf die Sidebar beschränkt
- `src/renderer/src/components/Login.tsx` – Felder mit `label htmlFor` und Icon, Passwort-Toggle, Spinner, Fehler mit Icon, Feature-Liste, neuer Hinweistext
- `docs/PROJECT_STRUCTURE.md` – Aufbau von `main.css`, gemeinsame Klassen, offene Punkte

**Hinweise:**
- Behoben: grüner Moduswechsel-Link, hellblaue (kaum lesbare) Überschrift über dem Formular, fehlender Schriftzug "SowaBoard" unter 780 px Breite.
- Offen: Fehlermeldungen beim Login enthalten das Electron-IPC-Präfix und den englischen Backend-Text.

## 2026-11-25 – Design von Board und Sidebar verfeinert

**Typ:** style
**Zusammenfassung:**
- Board und Sidebar behalten den hellen Look mit blauem Akzent. Sie sind jetzt einheitlicher, besser lesbar und frei von Darstellungsfehlern.
- `main.css` hat zentrale Design-Tokens. Die Regeln für Board und Sidebar stehen in einem einzigen Abschnitt statt in vier übereinanderliegenden Durchgängen.
- Unicode-Icons sind durch lucide-react ersetzt.

**Geänderte Dateien:**
- `package.json`, `bun.lock` – neue Abhängigkeit `lucide-react`
- `src/renderer/src/assets/main.css` – Design-Tokens, Abschnitt „Board und Sidebar" konsolidiert und überarbeitet, ungenutzte Klassen entfernt (3772 auf 2715 Zeilen)
- `src/renderer/src/App.tsx` – lucide-Icons in Board und Sidebar, `type="button"` für Board-Buttons, gekürzte Ticket-ID mit Tooltip
- `docs/decisions/0001-icons-lucide-react.md` – neu
- `docs/PROJECT_STRUCTURE.md` – Aufbau von `main.css`, Icons, Konventionen, offene Punkte

**Hinweise:**
- Behobene Darstellungsfehler: dunkles, kaum lesbares Projekt-Kontextmenü; dunkle Trennlinien und Ränder aus einem alten Dark-Theme; unsichtbares Suchsymbol; hellblaue Icon-Hover.
- Dialoge, Login, Seiteneditor und KI-Chat sind unverändert. Der Button „Projekt löschen" ist weiterhin blau statt rot.

## 2026-11-25 – Projektdokumentation angelegt

**Typ:** docs
**Zusammenfassung:** Das Projekt wurde einmal vollständig analysiert und das Ergebnis in `/docs` festgehalten. Dabei wurde kein Code geändert.
**Geänderte Dateien:**
- `docs/PROJECT_STRUCTURE.md` – neu: Architektur, IPC-Kanäle, Scripts, Konventionen, bekannte Abweichungen
- `docs/API.md` – neu: Übersicht der Backend-Endpunkte aus `openapi/openapi.yaml`
- `docs/CHANGELOG.md` – neu
  **Hinweise:** Bei der Analyse war Biome `check` fehlgeschlagen (14 Fehler, 69 Warnungen), der Typecheck bestanden. Wo das externe Backend liegt, ist noch nicht dokumentiert.
