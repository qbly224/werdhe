# Surveillance de Werdhe : savoir quand quelque chose ne marche plus

Quatre niveaux complémentaires. Aucun ne remplace les autres.

## 0. Page publique d'état, sans connexion : https://www.werdhe.com/etat
À ouvrir quand on n'arrive plus à se connecter. Elle est servie par le site (Vercel), pas par l'API : si l'API est arrêtée ou endormie, la
page s'affiche quand même et indique « Le serveur ne répond pas » (réessai automatique toutes les 10 s, retour au vert tout seul). Elle liste l'état
de chaque service (OK / dégradé / hors service, sans détail technique) et renvoie vers les pages d'état de Vercel, Render, Supabase, Resend et
Cloudinary. À mettre en favori ou sur l'écran d'accueil du téléphone.

## 1. Dans l'espace admin : onglet « État des services »
Contrôles en direct (actualisés toutes les 30 s) : base de données, e-mails (Resend), photos (Cloudinary), notifications push,
connexion Google, tâches planifiées (rappels de loyer, quittances), configuration, erreurs récentes du serveur. S'y ajoutent le
serveur (durée d'activité, redémarrages sur 24 h et 7 jours, version), l'historique des incidents et les erreurs récentes.

## 2. Alertes automatiques de Werdhe (serveur allumé)
Toutes les 5 minutes, le serveur se contrôle. Quand l'état global change (ok → dégradé → panne, puis retour à la normale), la
ligne est enregistrée dans `sante_evenements` et un e-mail part à `ADMIN_NOTIF_EMAIL` (sinon `SUPPORT_EMAIL`, sinon
`contact@werdhe.com`). Pas plus d'une alerte « problème » par 30 minutes.
Limite : un serveur éteint ou endormi ne peut pas s'alerter lui-même → niveau 3.

## 3. Sonde externe (indispensable pour détecter une panne totale)
Créer un compte gratuit chez UptimeRobot ou Better Stack et ajouter, toutes les 5 minutes, avec alerte e-mail / Telegram :

| Surveiller | Type | Alerte si |
|---|---|---|
| `https://www.werdhe.com` | HTTP | code ≠ 200 |
| `https://api.werdhe.com/health/services` | mot-clé | le texte `"statut":"ok"` est absent (dégradé ou panne) |
| `https://www.werdhe.com/sitemap.xml` | mot-clé | le texte `<urlset` est absent |

`/health/services` répond `200` (ok / dégradé) ou `503` (panne : base de données ou configuration) et ne contient aucun secret.
Cette visite régulière réduit aussi les endormissements de l'API sur le plan gratuit de Render.

## Que faire selon l'alerte
| Service | Cause probable | Vérifier / agir |
|---|---|---|
| Base de données | Supabase en pause, quota, identifiants | Tableau de bord Supabase (projet actif ? quota ?), variable `DATABASE_URL` sur Render |
| E-mails (Resend) | clé révoquée, domaine non vérifié, quota | Tableau de bord Resend (Emails, Domaines), variable `RESEND_API_KEY` |
| Photos (Cloudinary) | clés erronées, quota | Console Cloudinary, variables `CLOUDINARY_*` |
| Notifications push | clés VAPID absentes | Variables `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` |
| Connexion Google | variables absentes, URL de rappel | Variables `GOOGLE_*`, console Google Cloud |
| Tâches planifiées | serveur endormi / redémarré en boucle | Journaux Render ; plan payant recommandé |
| Erreurs du serveur | défaut applicatif récent | Journaux Render, dernier déploiement (annuler si besoin) |
| Panne totale / 503 « hibernate-wake-error » | service gratuit endormi qui ne se réveille pas | Render : relancer un déploiement ; passer au plan payant |

## Alertes des hébergeurs à activer
Render (échec de déploiement, service tombé), Vercel (échec de déploiement), Supabase (espace disque, santé), Resend (rebonds et
plaintes). Vérifier que l'adresse de notification est bien une boîte consultée.
