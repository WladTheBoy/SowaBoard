# 0002 – Chats zunächst per Polling statt WebSocket

_Datum: 2026-12-01 – Status: angenommen_

## Kontext

Benutzer können mit Freunden 1:1 chatten. Das Backend bietet dafür REST-Endpunkte (`/friends`, `/conversations`), aber noch keinen Kanal, über den es neue Nachrichten von sich aus meldet. Außerdem darf der Renderer keine eigenen Verbindungen aufbauen: Die CSP erlaubt nur `'self'`, und alle Backend-Requests laufen über IPC durch den Main-Prozess.

## Entscheidung

Die erste Version fragt per Polling ab (`src/renderer/src/hooks/useChat.ts`):

- Freunde, Anfragen und Chatliste alle 15 s, ab dem Login und auch in der Board-Ansicht, damit das Ungelesen-Badge stimmt
- der offene Chat alle 4 s, jeweils die neuesten 50 Nachrichten, zusammengeführt mit dem vorhandenen Verlauf
- nur bei sichtbarem Fenster, beim Zurückkehren wird sofort geladen

Gespeichert wird immer per REST. Senden ist optimistisch und idempotent über `clientMessageId`.

## Alternativen

- **WebSocket sofort:** Nachrichten kämen ohne Verzögerung an, und die Last wäre geringer. Das Backend müsste aber erst einen WebSocket mit Pub/Sub und Token-Prüfung bauen, und die App bräuchte eine Verbindung im Main-Prozess mit neuen IPC-Kanälen. Das ist für den ersten nutzbaren Stand zu viel auf einmal.
- **Server-Sent Events:** Sie wären einfacher als ein WebSocket, haben aber dieselbe Hürde im Backend und dasselbe CSP- und IPC-Thema.
- **Nur manuelles Neuladen:** Es gäbe keine Last, aber das ist für einen Chat nicht brauchbar.

## Konsequenzen

- Nachrichten kommen mit bis zu 4 s Verzögerung an, Badge und Chatliste mit bis zu 15 s.
- Pro angemeldetem Client entstehen etwa 3 Requests alle 15 s, dazu einer alle 4 s bei offenem Chat.
- **Nachtrag 2026-12-02:** Die eigenen Projekteinladungen (`GET /project-invitations`, `useProjectInvitations`) werden nach demselben Muster alle 15 s geladen. Damit sind es 4 Requests alle 15 s. Mitgliedschaften und Projektliste werden nicht gepollt.
- Kommen in 4 s mehr als 50 Nachrichten, entsteht eine Lücke, bis der Chat neu geöffnet wird. Bei 1:1-Chats ist das praktisch ausgeschlossen.
- **Späterer Wechsel auf WebSocket:**
  - Backend: `GET /ws` mit Bun-Pub/Sub (`user:<id>`). Das Token kommt als erste Nachricht, nicht in der URL. Events werden als Zod-Union typisiert (`message.created`, `conversation.read`, `friend.request.created`, `friend.request.accepted`, später auch `project.invitation.created`, `project.member.removed` und `project.ownership.transferred`).
  - App: Ein neues Modul `src/main/realtime.ts` hält die Verbindung im Main-Prozess. Dazu kommen die IPC-Kanäle `realtime:connect` und `realtime:disconnect` (Renderer zu Main) sowie `realtime:event` (Main zu Renderer) und in der Preload `realtime.onEvent`.
  - `useChat` reagiert dann auf Events statt zu pollen. REST bleibt für das Speichern und das Nachladen nach einem Verbindungsabbruch.
