import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { KeyRound, Languages, MonitorSmartphone, Plus, Shield, UserCog } from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Permission, Page, Role, User } from "@/services/types";
import { useAuth, usePreferences } from "@/contexts/AppContext";
import { PageHeader, Tabs, EmptyState } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Checkbox, Switch } from "@/components/ui/Field";
import { StatusBadge, Tag } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatDateTime, titleCase } from "@/lib/utils";

export default function SettingsPage() {
  const { t } = useTranslation();
  const { has } = useAuth();
  const [tab, setTab] = useState("preferences");

  return (
    <div>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      <Tabs
        tabs={[
          { key: "preferences", label: t("settings.preferences") },
          { key: "users", label: t("settings.users") },
          { key: "roles", label: t("settings.roles") },
          { key: "permissions", label: t("settings.permissions") },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="mt-4">
        {tab === "preferences" && <Preferences />}
        {tab === "users" && (has("user:view") ? <Users /> : <Forbidden />)}
        {tab === "roles" && (has("role:view") ? <Roles /> : <Forbidden />)}
        {tab === "permissions" && (has("role:view") ? <Permissions /> : <Forbidden />)}
      </div>
    </div>
  );
}

function Forbidden() {
  const { t } = useTranslation();
  return <Card><CardBody className="text-sm text-text-muted">{t("errors.forbidden")}</CardBody></Card>;
}

// --------------------------------------------------------------------------
// Preferences
// --------------------------------------------------------------------------
function Preferences() {
  const { t } = useTranslation();
  const { user, refresh } = useAuth();
  const { theme, locale, setTheme, setLocale } = usePreferences();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const prefMutation = useMutation({
    mutationFn: (payload: { locale?: string; theme?: string }) => api.patch<User>("/auth/me/preferences", payload),
    onSuccess: () => {
      void refresh();
      toast.success(t("settings.preferencesSaved"));
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const passwordMutation = useMutation({
    mutationFn: () => api.post("/auth/me/password", { current_password: currentPassword, new_password: newPassword }),
    onSuccess: () => {
      toast.success(t("settings.passwordChanged"));
      setCurrentPassword("");
      setNewPassword("");
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title={t("settings.preferences")} subtitle={user?.email} action={<MonitorSmartphone className="h-4 w-4 text-text-muted" />} />
        <CardBody className="space-y-5">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-text-muted">{t("settings.language")}</p>
            <div className="flex gap-2">
              <Button variant={locale === "en" ? "primary" : "outline"} size="sm" icon={<Languages className="h-3.5 w-3.5" />} onClick={() => { setLocale("en"); prefMutation.mutate({ locale: "en" }); }}>{t("settings.english")}</Button>
              <Button variant={locale === "fa" ? "primary" : "outline"} size="sm" icon={<Languages className="h-3.5 w-3.5" />} onClick={() => { setLocale("fa"); prefMutation.mutate({ locale: "fa" }); }}>{t("settings.persian")}</Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-text-muted">{t("settings.theme")}</p>
            <div className="flex gap-2">
              <Button variant={theme === "light" ? "primary" : "outline"} size="sm" onClick={() => { setTheme("light"); prefMutation.mutate({ theme: "light" }); }}>{t("settings.light")}</Button>
              <Button variant={theme === "dark" ? "primary" : "outline"} size="sm" onClick={() => { setTheme("dark"); prefMutation.mutate({ theme: "dark" }); }}>{t("settings.dark")}</Button>
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("settings.changePassword")} action={<KeyRound className="h-4 w-4 text-text-muted" />} />
        <CardBody className="space-y-3">
          <Field label={t("settings.currentPassword")}>
            <Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
          </Field>
          <Field label={t("settings.newPassword")}>
            <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
          </Field>
          <Button variant="primary" size="sm" disabled={!currentPassword || !newPassword} loading={passwordMutation.isPending} onClick={() => passwordMutation.mutate()}>
            {t("settings.changePassword")}
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}

// --------------------------------------------------------------------------
// Users
// --------------------------------------------------------------------------
function Users() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);

  const users = useQuery({ queryKey: ["users", page], queryFn: () => api.get<Page<User>>("/users", { page, size: 12 }) });
  const roles = useQuery({ queryKey: ["roles"], queryFn: () => api.get<Role[]>("/roles") });

  const patchMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) => api.patch<User>(`/users/${id}`, payload),
    onSuccess: () => { toast.success(t("settings.userUpdated")); queryClient.invalidateQueries({ queryKey: ["users"] }); },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const canManage = has("user:manage");

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-text-muted">{users.data?.total ?? 0} {t("common.results")}</p>
        {canManage && <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setAddOpen(true)}>{t("settings.addUser")}</Button>}
      </div>

      <Card>
        <div className="divide-y divide-border/60">
          {users.isLoading && <div className="p-4"><div className="skeleton h-16 rounded-lg" /></div>}
          {users.data?.items.map((user) => (
            <div key={user.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-navy/10 text-brand-navy dark:bg-brand-gold/10 dark:text-brand-gold text-xs font-semibold">
                {user.full_name.slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-text">{user.full_name}</p>
                <p className="truncate text-[11px] text-text-subtle">{user.email}</p>
              </div>
              <div className="flex flex-wrap gap-1">{user.roles.map((role) => <Tag key={role}>{role}</Tag>)}</div>
              <StatusBadge status={user.is_active ? "active" : "disabled"} />
              <span className="hidden text-[11px] text-text-subtle md:inline">{t("settings.lastLogin")}: {formatDateTime(user.last_login_at, locale)}</span>
              {canManage && (
                <div className="flex items-center gap-1.5">
                  <Switch checked={user.is_active} onChange={(next) => patchMutation.mutate({ id: user.id, payload: { is_active: next } })} label="" />
                  {user.is_active && <Button size="sm" variant="ghost" onClick={() => patchMutation.mutate({ id: user.id, payload: { is_active: false } })}>{t("settings.deactivate")}</Button>}
                </div>
              )}
            </div>
          ))}
          {users.data?.items.length === 0 && !users.isLoading && <EmptyState compact title={t("common.noData")} />}
        </div>
      </Card>

      {addOpen && (
        <AddUserModal
          open={addOpen}
          roles={roles.data ?? []}
          onClose={() => setAddOpen(false)}
          onSaved={() => { setAddOpen(false); queryClient.invalidateQueries({ queryKey: ["users"] }); }}
        />
      )}
    </div>
  );
}

function AddUserModal({ open, roles, onClose, onSaved }: { open: boolean; roles: Role[]; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ email: "", full_name: "", password: "", roles: [] as string[] });

  const mutation = useMutation({
    mutationFn: () => api.post<User>("/users", form),
    onSuccess: () => { toast.success(t("settings.userCreated")); onSaved(); },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const toggleRole = (name: string) =>
    setForm((current) => ({
      ...current,
      roles: current.roles.includes(name) ? current.roles.filter((r) => r !== name) : [...current.roles, name],
    }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("settings.addUser")}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button variant="primary" loading={mutation.isPending} onClick={() => mutation.mutate()}>{t("common.create")}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t("auth.email")} required>
          <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label={t("settings.fullName")} required>
          <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        </Field>
        <Field label={t("auth.password")} required>
          <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-text-muted">{t("settings.rolesLabel")}</p>
          <div className="flex flex-wrap gap-2">
            {roles.map((role) => <Checkbox key={role.name} label={role.name} checked={form.roles.includes(role.name)} onChange={() => toggleRole(role.name)} />)}
          </div>
        </div>
      </div>
    </Modal>
  );
}

// --------------------------------------------------------------------------
// Roles
// --------------------------------------------------------------------------
function Roles() {
  const { t } = useTranslation();
  const roles = useQuery({ queryKey: ["roles"], queryFn: () => api.get<Role[]>("/roles") });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {(roles.data ?? []).map((role) => (
        <Card key={role.id}>
          <CardBody className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-medium text-text"><Shield className="h-4 w-4 text-brand-gold" />{titleCase(role.name)}</p>
              {role.is_system && <Tag>{t("settings.systemRoles")}</Tag>}
            </div>
            <p className="text-xs text-text-muted">{role.description}</p>
            <p className="text-[11px] text-text-subtle">{t("settings.permissionCount", { count: role.permissions.length })}</p>
          </CardBody>
        </Card>
      ))}
      {(roles.data ?? []).length === 0 && <Card className="sm:col-span-2"><EmptyState title={t("common.noData")} /></Card>}
    </div>
  );
}

// --------------------------------------------------------------------------
// Permissions
// --------------------------------------------------------------------------
function Permissions() {
  const { t } = useTranslation();
  const permissions = useQuery({ queryKey: ["permissions"], queryFn: () => api.get<Permission[]>("/permissions") });
  const grouped = new Map<string, Permission[]>();
  for (const permission of permissions.data ?? []) {
    const domain = permission.code.split(":")[0];
    if (!grouped.has(domain)) grouped.set(domain, []);
    grouped.get(domain)!.push(permission);
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from(grouped.entries()).map(([domain, items]) => (
        <Card key={domain}>
          <CardHeader title={titleCase(domain)} subtitle={`${items.length}`} action={<UserCog className="h-4 w-4 text-text-muted" />} />
          <CardBody className="space-y-1.5">
            {items.map((permission) => (
              <div key={permission.code} className="flex items-center justify-between text-xs">
                <span className="font-mono text-text-muted">{permission.code}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      ))}
      {(permissions.data ?? []).length === 0 && <Card className="sm:col-span-2 lg:col-span-3"><EmptyState title={t("common.noData")} /></Card>}
    </div>
  );
}
