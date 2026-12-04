"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CheckCircle2,
  Info,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useDespensa } from "@/hooks/use-despensa";
import { cn } from "@/lib/utils";
import type { AppNotification, NotificationSeverity } from "@/types/waste-record";

interface NotificationPanelProps {
  open: boolean;
  onClose: () => void;
}

type FilterKey = "all" | "unread";

const SEVERITY_META: Record<
  NotificationSeverity,
  {
    Icon: React.ComponentType<{ className?: string }>;
    iconClass: string;
    chipClass: string;
    label: string;
  }
> = {
  danger: {
    Icon: XCircle,
    iconClass: "text-danger",
    chipClass: "bg-danger-subtle text-danger border-danger/25",
    label: "Crítico",
  },
  warning: {
    Icon: AlertTriangle,
    iconClass: "text-warning",
    chipClass:
      "bg-warning-subtle text-[#9B6312] dark:text-[#F5C573] border-warning/35",
    label: "Atenção",
  },
  info: {
    Icon: Info,
    iconClass: "text-info",
    chipClass: "bg-info-subtle text-info border-info/25",
    label: "Info",
  },
  success: {
    Icon: CheckCircle2,
    iconClass: "text-success",
    chipClass: "bg-success-subtle text-success border-success/25",
    label: "Ação",
  },
};

const SEVERITY_ORDER: NotificationSeverity[] = ["danger", "warning", "info", "success"];

export function NotificationPanel({ open, onClose }: NotificationPanelProps) {
  const {
    notifications,
    notificationSummary,
    markNotificationAsRead,
    markNotificationAsUnread,
    markAllNotificationsAsRead,
    dismissNotification,
    clearReadNotifications,
  } = useDespensa();

  const [filter, setFilter] = useState<FilterKey>("all");

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  const visible = useMemo<AppNotification[]>(
    () => (filter === "unread" ? notifications.filter((n) => !n.read) : notifications),
    [filter, notifications]
  );

  if (!open) return null;

  const { unread, total, bySeverity } = notificationSummary;
  const readCount = total - unread;

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden="true" />
      <div
        className="fixed left-3 right-3 top-[4.5rem] sm:absolute sm:left-auto sm:right-0 sm:top-12 z-50 sm:w-96 max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-5.5rem)] flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-lg origin-top-right animate-dropdown-enter"
        role="dialog"
        aria-modal="false"
        aria-label="Painel de notificações"
      >
        {/* Cabeçalho */}
        <div className="border-b border-border bg-surface-secondary/60 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="h-4 w-4 shrink-0 text-forest" />
              <span className="font-heading text-body-sm font-semibold text-text-primary">
                Notificações
              </span>
              {unread > 0 ? (
                <span
                  className="rounded-sm bg-forest px-1.5 py-0.5 text-[11px] font-semibold text-white"
                  aria-label={`${unread} não lidas`}
                >
                  {unread}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel de notificações"
              className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-surface hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {total > 0 ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5" aria-label="Resumo por severidade">
              {SEVERITY_ORDER.filter((s) => bySeverity[s] > 0).map((severity) => (
                <span
                  key={severity}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-semibold",
                    SEVERITY_META[severity].chipClass
                  )}
                >
                  {SEVERITY_META[severity].label}: {bySeverity[severity]}
                </span>
              ))}
            </div>
          ) : null}

          {total > 0 ? (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex rounded-sm border border-border bg-surface p-0.5"
                role="tablist"
                aria-label="Filtrar notificações"
              >
                {(
                  [
                    { key: "all", label: `Todas (${total})` },
                    { key: "unread", label: `Não lidas (${unread})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={filter === tab.key}
                    onClick={() => setFilter(tab.key)}
                    className={cn(
                      "rounded-[6px] px-2 py-1 text-[11px] font-semibold transition-colors",
                      filter === tab.key
                        ? "bg-forest text-white"
                        : "text-text-secondary hover:text-text-primary"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {unread > 0 ? (
                <button
                  type="button"
                  onClick={markAllNotificationsAsRead}
                  className="inline-flex items-center gap-1 text-caption font-medium text-primary transition-colors hover:text-forest"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Marcar todas
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Lista */}
        <div
          className="min-h-0 max-h-[22rem] flex-1 overflow-y-auto overscroll-contain divide-y divide-border scrollbar-subtle"
          aria-live="polite"
        >
          {visible.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
              <BellOff className="h-6 w-6 text-text-muted" aria-hidden="true" />
              <p className="text-caption font-medium text-text-primary">
                {total === 0 ? "Tudo em ordem por aqui!" : "Nenhuma notificação não lida."}
              </p>
              <p className="text-[11px] text-text-secondary">
                {total === 0
                  ? "Alertas de validade, estoque e compras aparecerão aqui automaticamente."
                  : "Você está em dia com todos os alertas."}
              </p>
            </div>
          ) : (
            <ul>
              {visible.map((notif) => {
                const meta = SEVERITY_META[notif.severity];
                const Icon = meta.Icon;
                return (
                  <li
                    key={notif.id}
                    className={cn(
                      "group relative flex items-start gap-3 px-4 py-3 transition-colors hover:bg-surface-secondary/80",
                      !notif.read && "bg-surface-secondary/40"
                    )}
                  >
                    <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", meta.iconClass)} />
                    <Link
                      href={notif.href}
                      onClick={() => {
                        markNotificationAsRead(notif.id);
                        onClose();
                      }}
                      className="min-w-0 flex-1 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <div className="flex items-start gap-2">
                        <p
                          className={cn(
                            "break-words min-w-0 text-caption text-text-primary",
                            !notif.read ? "font-semibold" : "font-medium"
                          )}
                        >
                          {notif.title}
                        </p>
                        {!notif.read ? (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full bg-primary"
                            aria-label="Não lida"
                          />
                        ) : null}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-caption text-text-secondary">
                        {notif.message}
                      </p>
                      <span className="mt-1 block text-[11px] text-text-muted">
                        {notif.contextLabel}
                      </span>
                    </Link>
                    <div className="flex shrink-0 flex-col gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          notif.read
                            ? markNotificationAsUnread(notif.id)
                            : markNotificationAsRead(notif.id)
                        }
                        aria-label={
                          notif.read
                            ? `Marcar "${notif.title}" como não lida`
                            : `Marcar "${notif.title}" como lida`
                        }
                        title={notif.read ? "Marcar como não lida" : "Marcar como lida"}
                        className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-surface hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {notif.read ? (
                          <Bell className="h-3.5 w-3.5" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissNotification(notif.id)}
                        aria-label={`Dispensar "${notif.title}"`}
                        title="Dispensar"
                        className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-surface hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Rodapé */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-secondary/40 px-4 py-2.5">
          <Link
            href="/expiration-alerts"
            onClick={onClose}
            className="text-caption font-medium text-primary hover:text-forest"
          >
            Ver alertas de validade →
          </Link>
          {readCount > 0 ? (
            <button
              type="button"
              onClick={clearReadNotifications}
              className="inline-flex items-center gap-1 text-caption font-medium text-text-secondary transition-colors hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpar lidas ({readCount})
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}
