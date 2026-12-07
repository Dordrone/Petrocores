'use strict';
// Moteur de jeu Pétrocores. Aucun texte de scénario ici : tout vient de l'episode.json.
// Sans paramètre : accueil, un bouton par village (villages.json).
// ?episode=saint-genies lit ../scenario/saint-genies/episode.json ; ?episode=demo : demo-episode.json.
// ?debug=1 affiche les erreurs de l'épisode et le bouton « je suis arrivé » en permanence.

const LANGUES = ['fr', 'en', 'es'];
const VOIX_LANG = { fr: 'fr-FR', en: 'en-US', es: 'es-ES' };   // comme Sentia (validé terrain)
const VOIX_VITESSE = 0.96, VOIX_HAUTEUR = 1;
// Réglages GPS, à ajuster après les tests au village.
const RAYON_DEFAUT = 10;          // m : l'épisode peut le changer par étape avec "rayon_m"
const ACCURACY_DECLENCHE = 15;    // m : au-delà, la position ne peut pas déclencher l'arrivée
const ACCURACY_MAX = 50;          // m : au-delà, on n'affiche plus de distance
const ACCURACY_EXACTE = 100;      // m : au-delà, la position exacte est sans doute désactivée
const EXACTE_ATTENTE_MS = 15000;  // durée au-delà de ACCURACY_EXACTE avant d'afficher le conseil
const CONFIRMATIONS = 2;          // positions fiables consécutives dans le cercle
const ROUGE_ALERTE = '#e0201b';   // flèche et carte quand le joueur est dans une zone à éviter
const ACCURACY_ZONE = 30;         // m : au-delà, une position ne compte ni pour le point de passage ni pour la zone à éviter (07/12)
const LISSAGE_NB = 3;             // positions fiables moyennées (poids 1/précision²)
const LISSAGE_AGE_MS = 10000;     // positions plus anciennes exclues de la moyenne
const SECOURS_DISTANCE_M = 25;    // proche du lieu mais GPS imprécis → bouton de secours
const GPS_MUET_MS = 20000;        // pas de position assez précise depuis 20 s → bouton de secours
const TRAJET_LONG_MS = 180000;    // 3 min sur un trajet (étapes à 50–150 m) → bouton de secours
// Réglages du son et de la vidéo.
const VOIX_ATTENTE_MS = 1000;     // attente maximale du chargement des voix
const LECTURE_ATTENTE_MS = 1500;  // lecture automatique pas démarrée → le bouton clignote
const SOUS_TITRES_VIDEOS = true;  // false coupe les sous-titres si les .vtt ne collent plus aux vidéos
// Panneau de la vidéo de bienvenue : le joueur doit voir le même décor que la vidéo.
const RAYON_BIENVENUE = 5;        // m, si "bienvenue_lieu" ne donne pas "rayon_m"
const ACCURACY_BIENVENUE = 8;     // m, si "bienvenue_lieu" ne donne pas "precision_m"
const SECOURS_PANNEAU_M = 15;     // à moins de 15 m…
// 18/11 soir : « Je suis devant le panneau » et « Aller à une étape » ne sont plus pour tout le monde :
// seulement en mode testeur (code « Testeur » créé dans l'admin) ou en ?debug=1.
const panneauToujours = () => DEBUG || estTesteur();
const SECOURS_PANNEAU_MS = 15000; // …depuis 15 s sans déclenchement → « Je suis devant le panneau »
// 07/11 : sceau de fin selon les pénalités (secondes) : 0 = or, ≤ 10 min = argent, ≤ 20 min = bronze, au-delà = bois.
const SCEAUX = [[0, 'or'], [600, 'argent'], [1200, 'bronze'], [Infinity, 'bois']];
function sceauGagne(pen) { return SCEAUX.find(([max]) => (pen || 0) <= max)[1]; }
const PENALITE_INDICE_S = 120;
const PENALITE_SOLUTION_S = 300;
const CACHE_MEDIA = 'petrocores-media';

const UI = {
  chargement: { fr: 'Chargement…', en: 'Loading…', es: 'Cargando…' },
  erreurEpisode: { fr: "Impossible de charger l'épisode. Vérifiez votre connexion.", en: 'Could not load the episode. Check your connection.', es: 'No se pudo cargar el episodio. Compruebe su conexión.' },
  duree: { fr: 'Durée', en: 'Duration', es: 'Duración' },
  equipe: { fr: "Nom de l'équipe", en: 'Team name', es: 'Nombre del equipo' },
  code: { fr: "Code d'accès", en: 'Access code', es: 'Código de acceso' },
  codeFaux: { fr: 'Code incorrect.', en: 'Wrong code.', es: 'Código incorrecto.' },
  equipeVide: { fr: "Donnez un nom à votre équipe.", en: 'Give your team a name.', es: 'Ponga un nombre a su equipo.' },
  commencer: { fr: 'Commencer', en: 'Start', es: 'Empezar' },
  reprendre: { fr: 'Reprendre la partie', en: 'Resume the game', es: 'Reanudar la partida' },
  nouvelle: { fr: 'Nouvelle partie', en: 'New game', es: 'Nueva partida' },
  nouvelleConfirme: { fr: 'Effacer la partie en cours et recommencer ?', en: 'Erase the current game and start again?', es: '¿Borrar la partida en curso y empezar de nuevo?' },
  oui: { fr: 'Oui', en: 'Yes', es: 'Sí' },
  non: { fr: 'Non', en: 'No', es: 'No' },
  horsLigne: { fr: 'Préparation hors-ligne', en: 'Preparing for offline use', es: 'Preparando el modo sin conexión' },
  horsLignePret: { fr: '✓ Prêt à jouer sans réseau', en: '✓ Ready to play without network', es: '✓ Listo para jugar sin red' },
  horsLigneKo: { fr: 'Fichiers manquants : gardez du réseau pendant le jeu.', en: 'Some files are missing: keep a network connection while playing.', es: 'Faltan archivos: mantenga la conexión durante el juego.' },
  installer: { fr: "📲 Installer l'application", en: '📲 Install the app', es: '📲 Instalar la aplicación' },
  installerIos: { fr: "Sur iPhone : bouton Partager, puis « Sur l'écran d'accueil ».", en: 'On iPhone: tap Share, then “Add to Home Screen”.', es: 'En iPhone: botón Compartir y luego «Añadir a pantalla de inicio».' },
  etape: { fr: 'Étape', en: 'Step', es: 'Etapa' },
  enigmeFinale: { fr: 'Énigme finale', en: 'Final riddle', es: 'Enigma final' },
  choisirVariante: { fr: 'Comment voulez-vous jouer cette étape ?', en: 'How do you want to play this step?', es: '¿Cómo quiere jugar esta etapa?' },
  direction: { fr: 'Direction : {n}', en: 'Heading for: {n}', es: 'Dirección: {n}' },
  lieuEnigme: { fr: "le lieu de l'énigme", en: 'the place of the riddle', es: 'el lugar del enigma' },
  rendezVous: { fr: 'Rendez-vous à ce lieu', en: 'Go to this place', es: 'Vaya a este lugar' },
  silence: { fr: '🤫 Par respect pour ce lieu de culte, Frère Aymeric se tait ici. Lisez l\'énigme en silence.', en: '🤫 Out of respect for this place of worship, Brother Aymeric stays silent here. Read the riddle quietly.', es: '🤫 Por respeto a este lugar de culto, Fray Aymeric guarda silencio aquí. Leed el enigma en silencio.' },
  ecranAllume: { fr: "Gardez l'écran allumé : téléphone verrouillé, le GPS s'arrête.", en: 'Keep the screen on: when the phone locks, GPS stops.', es: 'Mantenga la pantalla encendida: con el teléfono bloqueado, el GPS se detiene.' },
  gpsAttente: { fr: 'Recherche du GPS…', en: 'Looking for GPS…', es: 'Buscando el GPS…' },
  gpsOk: { fr: 'Précision ± {n} m', en: 'Accuracy ± {n} m', es: 'Precisión ± {n} m' },
  gpsFaible: { fr: 'Position approximative (précision ± {n} m)', en: 'Approximate position (accuracy ± {n} m)', es: 'Posición aproximada (precisión ± {n} m)' },
  gpsExact: { fr: 'Activez la position exacte pour votre navigateur (iPhone : Réglages > Chrome ou Safari > Position > Position exacte ; Android : autorisations de Chrome > Position > Position exacte).', en: 'Turn on precise location for your browser (iPhone: Settings > Chrome or Safari > Location > Precise Location; Android: Chrome permissions > Location > Use precise location).', es: 'Active la ubicación exacta para su navegador (iPhone: Ajustes > Chrome o Safari > Ubicación > Ubicación exacta; Android: permisos de Chrome > Ubicación > Usar ubicación exacta).' },
  gpsRefuse: { fr: 'GPS refusé : autorisez la position, ou utilisez le bouton ci-dessous.', en: 'GPS denied: allow location, or use the button below.', es: 'GPS denegado: autorice la ubicación o use el botón de abajo.' },
  gpsAbsent: { fr: 'GPS indisponible : utilisez le bouton ci-dessous.', en: 'GPS unavailable: use the button below.', es: 'GPS no disponible: use el botón de abajo.' },
  arrive: { fr: 'Je suis arrivé', en: 'I have arrived', es: 'He llegado' },
  ecouter: { fr: '🔊 Écouter', en: '🔊 Listen', es: '🔊 Escuchar' },
  ecouterNarrateur: { fr: '▶ Écouter {n}', en: '▶ Listen to {n}', es: '▶ Escuchar a {n}' },
  votreReponse: { fr: 'Votre réponse', en: 'Your answer', es: 'Su respuesta' },
  valider: { fr: 'Valider', en: 'Submit', es: 'Validar' },
  trouve: { fr: 'Trouvé !', en: 'Found it!', es: '¡Encontrado!' },
  continuer: { fr: 'Continuer', en: 'Continue', es: 'Continuar' },
  faux: { fr: 'Ce n\'est pas ça. Cherchez encore !', en: 'Not quite. Keep looking!', es: 'No es eso. ¡Siga buscando!' },
  indice: { fr: 'Indice ({n}/{t}) · +{p}', en: 'Hint ({n}/{t}) · +{p}', es: 'Pista ({n}/{t}) · +{p}' },
  solution: { fr: 'Voir la réponse · +{p}', en: 'Show the answer · +{p}', es: 'Ver la respuesta · +{p}' },
  solutionConfirme: { fr: 'Voir la réponse ? {p} seront ajoutées au chrono.', en: 'Show the answer? {p} will be added to your time.', es: '¿Ver la respuesta? Se añadirán {p} al crono.' },
  etaitReponse: { fr: 'La réponse était : {r}', en: 'The answer was: {r}', es: 'La respuesta era: {r}' },
  bravo: { fr: 'Bien joué !', en: 'Well done!', es: '¡Bien hecho!' },
  fragment: { fr: 'Fragment obtenu', en: 'Fragment found', es: 'Fragmento obtenido' },
  suivante: { fr: 'Étape suivante', en: 'Next step', es: 'Siguiente etapa' },
  versFinale: { fr: "Vers l'énigme finale", en: 'On to the final riddle', es: 'Hacia el enigma final' },
  terminer: { fr: 'Terminer', en: 'Finish', es: 'Terminar' },
  sceau_or: { fr: "Sceau d'or", en: 'Gold seal', es: 'Sello de oro' },
  sceau_argent: { fr: "Sceau d'argent", en: 'Silver seal', es: 'Sello de plata' },
  sceau_bronze: { fr: 'Sceau de bronze', en: 'Bronze seal', es: 'Sello de bronce' },
  sceau_bois: { fr: 'Sceau de bois', en: 'Wooden seal', es: 'Sello de madera' },
  sceauMot_or: { fr: "Sans la moindre aide ! Vous méritez le sceau d'or des Templiers.", en: 'Without any help! You deserve the Templars’ gold seal.', es: '¡Sin ninguna ayuda! Merecéis el sello de oro de los templarios.' },
  sceauMot_argent: { fr: "Un peu d'aide, mais un vrai courage : voici le sceau d'argent.", en: 'A little help, but true courage: here is the silver seal.', es: 'Un poco de ayuda, pero verdadero valor: aquí tenéis el sello de plata.' },
  sceauMot_bronze: { fr: 'Le chemin fut long, mais vous êtes allés au bout : le sceau de bronze est à vous.', en: 'The road was long, but you made it to the end: the bronze seal is yours.', es: 'El camino fue largo, pero llegasteis al final: el sello de bronce es vuestro.' },
  sceauMot_bois: { fr: "Même le plus humble des frères reçoit un sceau : celui de bois. Revenez tenter l'or !", en: 'Even the humblest brother receives a seal: the wooden one. Come back and try for gold!', es: 'Hasta el más humilde de los hermanos recibe un sello: el de madera. ¡Volved a intentar el oro!' },
  victoire: { fr: 'Mission accomplie !', en: 'Mission accomplished!', es: '¡Misión cumplida!' },
  // 14/11 : parchemin d'honneur (textes validés, CONSIGNES_PARCHEMIN_14-11).
  nomsTitre: { fr: 'Vos noms dans la légende', en: 'Your names in the legend', es: 'Vuestros nombres en la leyenda' },
  nomsExplication: { fr: "Avant de vous livrer mon secret, je veux graver vos noms sur le parchemin d'honneur de l'Ordre. Inscrivez les prénoms de votre compagnie.", en: "Before I reveal my secret, I wish to engrave your names on the Order's parchment of honour. Write the first names of your company.", es: 'Antes de revelaros mi secreto, quiero grabar vuestros nombres en el pergamino de honor de la Orden. Escribid los nombres de vuestra compañía.' },
  nomsChamp: { fr: 'Prénom {n}', en: 'Name {n}', es: 'Nombre {n}' },
  nomsSceller: { fr: '✒️ Sceller le parchemin', en: '✒️ Seal the parchment', es: '✒️ Sellar el pergamino' },
  nomsModifier: { fr: '✏️ Modifier les noms', en: '✏️ Edit the names', es: '✏️ Cambiar los nombres' },
  nomsPrive: { fr: "Les prénoms restent sur ce téléphone : rien n'est envoyé.", en: 'The names stay on this phone: nothing is sent.', es: 'Los nombres se quedan en este teléfono: no se envía nada.' },
  parcheminEnregistrer: { fr: '💾 Enregistrer le parchemin', en: '💾 Save the parchment', es: '💾 Guardar el pergamino' },
  parcheminPartager: { fr: '📤 Partager', en: '📤 Share', es: '📤 Compartir' },
  parcheminTitre: { fr: "Parchemin d'honneur", en: 'Parchment of Honour', es: 'Pergamino de honor' },
  parcheminOrdre: { fr: "Ordre du Temple · Pétrocores", en: 'Order of the Temple · Pétrocores', es: 'Orden del Temple · Pétrocores' },
  parcheminIntro: { fr: 'Moi, Frère Aymeric, certifie que', en: 'I, Brother Aymeric, hereby certify that', es: 'Yo, Fray Aymeric, certifico que' },
  parcheminCompagnie: { fr: 'de la compagnie « {e} »', en: 'of the company “{e}”', es: 'de la compañía «{e}»' },
  parcheminExploit: { fr: 'ont mené à son terme la quête', en: 'have completed the quest', es: 'han llevado a término la búsqueda' },
  parcheminExploit1: { fr: 'a mené à son terme la quête', en: 'has completed the quest', es: 'ha llevado a término la búsqueda' },
  parcheminDate: { fr: 'le {d}, en {t}', en: 'on {d}, in {t}', es: 'el {d}, en {t}' },
  parcheminChemin: { fr: 'Le chemin de la compagnie', en: "The company's path", es: 'El camino de la compañía' },
  parcheminSigne: { fr: 'Frère Aymeric', en: 'Brother Aymeric', es: 'Fray Aymeric' },
  parcheminRole: { fr: 'chevalier du Temple', en: 'Knight of the Temple', es: 'caballero del Temple' },
  parcheminDevise: { fr: 'Non nobis, Domine, non nobis, sed nomini tuo da gloriam', en: 'Non nobis, Domine, non nobis, sed nomini tuo da gloriam', es: 'Non nobis, Domine, non nobis, sed nomini tuo da gloriam' },
  parcheminPartage: { fr: "Nous avons percé le secret de Frère Aymeric ! ⚜", en: "We uncovered Brother Aymeric's secret! ⚜", es: '¡Hemos desvelado el secreto de Fray Aymeric! ⚜' },
  tempsFinal: { fr: 'Temps de votre équipe', en: "Your team's time", es: 'Tiempo de su equipo' },
  dontPenalites: { fr: 'dont {p} de pénalités', en: 'including {p} of penalties', es: 'de los cuales {p} de penalización' },
  min: { fr: 'min', en: 'min', es: 'min' },
  toucherCommencer: { fr: 'Touchez pour commencer', en: 'Tap to begin', es: 'Toque para empezar' },
  passer: { fr: 'Passer', en: 'Skip', es: 'Saltar' },
  passerConfirme: { fr: 'Toucher encore pour passer', en: 'Tap again to skip', es: 'Toque otra vez para saltar' },
  revoirDebut: { fr: '↺ Revoir', en: '↺ Replay', es: '↺ Volver a ver' },
  allerEtape: { fr: 'Aller à une étape (test)', en: 'Go to a step (test)', es: 'Ir a una etapa (prueba)' },
  revoirIntro: { fr: "Revoir l'intro", en: 'Watch the intro again', es: 'Volver a ver la intro' },
  fermer: { fr: 'Fermer', en: 'Close', es: 'Cerrar' },
  erreurVillages: { fr: 'Impossible de charger la liste des villages. Vérifiez votre connexion.', en: 'Could not load the list of villages. Check your connection.', es: 'No se pudo cargar la lista de pueblos. Compruebe su conexión.' },
  episodeAbsent: { fr: "Ce village n'est pas encore prêt. Revenez bientôt !", en: 'This village is not ready yet. Come back soon!', es: 'Este pueblo aún no está listo. ¡Vuelva pronto!' },
  choisirVillage: { fr: 'Choisissez votre village', en: 'Choose your village', es: 'Elija su pueblo' },
  bientot: { fr: 'Bientôt', en: 'Coming soon', es: 'Próximamente' },
  retourVillages: { fr: '← Villages', en: '← Villages', es: '← Pueblos' },
  demo: { fr: 'Démo (test)', en: 'Demo (test)', es: 'Demo (prueba)' },
  vousEtesA: { fr: 'Vous êtes à {d}', en: 'You are {d} away', es: 'Está a {d}' },
  activerLocalisation: { fr: 'Activez la localisation pour voir la distance.', en: 'Turn on location to see the distance.', es: 'Active la ubicación para ver la distancia.' },
  rendezVousLieu: { fr: 'Rendez-vous : {l}', en: 'Meeting point: {l}', es: 'Punto de encuentro: {l}' },
  arriveParking: { fr: '✓ Vous êtes arrivés : {l}. Touchez « Commencer ».', en: '✓ You have arrived: {l}. Tap “Start”.', es: '✓ Ha llegado: {l}. Toque «Empezar».' },
  itineraire: { fr: '🧭 Itinéraire', en: '🧭 Directions', es: '🧭 Cómo llegar' },
  ouvrirAvec: { fr: 'Ouvrir avec :', en: 'Open with:', es: 'Abrir con:' },
  jaiUnCode: { fr: "🔑 J'ai un code", en: '🔑 I have a code', es: '🔑 Tengo un código' },
  gratuitInfo: { fr: 'Le début du jeu est gratuit. Un code ouvre la suite.', en: 'The start of the game is free. A code unlocks the rest.', es: 'El principio del juego es gratis. Un código abre el resto.' },
  codeTitre: { fr: 'Le jeu complet', en: 'The full game', es: 'El juego completo' },
  codeExplication: { fr: "La suite de l'aventure demande un code. Saisissez celui que vous avez reçu.", en: 'The rest of the adventure needs a code. Enter the one you received.', es: 'El resto de la aventura requiere un código. Introduzca el que ha recibido.' },
  codeChamp: { fr: 'Votre code', en: 'Your code', es: 'Su código' },
  codeVerifier: { fr: 'Valider le code', en: 'Check the code', es: 'Validar el código' },
  codeEnCours: { fr: 'Vérification…', en: 'Checking…', es: 'Comprobando…' },
  codeOk: { fr: '✓ Jeu complet débloqué', en: '✓ Full game unlocked', es: '✓ Juego completo desbloqueado' },
  code_inconnu: { fr: "Ce code n'existe pas. Vérifiez les lettres et les chiffres.", en: 'This code does not exist. Check the letters and digits.', es: 'Este código no existe. Compruebe las letras y las cifras.' },
  code_desactive: { fr: 'Ce code a été désactivé.', en: 'This code has been deactivated.', es: 'Este código ha sido desactivado.' },
  code_expire: { fr: 'Ce code a expiré.', en: 'This code has expired.', es: 'Este código ha caducado.' },
  code_episode: { fr: 'Ce code est prévu pour un autre village.', en: 'This code is for another village.', es: 'Este código es para otro pueblo.' },
  code_appareils: { fr: 'Ce code est déjà utilisé sur trop de téléphones.', en: 'This code is already in use on too many phones.', es: 'Este código ya se usa en demasiados teléfonos.' },
  code_reseau: { fr: 'Pas de connexion : il faut du réseau pour vérifier le code (une seule fois).', en: 'No connection: a network is needed to check the code (only once).', es: 'Sin conexión: hace falta red para comprobar el código (solo una vez).' },
  // 18/11 règle « jour J » (CONSIGNES_TARIF_ACTIVATION_18-11, Claude chat)
  code_utilise: { fr: "Ce code a été utilisé le {d} : il n'est plus valable.", en: 'This code was used on {d}: it is no longer valid.', es: 'Este código se usó el {d}: ya no es válido.' },
  code_horszone: { fr: "Votre code s'activera sur place, à Saint-Geniès.", en: 'Your code will activate on site, in Saint-Geniès.', es: 'Vuestro código se activará allí mismo, en Saint-Geniès.' },
  // Code 18/11, relus par Claude chat le 19/11.
  code_position: { fr: "Le code s'active sur place : autorisez la position du téléphone, puis validez à nouveau.", en: 'The code activates on site: allow the phone to use your location, then check it again.', es: 'El código se activa allí mismo: permitid la ubicación del teléfono y volved a validarlo.' },
  code_cle: { fr: "Code accepté, mais le jeu n'a pas pu s'ouvrir. Contactez l'organisateur.", en: 'Code accepted, but the game could not be opened. Contact the organiser.', es: 'Código aceptado, pero el juego no se pudo abrir. Contactad con el organizador.' },
  // 18/11 soir : mode testeur (Code), relus par Claude chat le 19/11.
  testeurTitre: { fr: '🐞 Mode testeur', en: '🐞 Tester mode', es: '🐞 Modo probador' },
  testeurExplication: { fr: "Entrez le code testeur que Gonzalo vous a donné. Il marche 15 jours, partout : vous pourrez avancer sans GPS (« Je suis devant le panneau ») et signaler chaque problème.", en: 'Enter the tester code Gonzalo gave you. It works for 15 days, anywhere: you can move on without GPS (“I am in front of the sign”) and report every problem.', es: 'Introducid el código de probador que os dio Gonzalo. Funciona 15 días, en cualquier sitio: podréis avanzar sin GPS («Estoy delante del panel») y señalar cada problema.' },
  testeurOk: { fr: '✓ Mode testeur activé', en: '✓ Tester mode on', es: '✓ Modo probador activado' },
  testeurPasCode: { fr: "Ce code n'est pas un code testeur : le jeu est ouvert, mais sans les outils de test.", en: 'This is not a tester code: the game is unlocked, but without the testing tools.', es: 'Este código no es de probador: el juego está abierto, pero sin las herramientas de prueba.' },
  bugBouton: { fr: '🐞 Signaler un problème', en: '🐞 Report a problem', es: '🐞 Informar de un problema' },
  bugAide: { fr: "Décrivez ce qui ne va pas (texte, voix, photo, GPS, énigme…). L'étape, la langue et le téléphone sont ajoutés tout seuls.", en: 'Describe what is wrong (text, voice, photo, GPS, puzzle…). The step, language and phone are added automatically.', es: 'Describid lo que falla (texto, voz, foto, GPS, enigma…). La etapa, el idioma y el teléfono se añaden solos.' },
  bugEnvoyer: { fr: 'Envoyer', en: 'Send', es: 'Enviar' },
  bugMerci: { fr: '✓ Merci, problème envoyé', en: '✓ Thank you, problem sent', es: '✓ Gracias, problema enviado' },
  bugErreur: { fr: "Pas envoyé (réseau ?). Votre texte est gardé : réessayez.", en: 'Not sent (network?). Your text is kept: try again.', es: 'No enviado (¿red?). Vuestro texto se conserva: volved a intentarlo.' },
  plansApple: { fr: 'Plans (Apple)', en: 'Apple Maps', es: 'Mapas (Apple)' },
  bienvenue: { fr: 'Bienvenue', en: 'Welcome', es: 'Bienvenida' },
  suivezMoi: { fr: "Bienvenue ! Suivez-moi jusqu'au point rouge.", en: 'Welcome! Follow me to the red dot.', es: '¡Bienvenidos! Síganme hasta el punto rojo.' },
  devantPanneau: { fr: 'Je suis devant le panneau', en: 'I am in front of the sign', es: 'Estoy delante del panel' },
  revoirBienvenue: { fr: 'Revoir la bienvenue', en: 'Watch the welcome again', es: 'Volver a ver la bienvenida' },
  revoirVideo: { fr: 'Revoir : {n}', en: 'Watch again: {n}', es: 'Volver a ver: {n}' },
  parcours: { fr: 'Parcours {n}', en: 'Route {n}', es: 'Recorrido {n}' },
  choisirParcours: { fr: "Votre parcours (donné par l'organisateur)", en: 'Your route (given by the organiser)', es: 'Su recorrido (indicado por el organizador)' },
  parcoursVide: { fr: 'Choisissez votre parcours.', en: 'Choose your route.', es: 'Elija su recorrido.' },
  prochaine: { fr: 'Prochaine destination : {n}', en: 'Next destination: {n}', es: 'Próximo destino: {n}' },
  carnet: { fr: '📜 Carnet', en: '📜 Notebook', es: '📜 Cuaderno' },
  fragmentsTrouves: { fr: 'Fragments trouvés : {n}/{t}', en: 'Fragments found: {n}/{t}', es: 'Fragmentos encontrados: {n}/{t}' },
  manqueUn: { fr: 'Il vous manque 1 fragment.', en: 'You are missing 1 fragment.', es: 'Le falta 1 fragmento.' },
  manquent: { fr: 'Il vous manque {n} fragments.', en: 'You are missing {n} fragments.', es: 'Le faltan {n} fragmentos.' },
  // 15/11 niveaux (Code), relus par Claude chat le 19/11. Les autres textes des niveaux sont dans l'épisode ("interface", "niveaux").
  niveauConfirme: { fr: "Prêts à partir pour la quête {n} ?", en: "Ready to set off on the {n} quest?", es: "¿Listos para partir en la búsqueda {n}?" },
  niveauVotre: { fr: "Votre quête : {n}", en: "Your quest: {n}", es: "Vuestra búsqueda: {n}" },
  photoLieu: { fr: "📷 Montrer la photo du lieu (+{p})", en: "📷 Show a photo of the place (+{p})", es: "📷 Mostrar la foto del lugar (+{p})" },
  boussoleActiver: { fr: "🧭 Activer la boussole", en: "🧭 Turn on the compass", es: "🧭 Activar la brújula" },
  boussoleAide: { fr: "La flèche montre la direction du lieu. Tenez le téléphone à plat.", en: "The arrow shows the direction of the place. Hold the phone flat.", es: "La flecha indica la dirección del lugar. Sujetad el teléfono en horizontal." },
  boussoleNord: { fr: "Ce téléphone n'a pas de boussole : tenez-le à plat, le haut tourné vers le nord, et la flèche montrera le lieu.", en: "This phone has no compass: hold it flat with the top facing north, and the arrow will show the place.", es: "Este teléfono no tiene brújula: sujetadlo en horizontal con la parte de arriba hacia el norte, y la flecha indicará el lugar." },
};

const DEBUG = new URLSearchParams(location.search).get('debug') === '1';
const $ = id => document.getElementById(id);

let langue = 'fr';
let ep = null;          // épisode chargé (null sur l'accueil des villages)
let slugEpisode = null;
let urlEpisode = null;
let urlPhotos = null;
let S = null;           // état de la partie (sauvegardé)
let etatHorsLigne = null;
let diagnostics = [];

// ---------- Petits outils ----------
function t(cle, vars) {
  // 07/12 : un texte de l'épisode ("interface") remplace celui de l'app (ex. narrateur Guilhem à Saint-Amand-de-Coly).
  const o = (ep && ep.interface && ep.interface[cle]) || UI[cle];
  let s = o ? (o[langue] || o.fr) : cle;
  for (const k in vars || {}) s = s.replace('{' + k + '}', vars[k]);
  return s;
}
function L(o) { return o ? (o[langue] || o.fr || '') : ''; }
function el(tag, props, ...enfants) {
  const n = document.createElement(tag);
  for (const k in props || {}) {
    if (k === 'class') n.className = props[k];
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), props[k]);
    else if (k in n) n[k] = props[k];
    else n.setAttribute(k, props[k]);
  }
  for (const e of enfants) if (e !== null && e !== undefined) n.append(e);
  return n;
}
function bouton(texte, action, classe) {
  return el('button', { type: 'button', class: 'bouton ' + (classe || ''), onclick: action }, texte);
}
function lire(cle) { try { return JSON.parse(localStorage.getItem(cle)); } catch (e) { return null; } }
function ecrire(cle, v) { try { localStorage.setItem(cle, JSON.stringify(v)); } catch (e) { /* stockage bloqué */ } }
function effacer(cle) { try { localStorage.removeItem(cle); } catch (e) { /* stockage bloqué */ } }
function cleSauvegarde() { return 'petrocores_partie_' + ep.id; }
function sauver() { if (S) ecrire(cleSauvegarde(), S); }

function toast(texte, ms) {
  const n = $('toast');
  n.textContent = texte;
  n.hidden = false;
  clearTimeout(toast.minuteur);
  toast.minuteur = setTimeout(() => { n.hidden = true; }, ms || 3000);
}
function normaliser(s) {
  return String(s).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
function hashCode(s) {
  let h = 5381;
  for (const c of s) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
function urlPhoto(nom) { return new URL(nom, urlPhotos).href; }
function dureeTexte(sec) {
  sec = Math.round(sec);
  const m = Math.floor(sec / 60), s = sec % 60;
  return s ? m + ' ' + t('min') + ' ' + s + ' s' : m + ' ' + t('min');
}
function chronoTexte(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
  const mm = h ? String(m).padStart(2, '0') : m;
  return (h ? h + ':' : '') + mm + ':' + String(s).padStart(2, '0');
}
function secondesJeu() { return (((S.fin || Date.now()) - S.debut) / 1000) + S.penalite; }
function penaliteIndice() { return facteurNiveau() * (ep.penalites && ep.penalites.indice_s !== undefined ? ep.penalites.indice_s : PENALITE_INDICE_S); }
function penaliteSolution() { return facteurNiveau() * (ep.penalites && ep.penalites.solution_s !== undefined ? ep.penalites.solution_s : PENALITE_SOLUTION_S); }

// ---------- 15/11 : 3 niveaux (Écuyer / Chevalier / Grand Maître) donnés par le code. Réglages dans l'épisode : "niveaux". ----------
const NIVEAUX = ['ecuyer', 'chevalier', 'grandmaitre'];
const PROMOS = false;   // 15/11 (Gonzalo) : codes promo mis de côté pour l'instant (tarifs à décider après les tests en vrai)
function rangNiveau(n) { return Math.max(0, NIVEAUX.indexOf(n)); }
function cfgNiveau() { return (ep && ep.niveaux && S && ep.niveaux[S.niveau || 'ecuyer']) || {}; }
function facteurNiveau() { return cfgNiveau().penalite || 1; }
function nomNiveau(id) { return L(ep.niveaux[id].titre).replace(/^\S+\s+/, ''); }   // sans l'emoji
// Niveau le plus haut ouvert sur ce téléphone : celui du code (un code supérieur ouvre aussi les niveaux inférieurs). Sans code : Écuyer.
function niveauMax() {
  if (!ep.chiffre) return 'grandmaitre';
  const a = lire(cleAcces());
  if (!a || !ep.ouvert) return 'ecuyer';
  return NIVEAUX.includes(a.niveau) ? a.niveau : 'grandmaitre';   // clé gardée avant les niveaux (téléphones de test)
}
// Parcours A/B/C (rotation des stations du bourg) tiré au hasard pour chaque partie : deux groupes ne se suivent pas.
function parcoursAuHasard(partie) {
  const k = Object.keys(ep.parcours || {});
  return k.length ? k[parseInt(partie.slice(0, 6), 16) % k.length] : null;
}
// Les étapes chiffrées n'ont pas encore leur niveau : l'ordre est recalculé dès que l'épisode est ouvert.
function recalculerOrdre() { if (S && ep.niveaux && S.phase !== 'fin') S.ordre = calculerOrdre(S.parcours, S.niveau || 'ecuyer'); }

// ---------- Étapes et variantes ----------
function aDesCoordonnees(e) { return typeof e.lat === 'number' && typeof e.lon === 'number'; }
function varianteSelonHeure(base) {
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const enMinutes = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  const ouverte = v => (!v.heures || (minutes >= enMinutes(v.heures[0]) && minutes < enMinutes(v.heures[1])))
    && (!v.jours || v.jours.includes(now.getDay()));
  return base.variantes.find(ouverte) || base.variantes[base.variantes.length - 1];
}
// 19/11 : "selection": "niveau" → la variante dont "niveau" = le niveau de la partie (Écuyer : l'étape de base), sans écran de choix.
// "selection": "memoire" → la 1re variante dont "si_absent" (id d'une variante) n'a PAS été jouée (ex. x1 selon la version de p2 jouée).
// Le choix n'est figé (S.variantes) qu'à l'ouverture de l'énigme : un niveau choisi plus tard (code saisi au mur payant)
// change donc les étapes pas encore jouées, jamais celles déjà jouées.
function idVariante(i) {
  const base = ep.etapes[i];
  if (S.variantes[i] !== undefined) return S.variantes[i];
  if (base.selection === 'niveau') {
    const v = base.variantes.find(x => x.niveau === (S.niveau || 'ecuyer'));
    return v ? v.id : base.id;
  }
  if (base.selection === 'memoire') {
    const jouees = Object.values(S.variantes);
    const v = base.variantes.find(x => x.si_absent && !jouees.includes(x.si_absent));
    return v ? v.id : base.id;
  }
  return undefined;
}
function resoudre(i) {
  const base = ep.etapes[i];
  if (!base.variantes) return base;
  const id = idVariante(i);
  const v = base.variantes.find(x => x.id === id);
  return v ? Object.assign({}, base, v) : base;
}
// 04/12 : le niveau Écuyer a sa propre question finale (avec l'aide 1307) dans final.question_niveaux.ecuyer.
function questionFinale() {
  const f = ep.final, q = f.question_niveaux && S.niveau && f.question_niveaux[S.niveau];
  return q || f.question;
}
function etapeCourante() {
  if (S.phase === 'final') {
    const f = ep.final;
    return {
      nom: UI.enigmeFinale, question: questionFinale(), recit: f.recit, photo: f.photo, indices: f.indices,
      type: f.type || 'code', choix: f.choix, reponses: f.reponses || [f.reponse]
    };
  }
  return resoudre(S.idx);
}
function cleEtape() { return S.phase === 'final' ? 'final' : String(S.idx); }

// Ordre des étapes de l'équipe (indices dans ep.etapes) : "depart" commun, puis les "stations" de son "parcours".
// Sans "parcours" dans l'épisode : toutes les étapes dans l'ordre du fichier.
function indexEtape(id) { return ep.etapes.findIndex(e => String(e.id) === String(id)); }
function calculerOrdre(choix, niveau) {
  if (!ep.parcours) return ep.etapes.map((_, i) => i);
  const stations = ep.stations || {};
  const fin = (ep.niveaux && ep.niveaux[niveau] && ep.niveaux[niveau].stations_fin) || [];
  const ids = (ep.depart || []).concat(...(ep.parcours[choix] || []).concat(fin).map(s => stations[s] || []));
  // "niveau" = niveau minimum ; "niveaux" = liste exacte (ex. la chapelle KC, réservée au Chevalier).
  return ids.map(indexEtape).filter(i => i >= 0 && !(ep.etapes[i].niveau && rangNiveau(ep.etapes[i].niveau) > rangNiveau(niveau))
    && !(Array.isArray(ep.etapes[i].niveaux) && !ep.etapes[i].niveaux.includes(niveau || 'ecuyer')));
}
// Sauvegardes d'avant les parcours : ordre linéaire.
function completerEtat() {
  if (!S.ordre) { S.ordre = ep.etapes.map((_, i) => i); S.rang = S.idx; }
  if (!S.vues) S.vues = [];
  if (!S.partie) S.partie = idAleatoire();
  recalculerOrdre();
}

function commencerJeu() {
  S.debut = Date.now();   // le chrono part au début du jeu, après la bienvenue
  entrerRang(0);
}
function entrerRang(r) {
  S.rang = r;
  entrerEtape(S.ordre[r]);
}
function entrerEtape(i) {
  S.idx = i;
  // Étape payante pas encore déchiffrée : on demande le code.
  if (ep.etapes[i].verrou) { S.phase = 'code'; sauver(); afficher(); return; }
  const base = ep.etapes[i];
  if (base.variantes && S.variantes[i] === undefined && base.selection !== 'niveau' && base.selection !== 'memoire') {
    if (base.selection === 'heure') S.variantes[i] = varianteSelonHeure(base).id;
    else { S.phase = 'variante'; sauver(); afficher(); return; }
  }
  apresVariante();
}
function apresVariante() {
  const e = resoudre(S.idx);
  if (e.deverrouillage !== 'reponse' && aDesCoordonnees(e)) { S.phase = 'trajet'; sauver(); afficher(); }
  else ouvrirEnigme();
}
// Vidéo de l'étape : champ "video", ou "intro_video" pour la 1re étape de l'équipe.
function videoEtape(i) {
  const e = resoudre(i);
  return e.video || (i === S.ordre[0] && ep.intro_video) || null;
}
// À l'arrivée sur une étape : sa vidéo (une seule fois), puis le récit et la question.
function ouvrirEnigme() {
  S.phase = 'enigme';
  // Figée une fois jouée (aussi quand les variantes ne sont pas encore déchiffrées : partie gratuite jouée en Écuyer).
  const b = ep.etapes[S.idx];
  if ((b.variantes || b.selection) && S.variantes[S.idx] === undefined) S.variantes[S.idx] = (b.variantes && idVariante(S.idx)) || b.id;
  stat('etape', { etape: String(ep.etapes[S.idx].id) });
  const video = videoEtape(S.idx);
  const nouvelle = video && !S.vues.includes(video);
  if (nouvelle) S.vues.push(video);
  sauver();
  if (nouvelle) jouerVideo(video, afficher); else afficher();
}
// "video_apres" : vidéo jouée une seule fois en quittant l'étape réussie (ex. la bienvenue après l'échauffement).
function etapeSuivante() {
  const video = resoudre(S.idx).video_apres;
  if (video && !S.vues.includes(video)) {
    S.vues.push(video);
    sauver();
    jouerVideo(video, etapeSuivante);
    return;
  }
  if (S.rang + 1 < S.ordre.length) entrerRang(S.rang + 1);
  else if (ep.final) { S.phase = 'final'; sauver(); afficher(); }
  else terminer();
}

// ---------- Fragments : une case par fragment du parcours, rangée selon "position" ----------
function casesFragments() {
  const cases = S.ordre.map(i => ({ i, e: resoudre(i) })).filter(x => x.e.fragment !== undefined && x.e.fragment !== null);
  cases.sort((a, b) => (a.e.position || 99) - (b.e.position || 99));
  return cases.map(x => S.fragments[x.i]);   // undefined : pas encore trouvé
}
function fragmentsManquants() { return casesFragments().filter(f => f === undefined).length; }
// 01/12 (retour terrain) : à l'écran, les chiffres ne sont JAMAIS montrés à leur place dans le code
// (sinon l'énigme finale est donnée). Ordre = ordre où l'équipe les a trouvés (S.ordreFragments) ;
// parties plus anciennes : mélange stable (même ordre à chaque réouverture). Les « ? » restent à la fin.
// 04/12 (retour terrain : « 1237 » affiché, presque 1327) : chaque case montre le chiffre d'une AUTRE case
// (permutation sans point fixe, tirée une fois par partie, donc stable à chaque réouverture). Pendant la partie,
// un chiffre trouvé apparaît déjà à sa place mélangée : aucun chiffre n'est jamais dans sa bonne case.
function fragmentsAffiches() {
  const cases = S.ordre.map(i => ({ i, e: resoudre(i) })).filter(x => x.e.fragment !== undefined && x.e.fragment !== null);
  cases.sort((a, b) => (a.e.position || 99) - (b.e.position || 99));
  const n = cases.length;
  const affiche = Array(n).fill(undefined);
  if (n < 2) { cases.forEach((x, k) => { affiche[k] = S.fragments[x.i]; }); return affiche; }
  let graine = 0;
  for (const c of String(S.partie || S.debut || '')) graine = (graine * 31 + c.charCodeAt(0)) >>> 0;
  const hasard = () => { graine = (Math.imul(graine ^ (graine >>> 15), 2246822507) + 0x9e3779b9) >>> 0; return graine / 4294967296; };
  let place;
  do {                                   // mélange de Fisher-Yates, recommencé tant qu'une case garde son chiffre
    place = [...Array(n).keys()];
    for (let k = n - 1; k > 0; k--) { const j = Math.floor(hasard() * (k + 1)); [place[k], place[j]] = [place[j], place[k]]; }
  } while (place.some((p, k) => p === k));
  const juste = cases.map(x => String(x.e.fragment));
  cases.forEach((x, k) => { if (S.fragments[x.i] !== undefined) affiche[place[k]] = S.fragments[x.i]; });
  // Chiffres répétés : un chiffre identique pourrait tomber dans « sa » case ; on échange alors avec une voisine.
  for (let k = 0; k < n; k++) if (affiche[k] !== undefined && affiche[k] === juste[k]) {
    const j = [...Array(n).keys()].find(j => j !== k && affiche[j] !== juste[k] && affiche[k] !== juste[j]);
    if (j !== undefined) [affiche[k], affiche[j]] = [affiche[j], affiche[k]];
  }
  return affiche;
}
function reussir() {
  if (S.phase === 'final') { terminer(); return; }
  const e = resoudre(S.idx);
  if (e.fragment !== undefined && e.fragment !== null) {
    S.fragments[S.idx] = String(e.fragment);
    S.ordreFragments = (S.ordreFragments || []).filter(i => i !== S.idx).concat(S.idx);
  }
  S.phase = 'apres';
  sauver();
  afficher();
}
function terminer() {
  S.fin = Date.now();
  S.phase = 'fin';
  sauver();
  stat('fin', { duree: Math.round(secondesJeu()), sceau: sceauGagne(S.penalite) });
  effacer('petrocores_en_cours');
  arreterEveil();
  afficher();
}

// ---------- Réponses ----------
// 07/11 : tolérance aux petites fautes (« le rissonnage », « les rissonnages », « chapelle du Cheylar »…).
// Les nombres restent exacts (codes, années). Mots courts (< 5 lettres) : exacts. Sinon 1 faute, 2 au-delà de 8 lettres.
const MOTS_VIDES = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'de', 'du', 'd', 'au', 'aux', 'the', 'a', 'an', 'of', 'el', 'los', 'las', 'lo', 'del', 'saint', 'st', 'san', 'chapelle', 'chapel', 'capilla', 'famille', 'family', 'familia']);
function motsUtiles(s) {
  return normaliser(s).split(' ').filter(m => m && !MOTS_VIDES.has(m)).map(m => m.length > 4 ? m.replace(/[sx]$/, '') : m);
}
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function motProche(saisi, attendu) {
  if (saisi === attendu) return true;
  if (/^\d+$/.test(attendu) || attendu.length < 5) return false;
  return distance(saisi, attendu) <= (attendu.length > 8 ? 2 : 1);
}
function bonneReponse(e, saisie) {
  const r = (e.reponses || []).map(normaliser);
  const n = normaliser(saisie);
  if (r.includes(n)) return true;
  if (!n || /^\d+$/.test(n)) return false;           // un nombre faux reste faux
  const saisis = motsUtiles(saisie);
  if (!saisis.length) return false;
  return (e.reponses || []).some(rep => {
    const attendus = motsUtiles(rep);
    if (!attendus.length || /^\d+$/.test(attendus.join(''))) return false;
    // chaque mot attendu doit se retrouver (à une petite faute près) dans la réponse du joueur
    return attendus.every(a => saisis.some(m => motProche(m, a)));
  });
}
function choixEstBon(e, c) {
  const noms = [c.id, c.fr, c.en, c.es].filter(x => x !== undefined).map(normaliser);
  return (e.reponses || []).map(normaliser).some(r => noms.includes(r));
}
function texteSolution(e) {
  if (e.type === 'choix' && e.choix) {
    const c = e.choix.find(x => choixEstBon(e, x));
    if (c) return L(c);
  }
  return (e.reponses || [])[0] || '';
}

// ---------- GPS ----------
let idWatch = null, pos = null, gpsErreur = null, dernierFixBon = 0, debutTrajet = 0;
let fixes = [], lisse = null, confirmations = 0, imprecisDepuis = 0, presDepuis = 0;
let zoneDepuis = 0, zoneAlerte = false;

function enTrajet() { return !!S && (S.phase === 'trajet' || S.phase === 'bienvenue'); }
// Lieu visé : l'étape en cours, ou le panneau de la vidéo de bienvenue (rayon et précision plus stricts).
function cible() {
  if (S.phase !== 'bienvenue') return resoudre(S.idx);
  const b = ep.bienvenue_lieu;
  return Object.assign({ nom: UI.bienvenue, consigne_trajet: UI.suivezMoi }, b, {
    rayon_m: b.rayon_m || RAYON_BIENVENUE, precision_m: b.precision_m || ACCURACY_BIENVENUE, panneau: true
  });
}
// 07/12 : point de passage (« via ») — la flèche ou la carte vise d'abord ce point, puis l'étape.
function viaActif() {
  if (!S || S.phase !== 'trajet') return null;
  const e = cible();
  return e.via && !(S.viaPasse && S.viaPasse[S.idx]) ? e.via : null;
}
function pointVise() { return viaActif() || cible(); }
// Bascule sur l'étape : arrivé près du point de passage, ou déjà au-delà (plus près de l'étape, à mi-chemin, hors zone à éviter).
function suivreVia(p) {
  const v = viaActif();
  if (!v || p.acc > ACCURACY_ZONE) return;
  const e = cible(), z = e.zone_interdite;
  const dVia = distanceM(p, v), dEtape = distanceM(p, e);
  const auDela = dEtape < dVia && dEtape < distanceM(v, e) / 2 && !(z && distanceM(p, z) <= z.rayon_m + 10);
  if (dVia <= (v.rayon_m || RAYON_DEFAUT) || auDela) {
    S.viaPasse = S.viaPasse || {};
    S.viaPasse[S.idx] = 1;
    sauver();
  }
}
// 07/12 : zone à éviter — alerte après « delai_s » secondes d'affilée dans le cercle, disparaît à la sortie.
function suivreZone(p) {
  const z = S && S.phase === 'trajet' ? cible().zone_interdite : null;
  if (!z) { zoneDepuis = 0; zoneAlerte = false; return; }
  if (p.acc > ACCURACY_ZONE) return;
  if (distanceM(p, z) > z.rayon_m) { zoneDepuis = 0; zoneAlerte = false; return; }
  const now = Date.now();
  if (!zoneDepuis) zoneDepuis = now;
  if (!zoneAlerte && now - zoneDepuis >= (z.delai_s || 5) * 1000) {
    zoneAlerte = true;
    if (navigator.vibrate) navigator.vibrate([300, 120, 300, 120, 300]);
  }
}
function precisionVoulue(c) { return c.precision_m || ACCURACY_DECLENCHE; }

function distanceM(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function demarrerGps() {
  debutTrajet = dernierFixBon = Date.now();
  gpsErreur = null;
  oublierFixes();
  if (!navigator.geolocation) { gpsErreur = 'absent'; majTrajet(); return; }
  if (idWatch !== null) return;
  idWatch = navigator.geolocation.watchPosition(
    p => surPosition({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, ts: p.timestamp }),
    err => { gpsErreur = err.code === 1 ? 'refuse' : null; majTrajet(); },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
  );
}
function oublierFixes() {
  fixes = [];
  lisse = null;
  confirmations = 0;
  presDepuis = 0;
  zoneDepuis = 0;
  zoneAlerte = false;
}
function positionLissee() {
  const recents = fixes.filter(f => fixes[fixes.length - 1].ts - f.ts < LISSAGE_AGE_MS);
  const poids = f => 1 / Math.max(f.acc, 1) ** 2;
  const total = recents.reduce((s, f) => s + poids(f), 0);
  return {
    lat: recents.reduce((s, f) => s + f.lat * poids(f), 0) / total,
    lon: recents.reduce((s, f) => s + f.lon * poids(f), 0) / total
  };
}
function arreterGps() {
  if (idWatch !== null) navigator.geolocation.clearWatch(idWatch);
  idWatch = null;
}
function surPosition(p) {
  if (p.ts === undefined) p.ts = Date.now();
  const nouvelle = !pos || p.ts !== pos.ts;
  pos = p;
  gpsErreur = null;
  if (p.acc <= ACCURACY_EXACTE) imprecisDepuis = 0;
  else if (!imprecisDepuis) imprecisDepuis = Date.now();
  const e = enTrajet() ? cible() : null;
  if (e && nouvelle) { suivreVia(p); suivreZone(p); }
  if (e && nouvelle && p.acc <= precisionVoulue(e)) {
    dernierFixBon = Date.now();
    fixes = fixes.concat(p).slice(-LISSAGE_NB);
    lisse = positionLissee();
    confirmations = distanceM(lisse, e) <= (e.rayon_m || RAYON_DEFAUT) ? confirmations + 1 : 0;
    if (confirmations >= CONFIRMATIONS) { arrivee(); return; }
  }
  majTrajet();
}
function arrivee() {
  arreterGps();
  oublierFixes();
  if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
  if (S.phase === 'bienvenue') voirBienvenue(); else ouvrirEnigme();
}
function majTrajet() {
  if (!enTrajet() || !$('distance')) return;
  const e = cible();
  const precise = pos && pos.acc <= precisionVoulue(e);
  const utilisable = pos && pos.acc <= ACCURACY_MAX;
  const brute = pos ? distanceM(pos, e) : null;
  const via = viaActif();
  const vise = via || e;
  const versVise = pos ? distanceM(pos, vise) : null;
  $('distance').textContent = utilisable ? (precise ? '' : '≈ ') + Math.round(versVise) + ' m' : '… m';
  const dir = $('direction');
  if (dir) {
    const enigme = !!$('boussole') || dir.dataset.enigme === '1';
    dir.textContent = e.via ? t('direction', { n: via ? L(e.via.nom) : enigme ? t('lieuEnigme') : L(e.nom) }) : '';
    dir.hidden = !e.via;
  }
  const za = $('zone-alerte');
  if (za) { za.hidden = !zoneAlerte; za.textContent = zoneAlerte ? L(e.zone_interdite.message) : ''; }
  $('gps').textContent = gpsErreur === 'refuse' ? t('gpsRefuse')
    : gpsErreur === 'absent' ? t('gpsAbsent')
    : !pos ? t('gpsAttente')
    : t(precise ? 'gpsOk' : 'gpsFaible', { n: Math.round(pos.acc) });
  const now = Date.now();
  $('gps-exact').hidden = !(imprecisDepuis && now - imprecisDepuis > EXACTE_ATTENTE_MS);
  const sansPrecision = now - dernierFixBon > GPS_MUET_MS && (!utilisable || brute <= SECOURS_DISTANCE_M);
  // Panneau de bienvenue : rayon de 5 m difficile à atteindre près des murs → secours après 15 s à moins de 15 m.
  if (e.panneau && utilisable && brute <= SECOURS_PANNEAU_M) { if (!presDepuis) presDepuis = now; }
  else presDepuis = 0;
  const panneauBloque = presDepuis && now - presDepuis > SECOURS_PANNEAU_MS;
  $('secours').hidden = !(panneauToujours() || gpsErreur || sansPrecision || panneauBloque || now - debutTrajet > TRAJET_LONG_MS);
  if (DEBUG) {
    const m = d => d === null ? '-' : d.toFixed(1) + ' m';
    $('debug-gps').textContent = 'acc ' + (pos ? m(pos.acc) : '-') + ' (≤ ' + precisionVoulue(e) + ') | brute ' + m(brute)
      + ' | lissée ' + m(lisse ? distanceM(lisse, e) : null)
      + ' | conf ' + confirmations + '/' + CONFIRMATIONS + ' | rayon ' + (e.rayon_m || RAYON_DEFAUT) + ' m';
  }
  dessinerCarte();
  dessinerBoussole();
}

// ---------- Boussole (Grand Maître) : flèche vers le lieu, sans distance ----------
let cap = null, capEcoute = false, capAutorise = false, capDepuis = 0;
function surOrientation(ev) {
  let h = null;
  if (typeof ev.webkitCompassHeading === 'number') h = ev.webkitCompassHeading;   // iPhone
  else if (ev.absolute && typeof ev.alpha === 'number') h = 360 - ev.alpha;        // Android
  if (h === null) return;
  cap = h;
  dessinerBoussole();
}
function ecouterBoussole() {
  if (capEcoute) return;
  capEcoute = true;
  capDepuis = Date.now();
  window.addEventListener('deviceorientationabsolute', surOrientation);
  window.addEventListener('deviceorientation', surOrientation);
}
function azimut(a, b) {
  const r = Math.PI / 180, dl = (b.lon - a.lon) * r;
  const y = Math.sin(dl) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos(dl);
  return (Math.atan2(y, x) / r + 360) % 360;
}
function dessinerBoussole() {
  const c = $('boussole');
  if (!c || !S) return;
  const ratio = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
  if (c.width !== Math.round(W * ratio)) { c.width = Math.round(W * ratio); c.height = Math.round(H * ratio); }
  const g = c.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, W, H);
  const R = Math.min(W, H) / 2 - 6, cx = W / 2, cy = H / 2;
  g.save(); g.translate(cx, cy);
  g.fillStyle = zoneAlerte ? '#fde2df' : '#fbf5e6'; g.strokeStyle = zoneAlerte ? ROUGE_ALERTE : '#3b2a1a'; g.lineWidth = zoneAlerte ? 6 : 3;
  g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.stroke();
  g.rotate(-(cap || 0) * Math.PI / 180);   // le cadran suit le nord réel
  g.font = 'bold 18px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  [['N', 0], ['E', 90], ['S', 180], ['O', 270]].forEach(([l, a]) => {
    const x = Math.sin(a * Math.PI / 180) * (R - 18), y = -Math.cos(a * Math.PI / 180) * (R - 18);
    g.fillStyle = l === 'N' ? '#8c2f23' : '#6b6355'; g.fillText(l, x, y);
  });
  if (pos) {
    g.rotate(azimut(pos, pointVise()) * Math.PI / 180);
    g.fillStyle = zoneAlerte ? ROUGE_ALERTE : '#8c2f23';
    g.beginPath(); g.moveTo(0, -(R - 40)); g.lineTo(18, 10); g.lineTo(0, 0); g.lineTo(-18, 10); g.closePath(); g.fill();
    g.fillStyle = '#3b2a1a';
    g.beginPath(); g.moveTo(0, R - 60); g.lineTo(10, 10); g.lineTo(0, 0); g.lineTo(-10, 10); g.closePath(); g.fill();
  }
  g.restore();
  const info = $('boussole-info');
  // Sans mesure de cap 3 s après l'activation : téléphone sans boussole → flèche orientée nord en haut.
  if (info) info.textContent = cap !== null ? t('boussoleAide') : capEcoute && Date.now() - capDepuis > 3000 ? t('boussoleNord') : '';
}

// ---------- Mini-carte (projection avec correction cos(lat)) ----------
function dessinerCarte() {
  const c = $('carte');
  if (!c) return;
  const ratio = window.devicePixelRatio || 1;
  const W = c.clientWidth, H = c.clientHeight;
  if (c.width !== Math.round(W * ratio)) { c.width = Math.round(W * ratio); c.height = Math.round(H * ratio); }
  const g = c.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, W, H);

  const vise = cible();
  const via = viaActif();
  const faites = [];
  if (S.phase !== 'bienvenue') {
    for (let r = 0; r < S.rang; r++) { const e = resoudre(S.ordre[r]); if (aDesCoordonnees(e)) faites.push({ e, n: r + 1 }); }
  }
  const pts = [vise].concat(faites.map(f => f.e));
  if (via) pts.push(via);
  if (pos) pts.push(pos);

  const lat0 = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
  const k = Math.cos(lat0 * Math.PI / 180);
  const xs = pts.map(p => p.lon * k), ys = pts.map(p => p.lat);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const marge = 34;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 0.0006);
  const echelle = Math.min(W - 2 * marge, H - 2 * marge) / span;
  const X = p => W / 2 + (p.lon * k - cx) * echelle;
  const Y = p => H / 2 - (p.lat - cy) * echelle;
  const pxParM = echelle / 111320;

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 12px Georgia, serif';

  for (const f of faites) {
    g.fillStyle = '#6b6355';
    g.beginPath(); g.arc(X(f.e), Y(f.e), 10, 0, 7); g.fill();
    g.fillStyle = '#fff';
    g.fillText(f.n, X(f.e), Y(f.e));
  }
  if (pos) {
    g.strokeStyle = zoneAlerte ? ROUGE_ALERTE : '#8c2f23';
    g.lineWidth = zoneAlerte ? 4 : 2;
    g.setLineDash([7, 6]);
    g.beginPath(); g.moveTo(X(pos), Y(pos));
    if (via) g.lineTo(X(via), Y(via));   // 07/12 : on passe d'abord par le point de passage
    g.lineTo(X(vise), Y(vise)); g.stroke();
    g.setLineDash([]);
  }
  if (via) {
    g.fillStyle = '#fff';
    g.strokeStyle = '#8c2f23';
    g.lineWidth = 3;
    g.beginPath(); g.arc(X(via), Y(via), 8, 0, 7); g.fill(); g.stroke();
  }
  g.fillStyle = '#8c2f23';
  g.beginPath(); g.arc(X(vise), Y(vise), 13, 0, 7); g.fill();
  g.fillStyle = '#fff';
  g.fillText(S.phase === 'bienvenue' ? '★' : S.rang + 1, X(vise), Y(vise));
  g.fillStyle = 'rgba(140,47,35,.15)';
  g.strokeStyle = '#8c2f23';
  g.lineWidth = 2;
  g.beginPath(); g.arc(X(vise), Y(vise), (vise.rayon_m || RAYON_DEFAUT) * pxParM, 0, 7); g.fill(); g.stroke();

  if (pos) {
    g.fillStyle = 'rgba(38,99,178,.15)';
    g.beginPath(); g.arc(X(pos), Y(pos), pos.acc * pxParM, 0, 7); g.fill();
    g.fillStyle = '#2663b2';
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.beginPath(); g.arc(X(pos), Y(pos), 8, 0, 7); g.fill(); g.stroke();
  }
  g.fillStyle = '#6b6355';
  g.fillText('N ↑', W - 22, 16);
  if (zoneAlerte) { g.strokeStyle = ROUGE_ALERTE; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6); }
}

// ---------- Voix ----------
let voixDebloquee = false, lectureId = 0, voixPretes = null;

function preparerVoix() {
  if (!window.speechSynthesis || speechSynthesis.getVoices().length) return;
  voixPretes = new Promise(ok => {
    speechSynthesis.addEventListener('voiceschanged', ok, { once: true });
    setTimeout(ok, VOIX_ATTENTE_MS);
  }).then(() => { voixPretes = null; });
}

function debloquerVoix() {
  if (voixDebloquee || !window.speechSynthesis) return;
  voixDebloquee = true;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  speechSynthesis.speak(u);
}
// Choix de voix recopié de Sentia (pickVoice) : 1) code régional exact (en-US, es-ES),
// 2) sinon même langue de base ; bonus aux voix installées et de qualité.
function choisirVoix() {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const want = VOIX_LANG[langue].toLowerCase();
  const base = langue.toLowerCase();
  const score = v => {
    const vl = (v.lang || '').toLowerCase().replace('_', '-');
    let s = 0;
    if (vl === want) s += 100;
    else if (vl.startsWith(base)) s += 40;
    else return -1;
    if (v.localService) s += 10;
    if (/google|natural|enhanced|premium|siri/i.test(v.name)) s += 8;
    return s;
  };
  let best = null, bestS = -1;
  voices.forEach(v => { const s = score(v); if (s > bestS) { bestS = s; best = v; } });
  return bestS >= 0 ? best : null;
}
function nomVoix() {
  const v = window.speechSynthesis && choisirVoix();
  return 'Voix : ' + (v ? v.name + ' ' + v.lang : 'aucune pour ' + VOIX_LANG[langue]);
}
function majDebugVoix() { const n = $('debug-voix'); if (n) n.textContent = nomVoix(); }
// Texte à lire : seulement dans la langue choisie, jamais le français en repli (sinon « accent français »).
function aLire(o) { return o ? o[langue] || '' : ''; }
function arreterVoix() {
  lectureId++;
  if (window.speechSynthesis) speechSynthesis.cancel();
  try { lecteur.pause(); } catch (e) { /* rien */ }
}
// 08/11 : voix enregistrées d'Aymeric (OmniVoice) : media/voix/<langue>/<etape>_<champ>.mp3, listées dans media/voix/index.json.
// Un MP3 n'est joué que si son texte est EXACTEMENT celui de l'épisode (sinon texte modifié depuis → voix du téléphone).
const VOIX_MP3 = true;
const lecteur = new Audio();
let indexVoix = null;
// 07/12 : un index de voix PAR ÉPISODE ("voix_index", lu depuis app/) ; sans ce champ : media/voix/index.json (Saint-Geniès, Aymeric).
function chargerIndexVoix() {
  indexVoix = null;
  const chemin = (ep && ep.voix_index) || 'media/voix/index.json';
  return fetch(urlMedia(chemin)).then(r => r.ok ? r.json() : null).then(j => { indexVoix = j; }).catch(() => {});
}
const normVoix = s => String(s).replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
function fichierVoix(k, texte) {
  const x = VOIX_MP3 && indexVoix && indexVoix[langue] && indexVoix[langue][k];
  return x && normVoix(x.texte) === normVoix(texte) ? x.fichier : null;
}
// Clé du MP3 : id de la VARIANTE active si c'est elle qui donne ce texte (ex. d1c_question), sinon id de l'étape (ex. d1_trouver).
function cleVoix(champ) {
  if (S.phase === 'final') return 'final_' + champ + (champ === 'question' && questionFinale() !== ep.final.question ? '_' + S.niveau : '');
  const base = ep.etapes[S.idx], e = resoudre(S.idx);
  const v = e.id !== base.id && (base.variantes || []).find(x => x.id === e.id);
  const propre = v && v[/^indice\d+$/.test(champ) ? 'indices' : champ] !== undefined;
  return (propre ? e.id : base.id) + '_' + champ;
}
function voixItem(o, k) { const t = aLire(o); return t ? { t, k } : ''; }
function direTTS(texte, apres) {
  if (!window.speechSynthesis) { if (apres) apres(); return; }
  majDebugVoix();
  try { speechSynthesis.resume(); } catch (e) { /* iOS après une vidéo : moteur parfois en pause */ }
  const u = new SpeechSynthesisUtterance(texte);
  u.lang = VOIX_LANG[langue];
  u.rate = VOIX_VITESSE;
  u.pitch = VOIX_HAUTEUR;
  const voix = choisirVoix();
  if (voix) u.voice = voix;
  u.onerror = e => { if (DEBUG) toast('Voix : erreur ' + (e.error || '')); };
  if (apres) u.onend = apres;
  lectureEnCours = u;
  speechSynthesis.speak(u);
}
let lectureEnCours = null;   // garde une référence (sinon Chrome peut « oublier » la phrase en cours)
function parler(textes) {
  arreterVoix();
  if (lieuSilencieux()) return;
  // éléments : texte simple, ou { t: texte, k: clé du MP3 }
  const items = textes.filter(Boolean).map(x => typeof x === 'string' ? { t: x } : x).filter(x => x.t && x.t.trim());
  if (!items.length) { if (DEBUG) toast('Rien à lire en ' + langue.toUpperCase() + " (texte absent de l'épisode)"); return; }
  const id = lectureId;
  let i = 0;
  const suite = () => {
    if (id !== lectureId || i >= items.length) return;
    const it = items[i++];
    const f = it.k && fichierVoix(it.k, it.t);
    if (DEBUG) toast(f ? '🎙 ' + f : '📱 voix du téléphone');
    if (!f) { direTTS(it.t, suite); return; }
    lecteur.onended = suite;
    lecteur.onerror = () => { if (id === lectureId) direTTS(it.t, suite); };
    lecteur.src = f;
    lecteur.play().catch(() => { if (id === lectureId) direTTS(it.t, suite); });
  };
  suite();
}
// 07/11 : étapes marquées "silence": true dans l'épisode (intérieur de l'église) → aucune voix.
function lieuSilencieux() {
  try { return !!(S && S.phase !== 'final' && ep.etapes[S.idx] && resoudre(S.idx).silence); } catch (e) { return false; }
}
function parlerAuto(textes) { if (S && S.voix && !finIntro) parler(textes); }
function surveillerLecture(bouton) {
  setTimeout(() => {
    const parle = (window.speechSynthesis && speechSynthesis.speaking) || !lecteur.paused;
    if (bouton.isConnected && !parle) bouton.classList.add('clignote');
  }, LECTURE_ATTENTE_MS);
}

// ---------- Écran allumé ----------
let verrouEcran = null, eveilVoulu = false;

async function demanderEveil() {
  eveilVoulu = true;
  if (!('wakeLock' in navigator) || verrouEcran) return;
  try {
    verrouEcran = await navigator.wakeLock.request('screen');
    verrouEcran.addEventListener('release', () => { verrouEcran = null; });
  } catch (e) { /* refus : le jeu continue */ }
}
function arreterEveil() {
  eveilVoulu = false;
  if (verrouEcran) verrouEcran.release();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && eveilVoulu) demanderEveil();
});

// ---------- Couches (photo, confirmation) : le bouton retour Android les ferme ----------
function ouvrirCouche(contenu, surClic) {
  const c = $('couche');
  c.replaceChildren(contenu);
  c.onclick = surClic || null;
  c.hidden = false;
  history.pushState({ couche: 1 }, '');
}
function fermerCouche() { if (!$('couche').hidden) history.back(); }
window.addEventListener('popstate', () => {
  $('couche').hidden = true;
  if (finIntro) finIntro();
});

// ---------- Vidéos (bienvenue, intro, vidéo d'étape) ----------
// iPhone : le son ne démarre qu'après un toucher, d'où l'écran « Touchez pour commencer ».
// Chemin avec {lang} : une vidéo par langue (voix dans la vidéo) ; si elle manque, version fr.
// Sous-titres à côté de la vidéo : x.mp4 → x.fr.vtt / x.en.vtt / x.es.vtt ; vidéo par langue : x.fr.mp4 → x.fr.vtt
// (et x.fr.en.vtt pour sous-titrer en anglais la version fr de secours).
let finIntro = null;

function urlMedia(chemin) { return new URL(chemin, document.baseURI).href; }   // baseURI = location.href, sauf copie de test (<base>)

function jouerVideo(chemin, suite) {
  arreterVoix();
  const zone = $('intro');
  const modele = chemin.includes('{lang}');
  let fermee = false, lancee = false, vl = modele ? langue : null;
  const fermer = () => {
    if (fermee) return;
    fermee = true;
    history.back();
  };
  const video = el('video', { preload: 'auto', playsInline: true, onended: fermer });
  video.setAttribute('playsinline', '');
  // 03/12 : le bouton 🔇 du jeu coupe aussi le son des vidéos (bruitages des animations, voix).
  video.muted = !!(S && S.voix === false);
  const montrerSousTitres = () => {
    const pistes = [...video.querySelectorAll('track')];
    const voulue = pistes.find(p => p.srclang === langue && !p.dataset.ko) || pistes.find(p => p.srclang === 'fr' && !p.dataset.ko);
    for (const p of pistes) p.track.mode = p === voulue ? 'showing' : 'disabled';
  };
  const toucher = bouton(t('toucherCommencer'), () => {
    toucher.hidden = true;
    lancee = true;
    montrerSousTitres();
    video.play().catch(() => { toucher.hidden = false; });
  }, 'toucher');
  toucher.className = 'toucher';
  const charger = () => {
    const src = urlMedia(modele ? chemin.replace('{lang}', vl) : chemin);
    const vtt = l => src.replace(/\.mp4$/i, '.' + l + '.vtt');
    const pistes = !SOUS_TITRES_VIDEOS ? []
      : !modele ? LANGUES.map(l => [l, vtt(l)])
      : vl === langue ? [[langue, src.replace(/\.mp4$/i, '.vtt')]]
      : [[langue, vtt(langue)], ['fr', src.replace(/\.mp4$/i, '.vtt')]];
    video.replaceChildren(...pistes.map(([l, s]) => {
      const p = el('track', { kind: 'subtitles', srclang: l, label: l.toUpperCase(), src: s });
      p.addEventListener('error', () => { p.dataset.ko = '1'; montrerSousTitres(); });
      return p;
    }));
    video.src = src;
    montrerSousTitres();
    if (lancee) video.play().catch(() => { toucher.hidden = false; });
  };
  video.addEventListener('error', () => {
    if (modele && vl !== 'fr') { vl = 'fr'; charger(); } else fermer();   // vidéo introuvable : on passe
  });
  video.addEventListener('loadedmetadata', montrerSousTitres);
  // 07/11 : « Passer » demande 2 touchers (évite qu'un enfant saute la vidéo par erreur) ; « Revoir » la relance du début.
  let armer = null;
  const passer = el('button', { type: 'button', class: 'passer', onclick: () => {
    if (armer) { clearTimeout(armer); fermer(); return; }
    passer.textContent = t('passerConfirme');
    armer = setTimeout(() => { armer = null; passer.textContent = t('passer'); }, 3000);
  } }, t('passer'));
  const revoir = el('button', { type: 'button', class: 'passer revoir', onclick: () => {
    lancee = true; toucher.hidden = true; montrerSousTitres();
    video.currentTime = 0; video.play().catch(() => { toucher.hidden = false; });
  } }, t('revoirDebut'));
  charger();
  zone.replaceChildren(video, toucher, revoir, passer);
  zone.hidden = false;
  finIntro = () => {
    finIntro = null;
    video.pause();
    zone.hidden = true;
    zone.replaceChildren();
    if (suite) suite();
  };
  history.pushState({ intro: 1 }, '');
}
function nomVideo(chemin) {
  if (chemin === ep.bienvenue_video) return t('revoirBienvenue');
  const i = ep.etapes.findIndex((_, k) => videoEtape(k) === chemin || resoudre(k).video_apres === chemin);
  return i >= 0 ? t('revoirVideo', { n: L(resoudre(i).nom) }) : t('revoirIntro');
}
// Le menu se ferme (retour arrière) avant d'ouvrir la suite, pour garder l'historique propre.
function apresMenu(action) {
  return () => {
    window.addEventListener('popstate', action, { once: true });
    fermerCouche();
  };
}
// 07/11 (tests) : reprendre la partie à n'importe quelle étape de son parcours (ex. après une remise à zéro, depuis l'église).
function ouvrirAllerEtape() {
  ouvrirCouche(el('div', { class: 'cadre' },
    el('h2', {}, t('allerEtape')),
    ...S.ordre.map((i, r) => bouton((r + 1) + '. ' + (L(resoudre(i).nom) || '🔒'), apresMenu(() => {
      if (!S.debut || S.phase === 'bienvenue') S.debut = Date.now();
      entrerRang(r);
    }), r === S.rang ? '' : 'second')),
    bouton(t('fermer'), fermerCouche, 'leger')));
}
function ouvrirMenu() {
  ouvrirCouche(el('div', { class: 'cadre' },
    ...(estTesteur() ? [bouton(t('bugBouton'), apresMenu(ouvrirBug))] : []),
    bouton(t('carnet'), apresMenu(ouvrirCarnet)),
    ...(ep.niveaux && S.niveau ? [bouton(t('niveauVotre', { n: L(ep.niveaux[S.niveau].titre) }), apresMenu(ouvrirNiveauInfo), 'second')] : []),
    ...(panneauToujours() ? [bouton(t('allerEtape'), apresMenu(ouvrirAllerEtape), 'second')] : []),
    ...S.vues.map(chemin => bouton(nomVideo(chemin), apresMenu(() => jouerVideo(chemin)), 'second')),
    bouton(t('fermer'), fermerCouche, 'leger')));
}
function ouvrirCarnet() {
  ouvrirCouche(el('div', { class: 'cadre' },
    el('h2', {}, t('carnet')),
    zoneFragments() || el('p', { class: 'discret' }, t('fragmentsTrouves', { n: 0, t: 0 })),
    bouton(t('fermer'), fermerCouche, 'leger')));
}

function ouvrirPhoto(src) {
  ouvrirCouche(el('img', { class: 'plein', src, alt: '' }), fermerCouche);
}
function confirmer(texte, action) {
  ouvrirCouche(el('div', { class: 'cadre' },
    el('p', {}, texte),
    el('div', { class: 'ligne' },
      bouton(t('non'), fermerCouche, 'second'),
      bouton(t('oui'), () => { fermerCouche(); action(); }))));
}
function imagePhoto(nom) {
  const src = urlPhoto(nom);
  return el('img', { class: 'photo', src, alt: '', onclick: () => ouvrirPhoto(src) });
}

// ---------- Accès payant : code client, déchiffrement, statistiques anonymes ----------
// Serveur Cloudflare (dossier serveur/petrocores). En local, « ?serveur=http://localhost:8787 » vise le serveur de test.
const PARAMS = new URLSearchParams(location.search);
const SERVEUR_TEST = location.hostname === 'localhost' ? PARAMS.get('serveur') : null;
const SERVEUR = SERVEUR_TEST || 'https://petrocores.petrocores.workers.dev';
let codeEnAttente = PARAMS.get('code') || '';

function idAleatoire() { return Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join(''); }
function idAppareil() {
  let a = lire('petrocores_appareil');
  if (!a) { a = idAleatoire(); ecrire('petrocores_appareil', a); }
  return a;
}
function cleAcces() { return 'petrocores_acces_' + slugEpisode; }
function estVerrouille() { return !!ep.chiffre && !ep.ouvert; }
const b64Octets = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

// Remplace les étapes { id, verrou } par leur contenu déchiffré (AES-GCM, voir outils/chiffrer_episode.mjs). false si la clé ne convient pas.
async function dechiffrerEpisode(cleB64) {
  try {
    const cle = await crypto.subtle.importKey('raw', b64Octets(cleB64), 'AES-GCM', false, ['decrypt']);
    const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64Octets(ep.chiffre.iv) }, cle, b64Octets(ep.chiffre.donnees));
    const secret = JSON.parse(new TextDecoder().decode(clair));
    ep.etapes = ep.etapes.map(e => (e.verrou && secret.etapes[e.id]) || e);
    // 19/11 : variantes Chevalier / Grand Maître des étapes GRATUITES (chiffrées à part : elles contiennent des réponses).
    for (const e of ep.etapes) if (secret.variantes && secret.variantes[e.id]) e.variantes = secret.variantes[e.id];
    if (secret.final) ep.final = secret.final;
    ep.ouvert = true;
    return true;
  } catch (e) { return false; }
}
// 18/11 : après minuit le jour de l'activation, une NOUVELLE partie redemande un code (la partie en cours continue).
function accesPerime() {
  const a = lire(cleAcces());
  return !!(a && a.fin && Date.now() > Number(a.fin));
}
function partieEnCours() {
  const x = lire(cleSauvegarde());
  return !!(x && x.phase && x.phase !== 'fin');
}
// Bouton « Nouvelle partie » : si le code est périmé, on retire la clé et on recharge (les étapes payantes se referment).
function nouvellePartieAcces() {
  if (!accesPerime()) return false;
  effacer(cleAcces());
  location.reload();
  return true;
}
// Au chargement : rouvre le jeu avec la clé gardée sur ce téléphone (marche hors-ligne).
async function ouvrirAccesGarde() {
  if (ep.chiffre && accesPerime() && !partieEnCours()) effacer(cleAcces());
  const a = ep.chiffre && lire(cleAcces());
  if (a && a.cle && !(await dechiffrerEpisode(a.cle))) effacer(cleAcces());   // l'épisode a changé de clé : le code sera redemandé
}
// 18/11 : le code s'active SUR PLACE (le serveur vérifie que le téléphone est près du village) : position demandée une fois.
function positionPourCode() {
  return new Promise(ok => {
    if (!navigator.geolocation) { ok(null); return; }
    navigator.geolocation.getCurrentPosition(
      p => ok({ lat: p.coords.latitude, lon: p.coords.longitude, precision: Math.round(p.coords.accuracy || 0) }),
      () => ok(null), { enableHighAccuracy: true, timeout: 15000, maximumAge: 120000 });
  });
}
const dateJour = ms => new Date(Number(ms)).toLocaleDateString({ fr: 'fr-FR', en: 'en-GB', es: 'es-ES' }[langue] || 'fr-FR',
  { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
// Vérifie un code en ligne (une seule fois), garde la clé, déchiffre. Renvoie null si tout va bien, sinon le message d'erreur (déjà traduit).
async function activerCode(saisie) {
  let d;
  const position = await positionPourCode();
  try {
    const r = await fetch(SERVEUR + '/api/verify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: saisie, appareil: idAppareil(), episode: slugEpisode, position })
    });
    d = await r.json();
  } catch (e) { return t('code_reseau'); }
  if (!d.ok) {
    if (d.raison === 'utilise') return t('code_utilise', { d: d.active ? dateJour(d.active) : '' });
    return t(UI['code_' + d.raison] ? 'code_' + d.raison : 'code_inconnu');
  }
  if (!d.cle || !(await dechiffrerEpisode(d.cle))) return t('code_cle');
  // fin : minuit le jour de l'activation (codes « jour J ») ; la partie en cours n'est jamais coupée (voir accesPerime).
  ecrire(cleAcces(), { code: d.code, cle: d.cle, niveau: d.niveau || 'grandmaitre', fin: d.fin_jour || null, testeur: !!d.testeur });
  majBoutonBug();
  codeEnAttente = '';
  diagnostics = verifierEpisode();
  preparerHorsLigne();   // les photos des étapes ouvertes passent en cache
  return null;
}
function zoneCode(apres) {
  const champ = el('input', { class: 'champ', type: 'text', autocomplete: 'off', autocapitalize: 'characters', placeholder: t('codeChamp'), value: codeEnAttente });
  champ.setAttribute('autocorrect', 'off');
  champ.setAttribute('spellcheck', 'false');
  const msg = el('div', { class: 'message' });
  const valider = bouton(t('codeVerifier'), async () => {
    if (!champ.value.trim()) return;
    valider.disabled = true;
    msg.textContent = t('codeEnCours');
    const erreur = await activerCode(champ.value);
    valider.disabled = false;
    if (erreur) { msg.textContent = erreur; return; }
    toast(t('codeOk'));
    apres();
  });
  champ.addEventListener('keydown', ev => { if (ev.key === 'Enter') valider.click(); });
  return el('div', {}, champ, msg, valider);
}
// En cours de partie, à la fin de la partie gratuite.
function ecranCode(v) {
  v.append(el('h2', {}, t('codeTitre')), el('p', { class: 'texte' }, t('codeExplication')), zoneCode(() => {
    if (ep.niveaux && rangNiveau(niveauMax()) > 0) { S.phase = 'niveau'; S.niveauSuite = true; sauver(); afficher(); return; }
    recalculerOrdre();
    entrerRang(S.rang);
  }));
}
// ---------- 18/11 soir : mode testeur ----------
// Code « Testeur » (admin) : 15 jours, partout, avec « Je suis devant le panneau » et « Signaler un problème ».
const VERSION_APP = 'v30';
function estTesteur() {
  const a = slugEpisode && lire(cleAcces());
  return !!(a && a.testeur && !accesPerime());
}
function majBoutonBug() { const b = $('b-bug'); if (b) b.hidden = !estTesteur(); }
// Lien « ?testeur=1 » (bouton « Mode testeur » de la vitrine) : saisie du code testeur dès l'ouverture.
function ouvrirModeTesteur() {
  const msg = el('p', { class: 'discret' });
  ouvrirCouche(el('div', { class: 'cadre' },
    el('h2', {}, t('testeurTitre')),
    el('p', { class: 'texte' }, t('testeurExplication')),
    zoneCode(() => {
      fermerCouche();
      if (!estTesteur()) toast(t('testeurPasCode'), 6000); else toast(t('testeurOk'));
      afficher();
    }),
    msg,
    bouton(t('fermer'), fermerCouche, 'leger')));
}
// 19/11 : renommée. Elle s'appelait aussi etapeCourante et remplaçait la vraie → en v23 les énigmes s'affichaient vides.
function etapePourBug() {
  try {
    if (!S) return { id: '', nom: 'accueil' };
    if (S.phase === 'final' || S.phase === 'fin') return { id: S.phase, nom: S.phase };
    const e = ep.etapes[S.idx];
    return { id: e ? String(e.id) : '', nom: (S.phase || '') + (e ? ' · ' + (L(e.nom) || e.id) : '') };
  } catch (x) { return { id: '', nom: '' }; }
}
let brouillonBug = '';
function ouvrirBug() {
  const zone = el('textarea', { class: 'champ', rows: 6 });
  zone.value = brouillonBug;
  zone.addEventListener('input', () => { brouillonBug = zone.value; });
  const msg = el('div', { class: 'message' });
  const envoyer = bouton(t('bugEnvoyer'), async () => {
    const texte = zone.value.trim();
    if (!texte) return;
    const a = lire(cleAcces()) || {};
    const et = etapePourBug();
    envoyer.disabled = true;
    msg.textContent = t('codeEnCours');
    try {
      const r = await fetch(SERVEUR + '/api/bug', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: a.code, episode: slugEpisode, etape: et.id, nom_etape: et.nom, lang: langue, niveau: (S && S.niveau) || '',
          appareil: navigator.userAgent.slice(0, 220) + ' · ' + screen.width + '×' + screen.height, version: VERSION_APP, texte })
      });
      const d = await r.json();
      if (!d.ok) throw new Error(d.raison);
      brouillonBug = '';
      fermerCouche();
      toast(t('bugMerci'));
    } catch (e) {
      envoyer.disabled = false;
      msg.textContent = t('bugErreur');
    }
  });
  ouvrirCouche(el('div', { class: 'cadre' },
    el('h2', {}, t('bugBouton')),
    el('p', { class: 'discret' }, t('bugAide') + ' (' + etapePourBug().nom + ')'),
    zone, msg, envoyer,
    bouton(t('fermer'), fermerCouche, 'leger')));
}
// Depuis l'écran d'équipe.
function ouvrirSaisieCode() {
  ouvrirCouche(el('div', { class: 'cadre' },
    el('h2', {}, t('codeTitre')),
    zoneCode(() => { fermerCouche(); afficher(); }),
    bouton(t('fermer'), fermerCouche, 'leger')));
}

// Statistiques anonymes (aucun nom, aucune position) : gardées dans une file si le réseau manque, envoyées dès qu'il revient.
// Pas d'envoi pour la démo ni en ?debug=1 (sauf vers le serveur de test).
function idEtapeStat() { return S.phase === 'final' ? 'final' : String(ep.etapes[S.idx].id); }
function stat(ev, plus) {
  if (!S || slugEpisode === 'demo' || (DEBUG && !SERVEUR_TEST)) return;
  const a = lire(cleAcces());
  const file = lire('petrocores_file') || [];
  file.push(Object.assign({ ev, t: Date.now(), partie: S.partie, episode: slugEpisode, lang: langue, parcours: S.parcours || '', niveau: S.niveau || '', code: a ? a.code : '' }, plus));
  ecrire('petrocores_file', file.slice(-300));
  viderFile();
}
// Fin d'un niveau : le serveur donne (une seule fois par code et par niveau) un code promo pour le niveau suivant.
async function demanderPromo() {
  const a = lire(cleAcces());
  if (!a || !a.code || slugEpisode === 'demo') return null;
  try {
    const r = await fetch(SERVEUR + '/api/promo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: a.code, niveau: S.niveau, episode: slugEpisode, partie: S.partie })
    });
    const d = await r.json();
    return d.ok ? d.promo : null;
  } catch (e) { return null; }
}
let envoiEnCours = false;
async function viderFile() {
  const file = lire('petrocores_file') || [];
  if (!file.length || envoiEnCours || navigator.onLine === false) return;
  envoiEnCours = true;
  try {
    const lot = file.slice(0, 100);
    const r = await fetch(SERVEUR + '/api/event', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ events: lot })
    });
    if (r.ok) ecrire('petrocores_file', (lire('petrocores_file') || []).slice(lot.length));
  } catch (e) { /* hors-ligne : nouvel essai au prochain évènement ou au retour du réseau */ }
  envoiEnCours = false;
}
window.addEventListener('online', viderFile);

// ---------- Écrans ----------
function afficher() {
  if (!ep) { afficherVillages(); return; }
  const v = $('vue');
  arreterVoix();
  const enJeu = S && S.phase && S.phase !== 'fin' && afficher.jeu;
  $('barre').hidden = !afficher.jeu;
  majBarre();
  if (enTrajet() && enJeu) demarrerGps(); else arreterGps();
  v.replaceChildren();
  if (!afficher.jeu) ecranAccueil(v);
  else if (S.phase === 'son') commencerJeu();   // ancien écran « Test du son »
  else if (S.phase === 'code') { if (ep.etapes[S.idx].verrou) ecranCode(v); else { entrerEtape(S.idx); return; } }
  else if (S.phase === 'niveau') ecranNiveau(v);
  else if (S.phase === 'variante') ecranVariante(v);
  else if (enTrajet()) ecranTrajet(v);
  else if (S.phase === 'enigme' || S.phase === 'final') ecranEnigme(v);
  else if (S.phase === 'apres') ecranApres(v);
  else ecranFin(v);
  window.scrollTo(0, 0);
}
function majBarre() {
  document.documentElement.lang = langue;
  $('b-langue').textContent = langue.toUpperCase();
  if (!S) return;
  $('b-voix').textContent = S.voix ? '🔊' : '🔇';
  const marque = ep.niveaux ? (S.niveau && S.phase !== 'niveau' ? L(ep.niveaux[S.niveau].titre).split(' ')[0] + ' · ' : '') : (S.parcours ? S.parcours + ' · ' : '');
  $('b-etape').textContent = marque + (S.phase === 'niveau' ? t('niveauChoisir') : S.phase === 'final' ? t('enigmeFinale')
    : S.phase === 'fin' ? S.equipe
    : S.phase === 'bienvenue' ? t('bienvenue')
    : t('etape') + ' ' + (S.rang + 1) + '/' + S.ordre.length);
  majChrono();
}
function majChrono() { if (S) $('b-chrono').textContent = chronoTexte(secondesJeu()); }

function choixLangue() {
  return el('div', { class: 'ligne' }, ...LANGUES.map(l =>
    el('button', { type: 'button', class: 'langue' + (l === langue ? ' actif' : ''), onclick: () => changerLangue(l) }, l.toUpperCase())));
}
function changerLangue(l) {
  langue = l;
  ecrire('petrocores_langue', l);
  afficher();
}
function nouvelEtat(equipe, parcours, niveau) {
  return {
    equipe, parcours, niveau, partie: idAleatoire(), ordre: calculerOrdre(parcours, niveau), rang: 0, debut: Date.now(), fin: null, penalite: 0, idx: 0, phase: null,
    voix: true, variantes: {}, indices: {}, solutions: {}, fragments: {}, ordreFragments: [], vues: []
  };
}
// Après l'écran d'équipe : trajet jusqu'au panneau de la vidéo de bienvenue, ou la vidéo tout de suite, ou le jeu.
function debutPartie() {
  stat('lancement');
  if (ep.bienvenue_lieu) { S.phase = 'bienvenue'; sauver(); afficher(); }
  else if (ep.bienvenue_video) voirBienvenue();
  else commencerJeu();
}
function voirBienvenue() {
  if (!ep.bienvenue_video) { commencerJeu(); return; }
  if (!S.vues.includes(ep.bienvenue_video)) S.vues.push(ep.bienvenue_video);
  sauver();
  jouerVideo(ep.bienvenue_video, commencerJeu);
}
function lancerPartie() {
  ecrire('petrocores_en_cours', { slug: slugEpisode, titre: ep.titre });
  debloquerVoix();
  demanderEveil();
  afficher.jeu = true;
}

function ecranAccueil(v) {
  v.append(
    el('a', { class: 'bouton leger retour', href: lienPage() }, t('retourVillages')),
    el('img', { class: 'cachet', src: 'icons/blason.png', alt: '' }),
    el('h1', {}, L(ep.titre)),
    choixLangue(),
    el('p', { class: 'texte', style: 'margin-top:14px' }, L(ep.intro)));
  if (ep.duree_min) v.append(el('p', { class: 'discret' }, t('duree') + ' : ' + ep.duree_min + ' ' + t('min')));
  if (ep.avertissement) v.append(el('div', { class: 'encart alerte texte' }, L(ep.avertissement)));
  if (ep.chiffre) {
    if (estVerrouille()) v.append(el('p', { class: 'discret' }, t('gratuitInfo')), bouton(t('jaiUnCode'), ouvrirSaisieCode, 'second'));
    else v.append(el('p', { class: 'discret' }, t('codeOk')));
  }

  const enCours = S && S.phase;
  if (enCours) {
    v.append(el('p', { class: 'discret' }, S.equipe + ' · ' + chronoTexte(secondesJeu())));
    v.append(bouton(t('reprendre'), () => {
      if (S.phase === 'fin') { afficher.jeu = true; afficher(); return; }
      lancerPartie();
      afficher();
    }));
    v.append(bouton(t('nouvelle'), () => confirmer(t('nouvelleConfirme'), () => {
      effacer(cleSauvegarde());
      effacer('petrocores_en_cours');
      if (nouvellePartieAcces()) return;
      S = null;
      afficher();
    }), 'second'));
  } else {
    const nom = el('input', { class: 'champ', id: 'nom', type: 'text', maxLength: 30, autocomplete: 'off' });
    const code = el('input', { class: 'champ', id: 'code', type: 'text', autocomplete: 'off', autocapitalize: 'characters' });
    const msg = el('div', { class: 'message' });
    v.append(el('label', { htmlFor: 'nom' }, t('equipe')), nom);
    if (ep.codes_equipe) v.append(el('label', { htmlFor: 'code' }, t('code')), code);
    // Parcours : l'organisateur dit à chaque groupe sa lettre (ordre différent des stations).
    let parcours = null;
    if (ep.parcours && !ep.niveaux) {
      const choix = Object.keys(ep.parcours).map(k => el('button', {
        type: 'button', class: 'langue', 'data-k': k, onclick: () => {
          parcours = k;
          for (const b of choix) b.classList.toggle('actif', b.dataset.k === k);
        }
      }, t('parcours', { n: k })));
      v.append(el('label', {}, t('choisirParcours')), el('div', { class: 'ligne parcours' }, ...choix));
    }
    v.append(msg, bouton(t('commencer'), () => {
      const equipe = nom.value.trim();
      if (!equipe) { msg.textContent = t('equipeVide'); return; }
      if (ep.codes_equipe && !ep.codes_equipe.includes(hashCode(code.value.trim().toUpperCase()))) {
        msg.textContent = t('codeFaux');
        return;
      }
      if (ep.parcours && !ep.niveaux && !parcours) { msg.textContent = t('parcoursVide'); return; }
      if (ep.niveaux) {
        S = nouvelEtat(equipe, null, null);   // niveau choisi à l'écran suivant (le plus haut ouvert est proposé)
        S.parcours = parcoursAuHasard(S.partie);
        S.ordre = calculerOrdre(S.parcours, S.niveau);
        S.phase = 'niveau';
        sauver();
        lancerPartie();
        afficher();
        return;
      }
      S = nouvelEtat(equipe, parcours);
      lancerPartie();
      debutPartie();
    }));
  }
  if (etatHorsLigne) v.append(el('p', { class: 'discret', id: 'horsligne' }, etatHorsLigne()));
  else v.append(el('p', { class: 'discret', id: 'horsligne' }));
  ajouterBoutonInstaller(v);
  if (DEBUG) { v.append(el('p', { id: 'debug-voix', class: 'discret' })); majDebugVoix(); }
  if (DEBUG && diagnostics.length) v.append(el('div', { id: 'diagnostic' }, diagnostics.join('\n')));
}

// « Choisissez votre quête » : au départ (avec ou sans code), et de nouveau quand un code est saisi en cours de partie.
function ecranNiveau(v) {
  const max = rangNiveau(niveauMax());
  // 02/12 (Gonzalo) : Écuyer présélectionné par défaut ; on garde le niveau déjà choisi s'il est ouvert (aussi après un code tapé en cours de partie).
  let choisi = (S.niveau && rangNiveau(S.niveau) <= max) ? S.niveau : 'ecuyer';
  v.append(el('h1', {}, t('niveauChoisir')));
  const cartes = NIVEAUX.map((id, r) => {
    const n = ep.niveaux[id], ouvert = r <= max;
    return el('button', {
      type: 'button', class: 'carte-niveau' + (ouvert ? '' : ' ferme'), 'data-id': id,
      onclick: () => {
        if (!ouvert) return;
        choisi = id;
        maj();
        parler([voixItem(n.voix, 'niveau_' + id)]);
      }
    }, el('b', {}, L(n.titre)), el('span', { class: 'sous' }, L(n.sous)), el('span', { class: 'desc' }, L(n.desc)),
      ouvert ? '' : el('span', { class: 'verrou' }, t('niveauVerrou', { n: nomNiveau(id) })));
  });
  const maj = () => cartes.forEach(c => c.classList.toggle('actif', c.dataset.id === choisi));
  maj();
  v.append(...cartes, bouton(t('niveauCommencer'), () => confirmer(t('niveauConfirme', { n: L(ep.niveaux[choisi].titre) }), () => choisirNiveau(choisi))));
}
function choisirNiveau(id) {
  S.niveau = id;
  S.ordre = calculerOrdre(S.parcours, id);
  if (S.niveauSuite) { delete S.niveauSuite; sauver(); entrerRang(S.rang); return; }
  S.phase = null;
  sauver();
  debutPartie();
}
function ouvrirNiveauInfo() {
  const n = ep.niveaux[S.niveau || 'ecuyer'];
  ouvrirCouche(el('div', { class: 'cadre' },
    el('h2', {}, L(n.titre)), el('p', { class: 'discret' }, L(n.sous)), el('p', { class: 'texte' }, L(n.desc)),
    bouton(t('fermer'), fermerCouche, 'leger')));
}

function ecranVariante(v) {
  const base = ep.etapes[S.idx];
  v.append(el('h2', {}, L(base.nom)), el('p', {}, t('choisirVariante')));
  for (const x of base.variantes) {
    v.append(bouton(L(x.label), () => {
      S.variantes[S.idx] = x.id;
      apresVariante();
    }, 'second'));
  }
}

function ecranTrajet(v) {
  const e = cible();
  const cfg = cfgNiveau();
  const enigme = S.phase === 'trajet' && e.trouver && cfg.trajet && cfg.trajet !== 'photo';
  const boussole = enigme && cfg.trajet === 'boussole';
  if (!enigme) v.append(el('h2', {}, L(e.nom)));   // Chevalier / Grand Maître : le nom du lieu trahirait l'énigme
  if (enigme) {
    const textes = [voixItem(e.trouver, cleVoix('trouver'))];
    v.append(el('p', { class: 'texte enigme-lieu' }, L(e.trouver)));
    v.append(bouton(ep.narrateur ? t('ecouterNarrateur', { n: L(ep.narrateur) }) : t('ecouter'), () => parler(textes), 'leger'));
    parlerAuto(textes);
  } else v.append(el('p', { class: 'texte' }, L(e.consigne_trajet) || t('rendezVous')));
  if (boussole) {
    v.append(el('canvas', { id: 'boussole' }), el('p', { id: 'boussole-info', class: 'discret centre' }));
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function' && !capAutorise) {
      const b = bouton(t('boussoleActiver'), () => DeviceOrientationEvent.requestPermission()
        .then(r => { if (r === 'granted') { capAutorise = true; ecouterBoussole(); b.remove(); } }).catch(() => {}), 'second');
      v.append(b);
    } else ecouterBoussole();
    v.append(el('p', { id: 'direction', class: 'direction centre', hidden: true }));
    v.append(el('p', { id: 'distance', hidden: true }), el('p', { id: 'gps', class: 'discret' }));
  } else {
    v.append(el('canvas', { id: 'carte' }));
    v.append(el('p', { id: 'direction', class: 'direction centre', hidden: true, 'data-enigme': enigme ? '1' : '0' }));
    v.append(el('p', { id: 'distance' }), el('p', { id: 'gps', class: 'discret' }));
  }
  v.append(el('div', { id: 'zone-alerte', class: 'encart alerte zone-alerte', role: 'alert', hidden: true }));
  if (DEBUG) v.append(el('p', { id: 'debug-gps' }));
  v.append(el('div', { id: 'gps-exact', class: 'encart alerte', hidden: true }, t('gpsExact')));
  if (!enigme) { if (e.photo) v.append(imagePhoto(e.photo)); }
  else if (!boussole && e.photo) {
    // Chevalier : la photo du lieu devient un indice (même pénalité qu'un indice).
    S.photosLieu = S.photosLieu || {};
    if (S.photosLieu[S.idx]) v.append(imagePhoto(e.photo));
    else {
      const b = bouton(t('photoLieu', { p: dureeTexte(penaliteIndice()) }), () => {
        S.photosLieu[S.idx] = 1;
        S.penalite += penaliteIndice();
        stat('indice', { etape: String(e.id) + '_photo' });
        sauver();
        majChrono();
        b.replaceWith(imagePhoto(e.photo));
      }, 'leger');
      v.append(b);
    }
  }
  // 07/11 : bouton sous la photo du panneau ; visible en mode testeur (18/11).
  v.append(bouton(t(panneauToujours() || e.panneau ? 'devantPanneau' : 'arrive'), arrivee, 'second'));
  v.lastChild.id = 'secours';
  v.lastChild.hidden = !panneauToujours();
  v.append(el('p', { class: 'discret' }, t('ecranAllume')));
  majTrajet();
}

function ecranEnigme(v) {
  const e = etapeCourante();
  const type = e.type || 'texte';
  v.append(el('h2', {}, S.phase === 'final' ? t('enigmeFinale') : L(e.nom)));
  if (S.phase === 'final') {
    v.append(zoneFragments());
    // Finale verrouillée tant qu'il manque un fragment.
    const n = fragmentsManquants();
    if (n) { v.append(el('div', { class: 'encart alerte' }, n === 1 ? t('manqueUn') : t('manquent', { n }))); return; }
  }
  if (e.photo) v.append(imagePhoto(e.photo));
  // 07/11 : revoir la vidéo de cette étape directement (en plus du menu ☰).
  const videoIci = S.phase !== 'final' ? videoEtape(S.idx) : null;
  if (videoIci && S.vues.includes(videoIci)) v.append(bouton(t('revoirVideo', { n: L(e.nom) }), () => jouerVideo(videoIci), 'leger'));
  if (e.recit) v.append(el('p', { class: 'texte' }, L(e.recit)));
  const textes = [voixItem(e.recit, cleVoix('recit')), voixItem(e.question, cleVoix('question'))];
  const ecoute = bouton(ep.narrateur ? t('ecouterNarrateur', { n: L(ep.narrateur) }) : t('ecouter'), () => {
    ecoute.classList.remove('clignote');
    parler(textes);
  }, 'ecouter');
  v.append(ecoute);
  if (e.silence && S.phase !== 'final') { ecoute.hidden = true; v.append(el('div', { class: 'encart' }, t('silence'))); }
  if (DEBUG) { v.append(el('p', { id: 'debug-voix', class: 'discret' })); majDebugVoix(); }
  if (e.question) v.append(el('p', { class: 'question texte' }, L(e.question)));
  if (e.affiche) v.append(el('p', { class: 'affiche' }, e.affiche));

  const msg = el('div', { class: 'message' });
  const faux = () => {
    msg.textContent = t('faux');
    v.classList.remove('secoue');
    void v.offsetWidth;
    v.classList.add('secoue');
    if (navigator.vibrate) navigator.vibrate(200);
  };

  if (!e.question) {
    v.append(bouton(t('continuer'), reussir));
  } else if (type === 'choix') {
    for (const c of e.choix || []) {
      v.append(bouton(L(c), () => { choixEstBon(e, c) ? reussir() : faux(); }, 'choix'));
    }
    v.append(msg);
  } else if (type === 'photo' && !(e.reponses || []).length) {
    if (e.photo_repere) v.append(imagePhoto(e.photo_repere));
    v.append(bouton(t('trouve'), reussir));
  } else {
    if (type === 'photo' && e.photo_repere) v.append(imagePhoto(e.photo_repere));
    const chiffres = type === 'code' && (e.reponses || []).every(r => /^\d+$/.test(r));
    const champ = el('input', {
      class: 'champ', type: 'text', autocomplete: 'off', placeholder: t('votreReponse'),
      inputMode: chiffres ? 'numeric' : 'text'
    });
    champ.setAttribute('autocorrect', 'off');
    champ.setAttribute('spellcheck', 'false');
    const valider = () => { bonneReponse(e, champ.value) ? reussir() : faux(); };
    champ.addEventListener('keydown', ev => { if (ev.key === 'Enter') valider(); });
    v.append(champ, msg, bouton(t('valider'), valider));
  }
  if (e.question) zoneIndices(v, e);
  parlerAuto(textes);
  surveillerLecture(ecoute);
}

function zoneIndices(v, e) {
  const cle = cleEtape();
  const cfg = cfgNiveau();
  const indices = (e.indices || []).slice(0, cfg.indices || Infinity);
  const liste = el('div');
  const actions = el('div');
  v.append(liste, actions);

  const maj = () => {
    const vus = S.indices[cle] || 0;
    liste.replaceChildren(...indices.slice(0, vus).map(x => el('div', { class: 'indice texte' }, L(x))));
    actions.replaceChildren();
    if (vus < indices.length) {
      const p = dureeTexte(penaliteIndice());
      actions.append(bouton(t('indice', { n: vus + 1, t: indices.length, p }), () => {
        S.indices[cle] = vus + 1;
        S.penalite += penaliteIndice();
        stat('indice', { etape: idEtapeStat() });
        sauver();
        majChrono();
        maj();
        parler([voixItem(indices[vus], cleVoix('indice' + (vus + 1)))]);
      }, 'leger'));
    } else if ((e.reponses || []).length && cfg.passer !== false) {
      const p = dureeTexte(penaliteSolution());
      actions.append(bouton(t('solution', { p }), () => confirmer(t('solutionConfirme', { p }), () => {
        S.solutions[cle] = texteSolution(e);
        S.penalite += penaliteSolution();
        stat('solution', { etape: idEtapeStat() });
        reussir();
      }), 'leger'));
    }
  };
  maj();
}

function zoneFragments() {
  const cases = fragmentsAffiches();
  if (!cases.length) return null;
  const trouves = cases.filter(f => f !== undefined).length;
  return el('div', {},
    el('p', { class: 'discret' }, t('fragmentsTrouves', { n: trouves, t: cases.length })),
    el('div', { class: 'fragments' }, ...cases.map(f =>
      el('span', { class: 'fragment' + (f === undefined ? ' vide' : '') }, f === undefined ? '?' : f))));
}

function ecranApres(v) {
  const e = resoudre(S.idx);
  const solution = S.solutions[S.idx];
  v.append(el('h2', {}, solution !== undefined ? t('etaitReponse', { r: solution }) : t('bravo')));
  if (e.apres) v.append(el('p', { class: 'texte' }, L(e.apres)));
  if (S.fragments[S.idx] !== undefined) {
    v.append(el('p', { class: 'discret' }, t('fragment')));
    v.append(el('div', { class: 'fragments' }, el('span', { class: 'fragment' }, S.fragments[S.idx])));
  }
  const textes = [voixItem(e.apres, cleVoix('apres'))];
  if (!lieuSilencieux()) v.append(bouton(t('ecouter'), () => parler(textes), 'leger'));
  const dernier = S.rang + 1 >= S.ordre.length;
  if (!dernier) {
    // Nouveau lieu (pas une question enchaînée au même endroit) : on annonce la destination.
    const suite = resoudre(S.ordre[S.rang + 1]);
    const cache = suite.trouver && cfgNiveau().trajet && cfgNiveau().trajet !== 'photo';
    if (suite.deverrouillage !== 'reponse' && aDesCoordonnees(suite) && !cache) v.append(el('p', { class: 'question' }, t('prochaine', { n: L(suite.nom) })));
  }
  v.append(bouton(t(!dernier ? 'suivante' : ep.final ? 'versFinale' : 'terminer'), etapeSuivante));
  parlerAuto(textes);
}

// ---------- Parchemin d'honneur (14/11) : noms des joueurs + chemin + sceau, dessiné sur un canvas ----------
// Les noms restent dans la sauvegarde du téléphone (S.noms) : rien n'est envoyé au serveur.
const NOMS_MAX = 6;
function ecranNoms(v) {
  v.append(el('h1', {}, t('nomsTitre')));
  v.append(el('p', { class: 'texte' }, t('nomsExplication')));
  const champs = [];
  for (let n = 0; n < NOMS_MAX; n++) {
    const c = el('input', { class: 'champ', type: 'text', maxLength: 24, autocomplete: 'off', autocapitalize: 'words',
      placeholder: t('nomsChamp', { n: n + 1 }), value: (S.noms || [])[n] || '' });
    champs.push(c);
    v.append(c);
  }
  v.append(el('p', { class: 'discret', style: 'text-align:center' }, t('nomsPrive')));
  v.append(bouton(t('nomsSceller'), () => {
    S.noms = champs.map(c => c.value.trim().replace(/\s+/g, ' ')).filter(Boolean);
    S.nomsSaisis = true;
    sauver();
    afficher();
  }));
  v.append(bouton(t('passer'), () => { S.noms = S.noms || []; S.nomsSaisis = true; sauver(); afficher(); }, 'second'));
  setTimeout(() => champs[0].focus(), 50);
}

function chargerImage(src) {
  return new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
}
// Hasard reproductible : le même parchemin à chaque affichage d'une même partie.
function hasard(graine) {
  let s = 0; for (const c of String(graine)) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function lignesTexte(g, texte, largeur) {
  const mots = texte.split(' '), lignes = [];
  let l = '';
  for (const m of mots) {
    const essai = l ? l + ' ' + m : m;
    if (g.measureText(essai).width > largeur && l) { lignes.push(l); l = m; } else l = essai;
  }
  if (l) lignes.push(l);
  return lignes;
}
function texteAjuste(g, texte, x, y, largeur, police, taille) {
  let tl = taille;
  do { g.font = police.replace('{t}', tl); tl -= 2; } while (g.measureText(texte).width > largeur && tl > 14);
  g.fillText(texte, x, y);
}
function croixTemple(g, x, y, r, couleur) {
  g.save(); g.translate(x, y); g.fillStyle = couleur;
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    g.moveTo(-r * 0.16, -r * 0.16); g.lineTo(-r * 0.42, -r); g.quadraticCurveTo(0, -r * 0.86, r * 0.42, -r);
    g.lineTo(r * 0.16, -r * 0.16); g.closePath(); g.fill();
    g.rotate(Math.PI / 2);
  }
  g.fillRect(-r * 0.2, -r * 0.2, r * 0.4, r * 0.4);
  g.restore();
}
function roseDesVents(g, x, y, r, encre) {
  g.save(); g.translate(x, y); g.strokeStyle = encre; g.fillStyle = encre; g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, r * 0.62, 0, 7); g.stroke();
  for (let k = 0; k < 8; k++) {
    const long = k % 2 === 0 ? r : r * 0.55;
    g.beginPath(); g.moveTo(0, -long); g.lineTo(r * 0.12, 0); g.lineTo(0, r * 0.12); g.lineTo(-r * 0.12, 0); g.closePath();
    k % 4 === 0 ? g.fill() : g.stroke();
    g.rotate(Math.PI / 4);
  }
  g.rotate(0); g.font = 'bold ' + Math.round(r * 0.42) + 'px Georgia, serif'; g.textAlign = 'center';
  g.fillText('N', 0, -r - 8);
  g.restore();
}
// Points du chemin de l'équipe (étapes avec coordonnées, dans l'ordre joué, doublons proches retirés).
function pointsChemin() {
  const pts = [];
  for (const i of S.ordre || []) {
    const e = resoudre(i);
    if (!aDesCoordonnees(e)) continue;
    const der = pts[pts.length - 1];
    if (der && distanceM(der, e) < 12) continue;
    pts.push({ lat: e.lat, lon: e.lon });
  }
  return pts;
}

async function dessinerParchemin() {
  const W = 1080, H = 1440;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rnd = hasard((S.partie || '') + (S.equipe || ''));
  const ENCRE = '#3b2a1a', ROUGE = '#8c2f23', OR = '#9a7432';
  const sceau = sceauGagne(S.penalite);
  const imgSceau = await chargerImage('sceaux/sceau_' + sceau + '.png');

  // fond sombre + feuille au bord irrégulier
  g.fillStyle = '#1c1a17'; g.fillRect(0, 0, W, H);
  const bord = [];
  const M = 34, pas = 26;
  for (let x = M; x <= W - M; x += pas) bord.push([x, M + rnd() * 16]);
  for (let y = M; y <= H - M; y += pas) bord.push([W - M - rnd() * 16, y]);
  for (let x = W - M; x >= M; x -= pas) bord.push([x, H - M - rnd() * 16]);
  for (let y = H - M; y >= M; y -= pas) bord.push([M + rnd() * 16, y]);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 30;
  g.beginPath(); bord.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
  const fond = g.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.85);
  fond.addColorStop(0, '#f1e2bd'); fond.addColorStop(0.65, '#e3c993'); fond.addColorStop(1, '#b98e52');
  g.fillStyle = fond; g.fill();
  g.restore();
  g.save();
  g.beginPath(); bord.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.clip();
  // taches et grain du vieux papier
  for (let k = 0; k < 900; k++) {
    g.fillStyle = 'rgba(110,70,30,' + (rnd() * 0.06).toFixed(3) + ')';
    g.beginPath(); g.arc(rnd() * W, rnd() * H, 1 + rnd() * 3, 0, 7); g.fill();
  }
  for (let k = 0; k < 7; k++) {
    const x = rnd() * W, y = rnd() * H, r = 30 + rnd() * 90;
    const tache = g.createRadialGradient(x, y, 0, x, y, r);
    tache.addColorStop(0, 'rgba(140,95,40,.10)'); tache.addColorStop(1, 'rgba(140,95,40,0)');
    g.fillStyle = tache; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // bord brûlé
  g.lineWidth = 26; g.strokeStyle = 'rgba(90,50,15,.35)';
  g.beginPath(); bord.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.stroke();
  g.restore();

  // double cadre + coins
  g.strokeStyle = OR; g.lineWidth = 3; g.strokeRect(84, 84, W - 168, H - 168);
  g.lineWidth = 1.5; g.strokeRect(96, 96, W - 192, H - 192);
  for (const [x, y] of [[90, 90], [W - 90, 90], [90, H - 90], [W - 90, H - 90]]) croixTemple(g, x, y, 22, ROUGE);

  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = ENCRE;
  // en-tête
  croixTemple(g, W / 2, 190, 52, ROUGE);
  g.font = 'italic 30px Georgia, serif'; g.fillStyle = OR;
  g.fillText(t('parcheminOrdre'), W / 2, 290);
  g.fillStyle = ENCRE;
  texteAjuste(g, t('parcheminTitre').toUpperCase(), W / 2, 366, W - 260, 'bold {t}px Georgia, serif', 70);
  g.strokeStyle = OR; g.lineWidth = 2;
  g.beginPath(); g.moveTo(260, 396); g.lineTo(W - 260, 396); g.stroke();
  g.beginPath(); g.arc(W / 2, 396, 6, 0, 7); g.fillStyle = ROUGE; g.fill(); g.fillStyle = ENCRE;

  // texte de reconnaissance
  let y = 462;
  g.font = 'italic 34px Georgia, serif';
  g.fillText(t('parcheminIntro'), W / 2, y); y += 70;
  const noms = (S.noms && S.noms.length) ? S.noms : [S.equipe];
  g.fillStyle = ROUGE;
  const ligneNoms = noms.length > 1 ? noms.slice(0, -1).join(', ') + ' & ' + noms[noms.length - 1] : noms[0];
  g.font = 'bold italic 56px Georgia, serif';
  let lignes = lignesTexte(g, ligneNoms, W - 260);
  if (lignes.length > 2) { g.font = 'bold italic 44px Georgia, serif'; lignes = lignesTexte(g, ligneNoms, W - 240); }
  for (const l of lignes.slice(0, 3)) { g.fillText(l, W / 2, y); y += 62; }
  g.fillStyle = ENCRE;
  if (S.noms && S.noms.length) { g.font = 'italic 32px Georgia, serif'; g.fillText(t('parcheminCompagnie', { e: S.equipe }), W / 2, y); y += 56; }
  g.font = 'italic 34px Georgia, serif';
  g.fillText(t(S.noms && S.noms.length === 1 ? 'parcheminExploit1' : 'parcheminExploit'), W / 2, y); y += 58;
  texteAjuste(g, L(ep.titre), W / 2, y, W - 240, 'bold {t}px Georgia, serif', 42); y += 54;
  const date = new Date(S.fin || Date.now()).toLocaleDateString(VOIX_LANG[langue], { day: 'numeric', month: 'long', year: 'numeric' });
  g.font = 'italic 32px Georgia, serif';
  g.fillText(t('parcheminDate', { d: date, t: chronoTexte(secondesJeu()) }), W / 2, y);

  // carte du chemin parcouru
  const cx0 = 150, cy0 = y + 75, cw = W - 300, ch = Math.max(190, Math.min(270, H - 330 - 70 - cy0));
  g.strokeStyle = 'rgba(59,42,26,.55)'; g.lineWidth = 2; g.setLineDash([2, 6]);
  g.strokeRect(cx0, cy0, cw, ch); g.setLineDash([]);
  g.font = 'italic 24px Georgia, serif'; g.fillStyle = OR;
  g.fillText(t('parcheminChemin'), W / 2, cy0 - 12);
  roseDesVents(g, cx0 + 62, cy0 + 70, 40, 'rgba(59,42,26,.75)');
  // collines et arbres à la plume
  g.strokeStyle = 'rgba(59,42,26,.35)'; g.lineWidth = 2;
  for (let k = 0; k < 5; k++) {
    const hx = cx0 + 140 + rnd() * (cw - 220), hy = cy0 + 40 + rnd() * (ch - 70);
    g.beginPath(); g.moveTo(hx - 26, hy); g.quadraticCurveTo(hx - 13, hy - 18, hx, hy); g.quadraticCurveTo(hx + 13, hy - 18, hx + 26, hy); g.stroke();
  }
  const pts = pointsChemin();
  if (pts.length >= 2) {
    const lat0 = pts.reduce((s, p) => s + p.lat, 0) / pts.length, k = Math.cos(lat0 * Math.PI / 180);
    const xs = pts.map(p => p.lon * k), ys = pts.map(p => p.lat);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    const span = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) * cw / ch, 0.0003);
    const e = (cw - 160) / span;
    const X = p => cx0 + cw / 2 + 30 + (p.lon * k - mx) * e, Y = p => cy0 + ch / 2 - (p.lat - my) * e;
    g.strokeStyle = ROUGE; g.lineWidth = 4; g.setLineDash([12, 9]); g.lineCap = 'round';
    g.beginPath(); pts.forEach((p, n) => n ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p))); g.stroke();
    g.setLineDash([]);
    pts.forEach((p, n) => {
      if (n === pts.length - 1) return;
      g.fillStyle = n === 0 ? ENCRE : '#5a4632';
      g.beginPath(); g.arc(X(p), Y(p), n === 0 ? 11 : 7, 0, 7); g.fill();
    });
    const fin = pts[pts.length - 1];
    g.strokeStyle = ROUGE; g.lineWidth = 7;
    g.beginPath(); g.moveTo(X(fin) - 15, Y(fin) - 15); g.lineTo(X(fin) + 15, Y(fin) + 15);
    g.moveTo(X(fin) + 15, Y(fin) - 15); g.lineTo(X(fin) - 15, Y(fin) + 15); g.stroke();
  }

  // signature + sceau
  const sy = Math.min(cy0 + ch + 70, H - 330);  // sceau et « ✠ Sceau » au-dessus de la devise
  g.textAlign = 'left'; g.fillStyle = ENCRE;
  g.font = 'italic 44px "Brush Script MT", "Segoe Script", cursive';
  g.fillText(t('parcheminSigne'), 150, sy + 20);
  g.strokeStyle = ENCRE; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(150, sy + 36); g.lineTo(520, sy + 36); g.stroke();
  g.font = 'italic 24px Georgia, serif'; g.fillText(t('parcheminRole'), 150, sy + 68);
  g.fillStyle = ROUGE; g.font = 'bold 26px Georgia, serif';
  g.fillText('✠ ' + t('sceau_' + sceau), 150, sy + 112);
  g.textAlign = 'center'; g.font = '20px Georgia, serif'; g.fillStyle = 'rgba(59,42,26,.7)';
  g.fillText('escape-game-dordogne.fr', W / 2, H - 112);
  g.font = 'italic 22px Georgia, serif'; g.fillText(t('parcheminDevise'), W / 2, H - 144);
  if (imgSceau) {
    g.save(); g.translate(W - 260, sy + 40); g.rotate(-0.2);
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
    g.drawImage(imgSceau, -110, -110, 220, 220 * imgSceau.height / imgSceau.width);
    g.restore();
  }
  return c;
}

function nomFichierParchemin() {
  return ('parchemin-' + (S.equipe || 'templiers')).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase() + '.png';
}
function enregistrerParchemin(canvas) {
  const a = el('a', { href: canvas.toDataURL('image/png'), download: nomFichierParchemin() });
  document.body.append(a); a.click(); a.remove();
}
function partagerParchemin(canvas) {
  canvas.toBlob(blob => {
    const f = new File([blob], nomFichierParchemin(), { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f], title: t('parcheminTitre'), text: t('parcheminPartage') + ' ' + L(ep.titre) + ' · escape-game-dordogne.fr' }).catch(() => {});
    } else enregistrerParchemin(canvas);
  }, 'image/png');
}

function ecranFin(v) {
  if (!S.nomsSaisis) { ecranNoms(v); return; }
  const f = ep.final || {};
  v.append(el('h1', {}, t('victoire')));
  if (S.solutions.final !== undefined) v.append(el('p', { class: 'discret' }, t('etaitReponse', { r: S.solutions.final })));
  v.append(el('p', { class: 'discret', style: 'text-align:center;margin:0' }, S.equipe + ' · ' + t('tempsFinal')));
  v.append(el('p', { class: 'temps' }, chronoTexte(secondesJeu())));
  if (S.penalite) v.append(el('p', { class: 'discret', style: 'text-align:center' }, t('dontPenalites', { p: dureeTexte(S.penalite) })));
  const sceau = sceauGagne(S.penalite);
  const image = el('img', { class: 'parchemin', alt: t('parcheminTitre') });
  const actions = el('div', { class: 'actions-parchemin' });
  v.append(image, actions);
  dessinerParchemin().then(canvas => {
    image.src = canvas.toDataURL('image/png');
    actions.append(bouton(t('parcheminEnregistrer'), () => enregistrerParchemin(canvas)));
    if (navigator.share) actions.append(bouton(t('parcheminPartager'), () => partagerParchemin(canvas), 'leger'));
    actions.append(bouton(t('nomsModifier'), () => { S.nomsSaisis = false; sauver(); afficher(); }, 'leger'));
  });
  if (PROMOS && ep.niveaux && rangNiveau(S.niveau) < NIVEAUX.length - 1 && lire(cleAcces())) {
    const zone = el('div', { class: 'encart promo', hidden: !S.promo }, S.promo ? t('promoFin', { c: S.promo }) : '');
    v.append(zone);
    if (!S.promo) demanderPromo().then(c => {
      if (!c) return;
      S.promo = c;
      sauver();
      zone.textContent = t('promoFin', { c });
      zone.hidden = false;
    });
  }
  v.append(el('p', { class: 'nom-sceau' }, t('sceau_' + sceau)));
  v.append(el('p', { class: 'texte' }, t('sceauMot_' + sceau)));
  if (f.texte) v.append(el('p', { class: 'texte' }, L(f.texte)));
  const textes = [{ t: UI['sceauMot_' + sceau][langue] || UI['sceauMot_' + sceau].fr, k: 'sceau_' + sceau }, voixItem(f.texte, 'final_texte')];
  v.append(bouton(t('ecouter'), () => parler(textes), 'leger'));
  v.append(bouton(t('nouvelle'), () => confirmer(t('nouvelleConfirme'), () => {
    effacer(cleSauvegarde());
    effacer('petrocores_en_cours');
    if (nouvellePartieAcces()) return;
    S = null;
    afficher.jeu = false;
    afficher();
  }), 'second'));
  parlerAuto(textes);
}

// ---------- Accueil : un bouton par village (villages.json), distance au parking, itinéraire ----------
const RAYON_PARKING = 25;   // m : si villages.json ne donne pas "rayon_m" pour le point d'arrivée
let villages = [], villageOuvert = null;
let idWatchVillage = null, posVillage = null, gpsVillageErreur = false, confirmVillage = 0, arriveVillage = false;

function lienPage(slug) {
  const p = new URLSearchParams();
  if (slug) p.set('episode', slug);
  if (DEBUG) p.set('debug', '1');
  return 'index.html' + (p.toString() ? '?' + p : '');
}
function texteDistance(m) {
  if (m < 1000) return (m < 100 ? Math.round(m) : Math.round(m / 10) * 10) + ' m';
  const dec = m < 100000 ? 1 : 0;
  return (m / 1000).toLocaleString(VOIX_LANG[langue], { minimumFractionDigits: dec, maximumFractionDigits: dec }) + ' km';
}
function afficherVillages() {
  const v = $('vue');
  document.documentElement.lang = langue;
  $('barre').hidden = true;
  v.replaceChildren();
  if (villageOuvert) ecranVillage(v, villageOuvert); else ecranVillages(v);
  window.scrollTo(0, 0);
}
function ecranVillages(v) {
  v.append(el('img', { class: 'cachet', src: 'icons/blason.png', alt: '' }), choixLangue(),
    el('h1', { class: 'centre' }, t('choisirVillage')));
  const enCours = lire('petrocores_en_cours');
  if (enCours && enCours.slug) v.append(el('a', { class: 'bouton', href: lienPage(enCours.slug) }, t('reprendre') + ' · ' + L(enCours.titre)));
  for (const x of villages) {
    const ouvert = x.statut === 'ouvert';
    v.append(el('button', { type: 'button', class: 'bouton village' + (ouvert ? '' : ' bientot'), disabled: !ouvert, onclick: () => ouvrirVillage(x) },
      L(x.nom), ouvert ? null : el('span', { class: 'mention' }, t('bientot'))));
  }
  if (DEBUG) v.append(el('a', { class: 'bouton leger', href: lienPage('demo') }, t('demo')));
  ajouterBoutonInstaller(v);
}
function ouvrirVillage(x) {
  villageOuvert = x;
  history.pushState({ village: x.id }, '');   // le bouton retour Android revient à la liste
  afficherVillages();
  demarrerGpsVillage();
}
function fermerVillage() {
  arreterGpsVillage();
  villageOuvert = null;
  afficherVillages();
}
window.addEventListener('popstate', ev => {
  if (!ep && villageOuvert && !(ev.state && ev.state.village)) fermerVillage();
});
function ecranVillage(v, x) {
  const a = x.arrivee;
  v.append(bouton(t('retourVillages'), () => history.back(), 'leger retour'), el('h1', {}, L(x.nom)));
  if (a) {
    v.append(el('p', { id: 'distance', class: 'village' }), el('p', { id: 'gps', class: 'discret' }));
    if (DEBUG) v.append(el('p', { id: 'debug-gps' }));
    v.append(el('div', { id: 'arrive-parking', class: 'encart', hidden: true }, t('arriveParking', { l: L(a.label) })));
    if (a.label) v.append(el('p', {}, t('rendezVousLieu', { l: L(a.label) })));
  }
  if (x.duree_min) v.append(el('p', { class: 'discret' }, t('duree') + ' : ' + x.duree_min + ' ' + t('min')));
  if (a) v.append(bouton(t('itineraire'), () => ouvrirItineraire(a), 'second'));
  if (x.statut === 'ouvert' && x.episode) v.append(el('a', { class: 'bouton', href: lienPage(x.episode) }, t('commencer')));
  majVillage();
}
function ouvrirItineraire(a) {
  const ll = a.lat + ',' + a.lon;
  const applis = [
    ['Google Maps', 'https://www.google.com/maps/dir/?api=1&destination=' + ll + '&travelmode=driving'],
    [t('plansApple'), 'https://maps.apple.com/?daddr=' + ll + '&dirflg=d'],
    ['Waze', 'https://waze.com/ul?ll=' + ll + '&navigate=yes']
  ];
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) applis.unshift(applis.splice(1, 1)[0]);
  ouvrirCouche(el('div', { class: 'cadre' },
    el('p', {}, t('ouvrirAvec')),
    ...applis.map(([nom, url]) => el('a', { class: 'bouton second', href: url, target: '_blank', rel: 'noopener' }, nom)),
    bouton(t('fermer'), fermerCouche, 'leger')));
}
function demarrerGpsVillage() {
  posVillage = null;
  gpsVillageErreur = false;
  confirmVillage = 0;
  arriveVillage = false;
  if (!navigator.geolocation) { gpsVillageErreur = true; majVillage(); return; }
  if (idWatchVillage !== null) return;
  idWatchVillage = navigator.geolocation.watchPosition(
    p => surPositionVillage({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, ts: p.timestamp }),
    err => { if (err.code === 1) { gpsVillageErreur = true; majVillage(); } },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
  );
}
function arreterGpsVillage() {
  if (idWatchVillage !== null) navigator.geolocation.clearWatch(idWatchVillage);
  idWatchVillage = null;
}
function surPositionVillage(p) {
  if (p.ts === undefined) p.ts = Date.now();
  const nouvelle = !posVillage || p.ts !== posVillage.ts;
  posVillage = p;
  gpsVillageErreur = false;
  const a = villageOuvert && villageOuvert.arrivee;
  if (a && nouvelle && p.acc <= ACCURACY_DECLENCHE) {
    confirmVillage = distanceM(p, a) <= (a.rayon_m || RAYON_PARKING) ? confirmVillage + 1 : 0;
    if (confirmVillage >= CONFIRMATIONS && !arriveVillage) {
      arriveVillage = true;
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    }
  }
  majVillage();
}
function majVillage() {
  const a = villageOuvert && villageOuvert.arrivee;
  if (!a || !$('distance')) return;
  const p = posVillage;
  const brute = p ? distanceM(p, a) : null;
  // Loin du parking, une position imprécise suffit : ± 300 m ne change rien à « 12,4 km ».
  const utilisable = p && (p.acc <= ACCURACY_MAX || p.acc * 10 <= brute);
  const approx = p && p.acc > ACCURACY_DECLENCHE && brute < 1000;
  $('distance').textContent = gpsVillageErreur ? '' : utilisable ? t('vousEtesA', { d: (approx ? '≈ ' : '') + texteDistance(brute) }) : '… m';
  $('gps').textContent = gpsVillageErreur ? t('activerLocalisation')
    : !p ? t('gpsAttente')
    : t(p.acc <= ACCURACY_DECLENCHE ? 'gpsOk' : 'gpsFaible', { n: Math.round(p.acc) });
  $('arrive-parking').hidden = !arriveVillage;
  if (DEBUG) {
    $('debug-gps').textContent = 'acc ' + (p ? p.acc.toFixed(1) + ' m' : '-') + ' | brute ' + (p ? brute.toFixed(1) + ' m' : '-')
      + ' | conf ' + confirmVillage + '/' + CONFIRMATIONS + ' | rayon ' + (a.rayon_m || RAYON_PARKING) + ' m';
  }
}
async function demarrerVillages() {
  try {
    const r = await fetch('villages.json');
    if (!r.ok) throw new Error(r.status);
    villages = (await r.json()).villages || [];
  } catch (e) {
    $('vue').replaceChildren(el('p', {}, t('erreurVillages')));
    return;
  }
  afficherVillages();
  if (DEBUG) window.PETRO = { surPositionVillage };
}

// ---------- Installation ----------
let invitationInstall = null;
window.addEventListener('beforeinstallprompt', ev => {
  ev.preventDefault();
  invitationInstall = ev;
  if (!afficher.jeu && ep) afficher();
});
function ajouterBoutonInstaller(v) {
  const installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (installee || !(invitationInstall || ios)) return;
  v.append(bouton(t('installer'), () => {
    if (invitationInstall) invitationInstall.prompt();
    else toast(t('installerIos'), 8000);
  }, 'leger'));
}

// ---------- Hors-ligne : met l'épisode et ses photos en cache dès le chargement ----------
function listePhotos() {
  const noms = new Set();
  const ajouter = o => { if (o.photo) noms.add(o.photo); if (o.photo_repere) noms.add(o.photo_repere); };
  for (const e of ep.etapes) {
    ajouter(e);
    for (const v of e.variantes || []) ajouter(v);
  }
  if (ep.final) { ajouter(ep.final); if (ep.final.image) noms.add(ep.final.image); }
  return [...noms].map(urlPhoto);
}
async function preparerHorsLigne() {
  if (!window.caches) return;
  const cache = await caches.open(CACHE_MEDIA);
  const urls = [urlEpisode.href, ...listePhotos()];
  let faits = 0, echecs = [];
  const maj = () => {
    etatHorsLigne = () => faits < urls.length ? t('horsLigne') + ' : ' + faits + '/' + urls.length
      : echecs.length ? t('horsLigneKo') : t('horsLignePret');
    const n = $('horsligne');
    if (n) n.textContent = etatHorsLigne();
  };
  maj();
  for (const u of urls) {
    try {
      if (u === urlEpisode.href || !(await cache.match(u))) await cache.add(u);
    } catch (e) {
      if (!(await cache.match(u))) { echecs.push(u); diagnostics.push('Fichier introuvable : ' + u); }
    }
    faits++;
    maj();
  }
}

// ---------- Vérification de l'épisode (console, et écran avec ?debug=1) ----------
function verifierEpisode() {
  const pb = [];
  const trilingue = (o, ou) => {
    if (!o) return;
    for (const l of LANGUES) if (!o[l]) pb.push(ou + ' : texte « ' + l + ' » manquant');
  };
  const verifierEtape = (e, ou) => {
    for (const c of ['nom', 'consigne_trajet', 'trouver', 'recit', 'question', 'apres']) trilingue(e[c], ou + '.' + c);
    if (e.via) trilingue(e.via.nom, ou + '.via.nom');
    if (e.zone_interdite) trilingue(e.zone_interdite.message, ou + '.zone_interdite.message');
    (e.indices || []).forEach((x, i) => trilingue(x, ou + '.indices[' + i + ']'));
    (e.choix || []).forEach((x, i) => trilingue(x, ou + '.choix[' + i + ']'));
    if (e.type && !['texte', 'code', 'choix', 'photo'].includes(e.type)) pb.push(ou + ' : type inconnu « ' + e.type + ' »');
    if (e.type === 'choix' && !(e.choix || []).some(c => choixEstBon(e, c))) pb.push(ou + ' : aucun choix ne correspond aux réponses');
  };
  trilingue(ep.titre, 'titre');
  trilingue(ep.intro, 'intro');
  trilingue(ep.narrateur, 'narrateur');
  trilingue(ep.avertissement, 'avertissement');
  ep.etapes.forEach((e, i) => {
    if (e.verrou) return;
    const ou = 'etape ' + (i + 1);
    verifierEtape(e, ou);
    (e.variantes || []).forEach(v => {
      trilingue(v.label, ou + '/' + v.id + '.label');
      verifierEtape(v, ou + '/' + v.id);
    });
    if (e.selection === 'heure' && !e.variantes) pb.push(ou + ' : selection « heure » sans variantes');
    (e.variantes || []).forEach(v => {
      if (!(v.reponses || e.reponses || []).length) pb.push(ou + '/' + v.id + ' : pas de réponses');
      if (e.selection === 'niveau' && !NIVEAUX.includes(v.niveau)) pb.push(ou + '/' + v.id + ' : niveau inconnu « ' + v.niveau + ' »');
      if (e.selection === 'memoire' && v.si_absent && !ep.etapes.some(x => (x.variantes || []).some(y => y.id === v.si_absent)) && (!ep.chiffre || ep.ouvert))
        pb.push(ou + '/' + v.id + ' : si_absent « ' + v.si_absent + ' » inconnu');
    });
    if (Array.isArray(e.niveaux)) e.niveaux.forEach(n => { if (!NIVEAUX.includes(n)) pb.push(ou + ' : niveaux contient « ' + n + ' » inconnu'); });
  });
  if (ep.bienvenue_lieu) {
    trilingue(ep.bienvenue_lieu.nom, 'bienvenue_lieu.nom');
    trilingue(ep.bienvenue_lieu.consigne_trajet, 'bienvenue_lieu.consigne_trajet');
    if (!aDesCoordonnees(ep.bienvenue_lieu)) pb.push('bienvenue_lieu : lat/lon manquants');
  }
  if (ep.parcours) {
    const stations = ep.stations || {};
    for (const id of ep.depart || []) if (indexEtape(id) < 0) pb.push('depart : étape « ' + id + ' » inconnue');
    for (const s in stations) for (const id of stations[s]) if (indexEtape(id) < 0) pb.push('stations.' + s + ' : étape « ' + id + ' » inconnue');
    for (const k in ep.parcours) for (const s of ep.parcours[k]) if (!stations[s]) pb.push('parcours ' + k + ' : station « ' + s + ' » inconnue');
  }
  const positions = ep.etapes.map(e => e.position).filter(x => x !== undefined);
  if (new Set(positions).size !== positions.length) pb.push('fragments : deux étapes ont la même « position »');
  if (ep.final && !ep.final.verrou) {
    for (const c of ['question', 'recit', 'texte']) trilingue(ep.final[c], 'final.' + c);
    (ep.final.indices || []).forEach((x, i) => trilingue(x, 'final.indices[' + i + ']'));
    if (!ep.final.reponse && !ep.final.reponses) pb.push('final : réponse manquante');
  }
  pb.forEach(p => console.warn('[episode] ' + p));
  return pb;
}

// ---------- Démarrage ----------
async function demarrer() {
  const params = new URLSearchParams(location.search);
  const memoire = lire('petrocores_langue');
  const nav = (navigator.language || 'fr').slice(0, 2);
  langue = LANGUES.includes(memoire) ? memoire : LANGUES.includes(nav) ? nav : 'fr';
  $('vue').append(el('p', {}, t('chargement')));

  $('b-langue').addEventListener('click', () => {
    changerLangue(LANGUES[(LANGUES.indexOf(langue) + 1) % LANGUES.length]);
  });
  $('b-voix').addEventListener('click', () => {
    S.voix = !S.voix;
    if (!S.voix) arreterVoix();
    sauver();
    majBarre();
  });
  $('b-menu').addEventListener('click', ouvrirMenu);
  if ($('b-bug')) $('b-bug').addEventListener('click', ouvrirBug);
  preparerVoix();
  document.addEventListener('click', debloquerVoix, { once: true });
  document.addEventListener('touchend', debloquerVoix, { once: true });
  window.addEventListener('resize', dessinerCarte);
  setInterval(() => {
    if (!S || !afficher.jeu) return;
    if (S.phase !== 'fin') majChrono();
    if (enTrajet()) majTrajet();
  }, 1000);
  // Copie de test (app-coly/, <base href="../app/">) : pas de service worker, pour ne jamais toucher au cache du jeu en ligne.
  if ('serviceWorker' in navigator && !window.PETRO_COPIE_TEST) navigator.serviceWorker.register('sw.js').catch(() => {});

  const slug = params.get('episode');
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) { demarrerVillages(); return; }
  slugEpisode = slug;
  urlEpisode = new URL(slug === 'demo' ? 'demo-episode.json' : '../scenario/' + slug + '/episode.json', document.baseURI);
  try {
    const r = await fetch(urlEpisode);
    if (!r.ok) throw new Error(r.status);
    ep = await r.json();
  } catch (e) {
    $('vue').replaceChildren(el('p', {}, t(String(e.message) === '404' ? 'episodeAbsent' : 'erreurEpisode')),
      el('a', { class: 'bouton second', href: lienPage() }, t('retourVillages')));
    return;
  }
  // "photos_dossier" se lit depuis app/, comme les vidéos ; sans ce champ : photos/ à côté de l'épisode.
  urlPhotos = ep.photos_dossier ? new URL(ep.photos_dossier, document.baseURI) : new URL('photos/', urlEpisode);
  chargerIndexVoix();
  await ouvrirAccesGarde();
  // Lien ou QR code « ?code=… » : 18/11, le code est seulement PRÉ-REMPLI dans l'écran de saisie (après l'église) ;
  // il ne s'active qu'à ce moment-là, sur place (règle « valable le jour de l'activation »).
  diagnostics = verifierEpisode();
  S = lire(cleSauvegarde());
  if (S) completerEtat();
  afficher.jeu = false;
  afficher();
  majBoutonBug();
  if (params.get('testeur') === '1' && !estTesteur() && ep.chiffre) ouvrirModeTesteur();
  preparerHorsLigne();
  viderFile();
  if (DEBUG) window.PETRO = { surPosition };
}
demarrer();
