"use client";

import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  Leaf,
  Package,
  ShoppingBag,
  TrendingDown,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { ChartCard } from "@/components/analytics/chart-card";
import { CATEGORY_COLORS, PRODUCT_CATEGORIES } from "@/lib/constants";
import { formatCurrencyBRL } from "@/lib/formatters";
import { useDespensa } from "@/hooks/use-despensa";
import { useTheme } from "@/hooks/use-theme";

const SHORT_MONTHS_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

function formatMonthKeyPT(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  const monthIdx = Number(month) - 1;
  const label = SHORT_MONTHS_PT[monthIdx] ?? month;
  return `${label}/${year.slice(-2)}`;
}

function ChartEmptyNotice({ message }: { message: string }) {
  return (
    <div className="flex h-[250px] w-full flex-col items-center justify-center rounded-DEFAULT border border-dashed border-border bg-surface-secondary/40 px-6 text-center">
      <Package className="mb-2.5 h-7 w-7 text-text-muted" />
      <p className="max-w-xs text-caption text-text-secondary">{message}</p>
    </div>
  );
}

export function AnalyticsView() {
  const { products, shoppingLists, wasteRecords, metrics, isHydrated } =
    useDespensa();
  const { isDark } = useTheme();

  const chartColors = useMemo(
    () => ({
      grid: isDark ? "#2A382F" : "#E2E5DC",
      tick: isDark ? "#A8B5AB" : "#737C73",
      tickPrimary: isDark ? "#ECF2ED" : "#202820",
      areaStroke: isDark ? "#62BA83" : "#183D2B",
      areaStop: isDark ? "#62BA83" : "#3F6849",
      tooltipStyle: {
        backgroundColor: isDark ? "#141C17" : "#FFFFFF",
        borderColor: isDark ? "#2A382F" : "#E2E5DC",
        color: isDark ? "#ECF2ED" : "#202820",
        borderRadius: "10px",
        fontSize: "12px",
      },
      tooltipItemStyle: {
        color: isDark ? "#ECF2ED" : "#202820",
      },
    }),
    [isDark]
  );

  const categoryDistribution = useMemo(() => {
    return PRODUCT_CATEGORIES.map((category) => {
      const count = products.filter((p) => p.category === category).length;
      return {
        name: category,
        quantidade: count,
        color: CATEGORY_COLORS[category] ?? "#3F6849",
      };
    }).filter((item) => item.quantidade > 0);
  }, [products]);

  const monthlyWasteSeries = useMemo(() => {
    const grouped = new Map<
      string,
      { quantidadeTotal: number; custoEstimadoBRL: number; ocorrencias: number }
    >();

    wasteRecords.forEach((record) => {
      const monthKey = record.disposalDate.slice(0, 7);
      if (monthKey.length !== 7) return;
      const current = grouped.get(monthKey) ?? {
        quantidadeTotal: 0,
        custoEstimadoBRL: 0,
        ocorrencias: 0,
      };
      grouped.set(monthKey, {
        quantidadeTotal: Number(
          (current.quantidadeTotal + record.quantity).toFixed(2)
        ),
        custoEstimadoBRL: Number(
          (current.custoEstimadoBRL + record.estimatedLoss).toFixed(2)
        ),
        ocorrencias: current.ocorrencias + 1,
      });
    });

    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([monthKey, stats]) => ({
        month: formatMonthKeyPT(monthKey),
        quantidadeTotal: stats.quantidadeTotal,
        custoEstimadoBRL: stats.custoEstimadoBRL,
        ocorrencias: stats.ocorrencias,
      }));
  }, [wasteRecords]);

  const discardedRanking = useMemo(() => {
    const countsByName = new Map<string, number>();
    wasteRecords.forEach((rec) => {
      countsByName.set(
        rec.productName,
        (countsByName.get(rec.productName) ?? 0) + 1
      );
    });
    return Array.from(countsByName.entries())
      .map(([name, ocorrencias]) => ({ name, ocorrencias }))
      .sort((a, b) => b.ocorrencias - a.ocorrencias)
      .slice(0, 6);
  }, [wasteRecords]);

  const purchasedRanking = useMemo(() => {
    const countsByName = new Map<string, number>();
    shoppingLists.forEach((list) => {
      list.items.forEach((item) => {
        countsByName.set(
          item.name,
          Number(((countsByName.get(item.name) ?? 0) + item.quantity).toFixed(2))
        );
      });
    });
    return Array.from(countsByName.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [shoppingLists]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios e Análises"
        description="Acompanhe indicadores reais de consumo, evolução de descartes e distribuição das categorias cadastradas na despensa."
        badge={
          <Badge variant="forest">
            <BarChart3 className="h-3.5 w-3.5" />
            Dados Reais em Tempo Real
          </Badge>
        }
      />

      <section
        aria-label="Indicadores analíticos resumidos"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <StatCard
          title="Redução de Desperdício"
          value={`${metrics.wasteReductionPct}%`}
          subtitle={
            monthlyWasteSeries.length >= 2
              ? "Comparação entre primeiro e último mês"
              : "Disponível após 2 meses de registros"
          }
          icon={TrendingDown}
          tone="success"
          badgeText="Evolução"
        />
        <StatCard
          title="Taxa de Aproveitamento"
          value={`${metrics.utilizationRatePct}%`}
          subtitle="Relação entre estoque ativo e perdas"
          icon={Leaf}
          tone="success"
        />
        <StatCard
          title="Perda Financeira Atual"
          value={formatCurrencyBRL(metrics.totalWasteLossBRL)}
          subtitle={`${wasteRecords.length} ${
            wasteRecords.length === 1
              ? "registro no histórico"
              : "registros no histórico"
          }`}
          icon={BarChart3}
          tone="warning"
        />
        <StatCard
          title="Categorias Ativas"
          value={categoryDistribution.length}
          subtitle={`De ${PRODUCT_CATEGORIES.length} grupos monitorados`}
          icon={ShoppingBag}
          tone="info"
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard
          title="Tendência de Desperdício de Alimentos ao Longo do Tempo"
          description="Evolução mensal da quantidade total descartada registrada no histórico."
          badgeText="Histórico Real"
          footer={
            monthlyWasteSeries.length > 0
              ? `Consolidado a partir de ${wasteRecords.length} registro(s) de descarte.`
              : "Os dados aparecerão conforme novos descartes forem registrados."
          }
        >
          {!isHydrated ? (
            <div className="h-[270px] w-full animate-pulse rounded-DEFAULT bg-surface-secondary" />
          ) : monthlyWasteSeries.length === 0 ? (
            <ChartEmptyNotice message="Nenhum descarte registrado ainda. Quando houver registros no Histórico de Descarte, a evolução mensal será exibida aqui." />
          ) : (
            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={monthlyWasteSeries}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="wasteAreaFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor={chartColors.areaStop}
                        stopOpacity={0.28}
                      />
                      <stop
                        offset="95%"
                        stopColor={chartColors.areaStop}
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={chartColors.grid}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: chartColors.tick, fontSize: 12 }}
                    axisLine={{ stroke: chartColors.grid }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: chartColors.tick, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={chartColors.tooltipStyle}
                    itemStyle={chartColors.tooltipItemStyle}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", color: chartColors.tick }} />
                  <Area
                    type="monotone"
                    dataKey="quantidadeTotal"
                    name="Quantidade Descartada"
                    stroke={chartColors.areaStroke}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#wasteAreaFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Registros Mensais de Descarte (Impacto Financeiro)"
          description="Estimativa mensal em Reais (R$) correspondente aos alimentos descartados."
          badgeText="Histórico Real"
          footer={
            monthlyWasteSeries.length > 0
              ? `Perda acumulada: ${formatCurrencyBRL(metrics.totalWasteLossBRL)}.`
              : "Sem perdas financeiras registradas até o momento."
          }
        >
          {!isHydrated ? (
            <div className="h-[270px] w-full animate-pulse rounded-DEFAULT bg-surface-secondary" />
          ) : monthlyWasteSeries.length === 0 ? (
            <ChartEmptyNotice message="Nenhum impacto financeiro registrado ainda. Os valores descartados por mês aparecerão automaticamente aqui." />
          ) : (
            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={monthlyWasteSeries}
                  margin={{ top: 10, right: 16, left: -8, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={chartColors.grid}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: chartColors.tick, fontSize: 12 }}
                    axisLine={{ stroke: chartColors.grid }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => `R$${v}`}
                    tick={{ fill: chartColors.tick, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: number) => [
                      formatCurrencyBRL(value),
                      "Valor Descartado",
                    ]}
                    contentStyle={chartColors.tooltipStyle}
                    itemStyle={chartColors.tooltipItemStyle}
                  />
                  <Bar
                    dataKey="custoEstimadoBRL"
                    name="Perda Financeira (R$)"
                    fill="#D85B55"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Produtos Mais Frequentemente Descartados"
          description="Alimentos com maior número de ocorrências no seu histórico de perdas."
          badgeText="Histórico Real"
          footer={
            discardedRanking.length > 0
              ? "Use este ranking para ajustar quantidades compradas e evitar desperdícios recorrentes."
              : "Nenhum produto descartado até o momento."
          }
        >
          {!isHydrated ? (
            <div className="h-[270px] w-full animate-pulse rounded-DEFAULT bg-surface-secondary" />
          ) : discardedRanking.length === 0 ? (
            <ChartEmptyNotice message="Nenhum alimento descartado foi registrado ainda." />
          ) : (
            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={discardedRanking}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={chartColors.grid}
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: chartColors.tick, fontSize: 12 }}
                    axisLine={{ stroke: chartColors.grid }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={120}
                    tick={{ fill: chartColors.tickPrimary, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={chartColors.tooltipStyle}
                    itemStyle={chartColors.tooltipItemStyle}
                  />
                  <Bar
                    dataKey="ocorrencias"
                    name="Ocorrências de Descarte"
                    fill="#E5A23C"
                    radius={[0, 6, 6, 0]}
                    barSize={20}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Itens Mais Presentes nas Listas de Compras"
          description="Alimentos mais solicitados nas suas listas de compras cadastradas."
          badgeText="Listas de Compras"
          footer={
            purchasedRanking.length > 0
              ? `Baseado em ${shoppingLists.length} lista(s) de compras cadastrada(s).`
              : "Crie listas de compras para acompanhar seus itens de maior giro."
          }
        >
          {!isHydrated ? (
            <div className="h-[270px] w-full animate-pulse rounded-DEFAULT bg-surface-secondary" />
          ) : purchasedRanking.length === 0 ? (
            <ChartEmptyNotice message="Nenhum item cadastrado em Listas de Compras ainda. Adicione itens às suas listas para visualizar o volume planejado." />
          ) : (
            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={purchasedRanking}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={chartColors.grid}
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    tick={{ fill: chartColors.tick, fontSize: 12 }}
                    axisLine={{ stroke: chartColors.grid }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={120}
                    tick={{ fill: chartColors.tickPrimary, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={chartColors.tooltipStyle}
                    itemStyle={chartColors.tooltipItemStyle}
                  />
                  <Bar
                    dataKey="count"
                    name="Quantidade nas Listas"
                    fill="#3F6849"
                    radius={[0, 6, 6, 0]}
                    barSize={20}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>

      <ChartCard
        title="Distribuição do Estoque Doméstico por Categoria"
        description="Proporção atual dos alimentos cadastrados em Meu Estoque divididos por grupo alimentar."
        badgeText="Estoque Atual"
        footer={`Total de ${products.length} produto(s) distribuído(s) em ${categoryDistribution.length} categoria(s).`}
      >
        {!isHydrated ? (
          <div className="h-[250px] w-full animate-pulse rounded-DEFAULT bg-surface-secondary" />
        ) : categoryDistribution.length === 0 ? (
          <ChartEmptyNotice message="Seu estoque está vazio no momento. Cadastre produtos em Meu Estoque para visualizar a distribuição por categoria." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 w-full items-center">
            <div className="md:col-span-6 h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryDistribution}
                    dataKey="quantidade"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={90}
                    paddingAngle={3}
                  >
                    {categoryDistribution.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={chartColors.tooltipStyle}
                    itemStyle={chartColors.tooltipItemStyle}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="md:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {categoryDistribution.map((item) => {
                const pct =
                  products.length > 0
                    ? Math.round((item.quantidade / products.length) * 100)
                    : 0;
                return (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2 rounded-DEFAULT border border-border bg-surface-secondary/50 px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 shrink-0 rounded-sm"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate text-caption font-medium text-text-primary">
                        {item.name}
                      </span>
                    </div>
                    <span className="shrink-0 text-caption font-bold text-forest dark:text-primary">
                      {item.quantidade} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </ChartCard>
    </div>
  );
}
