# Darts — score bijhouden

Een Nederlandstalige, mobiele score-app voor 301 en 501. De app werkt zonder account of externe libraries. Wedstrijden worden lokaal in de browser opgeslagen.

## Spelen

Open `index.html` in een browser, kies spelers en wedstrijdregels en start de wedstrijd. Je kunt ook alleen spelen als solo-oefening. Kies bij het invoeren tussen de knoppen, een aanklikbaar dartsbord, live cameradetectie of de totaalscore-invoer. Die invoer heeft een numeriek keypad, een bustknop en een keuze voor het aantal gegooide darts. Na een verwerkte beurt verschijnt twee seconden een scorebevestiging. Bij invoer via het bord tik je op het geraakte vak. De app verwerkt busts, en bij double-in/out bevestig je handmatig of je met een dubbel hebt geopend of uitgegooid. Een ingevoerde dart kan worden verwijderd; met **Beurt afronden** wordt de beurt verwerkt. De app toont een checkout- of opbouwadvies en **Laatste beurt terug** herstelt de vorige beurt.

Ondersteund: 1–8 spelers, 301/501, open start of double-in, straight-out of double-out, best of 1/3/5/7 legs, busts, wedstrijdgemiddelden, opslaan/hervatten op hetzelfde apparaat en live cameradetectie van darts.

## Live cameradetectie

Kies tijdens een wedstrijd **Camera**, geef cameratoestemming en kalibreer de buitenrand van de dubbelring achtereenvolgens in vak 20, 6, 3 en 19. Met deze vier punten corrigeert de app het perspectief van de camerabeelden. De kalibratie is ontworpen voor een volledig zichtbaar bord op maximaal circa 2 meter en een kijkhoek tot 45 graden; kalibreer opnieuw wanneer de camera wordt verplaatst of gedraaid. Na deze update moet je de kalibratie opnieuw uitvoeren. Tik na het verwijderen van de darts op **Leeg bord instellen** om een referentie te nemen. De camera vergelijkt daarna opeenvolgende beelden en zoekt naar een nieuwe, stilstaande dart. Bevestig of corrigeer elke voorgestelde score; als herkenning niet lukt kun je de raakplek op het videobeeld markeren of **Mis gegooid** kiezen.

De detectie draait lokaal op het toestel. Video wordt niet opgeslagen of geüpload. Een scherp beeld en voldoende licht zijn nodig; schaduwen, reflecties, beweging of darts die elkaar bedekken kunnen herkenning beïnvloeden. Na iedere beurt moeten de darts uit het bord en moet een nieuwe lege referentie worden ingesteld. Gebruik de handmatige invoer als de camera geen betrouwbare detectie geeft. De genoemde hoek en afstand zijn ontwerpdoelen en moeten op het gebruikte toestel in de praktijk worden getest.

De Android-app vraagt cameratoestemming wanneer je de camera start. Voor browsergebruik is een beveiligde HTTPS-verbinding nodig; sommige browsers bieden geen cameratoegang bij het rechtstreeks openen van `index.html`.

## Op een iPhone zetten

Pak het iPhone-PWA-archief uit en plaats de bestanden op een HTTPS-webadres; alleen het zipbestand of `index.html` rechtstreeks openen is niet genoeg. Open het webadres in Safari, tik op **Deel** en kies **Zet op beginscherm**. Na de eerste keer laden kan de app offline worden gebruikt. Als je online bent, controleert de app bij het openen op updates en haalt hij eerst de nieuwste bestanden op; offline gebruikt hij de opgeslagen bestanden. De scores blijven op dat apparaat en in die browser opgeslagen. Voor camera-invoer moet Safari cameratoestemming krijgen.

## Android APK bouwen

De Android-app gebruikt Capacitor om dezelfde webapp lokaal in een Android-project te verpakken. Installeer Node.js en Android Studio met de Android SDK en een compatibele JDK. Voer daarna in de projectmap uit:

```powershell
npm install
npm run test:camera
npm run android:sync
npm run android:open
```

Alleen als je zelf een nieuw Android-platform aan een kopie zonder `android/`-map toevoegt, gebruik je eerst `npm run android:add`.

In Android Studio kun je de app op een toestel draaien of via **Build > Build APK(s)** een debug-APK maken. Met `npm run android:debug` kun je die debug-build ook via Gradle starten. Het APK-bestand komt dan in `android/app/build/outputs/apk/debug/app-debug.apk`. Een release-APK voor verspreiding moet met een eigen signing key worden ondertekend. Na wijzigingen aan de webapp voer je `npm run android:sync` uit voordat je opnieuw bouwt. `camera-scoring.js` wordt ook als lokale webasset in de offline cache van de app opgenomen.
