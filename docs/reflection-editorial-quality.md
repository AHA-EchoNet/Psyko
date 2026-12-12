# PsykoTest – redaksjonell kvalitetsstandard

PsykoTest er et frivillig refleksjonsverktøy, ikke et diagnostisk instrument. Antall spørsmål er ikke et kvalitetsmål. Et nytt spørsmål skal gi en tydelig, selvstendig verdi.

## Redaksjonell vurdering før endring

1. **Fenomen:** Hvilken avgrenset erfaring undersøker hovedspørsmålet? Er ordlyden forståelig uten fagspråk?
2. **Selvstendig verdi:** Tilfører det informasjon utover øvrige spørsmål? Samme fenomen formulert med synonymer er ikke tilstrekkelig.
3. **Språk:** Bruk naturlig norsk, en konkret situasjon eller erfaring, og unngå fyllord og moraliserende formuleringer.
4. **Nøytralitet:** Ikke anta symptomer, mestring, årsaker, motivasjon eller at en bestemt situasjon er oppstått. Normal variasjon og trygghet må respekteres.
5. **Oppfølging:** Lave, middels og høye svar skal åpne relevante perspektiver; ikke identifisere et godt eller dårlig svar. Dialektiske spørsmål skal ikke behandle ulikheter som selvmotsigelser.
6. **Avgrensning:** Ingen kliniske terskler, personkarakteristikker, diagnoser eller utviklingsscore. En språk- og strukturkontroll er ikke psykometrisk validering.
7. **Historikk:** Ved endret betydning eller ordlyd i et hovedspørsmål, gi det ny ID, øk temaets revisjon og oppdater svarkoblingene. Bevar historiske svar. Følg opp med relevante tester.

## Arbeidsflyt

- Kjør `npm run check:reflection` for å kontrollere struktur, kjente uønskede formuleringer, normaliserte dubletter, skala og koblinger samt den redaksjonelle kontrollposten.
- Kjør `node scripts/reflection-quality.cjs --report` for å se kandidater til nye innholdsfingeravtrykk. Dette skriver ikke til filene og godkjenner ingenting.
- Les alle endrede formuleringer i kontekst og undersøk mulige semantiske gjentakelser. Ved tvil: fjern, omskriv eller utsett.
- Oppdater den aktuelle temaposten i `data/psychology/reflection_editorial_review.json` først etter faktisk redaksjonell vurdering. Dokumenter begrunnelsen, marker sjekkpunktene og oppdater fingeravtrykk og hovedspørsmålsoversikt. Ikke oppdater kontrollposten bare for å få grønn CI.
- Kjør `npm run check` og `npm test`. Behold nettlesertestene for refleksjonsforløpet. Utvid testsuitens forventede antall kun ved tilsiktet, begrunnet utvidelse.

## Begrensninger

Automatiske regler oppdager bestemte feil, ikke all vaghet, faglig svakhet eller semantisk overlapp. Likhetsvarsler må vurderes redaksjonelt. Fingeravtrykkene er en endringsdetektor, ikke en sikkerhetssignatur eller bevis på uavhengig godkjenning. Grunnlinjen fra 8.0 er en redaksjonell vurdering, ikke klinisk validering. En separat faglig vurdering anbefales før bruk som standardisert måleinstrument; testene skal inntil da forbli refleksjonsverktøy.

## Begrepsbasert kontroll (10.0)

`data/psychology/reflection_constructs.json` gir hvert hovedspørsmål en redaksjonelt valgt begrepsfamilie, avgrenset fasett og begrunnelse for hva spørsmålet undersøker. Kartleggingen er bundet til ordlyden med et innholdsfingeravtrykk. Ved endring må både ordlyd, versjon og begrepskartlegging vurderes.

Kjør `npm run check:reflection:semantic`. Samme fasett innen én familie gir feil; beslektede, ulike fasetter vises for redaksjonell vurdering. Synonymordlisten og ordlikhet gir kandidater på tvers av hele banken, men kan overse meningslikhet eller gi falske treff. Kandidater er ikke automatiske slettevedtak. Samme tema kan være legitimt i et hovedspørsmål og en utdyping dersom de tilfører forskjellig informasjon.

Ved revisjon 10.0 ble gjentatt selvkritikk beholdt i grublingsprofilen og erstattet med forventet glede i fremtidsperspektivet i testen om depressivt preg. To ytterligere kandidater i søvn- og relasjonsoppfølgingen ble presisert. Antallet spørsmål er uendret.

Dette er en regel- og begrepsbasert redaksjonell kontroll, ikke en språkmodell, en full semantisk analyse eller klinisk validering. En redaktør må vurdere betydning i kontekst; ingen automatisk klassifisering av brukere gjøres.
