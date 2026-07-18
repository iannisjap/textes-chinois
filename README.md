# Lecteur de textes chinois

Site de lecture de textes en chinois mandarin avec audio synchronisé,
pinyin, coloration des tons, et bascule simplifié/traditionnel.

Deux modes :

- **En local** : le serveur `tools/local_server.py` sert le site ET une API
  d'édition — création, modification, suppression de textes depuis
  `editeur.html`, plus un bouton de publication.
- **En public** : la version statique (lecture seule, sans éditeur) est
  poussée sur GitHub (`iannisjap/textes-chinois`) via le bouton « Publier »
  de l'éditeur. Le `.gitignore` exclut `editeur.html`, `js/editor.js` et
  `tools/` du dépôt, et le lien « Créer un texte en local » de l'accueil se
  masque automatiquement quand l'API locale ne répond pas.

## Structure

```
site/
  index.html          page d'accueil (textes groupés par série)
  reader.html          page de lecture
  editeur.html         éditeur local (création/édition/suppression/publication)
  css/style.css
  js/home.js            logique de la page d'accueil
  js/reader.js          logique de lecture (rendu texte, audio, options)
  js/editor.js          logique de l'éditeur local
  data/catalog.json     liste des textes disponibles (générée automatiquement)
  data/texts/<id>.json  texte structuré (schéma détaillé plus bas)
  data/audio/<id>.mp3   audio unique du texte, généré par le pipeline
  textes-source/        sources éditables (markup, série, vitesse) — gérées par l'éditeur
  tools/build_text.py   génère audio + JSON final à partir d'un fichier source
  tools/local_server.py serveur local : site + API d'édition + publication git
```

## Utilisation quotidienne (éditeur local)

```zsh
cd site
../pipeline-texte-vers-mp3/.venv-tts/bin/python tools/local_server.py
# puis ouvrir http://127.0.0.1:8743/editeur.html
```

Dans l'éditeur :

- **Créer** : remplir le markup (balises `<titre>`, `<phrase>`, `<dialogue>`,
  `<pause/>` — aide intégrée dans la page) et cliquer « Générer ».
  L'**identifiant est déduit automatiquement du titre** (pinyin :
  我的一天 → `wo-de-yi-tian`), pas besoin de le choisir.
- **Série / dossier** : champ libre avec autocomplétion des séries
  existantes ; l'accueil et l'éditeur regroupent les textes par série.
- **Vitesse de diction** : choix de 0.5× à 1× (défaut 0.6×), mémorisée par
  texte et réutilisée à chaque régénération.
- **Modifier** : bouton « Modifier » d'un texte → le formulaire se remplit
  (markup, série, niveau, vitesse) ; « Générer » régénère JSON + audio.
- **Supprimer** : bouton « Supprimer » (avec confirmation) — efface la
  source, le JSON, l'audio et l'entrée du catalogue.
- **Publier** : commit + push de la version statique vers
  `github.com/iannisjap/textes-chinois` (message de commit facultatif).

## Ajouter un nouveau texte à la main (sans l'éditeur)

L'éditeur ci-dessus est la méthode normale. Il reste possible de créer un
texte à la main :

1. **Écrire le fichier source** dans `textes-source/mon-texte.json` :
   un texte segmenté en phrases, chaque phrase segmentée en mots, avec la
   traduction française de la phrase et la traduction contextuelle de
   chaque mot (voir [textes-source/ma-journee.json](textes-source/ma-journee.json)
   comme modèle). Le pinyin, les tons, et les caractères traditionnels sont
   calculés automatiquement — pas besoin de les écrire à la main.

   ```json
   {
     "id": "mon-texte",
     "title": "我的一天",
     "titleTranslation": "Ma journée",
     "titleWords": [
       {"hanzi": "我", "translation": "je, moi (ici : mon)"},
       {"hanzi": "的", "translation": "particule possessive"},
       {"hanzi": "一天", "translation": "une journée, un jour"}
     ],
     "level": "HSK 2-3",
     "sentences": [
       {
         "translation": "Je me lève à sept heures tous les jours.",
         "words": [
           {"hanzi": "我", "translation": "je, moi"},
           {"hanzi": "每天", "translation": "chaque jour"},
           {"hanzi": "七点", "translation": "sept heures"},
           {"hanzi": "起床", "translation": "se lever (du lit)"},
           {"hanzi": "。", "translation": ""}
         ]
       }
     ]
   }
   ```

   Découpe les mots comme tu veux qu'ils soient cliquables dans le lecteur ;
   la ponctuation doit être son propre élément (traduction vide).

   Le titre (`titleWords`) est traité comme la **première phrase** du texte :
   il est lu par l'audio, aligné à gauche comme le reste, et ses mots sont
   cliquables avec pinyin/tons/traduction — pas de traduction affichée en
   permanence sous un titre séparé, elle apparaît dans le bandeau sticky
   comme pour n'importe quelle phrase. `title`/`titleTranslation` restent
   utilisés tels quels pour le titre de l'onglet et la carte de la page
   d'accueil. Si `titleWords` est omis, chaque caractère du `title` devient
   un mot séparé sans traduction.

2. **Lancer la génération** (depuis le dossier `site/`) :

   ```zsh
   ../pipeline-texte-vers-mp3/.venv-tts/bin/python tools/build_text.py textes-source/mon-texte.json
   ```

   Le script :
   - calcule pinyin (avec/sans tons), numéro de ton et caractères
     traditionnels pour chaque caractère ;
   - génère l'audio de chaque phrase en chinois (voix `zh-CN-XiaoxiaoNeural`,
     **vitesse ralentie, `rate = "-40%"` (~0.6x)**, adaptée à l'apprentissage
     — le lecteur permet en plus de régler la vitesse de 0.5x à 1.5x
     par-dessus cet audio de base) ;
   - n'ajoute aucune pause entre les caractères : le texte est envoyé tel
     quel au moteur TTS (`CHAR_SEPARATOR = ""` dans
     [tools/build_text.py](tools/build_text.py)) ;
   - concatène toutes les phrases en un seul MP3 (`data/audio/<id>.mp3`) et
     calcule les timestamps `start`/`end` de chaque phrase à partir de la
     durée réelle de chaque segment audio (synchro phrase exacte) ;
   - écrit `data/texts/<id>.json` et met à jour `data/catalog.json`.

3. Ouvrir `reader.html?id=mon-texte` (ou passer par la page d'accueil) pour
   vérifier.

## Schéma du JSON final (`data/texts/<id>.json`)

```jsonc
{
  "id": "mon-texte",
  "title": "我的一天",
  "titleTranslation": "Ma journée",
  "level": "HSK 2-3",
  "audio": "audio/mon-texte.mp3",
  "duration": 26.112,
  "sentences": [
    {
      "translation": "Je me lève à sept heures tous les jours.",
      "start": 0.0,
      "end": 2.6,
      "words": [
        {
          "simplified": "我",
          "traditional": "我",
          "pinyin": ["wǒ"],
          "pinyinPlain": ["wo"],
          "tones": [3],
          "translation": "je, moi"
        }
      ]
    }
  ]
}
```

- `tones` : un entier par caractère du mot (0 = ton neutre, `null` pour la
  ponctuation).
- `pinyin` / `pinyinPlain` : un élément par caractère, avec ou sans
  diacritiques — la liste « au-dessus des caractères » choisit l'affichage :
  pinyin avec ton (wǒ), sans ton (wo), ton seul en accent (ˇ) ou ton seul
  en chiffre (3).
- `start`/`end` de phrase : synchro audio (à partir des durées réelles des
  segments TTS).
- Les mots ne possèdent pas de timestamp. Appuyer sur un mot affiche sa
  traduction dans le bandeau, sans modifier la position de lecture audio.

### Pauses respiratoires dans l'audio

edge-tts n'insère pas de pause artificielle : le rythme de la phrase suit
uniquement sa ponctuation. Pour ajouter une respiration à un endroit qui
n'a pas de virgule à l'écrit, insère un mot **virtuel** dans le fichier
source (pas dans le JSON final, qui est généré) :

```json
{"hanzi": "，", "translation": "", "virtual": true}
```

Ce mot est envoyé au moteur TTS (donc audible comme une pause) mais
`virtual: true` l'exclut du texte affiché/cliquable dans le lecteur — le
lecteur ne le voit jamais. Place-le entre deux mots de la liste `words` de
la phrase source, à l'endroit où tu veux la respiration.

## Serveur local et publication

Le serveur local (`tools/local_server.py`, lancé avec le venv du pipeline —
voir « Utilisation quotidienne ») sert le site sur `http://127.0.0.1:8743`
avec support des requêtes HTTP Range (indispensables pour le seek audio :
clic sur un mot, barre de progression), et expose l'API d'édition, limitée à
la machine locale.

La publication (`bouton « Publier »` de l'éditeur, ou `git push` à la main
depuis `site/`) pousse la version statique sur
`github.com/iannisjap/textes-chinois`. Ce dépôt est en lecture seule pour les
visiteurs : `.gitignore` en exclut l'éditeur (`editeur.html`, `js/editor.js`)
et les outils (`tools/`) ; GitHub Pages (ou tout hébergeur statique, qui
supportent les Range requests nativement) peut servir ce dépôt tel quel.

## Format du markup de l'éditeur

Dans l'éditeur, les espaces séparent les mots cliquables et
`每天{chaque jour}` donne une traduction au mot `每天`. Les blocs acceptés sont :

```text
<titre traduction="Ma journée">我{je} 的{de} 一天{journée}</titre>
<phrase traduction="Je me lève.">我{je} 起床{me lever}。</phrase>
<dialogue personnage="小明" traduction-personnage="Xiaoming" traduction="Bonjour !">
你{tu} 好{bien}！<pause/>
</dialogue>
```

`<pause/>` devient une virgule virtuelle : elle est envoyée à la synthèse
vocale pour créer une respiration, mais n'est jamais affichée. Les noms des
personnages sont affichés avec leur traduction, mais ne sont pas envoyés au
moteur TTS.

## Déploiement Netlify

Le dossier `site/` est directement déployable comme site statique
(_publish directory_ = `site`, pas de build command).
