# Projektstruktur

_Zuletzt aktualisiert: 2026-12-02 – Einstellungen mit Theme- und Akzentfarbe_

## Überblick

SowaBoard ist eine Electron-Desktop-App (React 19, TypeScript, electron-vite) zur Verwaltung von Projekten, Tickets (Kanban-Board) und Dokumentationsseiten pro Projekt. Projekte haben einen Eigentümer und Mitglieder. Der Eigentümer lädt Freunde ein, die nach dem Annehmen mitarbeiten. Benutzer können sich gegenseitig als Freunde hinzufügen und mit Freunden 1:1 chatten. Neue Nachrichten kommen per Polling, ein WebSocket ist noch nicht eingebaut. Jeder Benutzer hat eine eigene Theme- und Akzentfarbe (auch dunkel), die er in den Einstellungen zusammen mit Name, E-Mail und Passwort ändert. Ein KI-Chat ist geplant, aber derzeit nicht eingebaut. Das Backend ist **nicht Teil dieses Repos**: Es läuft als separater Server (Standard `http://localhost:3000`, PostgreSQL laut `/health/db`). Der Vertrag zwischen App und Backend ist `openapi/openapi.yaml`, aus dem die TypeScript-Typen für den Renderer generiert werden. Alle Backend-Requests laufen vom Renderer über IPC durch den Main-Prozess.

## Verzeichnisbaum

```
SowaBoard/
├── .github/workflows/Ci.yml      # CI: Biome, tsc, Tests, Build, Deploy auf GitHub Pages
├── build/                        # Icons und Entitlements für electron-builder
├── docs/                         # Projektdokumentation (diese Dateien)
│   └── decisions/                # Architekturentscheidungen (ADR)
├── openapi/openapi.yaml          # API-Vertrag des externen Backends (OpenAPI 3.1)
├── resources/icon.png            # App-Icon (Main-Prozess)
├── src/
│   ├── main/                     # Electron-Main-Prozess
│   │   ├── index.ts              # Fenster, IPC-Handler
│   │   ├── api.ts                # Weiterleitung von API-Requests (CORS-Umgehung)
│   │   └── auth.ts               # Login / Registrierung gegen das Backend
│   ├── preload/
│   │   ├── index.ts              # contextBridge: window.electron
│   │   └── index.d.ts            # Typen für window.electron
│   ├── shared/                   # Typen, die Main, Preload und Renderer teilen
│   │   ├── api.ts                # ApiRequest / ApiResponse
│   │   ├── auth.ts               # AuthSession / AuthenticatedUser (inkl. themeColor, accentColor) / UserRole, Guards isUserRole und isHexColor
│   │   └── guards.ts             # Gemeinsame Type Guards (isRecord)
│   └── renderer/
│       ├── index.html            # HTML-Einstieg inkl. CSP
│       └── src/
│           ├── main.tsx          # React-Einstieg
│           ├── App.tsx           # App (Login/Board) und Board-Komponente
│           ├── env.d.ts          # Typen für import.meta.env
│           ├── theme.ts          # applyTheme / resetTheme: leitet aus Theme- und Akzentfarbe alle Tokens ab
│           ├── api/
│           │   ├── client.ts     # openapi-fetch-Client, Token-Handling
│           │   └── generated/schema.d.ts  # generiert, nicht von Hand ändern
│           ├── assets/
│           │   ├── base.css      # Basis-Reset
│           │   ├── main.css      # Design-Tokens und gesamtes App-Styling (eigene CSS-Klassen)
│           │   └── logo.svg
│           ├── hooks/
│           │   ├── useChat.ts    # Freunde, Anfragen, Chats, Nachrichten, Polling
│           │   ├── useProjectMembers.ts      # Mitglieder und Einladungen des aktiven Projekts, Aktionen
│           │   └── useProjectInvitations.ts  # Eigene Projekteinladungen, Polling, Annehmen/Ablehnen
│           └── components/
│               ├── Login.tsx     # Anmelden / Registrieren: Navy-Seite mit Produktaussage und Feature-Liste, Formular mit Passwort-Toggle, E-Mail-Feld nur beim Registrieren
│               ├── PageEditor.tsx# Tiptap-Editor für Dokumentationsseiten
│               ├── ProjectMembersDialog.tsx  # Mitglieder, Einladen, Entfernen, Eigentümer übertragen
│               ├── SettingsView.tsx  # Einstellungen: Profil, Darstellung, Sicherheit
│               └── chat/
│                   ├── ChatView.tsx      # Chat-Ansicht: Chatliste links, Verlauf / Freunde / Leerzustand rechts
│                   ├── MessageThread.tsx # Verlauf eines Chats mit Eingabe
│                   └── FriendsPanel.tsx  # Freund hinzufügen, Anfragen, Freundesliste
├── biome.json                    # Lint- und Format-Konfiguration
├── electron-builder.yml          # Packaging-Konfiguration
├── electron.vite.config.ts       # Build-Konfiguration (main, preload, renderer)
├── tsconfig.json / tsconfig.node.json / tsconfig.web.json
└── package.json / bun.lock
```

## Frontend (React / TypeScript / Tailwind)

- **Einstiegspunkt:** `src/renderer/src/main.tsx` rendert `App` aus `App.tsx` im StrictMode.
- **Routing:** keins. `App` zeigt `Login`, solange kein Benutzer angemeldet ist, sonst `Board`. Innerhalb des Boards wird über State umgeschaltet:
  - `view: 'board' | 'chats' | 'settings'` (Typ `BoardView`). Der Zahnrad-Button im Benutzerbereich unten links (`.sidebar-bottom`, vor "Abmelden", Klassen `user-menu user-settings`) setzt `settings`, und dann zeigt der Inhaltsbereich `SettingsView`. Aktiv ist er mit `is-active` und `aria-current`. In der eingeklappten Sidebar (unter 780px) steht er als einziger Button unter dem Avatar, "Abmelden" ist dort ausgeblendet. Der Eintrag "Chats" setzt `chats`, und dann ersetzt `ChatView` den Inhaltsbereich. `showBoard()` schaltet zurück und schließt den offenen Chat. Aufgerufen wird es von "Board", von Projekten, vom Seitenbaum und von "Neue Seite". Aktiv-Markierungen von Board, Projekten und Seiten gelten nur in der Board-Ansicht.
  - In der Board-Ansicht: Ist `selectedPageId` gesetzt, erscheint der `PageEditor`, sonst das Kanban-Board.
- **State-Management:** nur lokaler React-State (`useState`) in `Board`. Kein globaler Store. Projekte, Tickets und Seiten werden beim Start über `loadBoard()` parallel geladen (`/users` wird seit 2026-12-02 nicht mehr geladen). Danach werden sie nach jeder Mutation lokal aktualisiert. Chat-, Mitglieder- und Einladungs-State liegt in Hooks, die `Board` aufruft (siehe unten).
- **Projekte, Rollen und Mitglieder:**
  - Jedes Projekt aus `/projects` hat `role` (`owner` / `member`), die eigene Rolle. `isActiveOwner` in `Board` steuert, was angeboten wird:
    - Menü in der Sidebar: "Umbenennen" und "Mitglieder" für alle, "Löschen" nur für den Eigentümer, "Projekt verlassen" nur für Mitglieder.
    - Projektkopf: Badge "Eigentümer" bzw. "Mitglied", ergänzt um die Mitgliederzahl, dazu der Button "Mitglieder".
  - `useProjectMembers(projectId, isOwner)` lädt bei jedem Projektwechsel die Mitglieder des **aktiven** Projekts, und für den Eigentümer zusätzlich dessen offene Einladungen. Aktionen: `invite`, `withdrawInvitation`, `removeMember`, `leave`, `transferOwnership`. Verspätete Antworten eines vorher gewählten Projekts werden verworfen.
  - Weil der Hook am aktiven Projekt hängt, **wählen "Mitglieder" und "Projekt verlassen" im Sidebar-Menü das Projekt aus.**
  - "Projekt verlassen" ist ein Modus (`leave`) des Projektdialogs. Nach Erfolg werden Projekt, Tickets und Seiten lokal entfernt.
  - Nach `transferOwnership` wird das Projekt in `projects` durch die Serverantwort ersetzt (eigene Rolle dann `member`).
  - **"Zugewiesen an"** im Ticketdialog listet die Mitglieder des aktiven Projekts. Der Standardwert ist der eigene Benutzername.
- **Projekteinladungen (`hooks/useProjectInvitations.ts`):**
  - Die eigenen Einladungen werden alle 15 s geladen, nur bei sichtbarem Fenster.
  - Sie erscheinen in der Sidebar als Block "Einladungen" zwischen Navigation und "Projekte": Farbpunkt, Projektname, "von X", Text-Button "Annehmen" (`--accent-text`) und `X` zum Ablehnen.
  - Nach dem Annehmen laufen `loadBoard()` und die Auswahl des neuen Projekts.
  - In der eingeklappten Sidebar (unter 780px) ist der Block ausgeblendet.
- **Chats (`hooks/useChat.ts`):** `useChat(currentUserId)` liefert ein `ChatState`-Objekt mit Daten (`friends`, `requests`, `conversations`, `activeConversation`, `messages`, `canSend`, `unreadTotal`, `error`, ...) und Aktionen (Anfrage senden/annehmen/ablehnen, Freund entfernen, Chat öffnen/auswählen/schließen, ältere Nachrichten laden, senden, erneut senden).
  - **Polling:** Freunde, Anfragen und Chatliste alle 15 s (zusammen mit den Projekteinladungen 4 Requests alle 15 s), ab dem Login und auch in der Board-Ansicht, damit das Sidebar-Badge aktuell bleibt. Der offene Chat wird alle 4 s geladen (jeweils die neuesten 50 Nachrichten). Beides läuft nur bei sichtbarem Fenster und lädt beim Zurückkehren sofort. Hintergrund siehe `docs/decisions/0002-chat-polling.md`.
  - **Nachrichten:** `messages` ist aufsteigend sortiert. Ältere Seiten kommen per Cursor (`nextCursor` als `before`, 50 pro Seite). Zusammengeführt wird über den Schlüssel `senderId:clientMessageId`.
  - **Senden ist optimistisch:** Die `clientMessageId` kommt aus `crypto.randomUUID()`, Zustände sind `sending`, `sent` und `failed`. Erneutes Senden nutzt dieselbe `clientMessageId`, das Backend legt dann kein Duplikat an.
  - **`canSend`:** wahr, wenn der Chatpartner in `friends` steht (bis die Freundesliste geladen ist, immer wahr). Ein 403 beim Senden lädt die Freundesliste neu.
  - **Fehler:** Fehlermeldungen werden per Statuscode auf Deutsch gesetzt (`requestError`). Fehler beim Polling des offenen Chats werden bewusst nicht angezeigt, ein fehlgeschlagenes `/read` wird ignoriert.
  - **Lesestatus:** Ein Chat wird beim Öffnen und bei neuen Nachrichten des Partners als gelesen markiert.
  - **Badge:** Der Sidebar-Eintrag "Chats" zeigt `unreadTotal` plus offene eingehende Anfragen.
- **API-Zugriff:** ausschließlich über `api` aus `api/client.ts` (`openapi-fetch`, typisiert über `paths` aus `generated/schema.d.ts`). Datentypen werden aus `paths[...]` abgeleitet, zum Beispiel `Ticket`, `Project`, `Page`. Hilfsfunktionen: `requireApiData`, `throwOnApiError`, `apiErrorMessage`.
- **Auth im Renderer:** Access-Token und Ablaufzeit liegen nur im Speicher (`setAccessToken`/`clearAccessToken`). Der Bearer-Header wird per Middleware gesetzt. Bei 401 oder abgelaufenem Token ruft der Client `onUnauthorized` auf, und `App` meldet den Benutzer ab. Nach einem Neustart muss man sich neu anmelden. Der angemeldete Benutzer hat `id`, `username`, `email` (`string | null`, null bei Altkonten ohne E-Mail) und `role` (`user` / `admin`), `themeColor` und `accentColor` (`#rrggbb`). `App` ruft per Effekt `applyTheme` auf, solange ein Benutzer angemeldet ist, sonst `resetTheme` (Login, Abmelden und 401 sind damit abgedeckt). Änderungen aus den Einstellungen kommen über `onUserUpdated` (`setUser`) zurück. Die Benutzerrolle (`user` / `admin`) wird im UI noch nicht verwendet. Davon zu unterscheiden ist die Projektrolle (`owner` / `member`), siehe oben.
- **Wichtige Komponenten:**
  - `Board` (in `App.tsx`): Sidebar mit Projekten und Seitenbaum, Kanban mit drei Spalten (`todo`, `in-progress`, `done`, angezeigt als "Zu erledigen", "In Arbeit", "Erledigt"), Drag-and-drop, Dialoge für Tickets und Projekte. Der Kopf zeigt Projekttitel, die Zusammenfassung "X Tickets, Y in Arbeit", die Suche und "Ticket erstellen" in einer Zeile. Bei wenig Platz brechen Suche und Button in eine zweite Zeile um. Tickets werden über diesen Button oder "Ticket hinzufügen" unter jeder Spalte angelegt.
  - `PageEditor`: Tiptap (StarterKit, Markdown, Placeholder), speichert Markdown. Autosave 800 ms nach der letzten Änderung, außerdem beim Verlassen des Editors und manuell. Gespeichert wird über eine Promise-Warteschlange. Kopf mit Speicherstatus, "Speichern", "Neue Unterseite" und "Löschen". Löschen fragt über einen eigenen Dialog (Klassen aus dem Abschnitt "Dialoge"). Die Toolbar nutzt lucide-Icons mit `aria-label` und `title`. Props: `page`, `onSave`, `onDelete`, `onCreateChild`.
  - `SettingsView` (Props `user`, `onUserUpdated`): Bereichsliste links (`SECTIONS`), Inhalt rechts. Weitere Bereiche kommen als Eintrag in `SECTIONS` plus Komponente dazu. Alle Änderungen laufen über `updateUser` (`PATCH /users/{id}`, nur geänderte Felder, deutsche Meldungen pro Statuscode).
    - **Profil:** Benutzername (3 bis 50 Zeichen) und E-Mail (getrimmt, kleingeschrieben, nicht leer).
    - **Darstellung:** `ColorField` (Farbwähler und Hex-Feld) für Theme- und Akzentfarbe. Der Entwurf wird per Effekt live mit `applyTheme` angewendet, beim Verlassen und nach dem Speichern gilt wieder der gespeicherte Stand. "Auf Standard zurücksetzen" setzt den Entwurf auf `#f7f6f1` und `#3a88e0`. Warnung bei einem Kontrast unter 3 zwischen beiden Farben.
    - **Sicherheit:** neues Passwort mit Wiederholung (8 bis 128 Zeichen). Ein Feld für das alte Passwort gibt es nicht, die Spec sieht keins vor.
  - `ChatView` (Props `chat`, `currentUserId`): Links stehen der Umschalter "Freunde" (mit Badge für offene Anfragen) und die Chatliste (Partner, Vorschau mit "Du: " bei eigenen Nachrichten, Zeit, Ungelesen-Zähler). Rechts steht je nach Zustand `FriendsPanel`, `MessageThread` oder ein Leerzustand. Fehler aus `useChat` erscheinen oben rechts und lassen sich schließen.
  - `MessageThread`:
    - Wird mit `key={conversation.id}` gerendert, sodass Entwurf, Scrollposition und Fokus beim Chat-Wechsel zurückgesetzt werden.
    - Tagestrenner ("Heute", "Gestern", Datum) und Gruppierung nach Absender (Klasse `starts-group`).
    - Scrollt nur nach unten, wenn man schon unten war, und hält die Position beim Nachladen älterer Nachrichten.
    - Textarea: Enter sendet, Shift+Enter macht eine neue Zeile. Ab 3500 Zeichen erscheint ein Zähler, das Maximum ist 4000.
    - Bei `canSend === false` steht statt der Eingabe ein Hinweis.
  - `FriendsPanel`: Formular "Freund hinzufügen", "Erhaltene Anfragen" (Annehmen / Ablehnen), "Gesendete Anfragen" (Zurückziehen über `/decline`) und die Freundesliste ("Chat öffnen", Entfernen mit Bestätigungsdialog im `.modal-*`-Muster).
  - `ProjectMembersDialog` (Props `project`, `currentUserId`, `members`, `friends`, `onClose`, `onOwnershipTransferred`):
    - **Aufbau:** Modal im `.modal-*`-Muster. Lädt beim Öffnen frisch und setzt den Fokus auf den Schließen-Button. Untertitel "Projektname, N Mitglieder", darunter die Mitgliederliste mit Rolle und "(du)".
    - **Nur für den Eigentümer:**
      - Select "Freund einladen" mit Freunden aus `useChat`, die weder Mitglied noch eingeladen sind. Darunter ein Hinweis, wenn keiner verfügbar ist.
      - "Offene Einladungen" mit "Zurückziehen".
      - Pro Mitglied `Crown` (Zum Eigentümer machen) und `UserMinus` (Entfernen).
    - **Bestätigung:** als `<fieldset>` im Dialog, kein zweites Modal. Der Fokus springt auf "Abbrechen" und danach zurück zum Schließen-Button.
- **Styling:** Tailwind v4 wird in `main.css` importiert, die App nutzt aber fast nur eigene semantische CSS-Klassen in `main.css` (ca. 2650 Zeilen). Utility-Klassen kommen im JSX praktisch nicht vor. Aufbau der Datei:
  1. **Design-Tokens** (`:root` am Dateianfang): Flächen (`--surface-*`), Rahmen (`--border-*`), Text (`--text-*`), Akzent (`--accent*`), Marke (`--brand-navy*`), Status (`--danger*`), Abstände (`--space-1` bis `--space-6` = 4 bis 32 px), Radien (`--radius-*`), Schatten (`--shadow-*`), Schriftgrößen (`--font-size-2xs` bis `--font-size-lg` = 10 bis 15 px), Dauer (`--duration-*`), Mono-Schrift (`--font-mono`, Cascadia Mono, für Ticket-ID, Code, Uhrzeiten und Zähler im Chat).
  2. Basisregeln und gemeinsame Bausteine (`.icon-button`, `.primary-button`, `.login-error`). Diese Bereiche bestehen noch aus mehreren übereinanderliegenden Design-Durchgängen. Für einen Selektor gilt dort die letzte Definition.
  3. **Abschnitt „Board und Sidebar"**: Jeder Selektor ist genau einmal definiert. Er nutzt nur Tokens und die lokalen Variablen `--sidebar-width` und `--topbar-height` auf `.app-shell`. Die Media-Queries ändern nur diese Variablen und wenige Layoutwerte. Abstände liegen auf dem 4px-Raster, Gewichte sind 500 (nur der Projekttitel 600). Zähler sind gedämpfter Text mit `tabular-nums`, Spalten haben 12px Radius, Karten 8px. Der Akzent steht nur beim aktiven Projekt, bei der ausgewählten Seite, beim primären Button, beim Fokus, beim Spaltenpunkt "In Arbeit" und als Textfarbe beim Ungelesen-Badge (`.nav-count.is-unread`). Icons in der Chrome haben 16px, in Chips 12px. Die Statuswahl auf den Karten hat denselben Pfeil wie die Dialog-Selects (14px). Einladungen in der Sidebar (`.sidebar-invitations`, `.invitation-*`): Einträge auf `--surface-raised`, "Annehmen" als Text-Button `.invitation-accept` in `--accent-text`. Der Button "Mitglieder" im Kopf hat `.members-button` (inline-flex, 40px).
  4. **Abschnitt „Login"**: Jeder Selektor ist genau einmal definiert. `.login-error` wird auch im Board für Fehlermeldungen benutzt. Im Login wird sie deshalb nur über `.login-form .login-error` gestaltet. Alle Abstände liegen auf dem 4px-Raster, Überschriften und Labels haben Gewicht 500, die Akzentfarbe steht nur bei Button, Link und Fokus.
  5. **Abschnitt „Dialoge"**: Ticket- und Projektdialoge (`.modal-*`, `.ticket-modal`, `.form-field`, `.form-row`, `.secondary-button`). Jeder Selektor ist genau einmal definiert und nutzt Tokens. Dialog-Radius 12px, Felder 6px, Überschrift 600, Labels 500. Der Lösch-Button wird über `.modal-actions .danger-button` rot, gesperrte Buttons über `.modal-actions button:disabled` blass. `.secondary-button` wird auch im Seiteneditor verwendet. Selects haben `appearance: none` und den lucide-Pfeil als Hintergrund, 12px vom rechten Rand. "Zugewiesen an" ist ein Select aus den Mitgliedern des aktiven Projekts. Der Wert eines bestehenden Tickets, der einem Ehemaligen oder unbekannten Namen gehört, bleibt als zusätzliche Option erhalten.
     - **Mitglieder-Dialog** (`.members-*`): 520px breit, scrollt bei langer Liste selbst. Die Liste ist eine gerahmte Karte mit 48px-Zeilen. Zähler stehen in `--font-mono`, Abschnittsüberschriften nutzen `.nav-heading`. Rot ist nur der Hover von `.members-remove` und der Bestätigen-Button. Die Bestätigungsbox `.members-confirm` ist ein `fieldset` auf `--surface-muted`.
  6. **Abschnitt „Seiteneditor"**: `.page-*`, `.tiptap-*`, `.toolbar-divider`. Jeder Selektor ist genau einmal definiert und nutzt Tokens. Bedienelemente 12px, Kopf-Buttons 32px hoch, Toolbar-Buttons 32 x 32px. Aktives Format im Akzent, Hover neutral. Code in `--font-mono` wie die Ticket-ID. Listen im Editor setzen `list-style` selbst, weil `base.css` und das Tailwind-Preflight es entfernen.
  7. **Abschnitt „Chats"** (`.chat-*`, `.friends-*`, am Dateiende):
     - Jeder Selektor ist genau einmal definiert. Lokale Variablen auf `.chat-view`: `--chat-view-offset` (spiegelt den Innenabstand von `.board-content`, 32 + 48px), `--chat-list-width` (280 / 240 / 200px) und `--chat-header-height` (56px, gemeinsam für beide Spaltenköpfe).
     - Gewichte 500, nur der ungelesene Chatname und Zähler haben 600. Uhrzeiten und Zähler stehen in `--font-mono`.
     - **Akzent bewusst sparsam:** Nur die eigenen Nachrichten (`--accent-soft`), der Senden-Button, der Fokus und der Ungelesen-Text (`--accent-text`) sind farbig. Der aktive Chat in der Liste ist **absichtlich neutral** (`--surface-hover` mit innerer Hairline) und unterscheidet sich darin von Projekt und Seite in der Sidebar. Entscheidung vom 2026-12-01, nicht angleichen.
     - Fehlgeschlagene Nachrichten haben `--danger-soft` als Fläche und einen 30-%-Hairline-Rahmen.
     - Der Fokusring in der scrollenden Chatliste liegt innen (`outline-offset: -2px`).
     - Die Textarea wächst per `field-sizing: content` von 40 bis 160px.
     - Responsive: Bei 500px stehen Liste und Verlauf untereinander. Es gibt keine Umschaltung "nur Liste oder nur Chat".
  8. **Abschnitt „Einstellungen"** (`.settings-*`, am Dateiende): Jeder Selektor ist genau einmal definiert. Lokale Variablen auf `.settings-view` (`--settings-nav-width`, `--settings-content-width`). Navigation neutral wie die Chatliste, Akzent nur bei Fokus, Button und Erfolgsmeldung. Ab 640px stehen Navigation und Inhalt untereinander.
  - **Theme:** `theme.ts` überschreibt zur Laufzeit als Inline-Variablen auf `:root`: `--surface-*`, `--border-*`, `--text-*`, `--accent`, `--accent-hover`, `--accent-soft`, `--accent-text`, `--accent-contrast`, `--focus-ring`, `--danger`, `--danger-soft`, `--danger-contrast` und `color-scheme`. Die Werte in `main.css` sind der Standard. Neue Regeln müssen diese Tokens verwenden, sonst folgen sie dem Theme nicht. Entscheidung siehe `docs/decisions/0003-benutzer-theme.md`.
- **Gemeinsame Klassen:** `.app-brand` (Sidebar und Login), `.primary-button` (Board, Dialoge, Login), `.login-error` (Board und Login). Bereichsspezifische Regeln für diese Klassen werden eingegrenzt, zum Beispiel über `.sidebar .app-brand`, `.login-brand` oder `.login-submit`.
- **Icons:** `lucide-react` (siehe `docs/decisions/0001-icons-lucide-react.md`). Icons werden als Komponente mit `size` und `aria-hidden="true"` eingebunden. Im Chat: `MessageSquare` (Sidebar-Eintrag, "Chat öffnen", Leerzustand), `Contact` (Freunde-Umschalter, "Freunde verwalten"), `UserPlus` (Anfrage senden), `UserMinus` (Freund entfernen), `Send`, `RotateCw` (Erneut senden). Bei Projekten: `Users` steht nur für Mitglieder (Menü, Kopf), `UserPlus` für Einladen, `UserMinus` für Entfernen, `Crown` für "Zum Eigentümer machen", `LogOut` für "Projekt verlassen". Unicode-Zeichen als Icons kommen nur noch außerhalb von Board und Sidebar vor (Dialoge, Seiteneditor).

## Electron

- **Main-Prozess:** `src/main/index.ts`. Erstellt ein `BrowserWindow` (900x670, `sandbox: false`, `contextIsolation` und `nodeIntegration` auf Standard, also sicher). Externe Links werden im Browser geöffnet.
- **Preload / contextBridge-API:** `src/preload/index.ts` stellt `window.electron` bereit (Typ `SowaBoardAPI` in `index.d.ts`):
  - `electronAPI` aus `@electron-toolkit/preload`
  - `apiRequest(request)`
  - `auth.login(username, password)`, `auth.register(username, email, password)`
- **IPC-Kanäle** (alle Renderer zu Main per `invoke`/`handle`):

| Kanal           | Zweck                                                                                                                                                              | Implementierung                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| `api:request`   | Backend-Request weiterleiten. Erlaubt sind nur der Origin von `VITE_API_BASE_URL`, GET/POST/PATCH/DELETE und die Header `accept`, `authorization`, `content-type`. | `main/api.ts` – `forwardApiRequest` |
| `auth:login`    | Anmeldung über `POST /auth/login`                                                                                                                                  | `main/auth.ts` – `login`            |
| `auth:register` | Registrierung über `POST /auth/register` (E-Mail getrimmt, kleingeschrieben, max. 254 Zeichen, einfaches Formatmuster; Passwort mindestens 8 Zeichen)              | `main/auth.ts` – `register`         |

- **Validierung im Main-Prozess:** handgeschrieben mit Typprüfungen und dem gemeinsamen `isRecord` aus `src/shared/guards.ts` (schließt Arrays aus), ohne Zod.

## Backend (Bun / Hono / Zod / OpenAPI / Swagger)

- **Nicht in diesem Repo.** Das Backend ist ein separates Projekt. Wo es liegt, ist noch nicht dokumentiert.
- **Basis-URL:** `VITE_API_BASE_URL`, Standard `http://localhost:3000`.
- **Vertrag:** `openapi/openapi.yaml` (OpenAPI 3.1, Auth per JWT-Bearer). Daraus generiert `bun run api:generate` die Datei `src/renderer/src/api/generated/schema.d.ts`. Die generierte Datei wird nicht von Hand geändert. Ändert sich das Backend, wird die Spec aktualisiert und neu generiert.
- **Datenbank / Persistenz:** PostgreSQL im Backend. Lokal speichert die App nichts.
- **Endpunkte:** siehe `docs/API.md`.

## Scripts (package.json)

| Script                                                     | Zweck                                                                 |
| ---------------------------------------------------------- | --------------------------------------------------------------------- |
| `dev`                                                      | electron-vite im Dev-Modus mit HMR                                    |
| `start`                                                    | Gebauten Stand per `electron-vite preview` starten                    |
| `build`                                                    | Typecheck und `electron-vite build`                                   |
| `build:unpack` / `build:win` / `build:mac` / `build:linux` | Packaging mit electron-builder                                        |
| `typecheck`                                                | `typecheck:node` und `typecheck:web` (intern per `npm run` verkettet) |
| `typecheck:node` / `typecheck:web`                         | `tsc --noEmit` für Main/Preload bzw. Renderer                         |
| `lint` / `lint:fix`                                        | Biome Lint (`lint:fix` schreibt)                                      |
| `format`                                                   | Biome Format (schreibt)                                               |
| `check`                                                    | Biome Check (Lint, Format, Imports), nur lesend                       |
| `api:generate`                                             | TypeScript-Typen aus `openapi/openapi.yaml` erzeugen                  |
| `test`                                                     | Platzhalter (`echo`), es gibt keine Tests                             |
| `postinstall`                                              | Electron installieren und native Abhängigkeiten bauen                 |

## Konfiguration & Umgebungsvariablen

| Name                    | Zweck                                      | Wo verwendet / validiert                                                                                                                                     |
| ----------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `VITE_API_BASE_URL`     | Basis-URL des Backends                     | `electron.vite.config.ts` (in den Main-Build injiziert), `main/api.ts`, `renderer/src/api/client.ts`. Keine Zod-Validierung, `main/api.ts` prüft den Origin. |
| `ELECTRON_RENDERER_URL` | Dev-Server-URL (von electron-vite gesetzt) | `main/index.ts`                                                                                                                                              |

## Wichtige Konventionen im Projekt

- **Paketmanager Bun.** Die `package.json`-Scripts verketten intern aber noch `npm run`.
- **Formatierung (Biome):** 2 Leerzeichen, Zeilenbreite 100, einfache Anführungszeichen, keine Semikolons, keine Trailing Commas, Imports werden sortiert. `src/renderer/src/api/generated` ist ausgenommen.
- **Sprache:** UI-Texte und Fehlermeldungen auf Deutsch. Code-Bezeichner und OpenAPI-Beschreibungen auf Englisch.
- **Typen aus der API:** Typen werden aus `paths[...]` des generierten Schemas abgeleitet und nicht nachgebaut.
- **Komponenten:** Function Components mit Hooks, Default-Export pro Komponente, Props-Interface `<Name>Props`.
- **Typsicherheit:** Keine `as X`-Casts und keine `!`-Assertions. Unsichere Werte (Select-Werte, `relatedTarget`, DOM-Abfragen) werden per Type Guard oder Guard Clause geprüft, zum Beispiel `isTicketStatus`, `isTicketPriority` und `isOutside` in `App.tsx`. `as const` ist erlaubt.
- **Kommentare:** Nur für nicht offensichtliche Logik, auf Deutsch.
- **Biome:** `bun run check` läuft ohne Fehler, Warnungen und Infos. Bewusste Ausnahmen stehen als `biome-ignore <regel>: <Begründung>` direkt an der Stelle, die Regel bleibt in `biome.json` aktiv. Bisher betrifft das `noStaticElementInteractions` (Fokus-Container der Menüs, Kanban-Spalten für Drag-and-drop, Modal-Backdrops), `noImportantStyles` (`prefers-reduced-motion`) und `useExhaustiveDependencies` (Scroll-Effekt in `MessageThread`, der bei jeder Änderung von `messages` laufen soll).
- **Barrierefreiheit:** Navigation ohne Seitenwechsel läuft über `<button type="button">`, nicht über `<a href="#">`. Der aktive Eintrag hat `aria-current="page"`. Eingabefelder in Dialogen werden per `useRef` und `useEffect` fokussiert, nicht mit `autoFocus`.
- **TypeScript-Konfiguration:** `tsconfig.web.json` nutzt `paths` ohne `baseUrl`, weil `baseUrl` ab TypeScript 6 veraltet ist. Pfade beginnen deshalb mit `./`.
- **Fehlerbehandlung im Renderer:** `requireApiData` / `throwOnApiError` mit deutscher Fallback-Meldung. Die Meldung landet im State (`apiError`, `pageError`) und wird als `role="alert"` angezeigt. `useChat` prüft stattdessen `response.ok` und bildet Statuscodes auf eigene deutsche Meldungen ab, weil die Backend-Meldungen englisch sind.
- **Hooks:** Logik mit eigenem State und Netzwerkzugriff, die nicht zu einer einzelnen Komponente gehört, liegt in `src/renderer/src/hooks/` als benannter Export (`useChat`). Komponenten darunter bekommen Daten und Aktionen per Props.
- **Screenreader-Zusätze:** Zusatztext für Badges steht als `<span className="sr-only">` im Element, nicht als `aria-label` auf einem `span` (Biome `useAriaPropsSupportedByRole`).
- **IPC:** Kanalnamen nach dem Schema `<bereich>:<aktion>`. Eingaben aus dem Renderer kommen im Main-Prozess als `unknown` an und werden dort geprüft.
- **Ticket-Werte:** Status `todo` | `in-progress` | `done`, Priorität `Niedrig` | `Mittel` | `Hoch`. Standardwerte: `Mittel`, `todo`, Label `Allgemein`. IDs sind UUIDs. Auf den Ticketkarten werden die ersten 8 Zeichen angezeigt, die volle ID steht im Tooltip.
- **CSS:** Neue Regeln verwenden Design-Tokens statt fester Werte. Für Board und Sidebar wird der bestehende Abschnitt angepasst, statt weiter unten neue Überschreibungen anzuhängen.
- **Selects:** Kein nativer Pfeil. Der Pfeil ist das lucide-`ChevronDown` als SVG in `background-image`. Der Farbwert (`#929388` = `--text-muted`) steht fest im SVG, weil CSS-Variablen in `data:`-URIs nicht wirken. Hover-Zustände setzen deshalb `background-color`, nicht `background`.

## Bekannte Abweichungen und offene Punkte (Stand Erstanalyse)

Diese Punkte sind nur dokumentiert, nicht behoben.

- **Kein Hono/Zod/Swagger in diesem Repo.** Die Backend-Vorgaben in `CLAUDE.md` gelten für das externe Backend.
- **Tailwind ungenutzt:** Das Styling steckt in eigenem CSS (`main.css`). `CLAUDE.md` sieht dagegen Utility-Klassen vor.
- **Fehlermeldungen aus IPC:** Fehler aus `auth:login` und `auth:register` kommen im Renderer mit dem Electron-Präfix `Error invoking remote method 'auth:login': Error: ...` an, die Backend-Meldung zudem auf Englisch (zum Beispiel `Invalid username or password`). `apiErrorMessage` entfernt das Präfix nicht.
- **CSS-Altlasten in den Basisregeln:** Am Anfang von `main.css` stehen noch mehrere Design-Durchgänge für `.icon-button` und `.primary-button`, darunter Reste eines Dark-Themes und eine `.primary-button:hover`-Regel mit `translateY(-1px)`.
- **Dialoge ohne Escape:** Dialoge schließen nur über den Schließen-Button, "Abbrechen" oder einen Klick auf den Hintergrund, nicht über die Escape-Taste.
- **CI:**
  - `bun run test` ist nur ein `echo` und damit immer grün.
  - `bunx tsc --noEmit` auf die Root-`tsconfig.json` (`files: []`) prüft nichts. Besser wäre `bun run typecheck`.
  - Der Deploy von `out/renderer` auf GitHub Pages ist ohne Electron nicht lauffähig, weil `window.electron` fehlt.
- **Template-Reste:**
  - `README.md` beginnt mit dem electron-vite-Template-Text.
  - `appId: com.electron.app` und `setAppUserModelId('com.electron')` stammen aus der Vorlage.
  - `author` und die Publish-URL zeigen auf `example.com`.
- **Projekt löschen ist nicht atomar:** Der Renderer löscht erst alle Tickets einzeln und dann das Projekt. Bricht das mittendrin ab, bleibt ein Teilzustand zurück. Existieren noch Dokumentationsseiten, ist der Lösch-Button im Dialog gesperrt.
- `BrowserWindow` läuft mit `sandbox: false`.
- **Chats ohne Echtzeit:** Neue Nachrichten erscheinen erst nach bis zu 4 s (offener Chat) bzw. 15 s (Liste, Badge). Kommen in 4 s mehr als 50 Nachrichten, fehlen dazwischen welche, bis der Chat neu geöffnet wird. Ersatz durch WebSocket siehe ADR 0002.
- **Benutzerrollen ungenutzt:** Die Spec kennt `role` (`user` / `admin`) und Admin-Rechte für `/users`. Das Frontend reicht diese Rolle nur durch.
- **Projekte ohne Live-Aktualisierung:** Wird jemand entfernt, wechselt der Eigentümer oder benennt ein anderes Mitglied das Projekt um, sieht der andere Client das erst beim nächsten `loadBoard()`. Bis dahin schlagen Aktionen in einem Projekt, aus dem man entfernt wurde, mit 404 fehl. Abhilfe wäre Polling von `/projects` oder später der WebSocket.
- **Zuständige nur im UI eingeschränkt:** "Zugewiesen an" bietet nur Mitglieder an. Das Backend prüft laut Spec nicht, ob `assignee` Mitglied ist.
- **Abmelden in der eingeklappten Sidebar nicht erreichbar:** Unter 780px blendet das CSS den Abmelden-Button aus, nur das Zahnrad bleibt. Der Benutzer kann sich dort nur über eine breitere Ansicht abmelden.
- **Theme nicht überall tokenisiert:** Der Select-Pfeil (`#929388` im SVG), die Schatten und der Dialog-Hintergrund (`rgba(41, 46, 41, ...)`), die Label-Chips (feste Pastellfarben) und mehrere Altlasten am Anfang von `main.css` folgen dem Benutzer-Theme nicht. Bei dunklen Themes kann das auffallen. Die Login-Seite nutzt immer den Standard.
- **Theme nicht im laufenden Betrieb geprüft:** Die Farbableitung in `theme.ts` ist nur über Typecheck und Biome abgesichert, nicht mit echten dunklen Themes getestet.
- **Doppelter Code:** `requestError` (Statuscode zu deutscher Meldung) steht in `useChat.ts` und `useProjectMembers.ts`. Die rote Bestätigung `.members-confirm-actions .danger-button` wiederholt die Werte von `.modal-actions .danger-button`.
