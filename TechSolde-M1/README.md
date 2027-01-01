# TechSolde — M1 · Utilisateurs et rôles

Le service Node.js sert une interface en français et une API REST avec MongoDB. Les cinq autres modules figurent dans le menu et restent désactivés.

## Fusion avec les autres services

Copiez ce dossier dans le dépôt commun, par exemple sous `services/users`. Gardez son propre `package.json` et lancez les commandes depuis ce dossier. Le service M1 gère uniquement les utilisateurs, les rôles et l’authentification.

- Pour la passerelle, routez `/api/auth/*`, `/api/users`, `/api/users/*`, `/api/roles` et `/api/roles/*` vers M1 sans réécrire les chemins. Transmettez l’en-tête Authorization. Consultez `openapi.json` pour les schémas.
- Les autres services peuvent transmettre le jeton du client à `GET /api/auth/me` pour obtenir son identité et son rôle. Utilisez le champ numérique `id` comme référence utilisateur.
- L’interface dans `public/` utilise des URL relatives à la racine. Si vous utilisez une interface commune, servez-la sur la même origine que la passerelle et raccordez les entrées M2 à M6 dans le menu. Le serveur M1 écoute sur 127.0.0.1 pour le développement local.
- Les identifiants fournis dans la collection Postman sont réservés à la démonstration. Chaque membre initialise sa propre base locale. Aucun fichier de données n’est fourni.

## Démonstration locale

Avec Node.js 24.2 ou plus récent, depuis le dossier TechSolde-M1, exécutez dans PowerShell

```powershell
npm.cmd ci
npm.cmd run mongo
```

Gardez ce terminal ouvert et lancez `npm.cmd run demo` dans un deuxième terminal du dossier TechSolde-M1. Si MongoDB écoute déjà sur 127.0.0.1:27017, passez directement à `npm.cmd run demo`. Le premier démarrage de `npm.cmd run mongo` télécharge le serveur MongoDB 8.0.12 (environ 750 Mo sous Windows). Le lanceur utilise le dossier persistant `.mongo/`, sans authentification et uniquement sur la boucle locale. Réservez-le aux données de développement.

La démo est accessible sur http://127.0.0.1:3001/login. MongoDB Compass peut se connecter à `mongodb://127.0.0.1:27017` pour voir les collections `users`, `roles` et `counters` dans `techsolde_demo`.

Ouvrez le lien affiché dans le terminal. La page de connexion apparaît en premier. Pour tester l’administration, saisissez `admin@techsolde.test` et `TechSolde2026!`. Pour vous inscrire, cliquez sur « Créer un compte client » ou ouvrez /register. La démo MongoDB démarre avec ses propres exemples. Utilisez uniquement des données fictives.

## Tests Postman

1. Importez `TechSolde.postman_collection.json` dans Postman Desktop.
2. Ouvrez la collection et choisissez **Run collection**. Conservez les 20 requêtes dans l’ordre. Aucun environnement Postman supplémentaire n’est nécessaire.
3. La première requête utilise les identifiants de démonstration et enregistre le JWT. Les requêtes suivantes enregistrent les identifiants du rôle et de l’utilisateur. Chaque exécution supprime le rôle temporaire et supprime définitivement le compte de test après avoir vérifié sa désactivation.
4. Vérifiez les 28 assertions. Les codes 401, 403, 404 et 409 correspondent aux refus attendus. Pour relancer la même collection en ligne de commande, exécutez `npm.cmd run postman` depuis le dossier TechSolde-M1.

| Action | Utilisateurs | Rôles |
|---|---|---|
| Créer | POST /api/users | POST /api/roles |
| Lister | GET /api/users | GET /api/roles |
| Consulter | GET /api/users/{id} | GET /api/roles/{id} |
| Modifier | PUT /api/users/{id} | PUT /api/roles/{id} |
| Désactiver ou réactiver | PATCH /api/users/{id} | — |
| Supprimer définitivement | DELETE /api/users/{id} | DELETE /api/roles/{id} |

## Base du projet

Démarrez MongoDB au préalable. La variable d’environnement `MONGODB_URI` permet de changer de serveur. Le service choisit la base `techsolde` en mode projet et `techsolde_demo` en mode démo. Exécutez une seule instance du service par base pour que les modifications de rôles et d’utilisateurs restent séquentielles.

```powershell
$env:ADMIN_PASSWORD = Read-Host "Mot de passe initial de 8 à 128 caractères" -MaskInput
npm.cmd start
```

Utilisez PowerShell 7 pour -MaskInput. Connectez-vous sur http://127.0.0.1:3000 avec admin@techsolde.test et le mot de passe choisi. Le serveur lit ADMIN_PASSWORD au démarrage et l’utilise uniquement pour initialiser la base MongoDB techsolde. Choisissez un mot de passe distinct de la démo. PORT permet de modifier le port avant le lancement.

La clé JWT aléatoire change à chaque démarrage sauf si JWT_SECRET est défini avec un secret aléatoire d’au moins 32 octets. Les jetons expirent après une heure. Le navigateur les garde dans sessionStorage. La déconnexion locale efface le jeton du navigateur. La désactivation et les changements de rôle invalident les jetons existants sur ce service.

## Intégration

Consultez /openapi.json pour le contrat et lancez `npm.cmd test` pour les tests sur un serveur MongoDB temporaire isolé.

- POST /api/auth/register inscrit un client. POST /api/auth/login renvoie token et user.
- GET /api/auth/me renvoie le compte courant avec l’en-tête Authorization: Bearer <token>.
- Les collections /api/users et /api/roles acceptent GET et POST. Les ressources /api/users/{id} et /api/roles/{id} acceptent GET, PUT et DELETE. Ces routes exigent le rôle Administrateur (1).
- PATCH /api/users/{id} avec `{"active":0}` désactive le compte et révoque ses sessions. `{"active":1}` le réactive. DELETE /api/users/{id} supprime définitivement le document MongoDB et renvoie HTTP 204. Un administrateur ne peut ni désactiver ni supprimer son propre compte.
- Les rôles Administrateur (1) et Client (2) sont réservés. Un rôle attribué reste protégé contre la suppression, même pour un compte désactivé. Les nouveaux rôles ne donnent aucun droit d’administration.

Ce projet est configuré pour le développement local. L’intégration à la passerelle et le déploiement sont à coordonner avec l’équipe.
