# Kurvenkracher

Kart-Rennen für bis zu 8 Handys (Feld: 4, 6 oder 8 Fahrer, freie Plätze füllt der Computer) direkt im Browser, im selben WLAN und meist auch über Mobilfunk. Eigenes Spiel mit eigenen Figuren, Strecken und eigener Musik.

## Direkt am Handy spielen
https://stele99.github.io/cart2000/ öffnen, „Neues Rennen“ antippen, QR-Code zeigen oder Link teilen.
Das Handy des Gastgebers leitet das Rennen, die Seite muss dort offen bleiben. Die Handys spielen direkt miteinander (WebRTC). Den Verbindungsaufbau vermittelt der öffentliche Dienst PeerJS, dafür ist Internet nötig.

Seite aktualisieren: `tools/pages.sh ORDNER` baut den Inhalt für den Branch `gh-pages`.

**Als App installieren:** Android/Chrome über „Installieren“ auf der Startseite, iPhone in Safari über Teilen → „Zum Home-Bildschirm“. Allein gegen Computergegner geht es danach auch offline.

**Grafik:** „Automatisch“ passt sich dem Gerät an. Auf der Startseite lassen sich Hoch, Mittel und Niedrig fest wählen. Niedrig schaltet Spiegelungen, Bloom, Lichtstrahlen und Farbkorrektur ab.

## Alternative: eigener Server im WLAN
1. Auf einem Computer im WLAN Node.js (ab Version 18) von https://nodejs.org installieren.
2. Projekt herunterladen (auf GitHub: Code → Download ZIP) und entpacken. Beim ersten Start wird einmalig ein kleines Paket aus dem Internet geladen. Windows: `start-windows.bat` doppelklicken. Mac/Linux: `start-mac-linux.command` starten (oder im Terminal `node server.js`).
3. Die angezeigte Adresse (z. B. `http://192.168.1.20:3000`) am Handy öffnen, „Neues Rennen“ antippen. Die anderen scannen den QR-Code.

Der Computer muss an bleiben. Nach dem ersten Start wird zum Spielen kein Internet gebraucht.

**Strecken:** Sonnenbucht, Frostpass, Neonhafen, Rast (Dorfrunde, angelehnt an Rast in der Gemeinde Sauldorf), Fridingen (Donautal, angelehnt an Fridingen an der Donau) und Pistengaudi (Skigebiet). Alle Strecken sind frei gestaltet. In Sonnenbucht und Neonhafen geht es durch einen Looping. In Fridingen und Pistengaudi gibt es je zwei Schanzen: Wer sie verfehlt oder zu langsam ist, stürzt in die Lücke und verliert etwa zwei Sekunden.

## Steuerung
Gas läuft automatisch.
- **Links wischen und halten:** lenken
- **Drift:** beim Lenken halten. Blaue, später orange Funken, dann loslassen = Turbo
- **Item:** einsetzen. Turbo, Schaum (hinter dir), Funkball (nach vorn), Mehrfach-Funkball (3 Schüsse, für den Letzten 5), Straßensperre (vor dem Führenden), Magnet (bremst den Vordermann), Blase (Schutz), Rakete (nur für den Letzten mit deutlichem Rückstand: 4 Sekunden Autopilot nach vorn)
- **Tastatur:** Pfeile oder A/D, Leertaste = Drift, Enter = Item, Pfeil runter = Bremse

## Wenn das Handy keine Verbindung bekommt
- Die Windows-Firewall fragt beim ersten Start: Zugriff für private Netzwerke erlauben.
- Mobilfunk: Die Handys verbinden sich direkt oder über einen Vermittler (TURN, Gratistarif von ExpressTURN; Zugang in `public/js/p2p.js`). Ob das klappt, hängt vom Netz ab. Sicherer Ausweg: Ein Handy macht einen Hotspot auf, die anderen verbinden sich damit.
- Gast-WLANs trennen Geräte oft voneinander: normales WLAN benutzen.
- Adresse mit `http://` eintippen, nicht `https://`.
- Kein Ton am iPhone: Stummschalter prüfen.
- Port belegt: `node server.js 3001`

## Tests
`node test/sim.mjs` (Strecken), `node test/protocol.mjs ws://ADRESSE:3000/ws` (Serverregeln). Die Browser-Tests `e2e`, `touch` und `shots` brauchen zusätzlich Playwright.
