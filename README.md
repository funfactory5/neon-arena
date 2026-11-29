# NEON ARENA

Online 3D multiplayer shooter (free-for-all) in je browser. Alle modellen (wapen, speler, arena) zijn gebouwd in Blender met `blender/build_assets.py`.

## Direct spelen in je browser
**https://neonarena.ctx.cl/**

Op deze site kun je:
- **Alleen spelen** tegen 3 tot **80 bots**.
- **Een party maken**: je krijgt een code en een link. Vrienden die de link openen staan naast je in de lobby. Druk op START en jullie spelen samen.
- **🌍 Publieke lobby**: speel met mensen van over de hele wereld. Is er nog geen lobby, dan word jij de host.

Dit werkt peer-to-peer (WebRTC): de host draait het spel in zijn eigen browser en de anderen verbinden direct met de host. Om elkaar te vinden gebruikt het spel de gratis openbare PeerJS-server. Sluit de host het spel, dan stopt de party voor iedereen. Op sommige netwerken (bijv. strenge school- of bedrijfsnetwerken) kan peer-to-peer geblokkeerd zijn.

## Downloaden
Klik op GitHub op de groene knop **Code → Download ZIP** en pak de map uit, of gebruik:
```
git clone https://github.com/funfactory5/neon-arena.git
```
Je hebt [Node.js](https://nodejs.org) nodig (versie 18 of nieuwer).

## Starten
Dubbelklik **start.bat** of gebruik:
```
npm install
npm start
```
Open daarna http://localhost:3000.

## Met vrienden spelen
**Zelfde wifi/netwerk:** de server toont je adres bij het opstarten (bijv. `http://192.168.1.20:3000`). Vrienden openen dat adres in hun browser. Staat Windows Firewall een melding te geven? Klik op "Toegang toestaan" voor Node.js.

**Via internet (makkelijkst: Tailscale):** jij en je vrienden installeren Tailscale en zitten in hetzelfde tailnet. Vrienden openen dan `http://<jouw-tailscale-ip>:3000` (je ziet het IP in de Tailscale-app, begint met `100.`).

**Via internet (zonder installatie bij vrienden):** maak een tijdelijke tunnel met Cloudflare:
```
npx cloudflared tunnel --url http://localhost:3000
```
Deel de `https://...trycloudflare.com` link die verschijnt.

## Besturing
| Toets | Actie |
|---|---|
| WASD | lopen |
| Shift | sprinten |
| Spatie | springen |
| C | bukken |
| Linker muis | schieten |
| Rechter muis | richten (vizier) |
| R | herladen |
| 1-5 / scrollwiel | wapen of heal kiezen |
| E | oppakken / kist openen |
| G | laten vallen |
| Tab | scorebord |
| T / Enter | chat |
| Esc | menu |

Eerste tot 25 kills wint, daarna start automatisch een nieuwe ronde op de volgende map. Headshots doen veel meer schade.

## Loot, wapens en heals
Je begint met een **scopegeweer** (rechter muis = door de scope kijken, 4x zoom) en een pistool. Op de map liggen wapens, heals en kogels, en er staan gouden **kisten** (E = openen) met betere spullen. Wie doodgaat laat al zijn spullen vallen.
- **Wapens**: pistool, SMG, aanvalsgeweer, scopegeweer, shotgun en sluipschuttersgeweer (met vizier). Elk wapen bestaat in 5 zeldzaamheden: grijs, groen, blauw, paars en goud. Hoe zeldzamer, hoe meer schade en hoe sneller herladen.
- **Kogels**: licht (pistool, SMG), middel (geweer), hagel (shotgun) en zwaar (sniper).
- **Heals**: verband (+15 HP tot 75), EHBO-kit (helemaal vol), klein schild (+25 schild tot 50) en schilddrank (+50 schild tot 100). Kies het vakje en klik om het te gebruiken; je loopt dan langzamer en schade onderbreekt het.
- **Inventory**: 5 vakjes. Is alles vol, dan wissel je wat je vasthoudt met wat je oppakt.

## Maps
Neon Arena, Haven (dokken bij zonsondergang), Ruines (woestijntempel), Nachtstad (neon stad in de nacht) en **Groendal**: een enorme map van 400 x 400 m met heuvels, bos, een dorp met huizen waar je in kunt, een kerk, supermarkt, tankstation, boerderij en een meer. Op Groendal spring je uit de lucht. Klik in de lobby op de map om zelf te kiezen; na elke ronde gaat het spel naar de volgende.

## VR
Met een VR-bril (bijv. Meta Quest) open je **https://neonarena.ctx.cl/** in de browser van de bril en druk je op **🥽 VR**. PC-VR werkt in Chrome of Edge.
- Om je heen kijken: gewoon je hoofd draaien.
- Het geweer zit in je **rechterhand**; je richt door je hand te bewegen en schiet met de **trekker**. De controller trilt bij elk schot.
- **Linker stick** lopen (stick indrukken = sprinten), **rechter stick** links/rechts = draaien in stapjes.
- **A** springen, **B** herladen.
- **Rechter knijpknop** = oppakken / kist openen, **X** en **Y** (links) = volgend/vorig vakje.
- **Twee handen**: houd je linkerhand bij de voorkant van het geweer en druk de **linker knijpknop** in. Het geweer richt dan van je rechter- naar je linkerhand.
- **Bukken**: rechter stick omlaag (aan/uit), of ga gewoon echt door je knieen.
- Op je **linkerpols** zit een schermpje met HP, munitie en kills.

## Bots, dansjes, accounts en talen
- **Bots**: kies in de lobby 3, 6 of 10 bots en hoe moeilijk ze zijn. Ze lopen rond, zoeken je op en schieten terug.
- **Dansjes**: houd **B** ingedrukt, beweeg de muis naar een dansje en laat B los. Lopen of schieten stopt het dansen.
- **Accounts**: klik op INLOGGEN en maak een account met je e-mail en wachtwoord. Je munten, level, skins, outfits en dansjes worden online bewaard (Firebase) en je hebt ze op elke computer, ook op de GitHub Pages-site. Instellingen staan in `public/js/firebase-config.js` (niet geheim); de beveiligingsregels in `firestore.rules` zorgen dat iedereen alleen zijn eigen profiel kan zien en aanpassen.
- **Talen**: Nederlands, English, Deutsch en Español (⚙ instellingen).

## Lobby, locker en winkel
- **Spelen**: je personage staat op een podium met de huidige map erachter. Druk op **READY** om mee te doen.
- **Locker**: al je outfits, wapen-skins en je kleur. Ga met je muis over iets om het te passen, klik om het aan te trekken.
- **Winkel**: elke dag nieuwe items die je met munten koopt, plus kisten.
- Munten verdien je met kills, headshots, rondes en de dagelijkse beloning. Er kan geen echt geld in.

## Modellen aanpassen
Pas `blender/build_assets.py` (wapen, speler, Neon Arena) of `blender/maps_extra.py` (de andere maps) aan en draai `npm run models` (Blender 5.3 nodig). De nieuwe `.glb` bestanden en `maps.json` (spawnpunten) komen in `public/assets/`.
- Objecten in de map met naam `col_...` zijn muren/vloer waar je tegenaan botst.
- `deco_...` is alleen decoratie, `lamp_...` zijn lichtpanelen.

## Graphics-niveaus
Laag / Middel / Hoog / Ultra in het menu. Ultra zet ook ambient occlusion (GTAO) aan. Loopt het traag? Kies een lager niveau.
