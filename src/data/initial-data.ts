import { getTodayISO } from "@/lib/formatters";
import type { SystemUserAccount } from "@/types/auth";
import type { UserPreferences } from "@/types/waste-record";

export const DEFAULT_ADMIN_ACCOUNT: SystemUserAccount = {
  id: "user-admin-root",
  name: "Administrador Despensa+",
  email: "despensa.adm.local.com",
  password: "despensalocalnetwork092",
  role: "admin",
  createdAt: getTodayISO(),
};

export function createInitialUserAccounts(): SystemUserAccount[] {
  return [DEFAULT_ADMIN_ACCOUNT];
}

export const INITIAL_USER_PREFERENCES: UserPreferences = {
  householdName: "Minha Despensa",
  userName: DEFAULT_ADMIN_ACCOUNT.name,
  userEmail: DEFAULT_ADMIN_ACCOUNT.email,
  userRole: "Administrador do Sistema",
  residentsCount: 1,
  alertDaysBeforeExpiration: 7,
  enableLowStockAlerts: true,
  enableExpirationNotifications: true,
  enableWeeklySummary: true,
  monthlyWasteReductionGoalPct: 30,
};
