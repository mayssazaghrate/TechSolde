# TechSolde · Guide de soutenance

**L’idée à présenter** — TechSolde réunit la gestion d’une boutique de produits technologiques dans une console d’administration. Pour montrer comment les services communiquent, suivez une vente depuis le calcul de la remise jusqu’à la détection d’un coupon épuisé.

## 1. Lancer la démonstration

Prévoyez Node.js 24.2 ou plus récent, npm et MongoDB sur `127.0.0.1:27017`. Si MongoDB manque, lancez `npm run setup` puis `npm --prefix TechSolde-M1 run mongo` dans un autre terminal et laissez-le ouvert. Le premier téléchargement peut être volumineux.

Depuis le dépôt officiel, sélectionnez la branche **main**. Pour une nouvelle copie, utilisez les commandes suivantes.

```powershell
git clone --branch main https://github.com/mayssazaghrate/TechSolde.git
cd TechSolde
npm run setup
npm run demo
```

Ouvrez [la console](http://127.0.0.1:5180). Cliquez sur **Remplir les identifiants de démonstration**, puis **Se connecter**. Le compte local est `admin@techsolde.test` avec le mot de passe `TechSolde2026!`.

Le premier lancement crée des exemples dans quatre bases `techsolde_studio_*`. Les lancements suivants conservent les données. Utilisez **Ctrl+C** pour arrêter la console et les API. Si un port est occupé, vérifiez le tableau ci-dessous. La démo complète se lance depuis la racine, sans Docker.

## 2. Architecture et partage du travail

Le navigateur appelle `/api` sur la console React. Vite transmet les requêtes à la passerelle Express. Les services vérifient le jeton auprès de M1. Les données persistent dans MongoDB.

| Composant | Port | Responsabilité |
| --- | --- | --- |
| Console React | 5180 | Navigation, recherche globale avec Ctrl+K, tableaux, graphiques, filtres, thèmes clair et sombre, export CSV |
| M1 · Utilisateurs et rôles | 3001 | Inscription, connexion, JWT, comptes, activation et droits. Une désactivation ou un changement de rôle invalide les sessions |
| Commerce et passerelle | 3100 | Catalogue, stock, panier de commande, paiements, avis et statistiques |
| M3 · Règles commerciales | 3003 | Ciblage par produit, catégorie ou catalogue, calcul du meilleur prix, minimum d’achat et utilisation unique par client |
| Promotion Service | 5103 | Gestion des promotions et coupons, recherche paginée, simulation et consommation atomique du quota |
| Alert Service | 5104 | Lecture des offres par HTTP, détection, priorités, suivi et historique des scans |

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

Pour un essai manuel, envoyez les identifiants dans un objet JSON avec les champs `email` et `password` à `POST http://127.0.0.1:3100/api/auth/login`. Copiez `token` dans **Authorization → Bearer Token**. Essayez `GET /api/stats`, `POST /api/alerts/scan` avec `{}`, puis `GET /api/alerts/scan/history` sur cette même passerelle.

## 5. Résultats et limites

Vérifications réussies sur MongoDB isolé avec **73 tests de modules**, **1 parcours complet** et **82 assertions Postman**. Dans un deuxième terminal, `npm test` rejoue le parcours avec la démo active. La compilation `npm run build` a réussi. Les deux thèmes, la navigation, le CSV, les remises, les alertes et le remboursement ont été contrôlés dans Chromium, avec vérification des écrans mobiles.

Les paiements simulent des états de transaction sans débit bancaire. La démonstration utilise des comptes fictifs et des adresses locales. Les configurations Docker et la découverte Consul sont conservées pour les services concernés. Les contrats Consul ont été testés par simulation, sans déploiement Docker réel. Les compensations entre services supposent des API disponibles pendant l’opération.
