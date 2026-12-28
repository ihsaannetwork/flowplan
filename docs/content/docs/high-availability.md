---
keywords: Hochverfügbarkeit, Ausfallsicherheit, Failover, Aktiv/Passiv, Load Balancer, Hetzner, Redundanz
---

# Hochverfügbarkeit

Flowplan weiterlaufen lassen, wenn ein Server ausfällt oder aktualisiert wird: Aktiv/Passiv mit einem Ersatzserver oder Aktiv/Aktiv im Cluster-Modus – mit einem vollständigen Beispiel bei Hetzner.

## Zwei Wege

| | Aktiv/Passiv | Aktiv/Aktiv ([Cluster-Modus](/cluster)) |
| --- | --- | --- |
| Was läuft | zwei Server, Flowplan läuft immer nur auf einem | zwei oder mehr Instanzen gleichzeitig hinter einem Load Balancer |
| Fällt ein Server aus | du startest Flowplan auf dem anderen (Minuten) | die übrigen Instanzen arbeiten weiter (Sekunden) |
| Updates | kurze Unterbrechung beim Neustart | ohne Unterbrechung, eine Instanz nach der anderen |
| Datenbank | SQLite mit Litestream oder PostgreSQL | PostgreSQL |
| Weitere Dienste | S3 (oder ein umziehbares Volume) | PostgreSQL, Redis und S3 |
| Mehr Personen | nein, eine Instanz trägt alle | ja, etwa 25–30 aktive Personen je Instanz ([Dimensionierung](/sizing)) |

Für die meisten Teams ist **Aktiv/Passiv** der bessere Anfang: wenig Neues zu betreiben, und ein Ausfall kostet Minuten statt Stunden. Der Cluster lohnt sich, wenn Updates gar nicht unterbrechen sollen oder eine Instanz nicht mehr reicht.

## Was beide brauchen

- **Dateien nicht nur auf einem Server:** ein S3-Bucket ([Speicher, S3 und Sicherung](/storage-and-backups)). Im Cluster ist er Pflicht, bei Aktiv/Passiv der einfachste Weg; sonst ein Volume, das du an den anderen Server hängen kannst (für SQLite nie eine Netzwerkfreigabe wie NFS).
- **Dieselben Schlüssel als Variablen** auf allen Servern: `FLOWPLAN_ENCRYPTION_KEY` (oder `FLOWPLAN_SECRETS_KEY`) sowie `WEB_PUSH_PUBLIC_KEY` und `WEB_PUSH_PRIVATE_KEY`. Ohne sie legt jede Instanz eigene im Datenordner an, und Zwei-Faktor-Anmeldung, gespeicherte Geheimnisse und Push-Abos passen nur zu einem Server. Wie du sie erzeugst oder aus einem bestehenden Datenordner übernimmst: [Cluster-Modus](/cluster#voraussetzungen).
- **Eine Adresse:** ein Load Balancer oder eine Floating IP davor, dieselbe `APP_URL` überall und `FLOWPLAN_TRUSTED_PROXIES` passend zur Zahl der Proxys.
- **Dieselbe Version:** dasselbe Image-Tag (`FLOWPLAN_VERSION`) auf allen Servern.

## Aktiv/Passiv

Zwei Server mit derselben `compose.yaml` und derselben `.env`. Auf dem aktiven läuft Flowplan, auf dem passiven ist der Container gestoppt. Davor steht ein Load Balancer, der `/api/health/ready` prüft und nur zum laufenden Server leitet – dann musst du beim Umschalten an der Adresse nichts ändern. Mit einer Floating IP statt Load Balancer ziehst du die IP beim Umschalten auf den anderen Server um.

> [!WARNING]
> Ohne Cluster-Modus darf immer nur **eine** Instanz laufen. Zwei Instanzen erledigen geplante Aufgaben doppelt (Erinnerungen, Zusammenfassungen, Sicherungen, Workflows), und Live-Änderungen erreichen die andere nicht. Mit SQLite und Litestream verderben zwei laufende Instanzen die Kopie im Bucket.

### Mit PostgreSQL

Beide Server zeigen mit `DATABASE_URL` auf dieselbe Datenbank und mit `S3_*` auf denselben Bucket. Startet versehentlich eine zweite Instanz, merkt Flowplan das über eine Sperre in der Datenbank: Sie startet trotzdem, schreibt alle zehn Minuten eine deutliche Warnung ins Log, und **Einstellungen → Instanz → Überwachung** zeigt auf jeder Instanz, bis nur noch eine läuft: {since=0.10.0}

> „Eine zweite Flowplan-Instanz läuft ohne Cluster-Modus gegen dieselbe Datenbank (*Instanz*, seit *Zeit*). Geplante Aufgaben wie Erinnerungen, Zusammenfassungen, Sicherungen und Workflows laufen dann doppelt, und Live-Änderungen erreichen die andere Instanz nicht. Schalte auf allen Instanzen den Cluster-Modus ein (FLOWPLAN_CLUSTER=1 mit Redis und S3) oder beende eine der Instanzen. Während eines Neustarts im laufenden Betrieb ist das kurz normal.“

Umschalten, wenn der aktive Server ausfällt:

::: steps

1. **Sicherstellen, dass der alte Server wirklich steht:** Container stoppen oder den Server in der Konsole des Anbieters ausschalten. Ein Server, der nur nicht erreichbar ist, läuft sonst womöglich weiter.
2. Auf dem passiven Server `docker compose up -d`.
3. Warten, bis `/api/health/ready` mit `200` antwortet; der Load Balancer leitet dann von selbst dorthin (mit Floating IP: die IP jetzt umziehen).
4. Unter **Einstellungen → Instanz → Überwachung** prüfen, dass keine Warnung über eine zweite Instanz steht.

:::

Zurück geht es genauso. Ein gestoppter Server darf erst wieder starten, wenn der andere gestoppt ist.

### Mit SQLite und Litestream

Die Datenbank liegt als Datei auf dem aktiven Server; Litestream kopiert jede Änderung laufend in den Bucket (unter `<Präfix>/db/`, im Sekundentakt), die Dateien liegen ebenfalls dort. Der passive Server hat dieselben `S3_*`-Variablen und Schlüssel und einen **leeren** Datenordner. Die Warnung über eine zweite Instanz gibt es hier nicht – jede Instanz hätte ihre eigene Datei.

::: steps

1. Den alten Server **stoppen** – zwei Litestream dürfen nie gleichzeitig in denselben Ordner im Bucket schreiben.
2. Auf dem passiven Server darf keine alte Datenbank liegen: Litestream stellt nur her, wenn `flowplan.sqlite` fehlt. Einen Datenordner von einem früheren Einsatz vorher leeren (oder ein neues Volume nehmen).
3. `docker compose up -d`: Litestream holt die Datenbank aus dem Bucket, Flowplan die Dateien beim ersten Abruf.
4. Adresse umstellen wie oben; danach den Datenordner des alten Servers leeren, bevor er wieder passiver Server wird.

:::

Verloren gehen höchstens die Änderungen der letzten Sekunde vor dem Ausfall, die Litestream noch nicht kopiert hatte. Der Ablauf entspricht [Weg C des Instanzumzugs](/move-instance#weg-c-s3-und-litestream). Ohne S3 geht es auch mit einem Block-Volume, das du vom ausgefallenen an den passiven Server hängst (bei Hetzner: **Volumes**, nur innerhalb eines Standorts) – nie mit einer Netzwerkfreigabe.

**Automatisch umschalten** (etwa mit keepalived) nur mit sicherem Abschalten des alten Servers: Nach einer Netzstörung laufen sonst beide.

## Aktiv/Aktiv: Cluster-Modus

Im [Cluster-Modus](/cluster) laufen alle Instanzen gleichzeitig. Live-Bearbeitung, Präsenz, Rate-Limits und die gleichzeitigen KI-Antworten teilen sie über Redis, alle Daten liegen in PostgreSQL, alle Dateien im Bucket; Importe und Druckansichten beantwortet jede Instanz. **Sticky Sessions braucht es nicht.** Fällt eine Instanz aus, nimmt der Load Balancer sie nach dem nächsten Health-Check heraus, und eine andere übernimmt binnen Sekunden die geplanten Aufgaben.

Bleiben zwei einzelne Punkte: **PostgreSQL** (siehe [Failover und Replica](/postgresql#failover-und-replica)) und **Redis**. Fällt Redis aus, arbeiten alle weiter, nur Live-Änderungen zwischen den Instanzen kommen verzögert an. Setze dafür `FLOWPLAN_READY_REQUIRE=database,objectStorage` – sonst meldet sich jede Instanz „nicht bereit“, und der Load Balancer hat kein Ziel mehr.

### Updates ohne Unterbrechung

Eine Instanz nach der anderen: stoppen, neues Image starten, warten, bis sie bereit ist, dann die nächste. Auf `SIGTERM` meldet eine Instanz sofort `503` auf `/api/health/ready`, beantwortet offene Anfragen und gibt Live-Verbindungen und Leitung ab (`stop_grace_period: 30s`). Die neue Version ergänzt das Schema nur, alte Instanzen arbeiten damit weiter.

Damit Browser die Versionen nicht mischen, trägt jedes Image eine **Deployment-ID** (`v<Version>-<Commit>`, beim Bauen fest). Die App fragt ihre Dateien mit `?dpl=<ID>` an, sodass Caches unterwegs nichts Altes liefern, und erreicht eine Seite der alten Version eine neue Instanz, lädt der Browser beim nächsten Seitenwechsel die ganze Seite neu. Fehlt einer Instanz trotzdem eine Datei der anderen Version, repariert Flowplans eigene Prüfung des Builds die Seite. {since=0.10.0}

## Weiter

- [Cluster-Modus](/cluster): alle Voraussetzungen und Variablen.
- [PostgreSQL](/postgresql#failover-und-replica): Failover, Replica und Zeitlimits.
- [Dimensionierung](/sizing): wie viele Instanzen und welche Hardware.
- [Kubernetes](/kubernetes): dasselbe mit dem Helm-Chart.
