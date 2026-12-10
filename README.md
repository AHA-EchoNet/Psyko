# Psyko

Selvstendig fagrom for psykologi og refleksjon. Kilde: [History Go](https://github.com/Paradispartiet/History-Go).

Migrering under utvikling. Ikke helsehjelp eller diagnostikk. Ingen private brukerdata i GitHub. Lokal nettleserlagring er separat fra History Go; kryptert eksport/import må testes før overgang.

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

Repository-eierskapet er overført 10. desember 2026. [AHA-EchoNet/Psyko](https://github.com/AHA-EchoNet/Psyko) har fortsatt repository-ID `1488290808`; eksisterende PR #22 er bevart. Den forventede Pages-adressen er https://aha-echonet.github.io/Psyko/; faktisk publisering og funksjon må bekreftes før eksterne innganger endres.

### Sjekkliste for trygg overgang

- [x] Bekreft eierskap, repository-ID og tilgang hos AHA-EchoNet.
- [ ] Kontroller at Settings → Pages bruker GitHub Actions, og kjør Psyko Pages dersom nødvendig.
- [ ] Kontroller at den publiserte adressen åpner Psyko og at JS, CSS og fagdata lastes.
- [ ] Test på iPad med syntetiske data, inkludert navigasjon, kryptert eksport/import og gjenoppretting i et tomt lokalt arkiv.
- [ ] Kontroller AHA-kontohvelvets separate pilot og eventuelle autentiserings-/redirect-innstillinger. Standalone-appen bruker lokal lagring; ikke anta at den har aktiv AHA-innlogging.
- [ ] Oppdater innganger fra AHA og History Go først etter bekreftet publisering.

### Brukerdata

Nettleserens lokale lagring er knyttet til origin (protokoll, vert og port). Et nytt GitHub Pages-vertsnavn gir ikke automatisk tilgang til gamle lokale data. Behold den gamle nettleserprofilen og eventuelle krypterte sikkerhetskopier. Bruk eksisterende eksport/import med brukerens samtykke; aldri overskriv et ikke-tomt arkiv. Komplett lokalt arkiv skal ikke lastes opp i AHA-kontohvelvet. Ikke endre lagringsnøkler eller arkivformat som del av eierskiftet. GitHub-repository-redirect er ikke en garanti for Pages-redirect.
