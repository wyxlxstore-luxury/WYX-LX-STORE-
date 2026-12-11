# Déploiement Cloudflare Workers & Configuration — WYX LX ADMIN

## 1. Architecture & Authentification Email directe (sans Supabase Auth)
- **Boutique client (`https://www.wyxlxstore.workers.dev/` ou `https://www.wyxlx.com/`)** : `/index.html`, `/styles.css`, `/script.js` (inchangés, lit les produits actifs publics Supabase).
- **Portail administrateur (`https://www.wyxlxstore.workers.dev/admin.html`)** : application séparée protégée par une **authentification e-mail & mot de passe directe côté serveur** (`/api/admin/auth/login`) dans `worker.ts`, sans compte ni e-mail de confirmation Supabase Auth.
- **Sécurité des secrets** : `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` et `SUPABASE_SERVICE_ROLE_KEY` sont stockés uniquement dans les Secrets du serveur/Worker (jamais exposés côté navigateur).
- **Nom du Worker & route `workers.dev`** : dans `wrangler.toml`, `name = "www"` et `workers_dev = true` publient le portail sur `https://www.wyxlxstore.workers.dev/admin.html` (vérifiez dans Cloudflare **Workers & Pages → www → Settings → Domains & Routes** que `workers.dev` est bien activé et que le sous-domaine du compte est `wyxlxstore`).

## 2. Configuration Base de données Supabase
1. Ouvrez **Supabase → SQL Editor** et exécutez `supabase/schema.sql`.
2. Copiez votre clé serveur `service_role` depuis **Supabase → Project Settings → API** (ne jamais la coller dans le code ni dans un champ `VITE_`).

## 3. Déploiement sur Cloudflare Workers
1. Configurez les secrets **Runtime** du Worker (pas dans *Build variables*) :
   ```bash
   npx wrangler secret put ADMIN_PASSWORD
   npx wrangler secret put ADMIN_SESSION_SECRET
   npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
   ```
   *(Le fichier `wrangler.toml` inclut `name = "www"`, `main = "worker.ts"`, `[assets] directory = "./dist"` et `keep_vars = true` pour activer le backend Worker sur `/api/*` et préserver vos variables Runtime lors des déploiements Git.)*
2. Définissez uniquement les variables publiques de **Build** :
   - `VITE_SUPABASE_URL` = `https://soufkkqduftaqgmbhlau.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = votre clé publique / publishable Supabase
3. Compilez et déployez :
   ```bash
   npm install
   npm run build
   npx wrangler deploy
   ```
