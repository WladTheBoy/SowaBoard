# 0003 – Benutzer-Theme aus zwei Farben im Renderer ableiten

_Datum: 2026-12-02 – Status: angenommen_

## Kontext

Das Backend speichert pro Benutzer `themeColor` (Hintergrund) und `accentColor`. Die App hat dagegen rund 20 feste Flächen-, Rahmen-, Text- und Akzent-Tokens in `main.css`. Dunkle Theme-Farben sind erlaubt, deshalb reicht ein einfaches Austauschen einzelner Werte nicht.

## Entscheidung

`src/renderer/src/theme.ts` leitet aus den zwei Farben alle abhängigen Tokens ab und setzt sie als Inline-Variablen auf `:root` (`applyTheme`). `resetTheme` entfernt sie wieder, dann gelten die Werte aus `main.css`.

- Hell oder dunkel entscheidet der Kontrast der Theme-Farbe zu Weiß und Schwarz.
- Flächen, Hover und Rahmen entstehen durch Mischen der Theme-Farbe mit Weiß oder Schwarz.
- Sekundär- und gedämpfter Text, Akzenttext und Rot werden auf einen Mindestkontrast getrimmt (4,5 bzw. 3).
- Weiße Schrift auf Akzent bleibt bis zu einem Kontrast von 3,5, danach wird sie schwarz (`--accent-contrast`, ebenso `--danger-contrast`).
- `App` ruft `applyTheme` über einen Effekt auf, der vom Benutzerzustand abhängt. Login, Abmelden, 401 und Speichern in den Einstellungen sind dadurch abgedeckt.
- Die Einstellungen zeigen eine Vorschau mit dem Entwurf und stellen beim Verlassen den gespeicherten Stand wieder her.

## Alternativen

- **Alle Tokens einzeln speichern:** Das Backend und die Einstellungen bräuchten viele Felder, und Nutzer könnten unlesbare Kombinationen bauen.
- **Feste Presets statt freier Farben:** einfacher und sicherer, aber ohne die persönliche Farbe, die das Backend schon speichert.
- **Ableitung im Main-Prozess oder Backend:** brächte keinen Vorteil, die Tokens sind reine Darstellung.

## Konsequenzen

- Zwei Eingabefarben müssen reichen. Sehr ungewöhnliche Kombinationen liefern nur mittelmäßige Ergebnisse, die Einstellungen warnen bei zu ähnlichen Farben.
- Feste Werte in `main.css` (Select-Pfeil, Schatten, Label-Chips, Basis-Altlasten) folgen dem Theme nicht. Neue Regeln müssen Tokens verwenden.
- Die Login-Seite und die Markenfarben (`--brand-navy*`) bleiben unverändert.
- Das Format `#rrggbb` (kleingeschrieben) wird im Main-Prozess streng geprüft. Liefert das Backend etwas anderes, schlägt die Anmeldung fehl.
