# Six & Cash

Jeu de dés, de prise de risque et de majorités en ligne (2 à 5 joueurs), jouable dans le navigateur sur desktop et mobile — en salon privé multijoueur ou en solo contre des bots IA.

## Fonctionnalités

- **Salons multijoueurs temps réel (Socket.IO)** : création et rejointe par code à 5 caractères, synchronisation d'état en direct, reconnexion de session et arbitrage 100 % côté serveur.
- **Mode Solo & Bots IA** : lancement immédiat contre 1 à 4 IA ou complétion d'un salon multijoueur par l'hôte, avec deux profils de jeu (**Prudent** et **Tactique**).
- **Lisibilité tactique en direct** : cartes de billets individuelles par casino, aperçu en temps réel du billet remporté par rang (`#1`, `#2`…), alerte d'égalité et projection avant placement.
- **Effets sonores Web Audio API** : sons synthétisés sans fichier externe (lancer, placement, annulation d'égalité, gain de billets, tour actif, victoire) avec bouton muet persistant.
- **Responsive desktop & mobile** : mise en page adaptée aux écrans tactiles (bandeau joueurs défilable, zone de dés collée en bas avec safe-area iOS, cibles tactiles confortables).

## Règles en bref

- **6 casinos** numérotés de `1` à `6`, chacun doté au début de la manche de billets tirés d'un deck de 54 cartes (`10k` à `90k $`) jusqu'à atteindre au moins `50k $`.
- **8 dés** par joueur et **4 manches** par partie.
- À son tour, le joueur lance ses dés restants et choisit **une seule valeur** : tous ses dés de cette valeur sont placés sur le casino correspondant.
- En fin de manche, **toutes les égalités sur un casino s'annulent mutuellement** avant la distribution des billets du plus gros au plus petit.
- Le joueur avec la plus grosse cagnotte après 4 manches l'emporte (départage au plus gros billet individuel).

Les spécifications détaillées sont disponibles dans [rules.md](rules.md) et [style.md](style.md).

## Stack technique

- **Client :** React 19, TypeScript, Vite, Lucide Icons, Web Audio API
- **Serveur :** Node.js (≥ 20), Express 5, Socket.IO
- **Tests :** Vitest (moteur de jeu, IA, salons mixtes et projections)

## Lancer en local

```bash
npm install
```

- **Développement (serveur + Vite HMR) :**
  ```bash
  npm run dev
  ```
- **Production locale (client compilé servi par Node sur `http://localhost:3000`) :**
  ```bash
  npm run build
  npm start
  ```
- **Tests unitaires et vérification TypeScript :**
  ```bash
  npm run typecheck
  npm test
  ```

## Déploiement sur Render

Le dépôt inclut un fichier [render.yaml](render.yaml) prêt pour un déploiement tout-en-un (Web Service Node, plan `free`, healthcheck `/health`) :

1. Sur [Render](https://dashboard.render.com), cliquez sur **New + → Blueprint**.
2. Sélectionnez ce dépôt GitHub (`render.yaml` à la racine est détecté automatiquement).
3. Cliquez sur **Apply**.
