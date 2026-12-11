# SOS-telapp

Offline teltool (PWA) voor het materiaal van een RCT 4.0 m satcom-systeem.
Een teamleider op de laptop stuurt een teller met een Android-telefoon aan; de telefoon herkent
onderdelen met de camera en vinkt ze af.

**Deze repository bevat alleen de lege, algemene app.** Tellijsten, serienummers en foto's worden
lokaal op de laptop geïmporteerd en opgeslagen (IndexedDB) en komen nooit in deze repo of op internet.

## Ontwikkelen

```
npm install          # zet ook de pre-commit-hook aan (.githooks)
npm run dev
npm run build
```

Lokale testdata hoort in `testdata/` (staat in `.gitignore`):

```
npm run test:import  # importeert alle PDF's in testdata/ en toont een samenvatting
npm run blocklist    # bouwt .git/sos-blocklist.txt voor de pre-commit-hook
```

De pre-commit-hook weigert commits met data-/fotobestanden, SAP-nummers of nummers uit de
lokale blokkeerlijst.

## Koppeltest

`webrtc-test.html` (link "Koppeltest" in de app) test de WebRTC-verbinding laptop ↔ telefoon
zonder server: de laptop toont een offer-QR, de telefoon scant en toont een answer-QR, de laptop
scant die met de webcam. De SDP is ingekort tot ±150 tekens (één QR). Optie: het hotspot-IP van
Windows (192.168.137.1) toevoegen naast de mDNS-adressen (`xxx.local`).

## Status

1. PDF-import + controlescherm ← nu
2. Tellen op één apparaat
3. Data Matrix-scan en OCR
4. WebRTC-koppeling laptop ↔ telefoon via QR
5. Rapport + export (PDF/CSV)
6. PWA/offline-installatie en uitrol naar GitHub Pages
