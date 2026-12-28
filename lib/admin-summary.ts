// The facts behind the tiles of the administration's landing page
// (components/settings/admin/tiles.ts formats them): one small object per
// section, only from data the server already keeps. Numbers and states, no
// texts – the browser words them in its language. Administrators only, never
// with an API token (app/api/admin/summary/handler.ts).
import { all } from "./db";
import { counts } from "./counts";
import { inParallel } from "./in-parallel";
import { withReadMemo } from "./read-memo";
import { buildInfo } from "./build-info";
import { instanceMetrics, workspaceUsage } from "./instance-ops";
import { instanceSettings } from "./instance-settings";
import { mailStatus } from "./mail";
import { scheduledBackupStatus } from "./scheduled-backup";
import { markdownExportStatus } from "./scheduled-markdown-export";
import { encryptionKeyStatus } from "./encryption";
import { storageStatus } from "./storage";
import { ldapStatus } from "./ldap-auth";
import { localLoginEnabled } from "./local-auth";
import { instanceAiSettings } from "./ai/settings";
import { activeAlerts, opsEventSummary, requireOpsAdmin, storedMaintenance, workerStatuses } from "./admin-ops";
import { pendingRestore } from "./instance-backup";
import { activeSeries, aiUsage, liveNumbers, requestSeries, storageTrend } from "./metrics";
import { pushSummary } from "./push-status";
import { updateHintFor, type UpdateStatus } from "./update-check";
import { installMethod } from "./diagnostics";
import { httpsInstance, plainHttpInstance } from "./instance-https";
import type { Identity } from "./types";

const DAY = 86_400_000;
// From this share of its quota a workspace counts as nearly full (as the
// storage alert in lib/admin-ops.ts).
const NEARLY_FULL = 0.9;
// audit.created_at is SQLite's CURRENT_TIMESTAMP: UTC, "YYYY-MM-DD HH:MM:SS".
const sqliteTime = (ms: number) => new Date(ms).toISOString().replace("T", " ").slice(0, 19);

export async function adminSummary(now = Date.now(), update: UpdateStatus | null = null, userId?: string) {
  // One memo for the whole summary: settings and states are read once (#8).
  return await withReadMemo(async () => await buildSummary(now, update, userId));
}
async function buildSummary(now: number, update: UpdateStatus | null, userId?: string) {
  const day = now - DAY;
  // What is independent, side by side (#8).
  const part = await inParallel({
    settings: () => instanceSettings(),
    metrics: () => instanceMetrics(),
    usage: () => workspaceUsage(),
    backup: () => scheduledBackupStatus(),
    mirror: () => storageStatus(),
    mail: () => mailStatus(),
    exports: () => markdownExportStatus(),
    ldap: () => ldapStatus(),
    ai: async () => {
      try {
        const s = await instanceAiSettings();
        return { enabled: s.enabled, provider: (s.provider?.kind ?? null) as string | null, access: s.access };
      } catch {
        return { enabled: false, provider: null as string | null, access: "everyone" as "everyone" | "selected" };
      }
    },
    events: () => opsEventSummary(now),
    workers: () => workerStatuses(now),
    names: () =>
      all<{ id: string; name: string; demo: number }>(
        "SELECT w.id,w.name,CASE WHEN u.demo_until IS NOT NULL THEN 1 ELSE 0 END AS demo FROM workspaces w LEFT JOIN users u ON u.id=w.created_by",
      ),
    live: () => liveNumbers(now),
    tokens: async () => (await aiUsage(now, 14)).days,
    requests: async () => (await requestSeries("24h", now)).points,
    n: () =>
      counts({
        users_total: ["SELECT COUNT(*) FROM users WHERE demo_until IS NULL AND subject NOT LIKE 'deleted:%'"],
        users_disabled: ["SELECT COUNT(*) FROM users WHERE demo_until IS NULL AND subject NOT LIKE 'deleted:%' AND disabled=1"],
        sessions: ["SELECT COUNT(*) FROM sessions WHERE expires>?", now],
        sso_mappings: ["SELECT COUNT(*) FROM sso_mappings"],
        scim_tokens: ["SELECT COUNT(*) FROM scim_tokens"],
        quota_exceptions: ["SELECT COUNT(*) FROM workspaces WHERE quota_mb IS NOT NULL"],
        plugins: ["SELECT COUNT(*) FROM plugins WHERE kind<>'bundle' OR active_version IS NOT NULL"],
        domains: ["SELECT COUNT(*) FROM custom_domains"],
        domains_verified: ["SELECT COUNT(*) FROM custom_domains WHERE verified_at IS NOT NULL"],
        domains_failing: ["SELECT COUNT(*) FROM custom_domains WHERE last_error IS NOT NULL"],
        incidents_open: ["SELECT COUNT(*) FROM security_incidents WHERE resolved_at IS NULL"],
        incidents_critical: ["SELECT COUNT(*) FROM security_incidents WHERE resolved_at IS NULL AND severity='critical'"],
        failed_day: ["SELECT COUNT(*) FROM security_events WHERE kind='login.failure' AND at>=?", day],
        blocks: ["SELECT COUNT(*) FROM security_blocks WHERE until IS NULL OR until>?", now],
        audit_day: ["SELECT COUNT(*) FROM audit WHERE created_at>=?", sqliteTime(day)],
        reports_open: ["SELECT COUNT(*) FROM content_reports WHERE status='open'"],
        reports_critical: ["SELECT COUNT(*) FROM content_reports WHERE status='open' AND reason='csam'"],
      }),
    maintenance: () => storedMaintenance(),
    push: () => pushSummary(now),
    activeSeries: () => activeSeries(now, 24),
    storageTrend: () => storageTrend(now, 30),
    auditDays: () => auditDays(now, 14),
  });
  const { settings, metrics, usage, backup, mirror, mail, exports, ldap, ai, events, live, tokens, requests, n } = part;
  const nearlyFull = usage.filter((w) => w.effectiveQuotaMb > 0 && w.bytes >= w.effectiveQuotaMb * 1024 * 1024 * NEARLY_FULL).length;
  const lastExport = exports.runs.reduce<(typeof exports.runs)[number] | null>((a, r) => (!a || r.at > a.at ? r : a), null);
  const key = encryptionKeyStatus();
  const workers = part.workers.filter((w) => w.active && w.error && (w.errorAt ?? 0) >= now - DAY);
  // The fullest workspace with a quota (the tile's meter). Demo workspaces
  // (made by a demo guest, named in the visitor's language and deleted
  // within the hour) don't count, and a workspace that uses nothing of its
  // quota is no "fullest": the tile then shows no name.
  const names = new Map(part.names.map((w) => [w.id, { name: w.name, demo: !!Number(w.demo) }]));
  const fullest = usage
    .filter((w) => w.effectiveQuotaMb > 0 && !names.get(w.id)?.demo)
    .map((w) => ({ name: names.get(w.id)?.name || "", share: w.bytes / (w.effectiveQuotaMb * 1024 * 1024) }))
    .filter((w) => w.share >= 0.0005)
    .sort((a, b) => b.share - a.share)[0];
  // With the usage and workers already read.
  const last = await inParallel({
    alerts: () => activeAlerts(now, usage.map((w) => ({ id: w.id, name: names.get(w.id)?.name || "", bytes: w.bytes, quotaMb: w.effectiveQuotaMb })), part.workers),
    updateHint: async () => (userId ? await updateHintFor(userId, update) : update ? { ...update, later: false } : null),
  });
  const { alerts, updateHint } = last;
  return {
    users: {
      total: n.users_total,
      disabled: n.users_disabled,
      sessions: n.sessions,
      allowSignup: !!settings.allowSignup,
      localLogin: localLoginEnabled(),
      activeNow: live.activeNow,
    },
    signin: {
      oidc: !!process.env.OIDC_ISSUER,
      ssoMappings: n.sso_mappings,
      scimTokens: n.scim_tokens,
      ldap: ldap.configured,
      ldapError: !!(ldap.lastSync && !ldap.lastSync.ok),
      // Who may create an account (the introduction asks an administrator).
      localLogin: localLoginEnabled(),
      allowSignup: settings.allowSignup,
    },
    workspaces: { total: usage.length, nearlyFull, fullest: fullest ? { name: fullest.name, share: Math.round(fullest.share * 1000) / 1000 } : null },
    storage: {
      bytes: metrics.databaseBytes + metrics.uploadBytes,
      // The two parts, for the stacked bar of the settings' start page (#532).
      databaseBytes: metrics.databaseBytes,
      uploadBytes: metrics.uploadBytes,
      s3: mirror.enabled ? { pending: mirror.pending, failing: mirror.failing } : null,
      backup: { enabled: backup.enabled, lastAt: backup.last?.at ?? null, failed: !!backup.last?.error },
      restorePending: !!pendingRestore(),
    },
    limits: {
      uploadMb: settings.maxUploadMb,
      retentionDays: metrics.retentionDays,
      quotaMb: metrics.defaultQuotaMb,
      // Workspaces with a quota of their own.
      exceptions: n.quota_exceptions,
    },
    extensions: {
      plugins: n.plugins,
      domains: n.domains,
      domainsVerified: n.domains_verified,
      domainsFailing: n.domains_failing,
    },
    maintenance: {
      state: !part.maintenance || part.maintenance.end <= now ? null : part.maintenance.start <= now ? ("active" as const) : ("scheduled" as const),
      start: part.maintenance?.start ?? null,
      end: part.maintenance?.end ?? null,
      announcement: !!settings.announcement,
    },
    // A failed run only counts while the export is on (#73): switched off, its
    // last error is history and never goes away on its own.
    export: { pages: exports.pages.length, lastAt: lastExport?.at ?? null, failed: exports.pages.length > 0 && !!lastExport?.error },
    mail: { configured: mail.configured, pending: mail.pending, failed: mail.failed },
    // The push relay and the deliveries of 24 hours (lib/push-status.ts);
    // the live check is what the route ran before (warmPushChecks).
    push: part.push,
    ai: { ...ai, tokensToday: tokens.length ? tokens[tokens.length - 1].tokensIn + tokens[tokens.length - 1].tokensOut : 0 },
    security: { encrypted: key.enabled, problem: !!key.problem },
    // Administration → Sicherheit (lib/security-admin.ts).
    securityCenter: {
      open: n.incidents_open,
      critical: n.incidents_critical,
      failedDay: n.failed_day,
      blocks: n.blocks,
    },
    audit: { day: n.audit_day },
    // Administration → Meldungen (lib/content-reports.ts): open reports of
    // public content, and whether visitors may report at all.
    reports: {
      open: n.reports_open,
      critical: n.reports_critical,
      enabled: settings.contentReports,
    },
    monitoring: {
      failingWorkers: workers.map((w) => w.key),
      alerts: alerts.map((a) => a.event),
      loginFailures: events.totals.login_failure.day,
      rateLimited: events.totals.rate_limited.day,
      errorsHour: live.errorsHour,
    },
    general: {
      name: settings.name,
      version: buildInfo().version,
      update: update ? update.latest : null,
      // The whole hint for the overview's card (with this administrator's
      // "Später"; components/settings/admin/update-hint.tsx).
      updateHint,
      // How the instance is installed: the hint's update command (lib/update-howto.ts).
      installMethod: installMethod().method,
      // APP_URL is plain http on another machine (lib/instance-https.ts).
      plainHttp: plainHttpInstance(),
      // The setup path of the introduction (lib/admin-setup-status.ts):
      // whether APP_URL is set at all, and whether it is https.
      appUrlSet: !!process.env.APP_URL,
      https: httpsInstance(),
      announcement: !!settings.announcement,
      uptimeSeconds: metrics.uptimeSeconds,
    },
    // Small series for the tiles' sparklines, oldest first; null: nothing
    // collected yet (lib/metrics.ts).
    charts: {
      active24h: part.activeSeries.map((p) => p.people),
      requests24h: hourly(requests.map((p) => p.requests)),
      errors24h: hourly(requests.map((p) => p.errors)),
      storage30d: part.storageTrend.map((d, i, list) => (i === list.length - 1 ? metrics.databaseBytes + metrics.uploadBytes : d.bytes)),
      aiTokens14d: tokens.map((d) => d.tokensIn + d.tokensOut),
      audit14d: part.auditDays,
    },
  };
}
export type AdminSummary = Awaited<ReturnType<typeof adminSummary>>;

// 5-minute buckets of a day, summed per hour (null while nothing was collected).
export function hourly(values: (number | null)[]) {
  const out: (number | null)[] = [];
  for (let i = 0; i < values.length; i += 12) {
    const part = values.slice(i, i + 12);
    out.push(part.every((v) => v === null) ? null : part.reduce<number>((a, v) => a + (v || 0), 0));
  }
  return out;
}
// Changes in the activity log per UTC day (audit.created_at is UTC).
async function auditDays(now: number, days: number) {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) keys.push(new Date(now - i * DAY).toISOString().slice(0, 10));
  const rows = new Map(
    (await all<{ day: string; n: number }>("SELECT substr(created_at,1,10) AS day,COUNT(*) n FROM audit WHERE created_at>=? GROUP BY day", `${keys[0]} 00:00:00`)).map((r) => [r.day, Number(r.n)]),
  );
  return keys.map((k) => rows.get(k) || 0);
}

// For the route: checks the person first.
export async function adminSummaryFor(user: Identity, now = Date.now(), update: UpdateStatus | null = null) {
  requireOpsAdmin(user);
  return await adminSummary(now, update, user.id);
}
