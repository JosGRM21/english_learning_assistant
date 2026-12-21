import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { generateId } from '@/shared/utils/id';
import type {
  ApiKeyEntry,
  ApiKeyQuotaSummary,
  ApiRequestLog,
  GeminiModelId,
  ModelCatalogEntry,
  ModelQuotaState,
  ReasoningLevel,
  ResolvedRoute,
} from '../types/ai';

dayjs.extend(utc);
dayjs.extend(timezone);

export const DEFAULT_GEMINI_MODEL_CATALOG: ModelCatalogEntry[] = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', rpmLimit: 5, dailyLimit: 20 },
  { id: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash', rpmLimit: 5, dailyLimit: 20 },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', rpmLimit: 5, dailyLimit: 20 },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    rpmLimit: 15,
    dailyLimit: 500,
  },
];

export const STORAGE_QUOTA_STATES_KEY = 'ela_ai_quota_states';

export class QuotaExhaustedError extends Error {
  constructor(
    message: string,
    public readonly timeUntilResetMs: number,
    public readonly resetIsoDate: string,
    public readonly modelId: string,
  ) {
    super(message);
    this.name = 'QuotaExhaustedError';
  }
}

export interface QuotaPersistenceHandler {
  saveQuotas?: (quotas: ModelQuotaState[]) => void | Promise<void>;
}

/**
 * Enforces ADR-003:
 * - ZERO automatic model failover across different Gemini models.
 * - Automatic intra-model multi-key rotation on 429 (30s RPM cooldown / RPD lock until 00:00 PT).
 * - Dynamic editable model catalog (not hardcoded to a closed union).
 */
export class QuotaMatrixOrchestrator {
  private readonly quotaMap = new Map<string, ModelQuotaState>();
  private modelCatalog: ModelCatalogEntry[] = [...DEFAULT_GEMINI_MODEL_CATALOG];
  private apiKeys: ApiKeyEntry[] = [];
  private defaultModel: GeminiModelId = DEFAULT_GEMINI_MODEL_CATALOG[0].id;
  private requestLogs: ApiRequestLog[] = [];
  private readonly listeners = new Set<() => void>();
  private persistenceHandler?: QuotaPersistenceHandler;

  constructor(
    initialKeys: ApiKeyEntry[] = [],
    initialModel?: GeminiModelId,
    initialCatalog?: ModelCatalogEntry[],
    initialQuotas?: ModelQuotaState[],
    initialLogs?: ApiRequestLog[],
    persistenceHandler?: QuotaPersistenceHandler,
  ) {
    this.persistenceHandler = persistenceHandler;

    if (initialCatalog && initialCatalog.length > 0) {
      this.modelCatalog = initialCatalog.map((m) => ({ ...m }));
    }

    if (initialQuotas && initialQuotas.length > 0) {
      for (const item of initialQuotas) {
        this.quotaMap.set(this.getQuotaKey(item.apiKeyId, item.modelId), { ...item });
      }
    }

    if (initialLogs && initialLogs.length > 0) {
      this.requestLogs = [...initialLogs];
    }

    this.setApiKeys(initialKeys);
    if (initialModel && initialModel.trim().length > 0) {
      this.defaultModel = initialModel.trim();
      this.ensureModelInCatalog(this.defaultModel);
    }
  }

  private ensureModelInCatalog(modelId: string): ModelCatalogEntry {
    const found = this.modelCatalog.find((m) => m.id === modelId);
    if (found) return found;
    const added: ModelCatalogEntry = {
      id: modelId,
      label: modelId,
      rpmLimit: 5,
      dailyLimit: 20,
    };
    this.modelCatalog.push(added);
    return added;
  }

  public getModelCatalog(): ModelCatalogEntry[] {
    return this.modelCatalog.map((m) => ({ ...m }));
  }

  public getModelReasoningLevel(modelId: GeminiModelId): ReasoningLevel | undefined {
    return this.modelCatalog.find((m) => m.id === modelId)?.reasoningLevel;
  }

  public setModelCatalog(catalog: ModelCatalogEntry[]): void {
    if (catalog.length === 0) return;
    this.modelCatalog = catalog.map((m) => ({ ...m }));
    if (!this.modelCatalog.some((m) => m.id === this.defaultModel)) {
      this.defaultModel = this.modelCatalog[0].id;
    }
    this.syncQuotaEntries();
    this.notifyListeners();
  }

  public addOrUpdateCatalogModel(entry: ModelCatalogEntry): void {
    const idx = this.modelCatalog.findIndex((m) => m.id === entry.id);
    if (idx >= 0) {
      this.modelCatalog[idx] = { ...entry };
    } else {
      this.modelCatalog.push({ ...entry });
    }
    this.syncQuotaEntries();
    this.notifyListeners();
  }

  public removeCatalogModel(modelId: string): void {
    if (this.modelCatalog.length <= 1) return;
    this.modelCatalog = this.modelCatalog.filter((m) => m.id !== modelId);
    if (this.defaultModel === modelId) {
      this.defaultModel = this.modelCatalog[0].id;
    }
    this.notifyListeners();
  }

  public setPersistenceHandler(handler: QuotaPersistenceHandler): void {
    this.persistenceHandler = handler;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // ignore
      }
    }
  }

  public importQuotas(quotas: ModelQuotaState[]): void {
    for (const item of quotas) {
      if (item?.apiKeyId && item?.modelId) {
        const entry = this.ensureModelInCatalog(item.modelId);
        this.quotaMap.set(this.getQuotaKey(item.apiKeyId, item.modelId), {
          ...item,
          dailyLimit: entry.dailyLimit,
          rpmLimit: entry.rpmLimit,
        });
      }
    }
    this.persistQuotas();
    this.notifyListeners();
  }

  private persistQuotas(): void {
    const items = Array.from(this.quotaMap.values());
    if (this.persistenceHandler?.saveQuotas) {
      Promise.resolve(this.persistenceHandler.saveQuotas(items)).catch(() => {});
    }
  }

  public logRequest(log: Omit<ApiRequestLog, 'id'>): ApiRequestLog {
    const entry: ApiRequestLog = {
      id: generateId('req'),
      ...log,
    };
    this.requestLogs.unshift(entry);
    if (this.requestLogs.length > 100) {
      this.requestLogs = this.requestLogs.slice(0, 100);
    }
    this.notifyListeners();
    return entry;
  }

  public getRequestLogs(): ApiRequestLog[] {
    return [...this.requestLogs];
  }

  public getDefaultModel(): GeminiModelId {
    return this.defaultModel;
  }

  public setDefaultModel(modelId: GeminiModelId): void {
    const clean = modelId.trim();
    if (!clean) return;
    this.ensureModelInCatalog(clean);
    this.defaultModel = clean;
    this.syncQuotaEntries();
    this.notifyListeners();
  }

  public getApiKeys(): ApiKeyEntry[] {
    return this.apiKeys.map((k) => ({ ...k }));
  }

  public addApiKey(key: ApiKeyEntry): void {
    if (key.isPrimary) {
      this.apiKeys.forEach((k) => {
        k.isPrimary = false;
      });
    }
    const existingIdx = this.apiKeys.findIndex((k) => k.id === key.id);
    if (existingIdx >= 0) {
      this.apiKeys[existingIdx] = { ...key };
    } else {
      this.apiKeys.push({ ...key });
    }
    this.setApiKeys(this.apiKeys);
  }

  public removeApiKey(keyId: string): void {
    this.apiKeys = this.apiKeys.filter((k) => k.id !== keyId);
    if (this.apiKeys.length > 0 && !this.apiKeys.some((k) => k.isPrimary)) {
      this.apiKeys[0].isPrimary = true;
    }
    for (const [k, q] of this.quotaMap.entries()) {
      if (q.apiKeyId === keyId) this.quotaMap.delete(k);
    }
    this.persistQuotas();
    this.notifyListeners();
  }

  public toggleApiKey(keyId: string): void {
    const key = this.apiKeys.find((k) => k.id === keyId);
    if (!key) return;
    const activeCount = this.apiKeys.filter((k) => k.isActive).length;
    if (key.isActive && activeCount <= 1) return;
    key.isActive = !key.isActive;
    this.notifyListeners();
  }

  public setPrimaryApiKey(keyId: string): void {
    this.apiKeys.forEach((k) => {
      k.isPrimary = k.id === keyId;
    });
    this.notifyListeners();
  }

  private syncQuotaEntries(): void {
    const currentKeyIds = new Set(this.apiKeys.map((k) => k.id));
    for (const [k, quota] of this.quotaMap.entries()) {
      if (!currentKeyIds.has(quota.apiKeyId)) this.quotaMap.delete(k);
    }

    for (const key of this.apiKeys) {
      for (const model of this.modelCatalog) {
        const qKey = this.getQuotaKey(key.id, model.id);
        const existing = this.quotaMap.get(qKey);
        if (!existing) {
          this.quotaMap.set(qKey, {
            apiKeyId: key.id,
            modelId: model.id,
            requestsToday: 0,
            dailyLimit: model.dailyLimit,
            rpmLimit: model.rpmLimit,
            lastRequestTimestamp: null,
            rpmCooldownUntil: null,
            rpdStatus: 'AVAILABLE',
            lastPtResetDate: this.getCurrentPtDate(),
          });
        } else {
          existing.dailyLimit = model.dailyLimit;
          existing.rpmLimit = model.rpmLimit;
        }
      }
    }
  }

  public setApiKeys(keys: ApiKeyEntry[]): void {
    this.apiKeys = keys.map((k) => ({ ...k }));
    if (this.apiKeys.length === 1) {
      this.apiKeys[0].isActive = true;
      this.apiKeys[0].isPrimary = true;
    }
    this.syncQuotaEntries();
    this.checkAndResetPtQuotas();
    this.persistQuotas();
    this.notifyListeners();
  }

  public getQuotaKey(apiKeyId: string, modelId: GeminiModelId): string {
    return `${apiKeyId}::${modelId}`;
  }

  public getCurrentPtDate(now: Date = new Date()): string {
    return dayjs(now).tz('America/Los_Angeles').format('YYYY-MM-DD');
  }

  public getTimeUntilMidnightPt(now: Date = new Date()): { ms: number; isoDate: string } {
    const ptNow = dayjs(now).tz('America/Los_Angeles');
    const ptMidnight = ptNow.endOf('day').add(1, 'second');
    return {
      ms: Math.max(0, ptMidnight.diff(ptNow)),
      isoDate: ptMidnight.toISOString(),
    };
  }

  public checkAndResetPtQuotas(now: Date = new Date()): void {
    const todayPt = this.getCurrentPtDate(now);
    let changed = false;

    for (const quota of this.quotaMap.values()) {
      if (quota.lastPtResetDate !== todayPt) {
        quota.requestsToday = 0;
        quota.rpdStatus = 'AVAILABLE';
        quota.lastPtResetDate = todayPt;
        changed = true;
      }
      if (quota.rpmCooldownUntil && now >= new Date(quota.rpmCooldownUntil)) {
        quota.rpmCooldownUntil = null;
        changed = true;
      }
    }

    if (changed) {
      this.persistQuotas();
      this.notifyListeners();
    }
  }

  public getQuotaState(apiKeyId: string, modelId: GeminiModelId): ModelQuotaState | undefined {
    return this.quotaMap.get(this.getQuotaKey(apiKeyId, modelId));
  }

  public getAllQuotas(): ModelQuotaState[] {
    this.checkAndResetPtQuotas();
    return Array.from(this.quotaMap.values());
  }

  public getKeyQuotaSummary(apiKeyId: string): ApiKeyQuotaSummary | undefined {
    this.checkAndResetPtQuotas();
    const key = this.apiKeys.find((k) => k.id === apiKeyId);
    if (!key) return undefined;

    let totalRequestsToday = 0;
    let totalLimit = 0;
    let hasRpmCooldown = false;
    let isExhausted = true;
    const now = new Date();
    const modelBreakdown: Record<string, number> = {};
    const modelQuotas: Record<string, ModelQuotaState> = {};

    for (const model of this.modelCatalog) {
      const q = this.getQuotaState(apiKeyId, model.id);
      if (q) {
        totalRequestsToday += q.requestsToday;
        totalLimit += q.dailyLimit;
        modelBreakdown[model.id] = q.requestsToday;
        modelQuotas[model.id] = { ...q };
        if (q.rpdStatus === 'AVAILABLE' && q.requestsToday < q.dailyLimit) {
          isExhausted = false;
        }
        if (q.rpmCooldownUntil && now < new Date(q.rpmCooldownUntil)) {
          hasRpmCooldown = true;
        }
      }
    }

    return {
      apiKey: { ...key },
      totalRequestsToday,
      dailyLimit: totalLimit,
      remainingRequests: Math.max(0, totalLimit - totalRequestsToday),
      rpdStatus: isExhausted ? 'EXHAUSTED_UNTIL_MIDNIGHT_PT' : 'AVAILABLE',
      hasRpmCooldown,
      modelBreakdown,
      modelQuotas,
    };
  }

  public getAllKeyQuotaSummaries(): ApiKeyQuotaSummary[] {
    return this.apiKeys
      .map((k) => this.getKeyQuotaSummary(k.id))
      .filter((s): s is ApiKeyQuotaSummary => Boolean(s));
  }

  /**
   * Resolves a key for the exact requested model. Never switches models automatically.
   */
  public resolveRoute(
    preferredModel: GeminiModelId = this.defaultModel,
    now: Date = new Date(),
  ): ResolvedRoute {
    this.checkAndResetPtQuotas(now);

    const activeKeys = this.apiKeys.filter((k) => k.isActive && k.secretKey.trim().length > 0);
    if (activeKeys.length === 0) {
      throw new Error('No hay ninguna API Key activa configurada.');
    }

    this.ensureModelInCatalog(preferredModel);
    const sortedKeys = [...activeKeys].sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));

    for (const key of sortedKeys) {
      const q = this.getQuotaState(key.id, preferredModel);
      if (!q) continue;
      if (q.rpdStatus === 'EXHAUSTED_UNTIL_MIDNIGHT_PT' || q.requestsToday >= q.dailyLimit) {
        continue;
      }
      if (q.rpmCooldownUntil && now < new Date(q.rpmCooldownUntil)) {
        continue;
      }

      const fallbackOccurred = key.id !== sortedKeys[0].id;
      return {
        apiKeyId: key.id,
        secretKey: key.secretKey,
        modelId: preferredModel,
        fallbackOccurred,
        reason: fallbackOccurred ? `Rotación automática a clave "${key.label}"` : undefined,
      };
    }

    const { ms, isoDate } = this.getTimeUntilMidnightPt(now);
    throw new QuotaExhaustedError(
      `Todas las claves activas alcanzaron el límite del modelo "${preferredModel}". Puedes cambiar de modelo manualmente en Configuración.`,
      ms,
      isoDate,
      preferredModel,
    );
  }

  public recordSuccess(apiKeyId: string, modelId: GeminiModelId, now: Date = new Date()): void {
    const q = this.getQuotaState(apiKeyId, modelId);
    if (!q) return;
    q.requestsToday += 1;
    q.lastRequestTimestamp = now.toISOString();
    if (q.requestsToday >= q.dailyLimit) {
      q.rpdStatus = 'EXHAUSTED_UNTIL_MIDNIGHT_PT';
    }
    this.persistQuotas();
    this.notifyListeners();
  }

  public recordHttp429(
    apiKeyId: string,
    modelId: GeminiModelId,
    errorPayload: string,
    now: Date = new Date(),
  ): void {
    const q = this.getQuotaState(apiKeyId, modelId);
    if (!q) return;

    const lower = errorPayload.toLowerCase();
    const isDaily =
      lower.includes('per day') ||
      lower.includes('perday') ||
      lower.includes('daily') ||
      lower.includes('rpd');

    if (isDaily) {
      q.requestsToday = q.dailyLimit;
      q.rpdStatus = 'EXHAUSTED_UNTIL_MIDNIGHT_PT';
    } else {
      q.rpmCooldownUntil = new Date(now.getTime() + 30 * 1000).toISOString();
    }

    this.persistQuotas();
    this.notifyListeners();
  }
}
