# TechSolde — M3 · Promotions et coupons

Service Node.js avec une API REST, une base MongoDB et une interface d'administration en français.

- **Promotion** : remise automatique sur tout le catalogue, une catégorie ou un produit.
- **Coupon** : code saisi par le client au moment de payer, utilisable une fois par client.
- Le tableau de bord permet d'exporter les statistiques en fichier CSV.

Les montants sont en dinars tunisiens (DT), avec trois décimales au maximum.

## Démarrage

Il faut Node.js 24.2 ou plus récent, MongoDB et le service M1.

```powershell
# Terminal 1, dossier TechSolde-M1
npm.cmd run mongo

# Terminal 2, dossier TechSolde-M1
npm.cmd run demo

# Terminal 3, dossier TechSolde-M3
npm.cmd ci
npm.cmd start
```

L'interface est accessible sur http://127.0.0.1:3003/login avec un compte du service M1.

| Variable | Valeur par défaut |
|---|---|
| PORT | 3003 |
| MONGODB_URI | mongodb://127.0.0.1:27017 |
| USERS_URL | http://127.0.0.1:3001 |

La base utilisée est `techsolde_promotions`.

## API

| Méthode et route | Accès | Action |
|---|---|---|
| GET, POST /api/promotions | Administrateur | Lister, créer |
| GET, PUT, PATCH, DELETE /api/promotions/{id} | Administrateur | Consulter, modifier, activer ou désactiver, supprimer |
| GET /api/promotions/active | Public | Promotions en cours |
| POST /api/promotions/price | Public | Calculer les prix remisés |
| GET, POST /api/coupons | Administrateur | Lister, créer |
| GET, PUT, PATCH, DELETE /api/coupons/{id} | Administrateur | Consulter, modifier, activer ou désactiver, supprimer |
| POST /api/coupons/validate | Connecté | Vérifier un code sans l'utiliser |
| POST /api/coupons/redeem | Connecté | Utiliser un code pour une commande |
| POST /api/coupons/release | Administrateur | Rendre le coupon après une annulation |

Les routes protégées demandent l'en-tête `Authorization: Bearer <token>`. Le jeton est vérifié par `GET /api/auth/me` du service M1.

Promotion :

```json
{
  "name": "Soldes d'hiver",
  "type": "percent",
  "value": 20,
  "scope": "category",
  "targetId": "3",
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

`type` vaut `percent` ou `fixed`. `scope` vaut `all`, `category` ou `product`.

Coupon :

```json
{
  "code": "BIENVENUE-10",
  "type": "percent",
  "value": 10,
  "minAmount": 100,
  "maxUses": 50,
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

## Règles

- Un produit reçoit la promotion la plus avantageuse. Les promotions ne se cumulent pas.
- Un coupon s'ajoute au prix déjà remisé par une promotion.
- Une remise ne dépasse jamais le montant de départ.
- Un coupon déjà utilisé ne peut pas être supprimé, seulement désactivé.
- La même demande `redeem` répétée pour une commande ne compte qu'une fois.

## Intégration

- **Produits (M2)** : envoyer `{"items":[{"productId":7,"categoryId":3,"price":100}]}` à `/api/promotions/price` pour afficher les prix remisés.
- **Panier (M5)** : envoyer `{"code":"BIENVENUE-10","amount":250}` à `/api/coupons/validate` pour afficher la remise.
- **Commandes (M4)** : envoyer `{"code":"BIENVENUE-10","amount":250,"orderId":12}` à `/api/coupons/redeem` avec le jeton du client. Le montant doit être calculé par le service des commandes, jamais repris du navigateur.
- **Passerelle** : router `/api/promotions`, `/api/promotions/*`, `/api/coupons` et `/api/coupons/*` vers M3.

## Tests

MongoDB doit être démarré. Les tests utilisent une base séparée, supprimée à la fin.

```powershell
npm.cmd test
```

Pour Postman, importer `TechSolde-M3.postman_collection.json`, démarrer M1 et M3, puis lancer la collection dans l'ordre.
