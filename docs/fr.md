# TMDB

Les sorties des films et des séries que vous suivez, d'après
[The Movie Database (TMDB)](https://www.themoviedb.org), dans le calendrier
de Gladys, sur le tableau de bord et dans les scènes : sorties au cinéma et en
numérique des films dans votre pays, prochains épisodes des séries et, si vous
le souhaitez, les films populaires bientôt au cinéma.

This product uses the TMDB API but is not endorsed or certified by TMDB (ce
produit utilise l'API de TMDB sans être approuvé ni certifié par TMDB). Cette
intégration n'est pas affiliée à TMDB.

Développée sans compte TMDB : elle est testée sur les réponses documentées de
TMDB, pas sur le service réel. Vos retours sont les bienvenus.

## Ce que vous obtenez

- **Un calendrier par utilisateur**, « Sorties films et séries », privé tant
  que vous ne le partagez pas. Il couvre deux semaines en arrière et un an en
  avant :
  - la **sortie au cinéma** et la **sortie en numérique** (VOD, streaming,
    avec la plateforme quand TMDB la nomme) de chaque film suivi, dans le pays
    choisi par l'administrateur. Un film sans date dans ce pays affiche sa
    date de sortie mondiale ;
  - chaque **épisode** daté des séries suivies (`S02E03 · titre`, avec la
    chaîne ou la plateforme) ;
  - en option, les **10 films les plus populaires** bientôt au cinéma dans ce
    pays.
- Chaque événement dure la journée (TMDB donne des jours, pas des heures),
  avec le résumé et un lien vers la page TMDB.
- **Des déclencheurs de scène** : une sortie aujourd'hui, un nouvel épisode
  annoncé.
- **Une action de scène** pour lire la prochaine sortie et le nombre de
  sorties de la semaine.
- **Un widget de tableau de bord** avec le nombre de la semaine et les
  prochaines sorties.

## Configuration

### Administrateur

1. Créez un compte gratuit sur [themoviedb.org](https://www.themoviedb.org),
   puis demandez une clé d'API dans **Paramètres → API** (usage personnel).
2. Dans Gladys, ouvrez l'intégration et collez la **clé d'API** ou le
   **jeton d'accès en lecture** (le long) : les deux fonctionnent.
3. Réglez le **pays** des dates de sortie (deux lettres : FR, BE, CH, CA,
   US… ; FR par défaut) et la **langue** des titres, des résumés et des textes
   des scènes (français par défaut).

Le statut de l'intégration passe au rouge quand la clé manque ou que TMDB la
refuse, avec la raison.

### Chaque utilisateur

Dans **Mes calendriers**, activez l'intégration et remplissez :

- **Films suivis** : titres, identifiants TMDB (`#603`) ou adresses TMDB
  (`https://www.themoviedb.org/movie/603-the-matrix`), séparés par des
  virgules ;
- **Séries suivies** : de même, pour les séries (`#1396`,
  `https://www.themoviedb.org/tv/1396`) ;
- **Ajouter les films populaires à venir**, si vous le souhaitez.

Un titre prend le premier résultat de TMDB. La description de votre
calendrier dit lequel a été retenu, liste les autres films ou séries du même
titre et ce qui est introuvable : saisissez l'identifiant pour choisir. 25
films et 25 séries au plus. **Partagez** le calendrier pour l'utiliser dans
les scènes et sur le tableau de bord : comme les scènes de calendrier de
Gladys, ils ne voient que les calendriers partagés.

## Actions

- **Vérifier** : relit TMDB maintenant pour tous les utilisateurs et compte
  les sorties à venir. Affiché en rouge quand TMDB est illisible ou refuse la
  clé.
- **Chercher un titre** : les meilleurs résultats de TMDB pour un titre,
  films et séries, avec leurs identifiants à coller dans une liste.

## Scènes

**Déclencheurs**

- **Sortie aujourd'hui** : à 9 h, pour chaque film qui sort aujourd'hui (au
  cinéma ou en numérique) et chaque épisode diffusé aujourd'hui. Filtres :
  titre, type (films ou séries), origine (titres suivis ou films populaires).
  Variables : titre, type, sortie (`Au cinéma`, `En numérique (Netflix)`,
  `S02E03`), titre de l'épisode, chaîne, date, suivi par.
- **Nouvel épisode annoncé** : une série suivie sans prochain épisode en
  reçoit un (nouvelle saison datée, retour de pause). Filtre : titre.
  Variables : titre, épisode, chaîne, date, jours restants, suivi par.

Le déclencheur du cœur « un événement de calendrier approche » fonctionne
aussi sur ces calendriers.

**Action**

- **Lire la prochaine sortie** : d'un titre (ou de son début), d'un type, ou
  la plus proche de toutes. Sorties : trouvé (1 ou 0), titre, type, sortie,
  épisode, date, jours restants (-1 sans date), statut, et le nombre de
  sorties des 7 prochains jours. Combinez-la avec « Continuer seulement si »
  pour envoyer un message le vendredi quand il y a du nouveau.

## Tableau de bord

Le widget **Prochaines sorties** affiche le nombre des 7 prochains jours, les
prochaines sorties (7, 14 ou 31 jours) et où en est chaque titre suivi
(prochaine sortie, pas encore de date, sorti, terminée). Réglages : films,
séries ou les deux, la période, et des interrupteurs pour masquer le nombre,
les statuts ou les films populaires. Touchez une sortie pour lire son résumé
et ouvrir sa page TMDB.

## Limites

- TMDB n'a pas de quota quotidien mais une limite de débit (environ 50 appels
  par seconde) : l'intégration espace ses appels et relit chaque titre toutes
  les 6 heures, un appel par film et deux par série. Les conditions
  d'utilisation de TMDB s'appliquent à votre clé.
- TMDB donne des jours de sortie, pas des heures : tout est sur la journée,
  et le déclencheur « Sortie aujourd'hui » part à 9 h.
- Les dates de sortie sont renseignées par la communauté TMDB : une date peut
  manquer ou changer. Un film sans date dans votre pays affiche sa date
  mondiale.
- Seule la prochaine saison d'une série est lue : une série datée un an à
  l'avance montre son premier épisode, la suite arrive quand TMDB la date.
- 500 sorties par calendrier au plus.
- Le déclencheur de 9 h est mémorisé en mémoire vive : un redémarrage de
  l'intégration entre 9 h et 9 h 05 peut envoyer deux fois les sorties du jour.

## Dépannage

- **Statut rouge « Pas de clé TMDB »** : collez la clé dans la configuration.
- **Statut rouge « TMDB refuse la clé »** : vérifiez-la dans les paramètres
  de TMDB ; les événements déjà là restent jusqu'au retour de la clé.
- **Un titre n'est pas le bon** : lancez **Chercher un titre**, puis mettez
  son identifiant (`#…`) dans votre liste.
- **Rien dans les scènes ni sur le tableau de bord** : partagez votre
  calendrier dans **Mes calendriers**.
- **Journaux** : `LOG_LEVEL=debug` montre chaque lecture ; la clé n'y figure
  jamais.

## Crédits

Données : [The Movie Database (TMDB)](https://www.themoviedb.org).

<img src="https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" width="120">

This product uses the TMDB API but is not endorsed or certified by TMDB.
