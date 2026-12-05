# TMDB

Die Starts der Filme und Serien, die du verfolgst, von
[The Movie Database (TMDB)](https://www.themoviedb.org), im Kalender von
Gladys, im Dashboard und in Szenen: Kino- und Digitalstarts der Filme in
deinem Land, die nächsten Folgen der Serien und, wenn du willst, die
beliebten Filme, die bald ins Kino kommen.

This product uses the TMDB API but is not endorsed or certified by TMDB
(dieses Produkt nutzt die TMDB-API, ist aber nicht von TMDB unterstützt oder
zertifiziert). Diese Integration steht in keiner Verbindung zu TMDB.

Ohne TMDB-Konto entwickelt: Getestet wird mit den dokumentierten Antworten von
TMDB getestet, nicht mit dem echten Dienst. Rückmeldungen sind willkommen.

## Was du bekommst

- **Ein Kalender pro Person**, „Film- und Serienstarts“, privat, bis du ihn
  teilst. Er umfasst zwei Wochen zurück und ein Jahr voraus:
  - den **Kinostart** und den **Digitalstart** (VOD, Streaming, mit der
    Plattform, wenn TMDB sie nennt) jedes verfolgten Films im Land, das die
    Administration gewählt hat. Ein Film ohne Termin in diesem Land zeigt
    stattdessen seinen weltweiten Start;
  - jede datierte **Folge** der verfolgten Serien (`S02E03 · Titel`, mit
    Sender oder Plattform);
  - auf Wunsch die **10 beliebtesten Filme**, die bald in diesem Land ins
    Kino kommen.
- Jedes Ereignis dauert den ganzen Tag (TMDB liefert Tage, keine Uhrzeiten),
  mit Zusammenfassung und Link zur TMDB-Seite.
- **Szenenauslöser**: ein Start heute, eine neue Folge angekündigt.
- **Eine Szenenaktion**, um den nächsten Start und die Anzahl der Starts der
  Woche zu lesen.
- **Ein Dashboard-Widget** mit der Anzahl der Woche und den kommenden
  Starts.

## Konfiguration

### Administration

1. Lege ein kostenloses Konto auf
   [themoviedb.org](https://www.themoviedb.org) an und beantrage einen
   API-Schlüssel unter **Einstellungen → API** (private Nutzung).
2. Öffne in Gladys die Integration und füge den **API-Schlüssel** oder das
   **API-Lesezugriffstoken** (das lange) ein: Beide funktionieren.
3. Stelle das **Land** der Starttermine ein (zwei Buchstaben: DE, AT, CH, FR,
   US…; standardmäßig FR) und die **Sprache** der Titel, Zusammenfassungen
   und Szenentexte (standardmäßig Französisch).

Der Status der Integration wird rot, wenn der Schlüssel fehlt oder TMDB ihn
ablehnt, mit dem Grund.

### Jede Person

Aktiviere unter **Meine Kalender** die Integration und fülle aus:

- **Verfolgte Filme**: Titel, TMDB-IDs (`#603`) oder TMDB-Adressen
  (`https://www.themoviedb.org/movie/603-the-matrix`), durch Kommas
  getrennt;
- **Verfolgte Serien**: ebenso, für Serien (`#1396`,
  `https://www.themoviedb.org/tv/1396`);
- **Beliebte kommende Filme hinzufügen**, wenn du sie willst.

Ein Titel nimmt den ersten Treffer von TMDB. Die Beschreibung deines
Kalenders nennt den gewählten Treffer, listet andere Filme oder Serien mit
genau diesem Titel und was nicht gefunden wurde: Gib die ID ein, um zu
wählen. Höchstens 25 Filme und 25 Serien. **Teile** den Kalender, um ihn in
Szenen und im Dashboard zu nutzen: Wie die Kalenderszenen von Gladys sehen
sie nur geteilte Kalender.

## Aktionen

- **Prüfen**: liest TMDB jetzt für alle Personen neu und zählt die kommenden
  Starts. Rot angezeigt, wenn TMDB nicht lesbar ist oder den Schlüssel
  ablehnt.
- **Titel suchen**: die besten Treffer von TMDB für einen Titel, Filme und
  Serien, mit ihren IDs zum Einfügen in eine Liste.

## Szenen

**Auslöser**

- **Start heute**: um 9:00 für jeden Film, der heute startet (im Kino oder
  digital), und jede Folge, die heute läuft. Filter: Titel, Art (Filme oder
  Serien), Herkunft (verfolgte Titel oder beliebte Filme). Variablen: Titel,
  Art, Start (`Im Kino`, `Digital (Netflix)`, `S02E03`), Titel der Folge,
  Sender, Datum, verfolgt von.
- **Neue Folge angekündigt**: Eine verfolgte Serie ohne nächste Folge
  bekommt eine (neue Staffel datiert, Rückkehr nach einer Pause). Filter:
  Titel. Variablen: Titel, Folge, Sender, Datum, verbleibende Tage,
  verfolgt von.

Der Auslöser des Kerns „ein Kalenderereignis steht bevor“ funktioniert auch
mit diesen Kalendern.

**Aktion**

- **Nächsten Start lesen**: eines Titels (oder seines Anfangs), einer Art
  oder den nächsten von allen. Ausgaben: gefunden (1 oder 0), Titel, Art,
  Start, Folge, Datum, verbleibende Tage (-1 ohne Termin), Status und die
  Anzahl der Starts der nächsten 7 Tage. Kombiniere sie mit „Nur fortfahren,
  wenn“, um freitags eine Nachricht zu senden, wenn es etwas Neues gibt.

## Dashboard

Das Widget **Kommende Starts** zeigt die Anzahl der nächsten 7 Tage, die
kommenden Starts (7, 14 oder 31 Tage) und den Stand jedes verfolgten Titels
(nächster Start, noch kein Termin, erschienen, beendet). Einstellungen:
Filme, Serien oder beides, der Zeitraum und Schalter, um die Anzahl, die
Status oder die beliebten Filme auszublenden. Tippe auf einen Start, um seine
Zusammenfassung zu lesen und seine TMDB-Seite zu öffnen.

## Grenzen

- TMDB hat kein Tageskontingent, aber eine Ratenbegrenzung (etwa 50 Aufrufe
  pro Sekunde): Die Integration verteilt ihre Aufrufe und liest jeden Titel
  alle 6 Stunden neu, ein Aufruf pro Film und zwei pro Serie. Für deinen
  Schlüssel gelten die Nutzungsbedingungen von TMDB.
- TMDB liefert Starttage, keine Uhrzeiten: Alles ist ganztägig, und der
  Auslöser „Start heute“ löst um 9:00 aus.
- Die Starttermine pflegt die TMDB-Community: Ein Termin kann fehlen oder
  sich ändern. Ein Film ohne Termin in deinem Land zeigt seinen weltweiten
  Termin.
- Nur die nächste Staffel einer Serie wird gelesen: Eine Serie, die ein Jahr
  im Voraus datiert ist, zeigt ihre erste Folge, der Rest kommt, wenn TMDB
  ihn datiert.
- Höchstens 500 Starts pro Kalender.
- Der Auslöser um 9:00 wird nur im Arbeitsspeicher gemerkt: Ein Neustart
  der Integration zwischen 9:00 und 9:05 kann die Starts des Tages doppelt
  senden.

## Fehlerbehebung

- **Roter Status „Kein TMDB-Schlüssel“**: Füge den Schlüssel in der
  Konfiguration ein.
- **Roter Status „TMDB lehnt den Schlüssel ab“**: Prüfe ihn in den
  TMDB-Einstellungen; die vorhandenen Ereignisse bleiben, bis der Schlüssel
  wieder funktioniert.
- **Ein Titel ist nicht der richtige**: Starte **Titel suchen** und trage
  dann seine ID (`#…`) in deine Liste ein.
- **Nichts in Szenen oder im Dashboard**: Teile deinen Kalender unter **Meine
  Kalender**.
- **Protokolle**: `LOG_LEVEL=debug` zeigt jedes Lesen; der Schlüssel
  erscheint nie.

## Danksagung

Daten: [The Movie Database (TMDB)](https://www.themoviedb.org).

<img src="https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" width="120">

This product uses the TMDB API but is not endorsed or certified by TMDB.
