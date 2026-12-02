# Pult-Server (Konten & Synchronisation)

Optionaler kleiner Server, damit Pult-Nutzer ein Konto haben und ihre Präsentationen
auf mehreren Geräten synchron halten. Die Website selbst und die KI brauchen ihn **nicht**.

- Keine laufenden Kosten: läuft auf eigener Hardware (Raspberry Pi 4/5, Mini-PC, alter Laptop).
- Keine Abhängigkeiten: eine Datei, Node.js ≥ 22.13 mit eingebautem SQLite.
- Erreichbar über einen kostenlosen Cloudflare-Tunnel (HTTPS, keine Portfreigabe im Router).

## Hardware (einmalig)

| Variante | Kosten | Strom |
|---|---|---|
| Raspberry Pi 5 (4 GB) + Netzteil + 64 GB microSD + Gehäuse | ca. 100–120 € | ca. 3–5 W (rund 1 €/Monat) |
| Vorhandener alter PC/Laptop | 0 € | je nach Gerät |

## Installation auf dem Raspberry Pi (Raspberry Pi OS 64-bit)

```bash
# 1. Docker installieren
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER && newgrp docker

# 2. Server-Dateien holen
git clone https://github.com/Matdoraritze/pult.git && cd pult/server
cp .env.example .env
```

3. **Cloudflare-Tunnel anlegen** (kostenloses Cloudflare-Konto): Zero Trust → Networks → Tunnels →
   *Create a tunnel* → Typ *Cloudflared* → Token kopieren und in `.env` bei `TUNNEL_TOKEN` eintragen.
   Unter *Public Hostname* einen Hostnamen anlegen (z. B. `pult.deine-domain.de`, oder eine kostenlose
   Cloudflare-Subdomain) mit Service `http://pult:8787`.
4. In `.env` bei `ALLOWED_ORIGINS` die Adresse der Pult-Website eintragen.
5. Starten:

```bash
docker compose up -d --build
docker compose logs -f pult
```

6. In Pult unter **Einstellungen → Konto und Synchronisation** die Server-Adresse
   (`https://pult.deine-domain.de`) eintragen und ein Konto erstellen.
7. Wenn alle Konten angelegt sind: `ALLOW_REGISTRATION=false` setzen und `docker compose up -d`.

## Ohne Docker

```bash
PORT=8787 ALLOWED_ORIGINS=https://matdoraritze.github.io node --no-warnings pult-server.mjs
```

## Sicherung

Alle Daten liegen in `server/data/pult.db` (SQLite). Zum Sichern diese Datei kopieren, z. B. per
`sqlite3 data/pult.db ".backup backup.db"`.

## Sicherheit

- Passwörter mit scrypt gehasht, Sitzungen als zufällige Tokens (nur Hash gespeichert, 90 Tage gültig).
- CORS nur für die eingetragene Website, Rate-Limits für Anmeldung und Registrierung.
- Jede Person sieht ausschließlich ihre eigenen Daten.
