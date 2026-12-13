# Six & Cash — Guide Visuel et UI

## Direction
- **Ambiance :** Salle de jeu privée et table de croupier — charbon chaud mat, laiton brossé, papier-monnaie gravé et dés pleins en résine. Zéro halo lumineux, zéro dégradé multicolore, zéro badge superflu.
- **Palette (rampe charbon chaud) :**
  - Fond profond (`#10100F`), tapis de table (`#141413`), cartes/casinos (`#1B1A18`), contrôles surélevés (`#242320`), filets fins (`rgba(239, 233, 222, 0.08)`).
  - Texte en 3 rôles : principal (`#EFE9DE`), secondaire (`#A8A196`), discret (`#7C766C`).
  - Action principale : bouton clair `#EFE9DE` sur texte sombre `#141413` ; accent chrome unique en laiton mat (`#D4A24C`).
  - Sémantique : gain prévisionnel / victoire (`#4CC38A`), égalité annulée / erreur (`#E5484D`).
  - Dés joueurs mats : Rouge (`#DC4C4C`), Bleu (`#4B89DC`), Vert (`#3DA678`), Jaune (`#D9B236`), Violet (`#946AD6`).
- **Typographie :** `Instrument Sans` (graisses `400` à `600`, casse de phrase partout) associée à `JetBrains Mono` en chiffres tabulaires pour les billets, cagnottes, compteurs et codes de salon.

## Disposition de l'écran (Desktop)
- **Grille :** Rythme strict sur grille `4px`, rayons imbriqués (`16px` panneaux, `12px` cartes, `8px` contrôles, `4px` étiquettes) et icônes Lucide uniformes (`16px`, trait `1.5`).
- **Haut :** Barre sobre de `60px` (`Manche X/4`, code du salon copiable, bandeau compact des joueurs avec cagnotte, gain prévisionnel `+XXk` pour le joueur local et dés restants `X/8`, bouton son persistant).
- **Centre :** Grille des **6 Casinos** (3×2). Chaque casino présente ses **billets individuels** façon coupures imprimées (filet intérieur fin, rang `#1`/`#2` en coin, teinte de papier graduée pour les gros billets `60k` à `90k`, cumul discret en sous-titre), l'indication directe du billet gagné par le joueur local (`Vous gagnez XXk $`, pastille `Gagné` et bordure émeraude), les piles de dés posés et l'aperçu du gain avant placement.
- **Bas :** Zone du joueur actif — bouton « Lancer mes dés », groupes de dés lancés cliquables par valeur, transitions courtes sur une courbe unique (`cubic-bezier(0.22, 1, 0.36, 1)`) sans boucles ni rebonds.
