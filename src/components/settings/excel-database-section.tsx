"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EXCEL_FILENAMES } from "@/lib/excel/schema";
import { useDespensa } from "@/hooks/use-despensa";

const DATA_SHEET_TAGS = [
  "Estoque",
  "Setores e Resumo",
  "Listas de Compras",
  "Itens das Listas",
  "Histórico de Descarte",
  "Atividades",
  "Preferências",
];

function formatSyncTimeBR(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

export function ExcelDatabaseSection() {
  const {
    products,
    shoppingLists,
    wasteRecords,
    userAccounts,
    currentSession,
    syncStatus,
    lastSyncedAt,
    storageMode,
    syncError,
    exportDataExcel,
    exportAccountsExcel,
    importDataExcel,
    importAccountsExcel,
    refreshFromDatabase,
    pushToast,
  } = useDespensa();

  const isAdmin = currentSession?.role === "admin";
  const isLocalExcel = storageMode === "local-excel";
  const isVercelBlob = storageMode === "vercel-blob";
  const standardUsersCount = userAccounts.filter((acc) => acc.role === "user").length;

  const dataFileInputRef = useRef<HTMLInputElement | null>(null);
  const accountsFileInputRef = useRef<HTMLInputElement | null>(null);

  const [isExportingData, setIsExportingData] = useState(false);
  const [isExportingAccounts, setIsExportingAccounts] = useState(false);
  const [isImportingData, setIsImportingData] = useState(false);
  const [isImportingAccounts, setIsImportingAccounts] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [pendingDataFile, setPendingDataFile] = useState<File | null>(null);
  const [pendingAccountsFile, setPendingAccountsFile] = useState<File | null>(null);

  const handleRefreshFromCloud = async () => {
    setIsRefreshing(true);
    try {
      const res = await refreshFromDatabase();
      if (res.success) {
        pushToast({
          title: "Planilhas atualizadas",
          description: isVercelBlob
            ? "Os dados mais recentes da nuvem (Vercel Blob) foram carregados."
            : "Os dados mais recentes do disco local foram carregados.",
          variant: "success",
        });
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleExportData = async () => {
    setIsExportingData(true);
    try {
      await exportDataExcel();
    } finally {
      setIsExportingData(false);
    }
  };

  const handleExportAccounts = async () => {
    setIsExportingAccounts(true);
    try {
      await exportAccountsExcel();
    } finally {
      setIsExportingAccounts(false);
    }
  };

  const handleDataFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (file) setPendingDataFile(file);
  };

  const handleAccountsFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (file) setPendingAccountsFile(file);
  };

  const handleConfirmImportData = async () => {
    if (!pendingDataFile) return;
    const file = pendingDataFile;
    setPendingDataFile(null);
    setIsImportingData(true);
    try {
      await importDataExcel(file);
    } finally {
      setIsImportingData(false);
    }
  };

  const handleConfirmImportAccounts = async () => {
    if (!pendingAccountsFile) return;
    const file = pendingAccountsFile;
    setPendingAccountsFile(null);
    setIsImportingAccounts(true);
    try {
      await importAccountsExcel(file);
    } finally {
      setIsImportingAccounts(false);
    }
  };

  const formattedSyncTime = formatSyncTimeBR(lastSyncedAt);

  return (
    <Card className="p-5 sm:p-6 border-primary/25 bg-surface space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-forest text-white">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-section-title font-bold text-text-primary">
                Banco de Dados em Excel (.xlsx)
              </h2>
              <Badge variant={isLocalExcel || isVercelBlob ? "success" : "info"}>
                {isVercelBlob ? (
                  <>
                    <Cloud className="h-3 w-3" />
                    Nuvem Vercel Blob (.xlsx)
                  </>
                ) : isLocalExcel ? (
                  <>
                    <HardDrive className="h-3 w-3" />
                    Excel Local + Navegador
                  </>
                ) : (
                  <>
                    <Cloud className="h-3 w-3" />
                    Modo Vercel — Pronto para Download .xlsx
                  </>
                )}
              </Badge>
            </div>
            <p className="mt-0.5 text-caption text-text-secondary">
              {isVercelBlob
                ? "As duas planilhas (.xlsx) ficam salvas e sincronizadas automaticamente na nuvem (Vercel Blob), compartilhadas entre todos os dispositivos e contas."
                : isLocalExcel
                ? "Todas as alterações em itens, setores, listas, descartes e contas atualizam automaticamente os arquivos .xlsx locais em database/ e ficam prontas para download."
                : "Os dados ficam sincronizados em tempo real no navegador. Baixe as planilhas .xlsx sempre que quiser ou conecte um Vercel Blob Store para sincronizar entre dispositivos."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 text-caption">
          {isVercelBlob || isLocalExcel ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRefreshing || syncStatus === "syncing"}
              onClick={handleRefreshFromCloud}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              {isVercelBlob ? "Atualizar da Nuvem" : "Recarregar Disco"}
            </Button>
          ) : null}

          {syncStatus === "syncing" ? (
            <span className="inline-flex items-center gap-1.5 rounded border border-border bg-surface-secondary px-2.5 py-1 font-medium text-text-secondary">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              Sincronizando...
            </span>
          ) : syncStatus === "error" ? (
            <span
              title={syncError ?? undefined}
              className="inline-flex items-center gap-1.5 rounded border border-danger/30 bg-danger-subtle px-2.5 py-1 font-medium text-danger"
            >
              <AlertCircle className="h-3.5 w-3.5" />
              Erro ao sincronizar
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded border border-success/30 bg-success-subtle px-2.5 py-1 font-medium text-success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {formattedSyncTime
                ? `Sincronizado às ${formattedSyncTime}`
                : "Sincronizado"}
            </span>
          )}
        </div>
      </div>

      <div
        className={`grid grid-cols-1 ${
          isAdmin ? "xl:grid-cols-2" : ""
        } gap-4`}
      >
        {/* Planilha Geral da Despensa */}
        <div className="rounded-lg border border-border bg-surface-secondary/45 p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-surface border border-border text-forest">
                  <Database className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-heading text-card-title font-bold text-text-primary">
                    Planilha Geral da Despensa
                  </h3>
                  <p className="text-[11px] font-mono text-text-muted break-all">
                    {EXCEL_FILENAMES.data}
                  </p>
                </div>
              </div>
              <Badge variant="muted">7 abas</Badge>
            </div>

            <p className="text-caption text-text-secondary leading-relaxed">
              Contém todos os produtos cadastrados, consolidação por setores/categorias,
              listas de compras, itens comprados, histórico de descartes, atividades e
              preferências da residência.
            </p>

            <div className="flex flex-wrap gap-1.5">
              {DATA_SHEET_TAGS.map((tag) => (
                <span
                  key={tag}
                  className="rounded-sm border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-text-secondary"
                >
                  {tag}
                </span>
              ))}
            </div>

            <p className="text-caption font-medium text-text-primary">
              Snapshot atual:{" "}
              <span className="text-primary">
                {products.length} {products.length === 1 ? "produto" : "produtos"}
              </span>{" "}
              • {shoppingLists.length}{" "}
              {shoppingLists.length === 1 ? "lista" : "listas"} •{" "}
              {wasteRecords.length}{" "}
              {wasteRecords.length === 1 ? "descarte" : "descartes"}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <Button
              type="button"
              onClick={handleExportData}
              disabled={isExportingData || isImportingData}
              className="w-full sm:w-auto flex-1"
            >
              {isExportingData ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {isExportingData
                ? "Gerando planilha..."
                : "Baixar Planilha Geral (.xlsx)"}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => dataFileInputRef.current?.click()}
              disabled={isImportingData || isExportingData}
              className="w-full sm:w-auto"
            >
              {isImportingData ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {isImportingData ? "Importando..." : "Importar (.xlsx)"}
            </Button>

            <input
              ref={dataFileInputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleDataFileSelected}
              className="hidden"
              aria-label="Selecionar planilha geral de dados (.xlsx) para importação"
            />
          </div>
        </div>

        {/* Planilha Isolada de Contas (Exclusivo Administrador) */}
        {isAdmin ? (
          <div className="rounded-lg border border-forest/30 bg-surface-secondary/45 p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-forest text-white">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-heading text-card-title font-bold text-text-primary">
                      Planilha Isolada de Contas e Acessos
                    </h3>
                    <p className="text-[11px] font-mono text-text-muted break-all">
                      {EXCEL_FILENAMES.accounts}
                    </p>
                  </div>
                </div>
                <Badge variant="forest">
                  <ShieldCheck className="h-3 w-3" />
                  Exclusivo Admin
                </Badge>
              </div>

              <p className="text-caption text-text-secondary leading-relaxed">
                Arquivo completamente isolado da planilha de estoque. Inclui nome,
                e-mail/login, senha, perfil e data de criação da conta do{" "}
                <strong className="text-text-primary">Administrador</strong> e de todas
                as contas de usuários criadas por ele.
              </p>

              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-sm border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                  Aba: Contas_Usuarios
                </span>
                <span className="rounded-sm border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                  E-mail e Senha
                </span>
                <span className="rounded-sm border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                  Isolamento RBAC
                </span>
              </div>

              <p className="text-caption font-medium text-text-primary">
                Contas registradas:{" "}
                <span className="text-primary">
                  {userAccounts.length}{" "}
                  {userAccounts.length === 1 ? "conta ativa" : "contas ativas"}
                </span>{" "}
                (1 Administrador + {standardUsersCount}{" "}
                {standardUsersCount === 1 ? "usuário" : "usuários"})
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Button
                type="button"
                variant="secondary"
                onClick={handleExportAccounts}
                disabled={isExportingAccounts || isImportingAccounts}
                className="w-full sm:w-auto flex-1"
              >
                {isExportingAccounts ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {isExportingAccounts
                  ? "Gerando contas..."
                  : "Baixar Planilha de Contas (.xlsx)"}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => accountsFileInputRef.current?.click()}
                disabled={isImportingAccounts || isExportingAccounts}
                className="w-full sm:w-auto"
              >
                {isImportingAccounts ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                {isImportingAccounts ? "Importando..." : "Importar (.xlsx)"}
              </Button>

              <input
                ref={accountsFileInputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={handleAccountsFileSelected}
                className="hidden"
                aria-label="Selecionar planilha isolada de contas (.xlsx) para importação"
              />
            </div>
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDataFile)}
        onOpenChange={(open) => {
          if (!open) setPendingDataFile(null);
        }}
        title="Importar Planilha Geral da Despensa"
        description={
          pendingDataFile
            ? `Deseja restaurar os dados a partir do arquivo "${pendingDataFile.name}"? Os produtos, listas de compras, descartes e preferências atuais serão substituídos pelos registros válidos da planilha (suas contas de usuário serão mantidas).`
            : ""
        }
        confirmLabel="Sim, Importar Planilha"
        variant="default"
        onConfirm={() => {
          void handleConfirmImportData();
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingAccountsFile)}
        onOpenChange={(open) => {
          if (!open) setPendingAccountsFile(null);
        }}
        title="Importar Planilha Isolada de Contas"
        description={
          pendingAccountsFile
            ? `Deseja restaurar as contas de usuários a partir do arquivo "${pendingAccountsFile.name}"? A conta principal do Administrador será sempre preservada.`
            : ""
        }
        confirmLabel="Sim, Importar Contas"
        variant="default"
        onConfirm={() => {
          void handleConfirmImportAccounts();
        }}
      />
    </Card>
  );
}
