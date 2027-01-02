# TechSolde · Guide de soutenance

**L’idée à présenter** — TechSolde réunit la gestion d’une boutique de produits technologiques dans une console d’administration. Pour montrer comment les services communiquent, suivez une vente depuis le calcul de la remise jusqu’à la détection d’un coupon épuisé.

## 1. Lancer la démonstration

### Avec Docker Compose · atelier Consul

Utilisez Docker Desktop en mode conteneurs Linux ou Docker Engine avec BuildKit et Compose v2.17 ou plus récent. Les images incluent Node.js 24 et MongoDB. Pour une nouvelle copie, lancez `git clone --branch main https://github.com/mayssazaghrate/TechSolde.git` puis `cd TechSolde`. Restez à la racine du dépôt.

**Une seule commande démarre le projet complet.**

```powershell
docker compose up -d --build
```

Ouvrez [la console](http://127.0.0.1:5180) et choisissez **Remplir les identifiants de démonstration** puis **Se connecter**. Le compte est `admin@techsolde.test` et le mot de passe est `TechSolde2026!`. Au premier lancement, `seed` crée les exemples via la passerelle. Sa sortie avec le code **0** est normale. Le tableau de bord démarre ensuite.

**Si des ports sont occupés sous Windows**, exécutez `$env:TECHSOLDE_PORT_PREFIX='1'` dans PowerShell avant la commande de démarrage. Ajoutez alors un 1 devant chaque port hôte du guide, y compris dans Postman. La console passe à **15180**, Consul à **18500** et la passerelle à **15000**. Les ports internes demeurent identiques.

### Sans Docker · développement local

Avec Node.js 24.2 ou plus récent, npm et MongoDB sur `127.0.0.1:27017`, lancez `npm run setup` puis `npm run demo` à la racine. Si MongoDB manque, ouvrez un autre terminal après le setup et laissez `npm --prefix TechSolde-M1 run mongo` actif. La console et le compte sont les mêmes. La passerelle locale partage le port **3100** avec Commerce. Arrêtez la démo avec **Ctrl+C**.

## 2. Architecture et partage du travail

Le navigateur appelle `/api` sur la console React. Nginx sous Docker ou Vite en développement transmet les requêtes à la passerelle Express. Les services vérifient le jeton auprès de M1. Les données persistent dans MongoDB.

| Composant | Port Docker | Responsabilité |
| --- | --- | --- |
| Console React | 5180 | Navigation, recherche globale avec Ctrl+K, tableaux, graphiques, filtres, thèmes clair et sombre, export CSV |
| M1 · Utilisateurs et rôles | 3001 | Inscription, connexion, JWT, comptes, activation et droits. Une désactivation ou un changement de rôle invalide les sessions |
| Passerelle Express | 5000 | Découverte des instances saines et routage des requêtes |
| Commerce | 3002 | Catalogue, stock, panier de commande, paiements, avis et statistiques |
| M3 · Règles commerciales | 3003 | Ciblage par produit, catégorie ou catalogue, calcul du meilleur prix, minimum d’achat et utilisation unique par client |
| Promotion Service | 5103 | Gestion des promotions et coupons, recherche paginée, simulation et consommation atomique du quota |
| Alert Service | 5104 | Lecture des offres par HTTP, détection, priorités, suivi et historique des scans |

Dans Compose, les services écoutent sur `0.0.0.0` et déclarent leur nom Docker dans `SERVICE_ADDRESS`. Consul vérifie `/health` toutes les cinq secondes sur le réseau privé. La passerelle demande à Consul les instances `passing` et en choisit une par requête. Sans instance saine, la route renvoie **503**. Alert découvre aussi Promotion via Consul. MongoDB conserve les quatre bases logiques `techsolde_studio_*` dans le volume `offers-data`, sans publier le port 27017.

**Ce qui a changé pendant l’intégration.** Les branches `utilisateur`, `promotions1`, `paymement` et la branche source `alerts` ont été réunies. M3 et Promotion Service utilisent le même catalogue. Un adaptateur conserve les identifiants numériques de M3 et les ObjectId utilisés par le service d’alertes. Les commandes utilisent les comptes M1. Le serveur réserve le stock, recalcule les prix et rend le coupon lors de l’annulation ou du remboursement. Les montants intégrés sont en dinars tunisiens.

Les écrans permettent de créer, consulter, modifier et supprimer les données autorisées. Les règles métier peuvent bloquer une opération, par exemple la suppression d’un rôle attribué ou d’un coupon lié à une commande.

## 3. Démonstration conseillée

### A. Promotion Service · Prouver le calcul du prix

1. Dans **Produits**, créez un produit à **200 DT**, catégorie `Démo`, stock **5**.
2. Dans **Promotions**, créez deux offres actives pour une semaine. Ciblez la catégorie Démo avec `CAT10` à **10 %**, puis le produit avec `PROD20` à **20 %**.
3. Dans **Coupons**, créez `ORAL10` avec une remise fixe de **10 DT**, minimum **100 DT**, quota **1** et zéro utilisation.
4. Dans **Commandes → Nouvelle commande**, choisissez Inès Ben Ali, une unité du produit et `ORAL10`. En l’absence d’autre offre plus avantageuse, le prix estimé est **150 DT**. La meilleure promotion enlève 40 DT, le coupon enlève 10 DT et la livraison est offerte dès 100 DT après promotions. Sinon elle coûte 10 DT.
5. Créez la commande et ouvrez son détail. Le stock passe à **4**. Le coupon est épuisé. L’icône calculatrice permet aussi une simulation isolée. **Utiliser une fois** consomme réellement le quota hors commande.

### B. Alert Service · Montrer la réaction au problème

1. Dans **Alertes**, ouvrez **Règles de détection** puis **Lancer un scan**. Cherchez `ORAL10`. Le quota atteint 100 % et la priorité est critique.
2. Prenez l’alerte en charge. Relancez le scan pour montrer qu’aucun doublon ouvert n’est créé.
3. Dans **Paiements**, enregistrez le règlement de la commande puis modifiez le paiement en **Remboursé**. La commande est annulée, le stock revient à **5** et le coupon redevient disponible.
4. Relancez le scan. L’alerte passe à **Résolue** automatiquement. Ouvrez **Historique des scans** pour expliquer les compteurs. Une autre correction possible consiste à augmenter le quota via **Modifier l’offre** dans le détail de l’alerte.

Les cinq règles surveillent les promotions et coupons expirant sous 24 h, les promotions expirées encore activées, les remises supérieures à 70 % et les quotas consommés à partir de 90 %. Le scan automatique passe toutes les dix minutes. Un échec de collecte conserve les alertes ouvertes. Une alerte manuelle peut aussi être annotée, résolue puis rouverte.

### C. Autres modules en une minute

- Créez une seconde commande, encaissez-la, puis passez-la à **Expédiée** et **Livrée**. Dans **Avis clients**, ajoutez une note pour cet acheteur et ce produit. Un achat livré est nécessaire. Une deuxième note du même client est refusée.
- Montrez le chiffre d’affaires, les meilleures ventes et les produits à faible stock. Changez la période du graphique et exportez les statistiques des offres au format CSV.
- Créez un rôle et affectez-le à un nouveau compte. Essayez de supprimer ce rôle, puis retirez l’affectation pour expliquer la protection.

## 4. Vérifier avec Postman

Dans Postman Desktop, importez chaque collection puis lancez **Run collection** dans l’ordre interne des requêtes. La connexion et les identifiants temporaires sont automatisés. Utilisez uniquement les bases de démonstration.

| Collection | Vérification | Requêtes / assertions |
| --- | --- | --- |
| [Identité M1](TechSolde-M1/TechSolde.postman_collection.json) | Comptes, rôles, droits et refus attendus | 20 / 28 |
| [Règles M3](TechSolde-M3/TechSolde-M3/TechSolde-M3.postman_collection.json) | Prix, validité, commande et restitution du coupon | 23 / 28 |
| [Offres et alertes](docs/Checkout-Alerts.postman_collection.json) | Simulation, quota, conflit 409, scan et résolution | 17 / 26 |

Sous Docker, dans les variables de la collection **Identité M1**, définissez `baseUrl` sur `http://127.0.0.1:5000`. Pour **Offres et alertes**, définissez `offersUrl` et `alertsUrl` sur `http://127.0.0.1:5000/api`. **Règles M3** utilise directement `http://127.0.0.1:3003`. Hors Docker, gardez les valeurs initiales.

### Parcours manuel par la passerelle

1. Envoyez `POST http://127.0.0.1:5000/api/auth/login` avec **Body → raw → JSON** et `{"email":"admin@techsolde.test","password":"TechSolde2026!"}`.
2. Copiez la valeur de `token` dans **Authorization → Bearer Token** pour les appels suivants. Dans chaque URL, conservez la même origine `http://127.0.0.1:5000`.
3. Testez `GET /api/users` et `GET /api/products`. Les deux listes doivent répondre **200**. Montrez ensuite `GET /api/m3/promotions`, `GET /api/promotions` et `GET /api/alerts` pour couvrir les trois autres services.
4. Lancez `POST /api/alerts/scan` avec `{}`, puis consultez `GET /api/alerts/scan/history`. Pour la démo sans Docker, remplacez le port 5000 par 3100.

## 5. Atelier Docker et Consul

### Contrôles dans PowerShell

Les quatre premières commandes vérifient les prérequis et le fichier Compose. Après le démarrage de la section 1, exécutez la suite.

```powershell
docker --version
docker compose version
docker info
docker compose config --quiet

docker compose ps
docker compose ps -a seed
curl.exe http://127.0.0.1:3001/health
curl.exe http://127.0.0.1:3002/health
curl.exe http://127.0.0.1:5000/health
curl.exe http://127.0.0.1:8500/v1/catalog/services
curl.exe "http://127.0.0.1:8500/v1/health/service/user-service?passing=true"
curl.exe "http://127.0.0.1:8500/v1/health/service/product-service?passing=true"
```

### Captures à remettre

1. **Terminal** — montrez `docker compose ps` avec les noms, ports et états `healthy` des neuf conteneurs actifs. Si nécessaire, attendez le premier contrôle du tableau de bord.
2. **[Consul → Services](http://127.0.0.1:8500/ui/)** — cadrez ensemble `user-service` et `product-service` en vert, état `passing`. Vérifiez aussi `pricing-service`, `promotion-service`, `alert-service` et `gateway`. Ouvrez une instance pour montrer son contrôle HTTP, par exemple `http://product-service:3002/health`.
3. **Postman** — gardez les résultats des deux GET `/health` sur 3001 et 3002 avec **200** et `{"status":"UP"}`, puis des GET `/api/users` et `/api/products` via le port 5000. Montrez la méthode, l’URL, le statut et le corps. Masquez le jeton.

En cas de problème, consultez `docker compose logs -f consul user-service product-service gateway seed`. **Ctrl+C** ferme le suivi des journaux. Pour arrêter l’ensemble en conservant le volume, lancez `docker compose down`. Pour le relancer sans reconstruire les images, utilisez `docker compose up -d`. Évitez `down -v` qui supprime les données.

## 6. Résultats et limites

La configuration a été validée avec Compose v2.39.4. Sur ce poste, les processus Node.js ont été lancés hors conteneurs avec MongoDB isolé et Consul 1.21.5. Les cinq API et la passerelle ont atteint `passing`. La mise en maintenance de Commerce dans Consul a fait passer `GET /api/products` de **200** à **503**, puis à **200** après réactivation. Les utilisateurs restaient accessibles.

**73 tests de modules**, **1 parcours complet**, **82 assertions Postman** et la compilation de la console ont réussi. Pour rejouer le parcours avec Node.js et Docker actifs, définissez `$env:GATEWAY_URL='http://127.0.0.1:5000'` puis lancez `npm test`.

**À confirmer sur un poste équipé de Docker** — le moteur était absent pendant la vérification. La construction des images, le démarrage sur le réseau Docker, le passage par Nginx et les captures de la section 5 restent à réaliser. Consul fonctionne en mode développement. Les paiements sont simulés et les comptes sont fictifs. Les compensations entre services supposent des API disponibles pendant l’opération.
