export type GeminiModelId = string;

export type ReasoningLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ModelCatalogEntry {
  id: string;
  label: string;
  rpmLimit: number;
  dailyLimit: number;
  reasoningLevel?: ReasoningLevel;
  notes?: string;
}

export interface ModelQuotaState {
  apiKeyId: string;
  modelId: GeminiModelId;
  requestsToday: number;
  dailyLimit: number;
  rpmLimit: number;
  lastRequestTimestamp: string | null;
  rpmCooldownUntil: string | null;
  rpdStatus: 'AVAILABLE' | 'EXHAUSTED_UNTIL_MIDNIGHT_PT';
  lastPtResetDate: string;
}

export interface ApiKeyEntry {
  id: string;
  label: string;
  secretKey: string;
  maskedKey: string;
  isActive: boolean;
  isPrimary: boolean;
}

export interface ApiRequestLog {
  id: string;
  timestamp: string;
  apiKeyId: string;
  apiKeyLabel: string;
  modelId: GeminiModelId;
  action: string;
  status: 'SUCCESS' | 'ERROR' | 'RATE_LIMITED';
  errorDetails?: string;
}

export interface ApiKeyQuotaSummary {
  apiKey: ApiKeyEntry;
  totalRequestsToday: number;
  dailyLimit: number;
  remainingRequests: number;
  rpdStatus: 'AVAILABLE' | 'EXHAUSTED_UNTIL_MIDNIGHT_PT';
  hasRpmCooldown: boolean;
  modelBreakdown: Record<string, number>;
  modelQuotas: Record<string, ModelQuotaState>;
}

export interface ResolvedRoute {
  apiKeyId: string;
  secretKey: string;
  modelId: GeminiModelId;
  fallbackOccurred: boolean;
  reason?: string;
}
