# Psyko

Selvstendig fagrom for psykologi og refleksjon. Kilde: [History Go](https://github.com/Paradispartiet/History-Go).

Selvstendig produksjonsapp. Ikke helsehjelp eller diagnostikk. Ingen private brukerdata i GitHub. Lokal nettleserlagring er separat fra History Go; flytting av egne data krever manuell kryptert eksport/import.

## Kilderevisjoner
- `js/psychologyRoom.js`: d95105bd44ea96f916c2039d392c39c8b9d96237
- `css/psychologyRoom.css`: 3117e8f0c4c0edb286c0acbdf78e8819d04d041e
- `js/psychologyPrivateBackup.js`: 2d0ee2ae69e645d9a0af813bb32c36c59352134c
- `data/psychology/psychology_tests.json`: c80449de5633b4d178736eddf89874041608ce14
- `data/psychology/psychology_exercises.json`: aab0f5ec9edd471a343384c3089b862c5e18818a
- `data/psychology/module_text_config.json`: e45df744d7a15a57708ad8d80e6b51ffe20ea293
- `data/psychology/psychology_phenomena.json`: ad94e6e33e50af8fd8172c65393773097866719e
- `data/psychology/cbt_tools.json`: 064d72020277ffa2415d5369661f0ea3d63ba4f3
- `data/psychology/psychology_paths.json`: 69bf013686bc89b07ef5859bc06edaaeee73f687
- `data/psychology/psychology_theories.json`: b7594ae9d2389c1f2b4e17c9576f9a5ef1d334b9

## Overføring til AHA-EchoNet

Repository-eierskapet er overført 10. desember 2026. [AHA-EchoNet/Psyko](https://github.com/AHA-EchoNet/Psyko) har fortsatt repository-ID `1488290808`; eksisterende PR #22 er bevart. Produksjonsadressen er https://aha-echonet.github.io/Psyko/. AHA bruker https://echonetaha.github.io/AHA-EchoNet/. Begge appene er publisert; [produksjonstest 48493867323](https://github.com/EchoNetAHA/AHA-EchoNet/actions/runs/48493867323) bestod 6/6 nettlesertester med syntetiske data.

### Sjekkliste for trygg overgang

- [x] Bekreft eierskap, repository-ID og tilgang hos AHA-EchoNet.
- [x] Bekreftet GitHub Actions-publisering: [Psyko Pages](https://github.com/AHA-EchoNet/Psyko/actions/runs/48310146888).
- [x] Bekreftet produksjonsadresse og initialisering via AHA-produksjonstesten.
- [x] Automatiserte Chromium- og iPad WebKit-tester med syntetisk eksport/import og tomt lokalt arkiv (Psyko Pages-verifisering). Fysisk iPad er ikke testet her.
- [x] Oppdatert inngang fra AHA og returlenke til kontohvelvet; gammel History Go-inngang beholdt for dataeksport.
- [ ] Kontroller øvrige History Go-innganger og eventuell fysisk iPad-test.
- [ ] Verifiser separat kontohvelvpilot med godkjent innlogget testkonto og syntetisk fil. Standalone-appen har ikke automatisk AHA-innlogging eller synkronisering.

### Manuell innsiktsoverføring

Kopier kun en selvvalgt kort tekst. Åpne AHA separat, lim inn teksten selv og gi samtykke før lokal lagring. Ingen privat tekst følger lenken, og ingen automatisk overføring eller kontosynkronisering er aktivert.

### Brukerdata

Nettleserens lokale lagring er knyttet til origin (protokoll, vert og port). Et nytt GitHub Pages-vertsnavn gir ikke automatisk tilgang til gamle lokale data. Behold den gamle nettleserprofilen og eventuelle krypterte sikkerhetskopier. Bruk eksisterende eksport/import med brukerens samtykke; aldri overskriv et ikke-tomt arkiv. Komplett lokalt arkiv skal ikke lastes opp i AHA-kontohvelvet. Ikke endre lagringsnøkler eller arkivformat som del av eierskiftet. GitHub-repository-redirect er ikke en garanti for Pages-redirect.
