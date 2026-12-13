# Six & Cash — Spécifications et Règles du Jeu

## 1. Vue d'ensemble
- **Genre :** Jeu de dés, de prise de risque et de majorités en ligne (2 à 5 joueurs).
- **Architecture :** Application web multijoueur en temps réel (chaque joueur sur son propre navigateur/PC).
- **Stack recommandée :** React / Next.js ou HTML/JS + Node.js avec Socket.io (ou Firebase Realtime Database) pour la synchronisation d'état en temps réel.

## 2. Matériel virtuel
- **6 Casinos :** Numérotés de `1` à `6`.
- **Deck de billets :** Cartes de valeurs `10k`, `20k`, `30k`, `40k`, `50k`, `60k`, `70k`, `80k`, `90k`. (Répartition standard : 5x 10k, 8x 20k, 8x 30k, 6x 40k, 6x 50k, 5x 60k, 5x 70k, 5x 80k, 6x 90k — ou tirage pondéré).
- **Dés joueurs :** Chaque joueur dispose d'une réserve de **8 dés** de sa couleur au début de chaque manche.
- **Durée :** Une partie complète dure **4 manches**.

## 3. Déroulement d'une manche
1. **Mise en place :** Pour chaque casino (`1` à `6`), le serveur pioche des billets jusqu'à ce que la somme des billets sur ce casino soit **supérieure ou égale à 50k** (ex. : `30k + 20k = 50k` -> stop ; `40k + 50k = 90k` -> stop). Les billets sont affichés visibles par tous.
2. **Tour de jeu :**
   - Le joueur actif clique sur « Lancer les dés » : le serveur génère aléatoirement les résultats (1 à 6) pour tous les dés qu'il lui reste en main.
   - Le joueur clique sur **une seule valeur** parmi les dés obtenus (ex. : tous ses dés affichant `4`).
   - Tous ses dés de cette valeur sont déplacés sur le casino correspondant (`Casino 4`).
   - Le tour passe au joueur suivant dans l'ordre du salon. Si un joueur n'a plus de dés, il est automatiquement sauté jusqu'à la fin de la manche.
3. **Fin de manche et résolution :**
   - Lorsque plus aucun joueur n'a de dés en main, la manche se termine et on résout les casinos de `1` à `6` :
   - **Règle d'annulation des égalités :** Sur un casino donné, si deux joueurs ou plus ont exactement le même nombre de dés, leurs dés sont retirés (ils s'annulent mutuellement et ne gagnent rien sur ce casino).
   - **Distribution des billets :** Parmi les joueurs restants sur ce casino, celui ayant le plus de dés remporte le billet de plus haute valeur. Le 2e remporte le 2e billet le plus haut, etc., jusqu'à épuisement des billets ou des joueurs éligibles.

## 4. Fin de partie
- À l'issue de la **4e manche**, le serveur calcule la somme totale des billets remportés par chaque joueur.
- Le joueur avec le total le plus élevé gagne la partie (en cas d'égalité, celui qui possède le billet individuel de plus haute valeur l'emporte).

## 5. Système multijoueur (Salons)
- Écran d'accueil : saisie d'un pseudo + boutons **« Créer un salon »** (génère un code à 4-6 caractères) et **« Rejoindre un salon »**.
- Lobby : liste des joueurs connectés (2 à 5), choix de couleur automatique, bouton « Lancer la partie » réservé à l'hôte.
- Sécurité : toute la logique de lancer de dés et de validation des coups doit être exécutée côté serveur pour éviter la triche.