---
keywords: high availability, failover, redundancy, active/passive, load balancer, hetzner, uptime
---

# High availability

Keep Flowplan running when a server fails or is updated: active/passive with a standby server, or active/active in cluster mode – with a complete example at Hetzner.

## Two ways

| | Active/passive | Active/active ([cluster mode](/en/cluster)) |
| --- | --- | --- |
| What runs | two servers, Flowplan runs on only one at a time | two or more instances at once behind a load balancer |
| A server fails | you start Flowplan on the other one (minutes) | the other instances keep working (seconds) |
| Updates | a short interruption while it restarts | no interruption, one instance after the other |
| Database | SQLite with Litestream, or PostgreSQL | PostgreSQL |
| Other services | S3 (or a volume you can move) | PostgreSQL, Redis and S3 |
| More people | no, one instance carries everyone | yes, about 25–30 active people per instance ([Sizing](/en/sizing)) |

For most teams **active/passive** is the better start: little new to run, and an outage costs minutes instead of hours. The cluster pays off when updates should not interrupt at all, or when one instance is no longer enough.

## What both need

- **Files on more than one server:** an S3 bucket ([Storage, S3 and backups](/en/storage-and-backups)). Required in a cluster, the simplest way for active/passive; otherwise a volume you can attach to the other server (for SQLite never a network share such as NFS).
- **The same keys as variables** on every server: `FLOWPLAN_ENCRYPTION_KEY` (or `FLOWPLAN_SECRETS_KEY`) as well as `WEB_PUSH_PUBLIC_KEY` and `WEB_PUSH_PRIVATE_KEY`. Without them each instance creates its own in its data folder, and two-factor sign-in, stored secrets and push subscriptions only match one server. How to create them or take them over from an existing data folder: [Cluster mode](/en/cluster#requirements).
- **One address:** a load balancer or a floating IP in front, the same `APP_URL` everywhere and `FLOWPLAN_TRUSTED_PROXIES` matching the number of proxies.
- **The same version:** the same image tag (`FLOWPLAN_VERSION`) on every server.

## Active/passive

Two servers with the same `compose.yaml` and the same `.env`. Flowplan runs on the active one; on the passive one the container is stopped. In front sits a load balancer that checks `/api/health/ready` and sends traffic only to the running server – then nothing about the address changes when you switch. With a floating IP instead of a load balancer, you move the IP to the other server when you switch.

> [!WARNING]
> Without cluster mode only **one** instance may run at a time. Two instances run timed jobs twice (reminders, digests, backups, workflows), and live changes do not reach the other one. With SQLite and Litestream, two running instances spoil the copy in the bucket.

### With PostgreSQL

Both servers point `DATABASE_URL` at the same database and `S3_*` at the same bucket. If a second instance starts by mistake, Flowplan notices through a lock in the database: it still starts, logs a loud warning every ten minutes, and **Settings → Instance → Monitoring** shows on every instance, until only one runs: {since=0.10.0}

> "A second Flowplan instance is running against the same database without cluster mode (*instance*, since *time*). Timed jobs such as reminders, digests, backups and workflows then run twice, and live changes do not reach the other instance. Switch cluster mode on for every instance (FLOWPLAN_CLUSTER=1 with Redis and S3) or stop one of the instances. During a rolling restart this is normal for a moment."

Switching over when the active server fails:

::: steps

1. **Make sure the old server is really down:** stop the container or power the server off in your provider's console. A server that is merely unreachable may otherwise keep running.
2. On the passive server, `docker compose up -d`.
3. Wait until `/api/health/ready` answers `200`; the load balancer then sends traffic there by itself (with a floating IP: move the IP now).
4. Check under **Settings → Instance → Monitoring** that no warning about a second instance shows.

:::

Switching back works the same way. A stopped server may start again only once the other one is stopped.

### With SQLite and Litestream

The database is a file on the active server; Litestream copies every change into the bucket continuously (under `<prefix>/db/`, every second), and the files are there too. The passive server has the same `S3_*` variables and keys and an **empty** data folder. The warning about a second instance does not apply here – each instance would have a file of its own.

::: steps

1. **Stop** the old server – two Litestream processes must never write into the same folder of the bucket at once.
2. No old database may be on the passive server: Litestream restores only when `flowplan.sqlite` is missing. Empty a data folder from an earlier stint first (or take a new volume).
3. `docker compose up -d`: Litestream fetches the database from the bucket, Flowplan the files on first access.
4. Switch the address as above; afterwards empty the old server's data folder before it becomes the passive server.

:::

At most the changes of the last second before the failure, which Litestream had not copied yet, are lost. The steps match [way C of moving an instance](/en/move-instance#way-c-s3-and-litestream). Without S3 a block volume works too, which you detach from the failed server and attach to the passive one (at Hetzner: **Volumes**, within one location only) – never a network share.

**Switching automatically** (e.g. with keepalived) only with a safe way to power off the old server: after a network glitch both run otherwise.

## Active/active: cluster mode

In [cluster mode](/en/cluster) all instances run at once. They share live editing, presence, rate limits and the parallel AI answers through Redis, all data is in PostgreSQL, all files in the bucket; any instance answers imports and print views. **No sticky sessions are needed.** When an instance fails, the load balancer takes it out after the next health check, and another one takes over the timed jobs within seconds.

Two single points remain: **PostgreSQL** (see [Failover and replicas](/en/postgresql#failover-and-replicas)) and **Redis**. When Redis fails, everyone keeps working; only live changes between instances arrive late. Set `FLOWPLAN_READY_REQUIRE=database,objectStorage` for that – otherwise every instance reports "not ready" and the load balancer has no target left.

### Updates without downtime

One instance after the other: stop it, start the new image, wait until it is ready, then the next one. On `SIGTERM` an instance answers `503` on `/api/health/ready` at once, finishes open requests and hands on live connections and the lead (`stop_grace_period: 30s`). The new version only extends the schema, so old instances keep working with it.

So that browsers do not mix versions, every image carries a **deployment id** (`v<version>-<commit>`, fixed at build time). The app requests its files with `?dpl=<id>`, so caches on the way serve nothing stale, and when a page of the old version reaches a new instance, the browser reloads the whole page at the next navigation. Should an instance still lack a file of the other version, Flowplan's own build check heals the page. {since=0.10.0}

## Next

- [Cluster mode](/en/cluster): every requirement and variable.
- [PostgreSQL](/en/postgresql#failover-and-replicas): failover, replicas and time limits.
- [Sizing](/en/sizing): how many instances and which hardware.
- [Kubernetes](/en/kubernetes): the same with the Helm chart.
