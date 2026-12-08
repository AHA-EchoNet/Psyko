# Publisering av PsykoRom

PsykoRom er en statisk applikasjon. Denne arbeidsflyten publiserer kun applikasjonskode og offentlige fagdata, ikke tester, dokumentasjon eller brukerdata.

## Engangsoppsett

1. Åpne https://github.com/HistoryGo/PsykoRom/settings/pages.
2. Under Build and deployment, velg GitHub Actions.
3. Åpne Actions > PsykoRom Pages > Run workflow. Velg main.
4. Vent på verifisering og deployment. Bruk GitHubs rapporterte adresse; forventet adresse er https://historygo.github.io/PsykoRom/.

Arbeidsflyten kjøres manuelt. Den kjører syntakskontroll, refleksjons- og migreringstester samt tre nettlesertester før publisering. Deploy skjer bare fra main.

## Før produksjonsovergang fra History Go

- Test den publiserte adressen på fysisk iPad.
- Test kryptert eksport fra det gamle domenet og import på det nye domenet, med syntetiske notater.
- Verifiser AHA-kontohvelvet separat; det er fortsatt en pilot.
- Aktivitetsprofil, screeninghistorikk, frie refleksjoner og 7-dagersløp omfattes ikke av dagens krypterte fil. Behold den gamle appen inntil migreringsomfanget er avklart.
- Lokal lagring er ikke kryptert. Ikke legg inn sensitive opplysninger i en offentlig testversjon.
- Ikke fjern den gamle inngangen eller lokal lagring.

Sikkerhetskopier må aldri lastes opp i GitHub.
