import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Bot, CheckCircle2, Cpu, Play, ShieldAlert, Sparkles } from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { AgentDefinition, AgentFinding, AgentTask } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { useList } from "@/hooks/useList";
import { PageHeader, EmptyState, InfoNote, Tabs, LoadingBlock, ErrorState } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { StatusBadge, Tag } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatDateTime, titleCase } from "@/lib/utils";

export default function AgentsPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState("roster");
  return (
    <div>
      <PageHeader title={t("agents.title")} subtitle={t("agents.subtitle")} />
      <InfoNote icon={<Sparkles className="h-3.5 w-3.5" />}>{t("agents.providerNote")}</InfoNote>
      <div className="mt-4">
        <Tabs
          tabs={[
            { key: "roster", label: t("agents.roster") },
            { key: "activity", label: t("agents.activity") },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      <div className="mt-4">{tab === "roster" ? <Roster /> : <Activity />}</div>
    </div>
  );
}

function Roster() {
  const { t } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["agents"],
    queryFn: () => api.get<AgentDefinition[]>("/agents"),
  });

  if (isLoading) return <LoadingBlock />;
  if (isError) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {(data ?? []).map((agent) => (
        <Card key={agent.id}>
          <CardBody className="space-y-3">
            <div className="flex items-start gap-3">
              <span
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${agent.color}1a`, color: agent.color }}
              >
                <Bot className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium text-text">{agent.name}</p>
                  <StatusBadge status={agent.enabled ? "enabled" : "disabled"} />
                </div>
                <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-text-subtle">{agent.key}</p>
                <p className="mt-1 text-xs text-text-muted">{agent.role}</p>
              </div>
            </div>
            {agent.description && <p className="text-xs text-text-muted">{agent.description}</p>}
            <div className="flex flex-wrap gap-1.5">
              {agent.allowed_tools.map((tool) => (
                <Tag key={tool}>{tool}</Tag>
              ))}
              {agent.allowed_tools.length === 0 && <Tag>{t("common.none")}</Tag>}
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-2.5 text-[10px] text-text-subtle">
              <span className="inline-flex items-center gap-1">
                <Cpu className="h-3 w-3" />
                {t("agents.runtimeLimit")}: {agent.max_runtime_seconds}s
              </span>
              <span>{t("agents.tokenLimit")}: {agent.max_tokens}</span>
              {agent.requires_approval_for_actions && (
                <span className="inline-flex items-center gap-1 text-high">
                  <ShieldAlert className="h-3 w-3" />
                  {t("agents.requiresApproval")}
                </span>
              )}
            </div>
          </CardBody>
        </Card>
      ))}
      {(data ?? []).length === 0 && (
        <Card className="lg:col-span-2">
          <EmptyState icon={<Bot className="h-5 w-5" />} title={t("common.noData")} />
        </Card>
      )}
    </div>
  );
}

interface AgentSummary {
  by_status: Record<string, number>;
  by_agent: { name: string; count: number }[];
  total_tasks: number;
  average_confidence: number | null;
  providers: string[];
}

function Activity() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [page, setPage] = useState(1);
  const [runOpen, setRunOpen] = useState(false);

  const { data, isLoading } = useList<AgentTask>("agent-tasks", "/agents/tasks", {
    page,
    size: 12,
    sort: "created_at",
    order: "desc",
  });
  const agents = useQuery({ queryKey: ["agents"], queryFn: () => api.get<AgentDefinition[]>("/agents") });
  const summary = useQuery({ queryKey: ["agent-summary"], queryFn: () => api.get<AgentSummary>("/agents/summary") });

  const runMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post<AgentTask>("/agents/tasks", payload),
    onSuccess: () => {
      toast.success(t("agents.runSuccess"));
      setRunOpen(false);
      queryClient.invalidateQueries({ queryKey: ["agent-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["agent-summary"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody>
            <p className="text-xs uppercase tracking-wide text-text-muted">{t("common.total")}</p>
            <p className="mt-1 text-2xl font-semibold tabular">{summary.data?.total_tasks ?? 0}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs uppercase tracking-wide text-text-muted">{titleCase("completed")}</p>
            <p className="mt-1 text-2xl font-semibold tabular text-low">{summary.data?.by_status?.completed ?? 0}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs uppercase tracking-wide text-text-muted">{titleCase("failed")}</p>
            <p className="mt-1 text-2xl font-semibold tabular text-critical">{summary.data?.by_status?.failed ?? 0}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs uppercase tracking-wide text-text-muted">{t("agents.confidence")}</p>
            <p className="mt-1 text-2xl font-semibold tabular">
              {summary.data?.average_confidence != null ? `${Math.round(summary.data.average_confidence * 100)}%` : "—"}
            </p>
          </CardBody>
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs text-text-muted">{data?.total ?? 0} {t("common.results")}</p>
        {has("agent:run") && (
          <Button size="sm" variant="primary" icon={<Play className="h-3.5 w-3.5" />} onClick={() => setRunOpen(true)}>
            {t("agents.runTask")}
          </Button>
        )}
      </div>

      <Card>
        <CardHeader title={t("agents.activity")} />
        <div className="divide-y divide-border/60">
          {isLoading && <div className="p-4"><div className="skeleton h-20 rounded-lg" /></div>}
          {data?.items.map((task) => (
            <div key={task.id} className="space-y-2 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={task.status} />
                <Tag>{task.agent_key}</Tag>
                <Tag>{task.task_type}</Tag>
                <Tag>{task.provider}</Tag>
                {task.confidence > 0 && <Tag>{Math.round(task.confidence * 100)}%</Tag>}
                <span className="ms-auto text-[11px] text-text-subtle">{formatDateTime(task.created_at, locale)}</span>
              </div>
              {task.summary && <p className="text-xs text-text-muted">{task.summary}</p>}
              {task.findings.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-text-subtle">{t("agents.findings")}</p>
                  <ul className="space-y-1">
                    {task.findings.slice(0, 4).map((finding, index) => (
                      <li key={index} className="flex items-start gap-2 text-[11px]">
                        <FindingBadge kind={finding.kind} label={t(`agents.kinds.${finding.kind}`)} />
                        <span className="text-text-muted">{finding.statement}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {task.error && <p className="text-[11px] text-critical">{task.error}</p>}
            </div>
          ))}
          {data?.items.length === 0 && !isLoading && <EmptyState compact title={t("agents.emptyTitle")} hint={t("agents.emptyHint")} />}
        </div>
        {data && data.pages > 1 && (
          <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-2">
            <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("common.previous")}</Button>
            <span className="text-xs text-text-muted">{page} / {data.pages}</span>
            <Button size="sm" variant="ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>{t("common.next")}</Button>
          </div>
        )}
      </Card>

      {runOpen && (
        <RunTaskModal
          open={runOpen}
          agents={agents.data ?? []}
          onClose={() => setRunOpen(false)}
          onSubmit={(payload) => runMutation.mutate(payload)}
          loading={runMutation.isPending}
        />
      )}
    </div>
  );
}

function FindingBadge({ kind, label }: { kind: AgentFinding["kind"]; label: string }) {
  const tones: Record<AgentFinding["kind"], string> = {
    confirmed: "bg-low/15 text-low",
    probable: "bg-info/15 text-info",
    suspicious: "bg-medium/15 text-medium",
    hypothesis: "bg-surface-muted text-text-muted",
  };
  return (
    <span className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${tones[kind]}`}>
      {kind === "confirmed" && <CheckCircle2 className="h-3 w-3" />}
      {label}
    </span>
  );
}

function RunTaskModal({
  open,
  agents,
  onClose,
  onSubmit,
  loading,
}: {
  open: boolean;
  agents: AgentDefinition[];
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => void;
  loading: boolean;
}) {
  const { t } = useTranslation();
  const [agentKey, setAgentKey] = useState(agents[0]?.key ?? "soc_manager");
  const [taskType, setTaskType] = useState("analysis");
  const [input, setInput] = useState("{}");

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("agents.runTask")}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button
            variant="primary"
            loading={loading}
            onClick={() => {
              let parsed: Record<string, unknown> = {};
              try {
                parsed = JSON.parse(input || "{}");
              } catch {
                toast.error("Input must be valid JSON.");
                return;
              }
              onSubmit({ agent_key: agentKey, task_type: taskType || "analysis", input: parsed });
            }}
          >
            {t("common.run")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t("agents.roster")}>
          <Select value={agentKey} onChange={(e) => setAgentKey(e.target.value)}>
            {agents.map((agent) => (
              <option key={agent.key} value={agent.key}>{agent.name}</option>
            ))}
            {agents.length === 0 && <option value="soc_manager">soc_manager</option>}
          </Select>
        </Field>
        <Field label={t("agents.taskType")}>
          <Input value={taskType} onChange={(e) => setTaskType(e.target.value)} />
        </Field>
        <Field label={t("agents.input")}>
          <Textarea value={input} onChange={(e) => setInput(e.target.value)} rows={4} className="font-mono text-xs" />
        </Field>
        <InfoNote icon={<ShieldAlert className="h-3.5 w-3.5" />} tone="warning">{t("agents.requiresApproval")}</InfoNote>
      </div>
    </Modal>
  );
}
