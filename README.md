# Sofia Evral – Ricamo all'uncinetto

Portfolio editoriale dinamico con **CMS integrato GitHub-Native** (senza server esterni, database o step di build), pensato per funzionare nativamente su **GitHub Pages**.

---

## Struttura del progetto

```text
sofia-evral-uncinetto/
├── index.html               # Portfolio editoriale pubblico
├── admin.html               # Area Riservata (CMS GitHub-Native + Modalità Demo Locale)
├── css/
│   ├── tokens.css           # Palette, tipografia, paper grain overlay
│   ├── main.css             # Stili portfolio (Polaroid, washi tape, carta strappata, drawer)
│   └── admin.css            # Stili interfaccia CMS
├── js/
│   ├── main.js              # Preloader SVG, Lenis, GSAP ScrollTrigger, cursore magnetico, galleria
│   ├── admin.js             # Logica CMS (aggiunta, riordino, eliminazione, demo mode)
│   ├── github-api.js        # Client GitHub REST API (commit automatici via Contents API)
│   └── image-compressor.js  # Ridimensionamento (max 1400px) e compressione WebP/JPEG via Canvas
├── data/
│   └── works.json           # Archivio dinamico delle opere e contatti
└── assets/
    ├── images/              # Visual Hero e L'Artigiana
    └── works/               # Fotografie delle opere
```

---

## Come generare il Token GitHub da dare a Sofia (3 passi)

Per permettere a Sofia di gestire le opere in autonomia da `/admin.html` in totale sicurezza (senza darle accesso al resto del tuo account GitHub):

1. **Apri la creazione del Fine-Grained Token su GitHub**
   Vai su **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens** e clicca su **Generate new token**.
   - **Token name:** `Sofia Evral CMS`
   - **Expiration:** scegli la durata desiderata (es. 1 anno o Custom).

2. **Limita l'accesso SOLO a questa repository**
   - In **Repository access**, seleziona **Only select repositories** e scegli `sofia-evral-uncinetto`.
   - In **Permissions → Repository permissions**, imposta:
     - **Contents:** `Read and write` *(è l'unico permesso necessario per caricare immagini e aggiornare `data/works.json`)*.

3. **Genera e consegna il token a Sofia**
   - Clicca su **Generate token** e copia la stringa che inizia con `github_pat_...`.
   - Sofia potrà aprire `https://<tuo-username>.github.io/sofia-evral-uncinetto/admin.html`, inserire il tuo username GitHub, il nome repository `sofia-evral-uncinetto` e incollare il token.
   - Il token viene salvato solo in `localStorage` sul suo dispositivo (con pulsante **Disconnetti** in alto).

> **Modalità Demo Locale:** Prima di configurare il token puoi testare subito tutte le funzionalità del CMS cliccando su **"Prova in Modalità Demo Locale"** in `admin.html`. Le modifiche vengono salvate nel browser e sono subito visibili anche in `index.html`.

---

## Pubblicazione su GitHub e attivazione GitHub Pages

```bash
# 1. Autentica GitHub CLI (una sola volta)
gh auth login

# 2. Crea la repository pubblica e fai il push dal folder del progetto
gh repo create sofia-evral-uncinetto --public --source=. --remote=origin --push

# 3. Attiva GitHub Pages sul branch main (root /)
gh api -X POST repos/:owner/sofia-evral-uncinetto/pages -f "source[branch]=main" -f "source[path]=/"
```

---

## Personalizzazione contatti

Puoi aggiornare email, numero WhatsApp (formato internazionale senza `+`, es. `39340...`) e profilo Instagram direttamente dentro `data/works.json` nel blocco `"contact"`.
