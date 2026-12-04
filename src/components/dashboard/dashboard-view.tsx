"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Leaf,
  Package,
  PackageX,
  Plus,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/shared/stat-card";
import { ProductAvatar } from "@/components/shared/product-avatar";
import { ProductStatusBadge } from "@/components/shared/product-status-badge";
import { ExpirationAlertCard } from "@/components/alerts/expiration-alert-card";
import { ActivityTimeline } from "@/components/dashboard/activity-timeline";
import { ProductForm } from "@/components/inventory/product-form";
import { CreateShoppingListDialog } from "@/components/shopping-lists/create-shopping-list-dialog";
import { WasteRecordDialog } from "@/components/shared/waste-record-dialog";
import { useDespensa } from "@/hooks/use-despensa";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatFullCurrentDateBR,
  formatQuantity,
  getDaysUntilExpiration,
  getProductStatus,
} from "@/lib/formatters";
import type { Product } from "@/types/product";

export function DashboardView() {
  const {
    products,
    activities,
    preferences,
    currentSession,
    metrics,
    addProduct,
    markProductDepleted,
  } = useDespensa();

  const [addProductOpen, setAddProductOpen] = useState(false);
  const [createListOpen, setCreateListOpen] = useState(false);
  const [recordWasteOpen, setRecordWasteOpen] = useState(false);
  const [wastePreselected, setWastePreselected] = useState<Product | null>(
    null
  );

  const alertDays = preferences.alertDaysBeforeExpiration || 7;

  const recentProducts = useMemo(() => {
    return [...products]
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
      .slice(0, 6);
  }, [products]);

  const urgentExpiringProducts = useMemo(() => {
    return products
      .filter((p) => {
        if (p.quantity <= 0) return false;
        const days = getDaysUntilExpiration(p.expirationDate);
        return days <= alertDays;
      })
      .sort(
        (a, b) =>
          getDaysUntilExpiration(a.expirationDate) -
          getDaysUntilExpiration(b.expirationDate)
      )
      .slice(0, 5);
  }, [products, alertDays]);

  const displayName = currentSession?.name ?? preferences.userName;
  const firstName = displayName.split(" ")[0];

  return (
    <div className="space-y-5 sm:space-y-6">
      <Card className="relative overflow-hidden rounded-2xl p-4 sm:p-7 bg-[#183D2B] dark:bg-[#204532] border-transparent text-white">
        <Leaf className="pointer-events-none absolute -right-8 -top-10 h-44 w-44 rotate-12 text-white/[0.07]" aria-hidden="true" />
        <div className="relative flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#C6D9C6]">
              <Calendar className="h-3.5 w-3.5" />
              <span>{formatFullCurrentDateBR()}</span>
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-white leading-tight break-words">
              Olá, {firstName}!
            </h1>
            <p className="text-body-sm leading-relaxed text-[#DCE8DC] max-w-xl">
              Sua despensa em dia. Organize alimentos, planeje compras e evite desperdícios.
            </p>
            <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white">
              <Leaf className="h-3.5 w-3.5 shrink-0" />
              <span className="break-words">{preferences.householdName}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 xl:grid-cols-3 gap-2 min-w-0">
            <Button
              type="button"
              onClick={() => setAddProductOpen(true)}
              className="col-span-2 xl:col-span-1 w-full bg-white text-[#183D2B] hover:bg-[#EAF4EE] dark:bg-primary dark:text-[#101d14] dark:hover:bg-primary/90 font-semibold"
            >
              <Plus className="h-4 w-4" />
              Adicionar Produto
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateListOpen(true)}
              className="w-full px-2 sm:px-4 border-white/25 bg-white/10 text-white hover:bg-white/20 hover:border-white/40"
            >
              <ShoppingCart className="h-4 w-4" />
              Nova lista
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setWastePreselected(null);
                setRecordWasteOpen(true);
              }}
              className="w-full px-2 sm:px-4 border-white/25 bg-white/10 text-white hover:bg-white/20 hover:border-white/40"
            >
              <Trash2 className="h-4 w-4" />
              Descarte
            </Button>
          </div>
        </div>
      </Card>

      <section
        aria-label="Indicadores principais da despensa"
        className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4"
      >
        <StatCard
          title="Total de Produtos"
          value={metrics.totalProducts}
          subtitle={`Valor est.: ${formatCurrencyBRL(
            metrics.totalInventoryValueBRL
          )}`}
          icon={Package}
          tone="default"
          badgeText="Cadastrados"
        />
        <StatCard
          title="Vencendo em Breve"
          value={metrics.expiringSoonCount}
          subtitle={
            metrics.expiredCount > 0
              ? `${metrics.expiredCount} já vencidos exigem atenção`
              : `Nos próximos ${alertDays} dias`
          }
          icon={AlertTriangle}
          tone={metrics.expiringSoonCount > 0 ? "warning" : "success"}
          badgeText={metrics.expiringSoonCount > 0 ? "Atenção" : "Em dia"}
        />
        <StatCard
          title="Sem Estoque"
          value={metrics.outOfStockCount}
          subtitle={`${metrics.lowStockCount} com estoque baixo`}
          icon={PackageX}
          tone={metrics.outOfStockCount > 0 ? "danger" : "info"}
          badgeText={metrics.outOfStockCount > 0 ? "Repor" : "Abastecido"}
        />
        <StatCard
          title="Aproveitamento"
          value={`${metrics.utilizationRatePct}%`}
          subtitle={`Meta de redução: ${preferences.monthlyWasteReductionGoalPct}%`}
          icon={Leaf}
          tone="success"
          badgeText="Sustentável"
        />
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="order-2 xl:order-1 xl:col-span-7 space-y-6">
          <Card className="p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-border">
              <div>
                <h2 className="font-heading text-section-title font-bold text-text-primary">
                  Visão Geral do Estoque
                </h2>
                <p className="text-caption text-text-secondary">
                  Produtos adicionados ou atualizados recentemente na despensa.
                </p>
              </div>
              <Link
                href="/inventory"
                className="inline-flex items-center gap-1.5 text-caption font-semibold text-primary hover:text-forest"
              >
                Ver estoque completo
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {recentProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface-secondary text-forest mb-3">
                  <Package className="h-5 w-5" />
                </div>
                <p className="font-heading text-body-sm font-bold text-text-primary">
                  Nenhum produto cadastrado ainda
                </p>
                <p className="mt-1 max-w-sm text-caption text-text-secondary">
                  Adicione os alimentos reais da sua despensa para começar a monitorar quantidades e datas de validade.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setAddProductOpen(true)}
                  className="mt-4"
                >
                  <Plus className="h-4 w-4" />
                  Adicionar Primeiro Produto
                </Button>
              </div>
            ) : (
              <>
                <div className="hidden sm:block overflow-x-auto pt-2">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                        <th className="py-2.5 pr-3">Produto</th>
                        <th className="py-2.5 px-3">Qtd.</th>
                        <th className="py-2.5 px-3">Validade</th>
                        <th className="py-2.5 pl-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-body-sm">
                      {recentProducts.map((product) => {
                        const status = getProductStatus(product, alertDays);
                        return (
                          <tr
                            key={product.id}
                            className="hover:bg-surface-secondary/45 transition-colors"
                          >
                            <td className="py-3 pr-3">
                              <div className="flex items-center gap-3">
                                <ProductAvatar
                                  name={product.name}
                                  category={product.category}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-text-primary truncate">
                                    {product.name}
                                  </p>
                                  <p className="text-caption text-text-secondary">
                                    {product.category} • {product.location}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 font-medium text-text-primary whitespace-nowrap">
                              {formatQuantity(product.quantity, product.unit)}
                            </td>
                            <td className="py-3 px-3 text-caption text-text-secondary whitespace-nowrap">
                              {formatDateBR(product.expirationDate)}
                            </td>
                            <td className="py-3 pl-3 text-right whitespace-nowrap">
                              <ProductStatusBadge status={status} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="sm:hidden divide-y divide-border pt-2">
                  {recentProducts.map((product) => {
                    const status = getProductStatus(product, alertDays);
                    return (
                      <div
                        key={product.id}
                        className="py-3 flex flex-col items-start gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ProductAvatar
                            name={product.name}
                            category={product.category}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-body-sm font-semibold text-text-primary break-words">
                              {product.name}
                            </p>
                            <p className="text-caption text-text-secondary">
                              {formatQuantity(product.quantity, product.unit)} •{" "}
                              {formatDateBR(product.expirationDate)}
                            </p>
                          </div>
                        </div>
                        <ProductStatusBadge
                          status={status}
                          className="shrink-0"
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Card>


        </div>

        <div className="order-1 xl:order-2 xl:col-span-5 space-y-6">
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-heading text-section-title font-bold text-text-primary">
                  Alertas de Validade
                </h2>
                {urgentExpiringProducts.length > 0 ? (
                  <Badge variant="warning">
                    {urgentExpiringProducts.length} prioritários
                  </Badge>
                ) : null}
              </div>
              <Link
                href="/expiration-alerts"
                className="inline-flex items-center gap-1 text-caption font-semibold text-primary hover:text-forest"
              >
                Ver todos
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="pt-4 space-y-2.5">
              {urgentExpiringProducts.length === 0 ? (
                <p className="py-6 text-center text-caption text-text-secondary">
                  Excelente! Nenhum produto próximo do vencimento nos próximos{" "}
                  {alertDays} dias.
                </p>
              ) : (
                urgentExpiringProducts.map((product) => (
                  <ExpirationAlertCard
                    key={product.id}
                    product={product}
                    compact
                    onMarkConsumed={markProductDepleted}
                    onRecordDisposal={(prod) => {
                      setWastePreselected(prod);
                      setRecordWasteOpen(true);
                    }}
                  />
                ))
              )}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border">
              <div>
                <h2 className="font-heading text-section-title font-bold text-text-primary">
                  Atividade Recente
                </h2>
                <p className="text-caption text-text-secondary">
                  Últimas movimentações registradas na despensa.
                </p>
              </div>
            </div>

            <div className="pt-4">
              <ActivityTimeline activities={activities} maxItems={5} />
            </div>
          </Card>
        </div>
      </div>

      <ProductForm
        open={addProductOpen}
        onOpenChange={setAddProductOpen}
        onSubmitProduct={(values) => addProduct(values)}
      />

      <CreateShoppingListDialog
        open={createListOpen}
        onOpenChange={setCreateListOpen}
      />

      <WasteRecordDialog
        open={recordWasteOpen}
        onOpenChange={setRecordWasteOpen}
        preselectedProduct={wastePreselected}
      />
    </div>
  );
}
