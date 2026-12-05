// -----------------------------------------------------------------------------
// Texts produced by the container, in the four languages of the Gladys
// interface. The calendar name, its description and the event names follow
// the language of the user who owns the calendar; scene texts follow the
// `language` setting (a scene action carries no user); the widget the
// language of the viewer. Titles come from TMDB, in the `language` setting.
// -----------------------------------------------------------------------------

export const LOCALES = { en: 'en-GB', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' };

/** Labels of the title statuses (src/releases.js STATUS_CODES). */
export const STATUS_TEXT = {
  en: {
    dated: 'Release dated',
    no_date: 'No date yet',
    released: 'Released',
    ended: 'Ended',
    canceled: 'Canceled',
  },
  fr: {
    dated: 'Sortie datée',
    no_date: 'Pas encore de date',
    released: 'Sorti',
    ended: 'Terminée',
    canceled: 'Annulé',
  },
  de: {
    dated: 'Termin bekannt',
    no_date: 'Noch kein Termin',
    released: 'Erschienen',
    ended: 'Beendet',
    canceled: 'Abgesagt',
  },
  es: {
    dated: 'Estreno con fecha',
    no_date: 'Aún sin fecha',
    released: 'Estrenado',
    ended: 'Finalizada',
    canceled: 'Cancelado',
  },
};

/** Labels of the release types (src/releases.js RELEASE_TYPES). */
export const TYPE_TEXT = {
  en: { theatrical: 'In theaters', digital: 'Digital', release: 'Release', episode: 'Episode' },
  fr: { theatrical: 'Au cinéma', digital: 'En numérique', release: 'Sortie', episode: 'Épisode' },
  de: { theatrical: 'Im Kino', digital: 'Digital', release: 'Start', episode: 'Folge' },
  es: { theatrical: 'En cines', digital: 'En digital', release: 'Estreno', episode: 'Episodio' },
};

/** Labels of the kinds of title. */
export const KIND_TEXT = {
  en: { movie: 'Movie', tv: 'TV show' },
  fr: { movie: 'Film', tv: 'Série' },
  de: { movie: 'Film', tv: 'Serie' },
  es: { movie: 'Película', tv: 'Serie' },
};

/** The other texts. Functions take the value they show. */
export const TEXT = {
  en: {
    calendar: 'Movie and TV releases',
    popularName: 'popular upcoming movies',
    following: 'Followed:',
    popular: (country) => `With the popular upcoming movies (${country}).`,
    none: 'Nothing followed yet: add titles or TMDB ids in the settings of your account.',
    notFound: 'Not found on TMDB:',
    unavailable: 'TMDB unreachable, retried later:',
    noKey: 'No TMDB key: an administrator enters it in the configuration of the integration.',
    badKey: 'TMDB refuses the key: an administrator checks it in the configuration.',
    sameTitle: (title) => `Same title as "${title}":`,
    tooMany: (count) => `${count} more ignored (25 per list at most)`,
    truncated: (count) => `${count} later release(s) left out (500 at most)`,
    credit: 'Data: TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.',
    today: 'Today',
    tomorrow: 'Tomorrow',
    inDays: (count) => `In ${count} days`,
    thisWeek: 'This week',
    loading: 'Reading TMDB…',
    noShared: 'No shared releases calendar: share yours from the TMDB integration page.',
    nothing: 'No release in this period.',
    searchEmpty: (query) => `Nothing found on TMDB for "${query}".`,
    searchFound: (list) => `Found: ${list}. Add the id (#…) to your list.`,
    searchMissing: 'Type a title to search.',
    check: (titles, releases) => `TMDB read: ${titles} title(s), ${releases} upcoming release(s).`,
    checkFailed: 'TMDB could not be read. Try again in a few minutes.',
  },
  fr: {
    calendar: 'Sorties films et séries',
    popularName: 'films populaires à venir',
    following: 'Suivis :',
    popular: (country) => `Avec les films populaires à venir (${country}).`,
    none: 'Rien de suivi : ajoutez des titres ou des identifiants TMDB dans votre compte.',
    notFound: 'Introuvable sur TMDB :',
    unavailable: 'TMDB injoignable, nouvel essai plus tard :',
    noKey: "Pas de clé TMDB : un administrateur la saisit dans la configuration de l'intégration.",
    badKey: 'TMDB refuse la clé : un administrateur la vérifie dans la configuration.',
    sameTitle: (title) => `Même titre que « ${title} » :`,
    tooMany: (count) => `${count} de plus ignoré(s) (25 par liste au plus)`,
    truncated: (count) => `${count} sortie(s) plus lointaine(s) omise(s) (500 au plus)`,
    credit:
      'Données : TMDB. Ce produit utilise l’API de TMDB sans être approuvé ni certifié par TMDB.',
    today: "Aujourd'hui",
    tomorrow: 'Demain',
    inDays: (count) => `Dans ${count} jours`,
    thisWeek: 'Cette semaine',
    loading: 'Lecture de TMDB…',
    noShared:
      "Aucun calendrier de sorties partagé : partagez le vôtre depuis la page de l'intégration.",
    nothing: 'Aucune sortie sur cette période.',
    searchEmpty: (query) => `Rien trouvé sur TMDB pour « ${query} ».`,
    searchFound: (list) => `Trouvé : ${list}. Ajoutez l'identifiant (#…) à votre liste.`,
    searchMissing: 'Saisissez un titre à chercher.',
    check: (titles, releases) => `TMDB lu : ${titles} titre(s), ${releases} sortie(s) à venir.`,
    checkFailed: 'TMDB est illisible. Réessayez dans quelques minutes.',
  },
  de: {
    calendar: 'Film- und Serienstarts',
    popularName: 'beliebte kommende Filme',
    following: 'Verfolgt:',
    popular: (country) => `Mit den beliebten kommenden Filmen (${country}).`,
    none: 'Noch nichts verfolgt: Füge Titel oder TMDB-IDs in deinem Konto hinzu.',
    notFound: 'Nicht auf TMDB gefunden:',
    unavailable: 'TMDB nicht erreichbar, später neuer Versuch:',
    noKey: 'Kein TMDB-Schlüssel: Eine Person mit Adminrechten trägt ihn in der Konfiguration ein.',
    badKey: 'TMDB lehnt den Schlüssel ab: Eine Person mit Adminrechten prüft ihn.',
    sameTitle: (title) => `Gleicher Titel wie „${title}“:`,
    tooMany: (count) => `${count} weitere ignoriert (höchstens 25 pro Liste)`,
    truncated: (count) => `${count} spätere Termin(e) weggelassen (höchstens 500)`,
    credit:
      'Daten: TMDB. Dieses Produkt nutzt die TMDB-API, ist aber nicht von TMDB unterstützt oder zertifiziert.',
    today: 'Heute',
    tomorrow: 'Morgen',
    inDays: (count) => `In ${count} Tagen`,
    thisWeek: 'Diese Woche',
    loading: 'TMDB wird gelesen…',
    noShared: 'Kein geteilter Kalender: Teile deinen auf der Seite der Integration.',
    nothing: 'Kein Termin in diesem Zeitraum.',
    searchEmpty: (query) => `Nichts auf TMDB gefunden für „${query}“.`,
    searchFound: (list) => `Gefunden: ${list}. Füge die ID (#…) deiner Liste hinzu.`,
    searchMissing: 'Gib einen Titel zum Suchen ein.',
    check: (titles, releases) =>
      `TMDB gelesen: ${titles} Titel, ${releases} kommende(r) Termin(e).`,
    checkFailed: 'TMDB ist nicht lesbar. Versuche es in ein paar Minuten erneut.',
  },
  es: {
    calendar: 'Estrenos de cine y series',
    popularName: 'películas populares por estrenar',
    following: 'Seguidos:',
    popular: (country) => `Con las películas populares por estrenar (${country}).`,
    none: 'Nada seguido: añada títulos o identificadores de TMDB en su cuenta.',
    notFound: 'No encontrado en TMDB:',
    unavailable: 'TMDB inaccesible, nuevo intento más tarde:',
    noKey:
      'Sin clave de TMDB: un administrador la introduce en la configuración de la integración.',
    badKey: 'TMDB rechaza la clave: un administrador la comprueba en la configuración.',
    sameTitle: (title) => `Mismo título que «${title}»:`,
    tooMany: (count) => `${count} más ignorado(s) (25 por lista como máximo)`,
    truncated: (count) => `${count} estreno(s) posterior(es) omitido(s) (500 como máximo)`,
    credit:
      'Datos: TMDB. Este producto utiliza la API de TMDB, pero TMDB no lo respalda ni lo certifica.',
    today: 'Hoy',
    tomorrow: 'Mañana',
    inDays: (count) => `Dentro de ${count} días`,
    thisWeek: 'Esta semana',
    loading: 'Leyendo TMDB…',
    noShared:
      'Ningún calendario de estrenos compartido: comparta el suyo desde la página de la integración.',
    nothing: 'Ningún estreno en este periodo.',
    searchEmpty: (query) => `Nada encontrado en TMDB para «${query}».`,
    searchFound: (list) => `Encontrado: ${list}. Añada el identificador (#…) a su lista.`,
    searchMissing: 'Escriba un título para buscar.',
    check: (titles, releases) =>
      `TMDB leído: ${titles} título(s), ${releases} estreno(s) próximo(s).`,
    checkFailed: 'No se pudo leer TMDB. Inténtelo de nuevo en unos minutos.',
  },
};

/** The table of a language, English when unknown. */
export const pick = (table, language) => table[language] ?? table.en;

/** Every language of a table entry, for a message `{ en, fr, de, es }`. */
export function allLanguages(render) {
  return Object.fromEntries(Object.keys(TEXT).map((language) => [language, render(language)]));
}

/**
 * An action failure: Gladys shows in red what a handler throws, in green what
 * it returns. The message is the multi-language object.
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

/** `mer. 16 déc.` */
export function formatDay(release, language) {
  return new Intl.DateTimeFormat(LOCALES[language] ?? LOCALES.en, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(release.start));
}

/** `In theaters`, `Digital (Netflix)`, `S02E03`. */
export function releaseDetail(release, language) {
  if (release.type === 'episode') {
    return release.code || pick(TYPE_TEXT, language).episode;
  }
  const type = pick(TYPE_TEXT, language)[release.type];
  return release.note ? `${type} (${release.note})` : type;
}

/** Today, tomorrow, in N days. */
export function relativeDay(days, language) {
  const text = pick(TEXT, language);
  if (days <= 0) {
    return text.today;
  }
  return days === 1 ? text.tomorrow : text.inDays(days);
}
