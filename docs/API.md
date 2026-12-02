# API-Übersicht

_Zuletzt aktualisiert: 2026-12-02 – Benutzereinstellungen mit Theme- und Akzentfarbe_

Das Backend ist ein separates Projekt und nicht Teil dieses Repos. Diese Übersicht beruht auf `openapi/openapi.yaml` (OpenAPI 3.1). Die Detaildoku liefert die Spec bzw. die Swagger-UI des Backends.

- **Basis-URL:** `VITE_API_BASE_URL`, Standard `http://localhost:3000`
- **Auth:** JWT als Bearer-Token (`BearerAuth`). Den Token gibt es über `/auth/login` oder `/auth/register`.
- **Typen im Renderer:** werden mit `bun run api:generate` nach `src/renderer/src/api/generated/schema.d.ts` generiert.
- **Aufruf aus der App:** Der Renderer nutzt `api` aus `src/renderer/src/api/client.ts`. Der Request geht über den IPC-Kanal `api:request` an den Main-Prozess, der ihn ans Backend weiterleitet. Login und Registrierung laufen direkt über die Kanäle `auth:login` und `auth:register`.

## Endpunkte

| Methode | Pfad                                        | Zweck                                                       | Auth | In der App genutzt                                                   |
| ------- | ------------------------------------------- | ----------------------------------------------------------- | ---- | -------------------------------------------------------------------- |
| GET     | `/`                                         | Backend-Status (Text)                                       | nein | nein                                                                 |
| GET     | `/health/db`                                | Datenbankverbindung prüfen (200 / 503)                      | nein | nein                                                                 |
| POST    | `/auth/register`                            | Benutzer registrieren (mit E-Mail), liefert Token           | nein | ja (`main/auth.ts`)                                                  |
| POST    | `/auth/login`                               | Anmelden, liefert Token                                     | nein | ja (`main/auth.ts`)                                                  |
| GET     | `/auth/me`                                  | Angemeldeten Benutzer abrufen                               | ja   | nur als Typ                                                          |
| GET     | `/users`                                    | Benutzer auflisten                                          | ja   | nein (seit 2026-12-02, Zuständige kommen aus den Projektmitgliedern) |
| POST    | `/users`                                    | Benutzer anlegen (nur Admins)                               | ja   | nein                                                                 |
| GET     | `/users/{id}`                               | Benutzer abrufen                                            | ja   | nein                                                                 |
| PATCH   | `/users/{id}`                               | Benutzer ändern (eigenes Konto, Admins alle und Rollen)     | ja   | ja (`SettingsView`: Name, E-Mail, Passwort, Farben)                  |
| DELETE  | `/users/{id}`                               | Benutzer löschen                                            | ja   | nein                                                                 |
| GET     | `/projects`                                 | Eigene Projekte (Eigentümer oder Mitglied) mit `role`       | ja   | ja (Board, KI)                                                       |
| POST    | `/projects`                                 | Projekt anlegen, Ersteller wird Eigentümer                  | ja   | ja                                                                   |
| GET     | `/projects/{id}`                            | Projekt abrufen                                             | ja   | nein                                                                 |
| PATCH   | `/projects/{id}`                            | Projekt ändern (Umbenennen), alle Mitglieder                | ja   | ja                                                                   |
| DELETE  | `/projects/{id}`                            | Projekt löschen (nur Eigentümer, 409 bei Tickets/Seiten)    | ja   | ja                                                                   |
| GET     | `/projects/{id}/members`                    | Mitglieder, Eigentümer zuerst                               | ja   | ja (`useProjectMembers`)                                             |
| DELETE  | `/projects/{id}/members/{userId}`           | Mitglied entfernen (Eigentümer) oder selbst verlassen       | ja   | ja (`useProjectMembers`)                                             |
| POST    | `/projects/{id}/transfer-ownership`         | Eigentümer an ein Mitglied übertragen                       | ja   | ja (`useProjectMembers`)                                             |
| POST    | `/projects/{id}/invitations`                | Freund einladen (nur Eigentümer, nur Freunde)               | ja   | ja (`useProjectMembers`)                                             |
| GET     | `/projects/{id}/invitations`                | Offene Einladungen des Projekts                             | ja   | ja (nur für Eigentümer geladen)                                      |
| DELETE  | `/projects/{id}/invitations/{invitationId}` | Einladung zurückziehen (nur Eigentümer)                     | ja   | ja (`useProjectMembers`)                                             |
| GET     | `/project-invitations`                      | Eigene offene Einladungen                                   | ja   | ja (`useProjectInvitations`, Polling 15 s)                           |
| POST    | `/project-invitations/{id}/accept`          | Einladung annehmen, liefert das Projekt                     | ja   | ja (`useProjectInvitations`)                                         |
| POST    | `/project-invitations/{id}/decline`         | Einladung ablehnen                                          | ja   | ja (`useProjectInvitations`)                                         |
| GET     | `/tickets`                                  | Tickets auflisten                                           | ja   | ja (Board, KI)                                                       |
| POST    | `/tickets`                                  | Ticket anlegen                                              | ja   | ja (Board, KI)                                                       |
| GET     | `/tickets/{id}`                             | Ticket abrufen                                              | ja   | ja (KI-Prüfung vor Update/Delete)                                    |
| PATCH   | `/tickets/{id}`                             | Ticket ändern                                               | ja   | ja (Board, KI)                                                       |
| DELETE  | `/tickets/{id}`                             | Ticket löschen                                              | ja   | ja (Board, KI)                                                       |
| GET     | `/pages`                                    | Dokumentationsseiten auflisten                              | ja   | ja                                                                   |
| POST    | `/pages`                                    | Seite anlegen                                               | ja   | ja                                                                   |
| GET     | `/pages/{id}`                               | Seite abrufen                                               | ja   | nein                                                                 |
| PATCH   | `/pages/{id}`                               | Seite ändern (Titel, Inhalt)                                | ja   | ja                                                                   |
| DELETE  | `/pages/{id}`                               | Seite löschen                                               | ja   | ja                                                                   |
| GET     | `/ticket-statuses`                          | Erlaubte Ticket-Status                                      | ja   | nein (Werte sind im Code fest)                                       |
| GET     | `/ticket-priorities`                        | Erlaubte Prioritäten                                        | ja   | nein (Werte sind im Code fest)                                       |
| POST    | `/friends/requests`                         | Anfrage per exaktem Benutzernamen senden                    | ja   | ja (`useChat`)                                                       |
| GET     | `/friends/requests`                         | Offene Anfragen (`incoming`, `outgoing`)                    | ja   | ja (`useChat`, Polling 15 s)                                         |
| POST    | `/friends/requests/{id}/accept`             | Anfrage annehmen (nur Empfänger)                            | ja   | ja (`useChat`)                                                       |
| POST    | `/friends/requests/{id}/decline`            | Anfrage ablehnen (Empfänger) oder zurückziehen (Absender)   | ja   | ja (`useChat`)                                                       |
| GET     | `/friends`                                  | Freunde auflisten                                           | ja   | ja (`useChat`, Polling 15 s)                                         |
| DELETE  | `/friends/{userId}`                         | Freund entfernen, Chat bleibt lesbar                        | ja   | ja (`useChat`)                                                       |
| POST    | `/conversations`                            | Direktchat mit Freund öffnen oder anlegen (200 / 201)       | ja   | ja (`useChat`)                                                       |
| GET     | `/conversations`                            | Eigene Chats, neueste Nachricht zuerst                      | ja   | ja (`useChat`, Polling 15 s)                                         |
| POST    | `/conversations/{id}/read`                  | Chat als gelesen markieren                                  | ja   | ja (`useChat`)                                                       |
| GET     | `/conversations/{id}/messages`              | Nachrichten, neueste zuerst, Cursor `before`, `limit` 1-100 | ja   | ja (`useChat`, Polling 4 s)                                          |
| POST    | `/conversations/{id}/messages`              | Nachricht senden, idempotent über `clientMessageId`         | ja   | ja (`useChat`)                                                       |

## Statuscodes bei Freunden und Chats

Die App zeigt dafür eigene deutsche Meldungen (`useChat`), weil die Backend-Meldungen englisch sind.

- `POST /friends/requests`: 200, wenn die Gegenseite schon angefragt hatte (dann direkt angenommen). Außerdem 400 (an sich selbst), 404 (Benutzer unbekannt) und 409 (schon befreundet oder Anfrage offen).
- `accept` / `decline`: 403 (eigene Anfrage annehmen), 404, 409 (nicht mehr offen)
- `POST /conversations`: 400 (mit sich selbst), 403 (nicht befreundet)
- `POST /conversations/{id}/messages`: 403 (Freundschaft beendet), 404 (kein Mitglied oder unbekannt), 409 (`clientMessageId` in anderem Chat benutzt). 200 statt 201, wenn dieselbe `clientMessageId` schon gespeichert ist.

## Statuscodes bei Projektmitgliedern und Einladungen

Deutsche Meldungen in `useProjectMembers` und `useProjectInvitations`.

- `POST /projects/{id}/invitations`: 400 (sich selbst), 403 (nicht Eigentümer oder kein Freund), 404, 409 (schon Mitglied oder eingeladen)
- `DELETE /projects/{id}/members/{userId}`: 403 (andere entfernen ohne Eigentümer zu sein), 404, 409 (Eigentümer will verlassen)
- `POST /projects/{id}/transfer-ownership`: 400 (an sich selbst), 403 (nicht Eigentümer), 404 (kein Mitglied)
- `DELETE /projects/{id}/invitations/{invitationId}`: 403, 404 (nicht mehr offen)
- `POST /project-invitations/{id}/accept`: 404 (nicht mehr offen). Bei `decline` behandelt die App 404 als erledigt.

## Statuscodes bei Benutzereinstellungen

Deutsche Meldungen in `SettingsView` (`updateUser`).

- `PATCH /users/{id}`: 400 (ungültige Eingaben), 403 (fremdes Konto ohne Admin-Recht), 404, 409 (Benutzername oder E-Mail vergeben). Gesendet werden nur geänderte Felder.

## Wichtige Felder

- **Benutzer** (`/auth/me`, `/auth/login`, `/auth/register`, `/users`): `id`, `username`, `email`, `role` (`user` / `admin`), `themeColor` und `accentColor` (beide `#rrggbb`, kleingeschrieben, Pflichtfelder). Der Main-Prozess lehnt eine Anmeldeantwort mit anderem Format ab.
- **Ticket:** `id` (UUID), `projectId` (UUID), `title`, `description`, `priority` (`Niedrig` / `Mittel` / `Hoch`), `assignee` (Benutzername), `status` (`todo` / `in-progress` / `done`), `label`
- **Project:** `id`, `name`, `color` (`violet`, `orange`, `cyan`), `role` (`owner` / `member`, die eigene Rolle im Projekt)
- **ProjectMember:** `userId`, `username`, `role` (`owner` / `member`), `joinedAt`
- **ProjectInvitation:** `id`, `project { id, name, color }`, `inviter { id, username }`, `invitee { id, username }`, `status` (`pending` / `accepted` / `declined`), `createdAt`
- **Page:** `id`, `projectId`, `title`, `content` (Markdown oder `null`), `icon` (oder `null`), `parentId` (für Unterseiten, oder `null`), `order`, `createdById`, `updatedById`
- **User:** enthält `role` (`user` / `admin`) und `email`
- **AuthSession:** `accessToken`, `tokenType: 'Bearer'`, `expiresIn` (Sekunden), `user { id, username, email, role }` (`email` ist `null` bei Altkonten)
- **Friend:** `id` (Benutzer-ID), `username`, `since`
- **FriendRequest:** `id`, `user { id, username }` (die Gegenseite), `createdAt`
- **Conversation:** `id`, `type` (nur `direct`), `partner { id, username }`, `lastMessage` (Message oder `null`), `unreadCount`
- **Message:** `id`, `conversationId`, `senderId`, `body` (1 bis 4000 Zeichen), `clientMessageId` (UUID vom Client), `createdAt`
- **Nachrichtenseite:** `items` (neueste zuerst), `nextCursor` (als `before` für ältere, `null` am Ende)
