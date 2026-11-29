// Vertalingen. t('sleutel', {var}) geeft de tekst in de gekozen taal.
export const LANGS = { nl: 'Nederlands', en: 'English', de: 'Deutsch', es: 'Español' };
export let lang = LANGS[localStorage.getItem('na_lang')] ? localStorage.getItem('na_lang') : 'nl';
export function setLang(l) { localStorage.setItem('na_lang', l); location.reload(); }

const D = {
  // ---- lobby
  play: ['SPELEN', 'PLAY', 'SPIELEN', 'JUGAR'],
  locker: ['LOCKER', 'LOCKER', 'SPIND', 'TAQUILLA'],
  shop: ['WINKEL', 'SHOP', 'SHOP', 'TIENDA'],
  yourName: ['Jouw naam', 'Your name', 'Dein Name', 'Tu nombre'],
  namePh: ['Naam', 'Name', 'Name', 'Nombre'],
  currentMap: ['HUIDIGE MAP · KLIK OM TE KIEZEN', 'CURRENT MAP · CLICK TO CHOOSE', 'AKTUELLE KARTE · KLICKEN ZUM WÄHLEN', 'MAPA ACTUAL · CLIC PARA ELEGIR'],
  bots: ['Bots', 'Bots', 'Bots', 'Bots'],
  botsOff: ['Uit', 'Off', 'Aus', 'No'],
  diff0: ['Makkelijk', 'Easy', 'Leicht', 'Fácil'],
  diff1: ['Normaal', 'Normal', 'Normal', 'Normal'],
  diff2: ['Moeilijk', 'Hard', 'Schwer', 'Difícil'],
  nobody: ['Nog niemand in de arena, wees de eerste!', 'Nobody in the arena yet, be the first!', 'Noch niemand in der Arena, sei der Erste!', '¡Aún no hay nadie, sé el primero!'],
  inArena: ['{n} speler(s) in de arena', '{n} player(s) in the arena', '{n} Spieler in der Arena', '{n} jugador(es) en la arena'],
  invite: ['Vrienden op dezelfde wifi gaan naar', 'Friends on the same wifi go to', 'Freunde im selben WLAN öffnen', 'Amigos en el mismo wifi van a'],
  controls: ['<b>WASD</b> lopen · <b>Shift</b> sprinten · <b>Spatie</b> springen · <b>C</b> bukken<br><b>Linker muis</b> schieten · <b>Rechter muis</b> richten · <b>R</b> herladen<br><b>B</b> dansen · <b>Tab</b> scorebord · <b>T</b> chat · <b>Esc</b> lobby',
    '<b>WASD</b> move · <b>Shift</b> sprint · <b>Space</b> jump · <b>C</b> crouch<br><b>Left mouse</b> shoot · <b>Right mouse</b> aim · <b>R</b> reload<br><b>B</b> dance · <b>Tab</b> scores · <b>T</b> chat · <b>Esc</b> lobby',
    '<b>WASD</b> laufen · <b>Shift</b> sprinten · <b>Leertaste</b> springen · <b>C</b> ducken<br><b>Linke Maus</b> schießen · <b>Rechte Maus</b> zielen · <b>R</b> nachladen<br><b>B</b> tanzen · <b>Tab</b> Punkte · <b>T</b> Chat · <b>Esc</b> Lobby',
    '<b>WASD</b> mover · <b>Shift</b> correr · <b>Espacio</b> saltar · <b>C</b> agacharse<br><b>Clic izq.</b> disparar · <b>Clic der.</b> apuntar · <b>R</b> recargar<br><b>B</b> bailar · <b>Tab</b> puntos · <b>T</b> chat · <b>Esc</b> lobby'],
  offlineNote: ['Je speelt de online demo: alleen jij tegen bots. Met vrienden spelen? Download het spel van GitHub en start de server (start.bat).',
    'You are playing the online demo: just you against bots. Play with friends? Download the game from GitHub and start the server (start.bat).',
    'Du spielst die Online-Demo: nur du gegen Bots. Mit Freunden spielen? Lade das Spiel von GitHub und starte den Server (start.bat).',
    'Estás jugando la demo online: solo tú contra bots. ¿Con amigos? Descarga el juego de GitHub e inicia el servidor (start.bat).'],
  ready: ['READY', 'READY', 'BEREIT', 'LISTO'],
  continue: ['VERDER', 'CONTINUE', 'WEITER', 'SEGUIR'],
  connecting: ['Verbinden…', 'Connecting…', 'Verbinde…', 'Conectando…'],
  noConnect: ['Kan niet verbinden met de server', 'Cannot connect to the server', 'Keine Verbindung zum Server', 'No se puede conectar al servidor'],
  lostConnect: ['Verbinding met server verbroken. Herlaad de pagina.', 'Lost connection to the server. Reload the page.', 'Verbindung verloren. Seite neu laden.', 'Conexión perdida. Recarga la página.'],
  chooseMap: ['KIES EEN MAP', 'CHOOSE A MAP', 'KARTE WÄHLEN', 'ELIGE UN MAPA'],
  mapNote: ['Iedereen op deze server speelt dan op die map.', 'Everyone on this server will play on that map.', 'Alle auf diesem Server spielen dann diese Karte.', 'Todos en este servidor jugarán en ese mapa.'],
  map_arena: ['Neon arena met een toren in het midden', 'Neon arena with a tower in the middle', 'Neon-Arena mit Turm in der Mitte', 'Arena neón con una torre en el centro'],
  map_haven: ['Containerhaven bij zonsondergang', 'Container port at sunset', 'Containerhafen bei Sonnenuntergang', 'Puerto de contenedores al atardecer'],
  map_ruins: ['Woestijntempel met piramide', 'Desert temple with a pyramid', 'Wüstentempel mit Pyramide', 'Templo del desierto con pirámide'],
  map_city: ['Neon stad in de nacht', 'Neon city at night', 'Neonstadt bei Nacht', 'Ciudad neón de noche'],
  map_valley: ['ENORM: dorp, bossen, boerderij en meer. Je springt uit de lucht!', 'HUGE: village, forests, farm and lake. You drop from the sky!', 'RIESIG: Dorf, Wälder, Bauernhof und See. Du springst vom Himmel!', 'ENORME: pueblo, bosques, granja y lago. ¡Caes del cielo!'],
  big: ['GROOT', 'BIG', 'GROSS', 'GRANDE'],
  settings: ['INSTELLINGEN', 'SETTINGS', 'EINSTELLUNGEN', 'AJUSTES'],
  graphics: ['Graphics', 'Graphics', 'Grafik', 'Gráficos'],
  q0: ['Laag', 'Low', 'Niedrig', 'Bajo'], q1: ['Middel', 'Medium', 'Mittel', 'Medio'], q2: ['Hoog', 'High', 'Hoch', 'Alto'], q3: ['Ultra', 'Ultra', 'Ultra', 'Ultra'],
  sens: ['Gevoeligheid muis', 'Mouse sensitivity', 'Mausempfindlichkeit', 'Sensibilidad del ratón'],
  volume: ['Volume', 'Volume', 'Lautstärke', 'Volumen'],
  language: ['Taal', 'Language', 'Sprache', 'Idioma'],
  done: ['KLAAR', 'DONE', 'FERTIG', 'LISTO'],
  // ---- account
  login: ['INLOGGEN', 'LOG IN', 'ANMELDEN', 'ENTRAR'],
  logout: ['Uitloggen', 'Log out', 'Abmelden', 'Salir'],
  account: ['ACCOUNT', 'ACCOUNT', 'KONTO', 'CUENTA'],
  accNote: ['Met een account bewaart deze server je munten, level en skins. Log op een andere computer in om ze terug te krijgen.', 'With an account this server keeps your coins, level and skins. Log in on another computer to get them back.', 'Mit einem Konto speichert dieser Server Münzen, Level und Skins. Melde dich an einem anderen PC an, um sie zurückzubekommen.', 'Con una cuenta este servidor guarda tus monedas, nivel y skins. Entra en otro ordenador para recuperarlos.'],
  accName: ['Accountnaam', 'Account name', 'Kontoname', 'Nombre de cuenta'],
  password: ['Wachtwoord', 'Password', 'Passwort', 'Contraseña'],
  doLogin: ['INLOGGEN', 'LOG IN', 'ANMELDEN', 'ENTRAR'],
  doRegister: ['ACCOUNT MAKEN', 'CREATE ACCOUNT', 'KONTO ERSTELLEN', 'CREAR CUENTA'],
  pwWarn: ['Gebruik niet hetzelfde wachtwoord als voor andere sites.', 'Do not reuse a password from other sites.', 'Nutze kein Passwort von anderen Seiten.', 'No uses una contraseña de otros sitios.'],
  loggedIn: ['Ingelogd als {u}', 'Logged in as {u}', 'Angemeldet als {u}', 'Conectado como {u}'],
  // ---- locker / winkel
  outfits: ['OUTFITS', 'OUTFITS', 'OUTFITS', 'TRAJES'],
  weapon: ['WAPEN', 'WEAPON', 'WAFFE', 'ARMA'],
  dances: ['DANSJES', 'DANCES', 'TÄNZE', 'BAILES'],
  color: ['KLEUR', 'COLOR', 'FARBE', 'COLOR'],
  yourColor: ['Jouw kleur (zien anderen op je pak en naam)', 'Your color (others see it on your suit and name)', 'Deine Farbe (auf Anzug und Name sichtbar)', 'Tu color (los demás lo ven en tu traje y nombre)'],
  lockerHint: ['Ga met je muis over een item om het te passen, klik om het aan te trekken. Sleep je personage om hem te draaien.', 'Hover an item to try it on, click to equip. Drag your character to rotate.', 'Fahre über ein Item zum Anprobieren, klicke zum Ausrüsten. Ziehe die Figur zum Drehen.', 'Pasa el ratón para probar, haz clic para equipar. Arrastra el personaje para girarlo.'],
  collected: ['{a} / {b} verzameld', '{a} / {b} collected', '{a} / {b} gesammelt', '{a} / {b} conseguidos'],
  notOwned: ['Nog niet in bezit: haal hem uit een kist of de winkel', 'Not owned yet: get it from a crate or the shop', 'Noch nicht im Besitz: aus Kiste oder Shop holen', 'Aún no lo tienes: consíguelo en un cofre o la tienda'],
  dailyShop: ['DAGELIJKSE WINKEL', 'DAILY SHOP', 'TÄGLICHER SHOP', 'TIENDA DIARIA'],
  newItems: ['Nieuwe items over {t}', 'New items in {t}', 'Neue Items in {t}', 'Nuevos objetos en {t}'],
  crates: ['KISTEN', 'CRATES', 'KISTEN', 'COFRES'],
  fine: ['Munten verdien je alleen door te spelen. Er kan geen echt geld in.', 'You only earn coins by playing. No real money can be used.', 'Münzen gibt es nur durchs Spielen. Kein echtes Geld möglich.', 'Las monedas solo se ganan jugando. No se usa dinero real.'],
  owned: ['IN BEZIT', 'OWNED', 'IM BESITZ', 'TUYO'],
  free: ['GRATIS', 'FREE', 'GRATIS', 'GRATIS'],
  bought: ['Gekocht: {n}', 'Bought: {n}', 'Gekauft: {n}', 'Comprado: {n}'],
  equip: ['AANTREKKEN', 'EQUIP', 'AUSRÜSTEN', 'EQUIPAR'],
  again: ['NOG EEN KEER', 'AGAIN', 'NOCHMAL', 'OTRA VEZ'],
  tooPoor: ['TE WEINIG MUNTEN', 'NOT ENOUGH COINS', 'ZU WENIG MÜNZEN', 'MONEDAS INSUFICIENTES'],
  dup: ['Heb je al! Omgezet in <b>+{n}</b>', 'Already owned! Turned into <b>+{n}</b>', 'Schon vorhanden! Umgewandelt in <b>+{n}</b>', '¡Ya lo tienes! Convertido en <b>+{n}</b>'],
  isNew: ['NIEUW! Hij staat nu in je locker.', 'NEW! It is now in your locker.', 'NEU! Jetzt in deinem Spind.', '¡NUEVO! Ya está en tu taquilla.'],
  daily: ['🔥 <b>Dag {d} op rij!</b> +{n}', '🔥 <b>Day {d} in a row!</b> +{n}', '🔥 <b>Tag {d} in Folge!</b> +{n}', '🔥 <b>¡Día {d} seguido!</b> +{n}'],
  dailyMore: ['Kom morgen terug voor meer.', 'Come back tomorrow for more.', 'Komm morgen wieder für mehr.', 'Vuelve mañana para más.'],
  freeCrate: [' en een gratis kist', ' and a free crate', ' und eine Gratis-Kiste', ' y un cofre gratis'],
  kOutfit: ['Outfit', 'Outfit', 'Outfit', 'Traje'], kWrap: ['Wapen-skin', 'Weapon skin', 'Waffen-Skin', 'Skin de arma'], kEmote: ['Dansje', 'Dance', 'Tanz', 'Baile'],
  r0: ['Gewoon', 'Common', 'Gewöhnlich', 'Común'], r1: ['Zeldzaam', 'Rare', 'Selten', 'Raro'], r2: ['Episch', 'Epic', 'Episch', 'Épico'], r3: ['Legendarisch', 'Legendary', 'Legendär', 'Legendario'], r4: ['Mythisch', 'Mythic', 'Mythisch', 'Mítico'],
  crateStd: ['Standaard kist', 'Standard crate', 'Standardkiste', 'Cofre estándar'], crateElite: ['Elite kist', 'Elite crate', 'Elitekiste', 'Cofre élite'],
  // ---- in het spel
  kill: ['Kill', 'Kill', 'Kill', 'Baja'], headshot: ['Headshot', 'Headshot', 'Kopfschuss', 'Tiro a la cabeza'],
  roundWon: ['Ronde gewonnen', 'Round won', 'Runde gewonnen', 'Ronda ganada'], roundPlayed: ['Ronde gespeeld', 'Round played', 'Runde gespielt', 'Ronda jugada'],
  levelUp: ['LEVEL {n}!', 'LEVEL {n}!', 'LEVEL {n}!', '¡NIVEL {n}!'], levelGift: ['+1 gratis kist · +100', '+1 free crate · +100', '+1 Gratis-Kiste · +100', '+1 cofre gratis · +100'],
  eliminated: ['UITGESCHAKELD', 'ELIMINATED', 'AUSGESCHALTET', 'ELIMINADO'],
  respawnIn: ['Respawn in', 'Respawn in', 'Respawn in', 'Reaparición en'],
  by: ['door', 'by', 'von', 'por'],
  youWin: ['JIJ WINT!', 'YOU WIN!', 'DU GEWINNST!', '¡GANASTE!'], wins: ['{n} WINT!', '{n} WINS!', '{n} GEWINNT!', '¡{n} GANA!'],
  nextMap: ['Volgende map: {m}', 'Next map: {m}', 'Nächste Karte: {m}', 'Siguiente mapa: {m}'],
  newRound: ['Nieuwe ronde op {m}!', 'New round on {m}!', 'Neue Runde auf {m}!', '¡Nueva ronda en {m}!'],
  firstTo: ['EERSTE TOT {n} KILLS WINT', 'FIRST TO {n} KILLS WINS', 'WER ZUERST {n} KILLS HAT, GEWINNT', 'GANA EL PRIMERO EN {n} BAJAS'],
  you: ['Jij', 'You', 'Du', 'Tú'],
  playersN: ['{n} spelers', '{n} players', '{n} Spieler', '{n} jugadores'],
  scoreboard: ['SCOREBORD', 'SCOREBOARD', 'PUNKTE', 'PUNTUACIÓN'],
  player: ['Speler', 'Player', 'Spieler', 'Jugador'],
  freefall: ['VRIJE VAL · {h} m · stuur met WASD', 'FREEFALL · {h} m · steer with WASD', 'FREIER FALL · {h} m · lenke mit WASD', 'CAÍDA LIBRE · {h} m · dirige con WASD'],
  glider: ['GLIJDER OPEN · {h} m', 'GLIDER OPEN · {h} m', 'GLEITER OFFEN · {h} m', 'PLANEADOR ABIERTO · {h} m'],
  chatPh: ['Typ een bericht... (Enter)', 'Type a message... (Enter)', 'Nachricht... (Enter)', 'Escribe un mensaje... (Enter)'],
  reload: ['R  HERLADEN', 'R  RELOAD', 'R  NACHLADEN', 'R  RECARGAR'],
  joinedMsg: ['{n} doet mee!', '{n} joined!', '{n} ist dabei!', '¡{n} se unió!'],
  leftMsg: ['{n} is weggegaan', '{n} left', '{n} ist gegangen', '{n} se fue'],
  mapChosen: ['{n} koos de map {m}', '{n} chose the map {m}', '{n} hat die Karte {m} gewählt', '{n} eligió el mapa {m}'],
  clickLock: ['Klik in het scherm om de muis vast te zetten · Esc = menu', 'Click the screen to lock the mouse · Esc = menu', 'Klicke ins Bild, um die Maus zu fangen · Esc = Menü', 'Haz clic para fijar el ratón · Esc = menú'],
  lockHelp: ['Werkt het niet? Open <b>{o}</b> in Chrome of Edge.', 'Not working? Open <b>{o}</b> in Chrome or Edge.', 'Klappt nicht? Öffne <b>{o}</b> in Chrome oder Edge.', '¿No funciona? Abre <b>{o}</b> en Chrome o Edge.'],
  lockNo: ['Muis vastzetten kan niet in dit venster.<br>Open <b>{o}</b> in Chrome of Edge.', 'Mouse lock is not possible in this window.<br>Open <b>{o}</b> in Chrome or Edge.', 'Maus fangen geht in diesem Fenster nicht.<br>Öffne <b>{o}</b> in Chrome oder Edge.', 'No se puede fijar el ratón aquí.<br>Abre <b>{o}</b> en Chrome o Edge.'],
  danceWheel: ['Beweeg de muis en laat B los', 'Move the mouse and release B', 'Maus bewegen und B loslassen', 'Mueve el ratón y suelta B'],
};
const IDX = { nl: 0, en: 1, de: 2, es: 3 };

export function t(key, vars) {
  const row = D[key];
  let s = row ? (row[IDX[lang]] ?? row[0]) : key;
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(vars[k]);
  return s;
}
// alle elementen met data-i18n="sleutel" (tekst) of data-i18n-html / data-i18n-ph invullen
export function applyI18n(root = document) {
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-html]')) el.innerHTML = t(el.dataset.i18nHtml);
  for (const el of root.querySelectorAll('[data-i18n-ph]')) el.placeholder = t(el.dataset.i18nPh);
}
