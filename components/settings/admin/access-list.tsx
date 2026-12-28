"use client";
// Administration → Anmeldung & SSO → who may sign in (lib/sign-in-access.ts),
// as the member portal's staff page: the server settings' entries are fixed,
// the administrators add and remove the others.
import { useState } from "react";
import { X } from "@phosphor-icons/react";
import { useT } from "../../i18n";
import { Select } from "../../select";
import { SettingGroup, SettingRow, StatusBadge } from "../../settings-ui";
import { useAdminData } from "../admin-context";

type Role = "admin" | "member";

export function AccessList() {
  const t = useT();
  const { data, act } = useAdminData("base", "people");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("member");
  if (!data?.serverAccess) return null;
  // Also entries the server settings now name too: hidden, they would come
  // back once the server drops the address.
  const { admins, members, added } = data.serverAccess;
  const fixed = [...admins.map((address) => ({ email: address, role: "admin" as Role })), ...members.filter((address) => !admins.includes(address)).map((address) => ({ email: address, role: "member" as Role }))];
  const roleName = (value: Role) => (value === "admin" ? t("Admin", "Admin") : t("Mitglied", "Member"));
  const save = async (address: string, next: Role | null) => !!(await act({ action: "admin.settings", signInAccess: { email: address, role: next } }));
  return (
    <SettingGroup
      id="access-list"
      title={t("Wer sich anmelden darf", "Who may sign in")}
      description={t("Nur diese Google-Konten kommen hinein. Wen du entfernst, der wird abgemeldet.", "Only these Google accounts get in. Whoever you remove is signed out.")}
    >
      <form
        className="setting-row wide sso-mapping-form"
        aria-label={t("Person hinzufügen", "Add a person")}
        onSubmit={async (e) => {
          e.preventDefault();
          if (await save(email.trim(), role)) setEmail("");
        }}
      >
        <div className="ws-form ws-form-inline three">
          <div className="ws-field">
            <label htmlFor="access-email">{t("E-Mail-Adresse", "E-mail address")}</label>
            <input id="access-email" type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="ws-field">
            <label htmlFor="access-role">{t("Rolle", "Role")}</label>
            <Select id="access-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="member">{roleName("member")}</option>
              <option value="admin">{roleName("admin")}</option>
            </Select>
          </div>
          <div className="ws-form-actions">
            <button type="submit" className="button primary">
              {t("Hinzufügen", "Add")}
            </button>
          </div>
        </div>
      </form>
      {fixed.map((entry) => (
        <SettingRow key={entry.email} label={entry.email} description={t("In den Servereinstellungen festgelegt.", "Set in the server settings.")}>
          <StatusBadge tone="off">{roleName(entry.role)}</StatusBadge>
        </SettingRow>
      ))}
      {added.map((entry) => (
        <SettingRow key={`added:${entry.email}`} label={entry.email}>
          <StatusBadge tone="off">{roleName(entry.role)}</StatusBadge>
          <button
            type="button"
            className="icon-button ws-danger-icon"
            title={t("Entfernen", "Remove")}
            aria-label={t(`${entry.email} entfernen`, `Remove ${entry.email}`)}
            onClick={() => void save(entry.email, null)}
          >
            <X size={16} />
          </button>
        </SettingRow>
      ))}
    </SettingGroup>
  );
}
