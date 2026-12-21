import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_GEMINI_MODEL_CATALOG,
  QuotaMatrixOrchestrator,
  STORAGE_QUOTA_STATES_KEY,
} from '@/core/ai/QuotaMatrixOrchestrator';
import type { ApiKeyEntry, GeminiModelId, ModelCatalogEntry, ModelQuotaState } from '@/core/types/ai';
import type { CefrLevel } from '@/core/types/profile';
import type {
  ErrorPatternSeed,
  IAiGateway,
  WritingEvalContext,
  WritingHintsContext,
} from '@/infrastructure/ai/IAiGateway';
import { GeminiAiGateway } from '@/infrastructure/ai/GeminiAiGateway';
import { safeJsonParse } from '@/shared/utils/json';
import { DatabaseContext } from './DatabaseProvider';

export const STORAGE_KEYS_KEY = 'ela_ai_api_keys';
export const STORAGE_DEFAULT_MODEL_KEY = 'ela_default_ai_model';
export const STORAGE_MODEL_CATALOG_KEY = 'ela_ai_model_catalog';

export interface AiContextValue {
  aiGateway: IAiGateway;
  orchestrator: QuotaMatrixOrchestrator;
  defaultModel: GeminiModelId;
  modelCatalog: ModelCatalogEntry[];
  hasActiveKey: boolean;
  setDefaultModel: (modelId: GeminiModelId) => void;
  setModelCatalog: (catalog: ModelCatalogEntry[]) => void;
}

export const AiContext = createContext<AiContextValue | null>(null);

class DelegatingAiGateway implements IAiGateway {
  private readonly gemini: GeminiAiGateway;

  constructor(private readonly orchestrator: QuotaMatrixOrchestrator) {
    this.gemini = new GeminiAiGateway(orchestrator);
  }

  private assertActiveKey(): void {
    const hasKey = this.orchestrator
      .getApiKeys()
      .some((k) => k.isActive && k.secretKey.trim().length > 0);
    if (!hasKey) {
      throw new Error(
        'No hay ninguna API Key de Google Gemini configurada. Puedes añadirla en Configuración → Modelos e IA.',
      );
    }
  }

  public async lookupVocabWord(word: string, sourceSentence?: string) {
    this.assertActiveKey();
    return this.gemini.lookupVocabWord(word, sourceSentence);
  }

  public async enrichInboxBatch(
    items: Array<{ inboxId: string; rawExpression: string; sourceSentence?: string | null }>,
  ) {
    this.assertActiveKey();
    return this.gemini.enrichInboxBatch(items);
  }

  public async evaluateWritingPhase1(
    text: string,
    targetCefr: CefrLevel,
    context?: WritingHintsContext,
  ) {
    this.assertActiveKey();
    return this.gemini.evaluateWritingPhase1(text, targetCefr, context);
  }

  public async evaluateWritingFinal(
    draft1: string,
    draft2: string,
    targetCefr: CefrLevel,
    context?: WritingEvalContext,
  ) {
    this.assertActiveKey();
    return this.gemini.evaluateWritingFinal(draft1, draft2, targetCefr, context);
  }

  public async evaluateMicroOutput(
    text: string,
    targetCefr: CefrLevel,
    context?: WritingEvalContext,
  ) {
    this.assertActiveKey();
    return this.gemini.evaluateMicroOutput(text, targetCefr, context);
  }

  public async generateErrorPatternPack(seed: ErrorPatternSeed) {
    this.assertActiveKey();
    return this.gemini.generateErrorPatternPack(seed);
  }

  public async resolveSpeakingBlock(spanishIdea: string, context?: string) {
    this.assertActiveKey();
    return this.gemini.resolveSpeakingBlock(spanishIdea, context);
  }
}

export function AiProvider({ children }: { children: React.ReactNode }) {
  const dbCtx = useContext(DatabaseContext);
  const orchestrator = useMemo(() => new QuotaMatrixOrchestrator(), []);
  const aiGateway = useMemo(() => new DelegatingAiGateway(orchestrator), [orchestrator]);

  const [defaultModel, setDefaultModelState] = useState<GeminiModelId>(
    orchestrator.getDefaultModel(),
  );
  const [modelCatalog, setModelCatalogState] = useState<ModelCatalogEntry[]>(
    DEFAULT_GEMINI_MODEL_CATALOG,
  );
  const [hasActiveKey, setHasActiveKey] = useState(false);
  const syncedRef = useRef(false);

  useEffect(() => {
    const repo = dbCtx?.appSettingsRepo;
    if (!repo || !dbCtx?.isReady) return;

    orchestrator.setPersistenceHandler({
      saveQuotas: (quotas: ModelQuotaState[]) => {
        void repo.setSetting(STORAGE_QUOTA_STATES_KEY, JSON.stringify(quotas));
      },
    });

    const unsub = orchestrator.subscribe(() => {
      const keys = orchestrator.getApiKeys();
      setHasActiveKey(keys.some((k) => k.isActive && k.secretKey.trim().length > 0));
      setDefaultModelState(orchestrator.getDefaultModel());
      setModelCatalogState(orchestrator.getModelCatalog());
      void repo.setSetting(STORAGE_KEYS_KEY, JSON.stringify(keys));
    });

    if (!syncedRef.current) {
      syncedRef.current = true;
      void (async () => {
        const [keysRaw, catalogRaw, modelRaw, quotasRaw] = await Promise.all([
          repo.getSetting(STORAGE_KEYS_KEY),
          repo.getSetting(STORAGE_MODEL_CATALOG_KEY),
          repo.getSetting(STORAGE_DEFAULT_MODEL_KEY),
          repo.getSetting(STORAGE_QUOTA_STATES_KEY),
        ]);

        if (catalogRaw) {
          const parsedCat = safeJsonParse<ModelCatalogEntry[]>(catalogRaw, []);
          if (parsedCat.length > 0) {
            orchestrator.setModelCatalog(parsedCat);
            setModelCatalogState(orchestrator.getModelCatalog());
          }
        }
        if (keysRaw) {
          const parsedKeys = safeJsonParse<ApiKeyEntry[]>(keysRaw, []);
          if (parsedKeys.length > 0) {
            orchestrator.setApiKeys(parsedKeys);
            setHasActiveKey(parsedKeys.some((k) => k.isActive && k.secretKey.trim().length > 0));
          }
        }
        if (modelRaw) {
          orchestrator.setDefaultModel(modelRaw);
          setDefaultModelState(orchestrator.getDefaultModel());
        }
        if (quotasRaw) {
          const parsedQuotas = safeJsonParse<ModelQuotaState[]>(quotasRaw, []);
          if (parsedQuotas.length > 0) orchestrator.importQuotas(parsedQuotas);
        }
      })();
    }

    return unsub;
  }, [dbCtx, orchestrator]);

  const setDefaultModel = useCallback(
    (modelId: GeminiModelId) => {
      orchestrator.setDefaultModel(modelId);
      setDefaultModelState(orchestrator.getDefaultModel());
      if (dbCtx?.appSettingsRepo) {
        void dbCtx.appSettingsRepo.setSetting(STORAGE_DEFAULT_MODEL_KEY, modelId);
      }
    },
    [orchestrator, dbCtx],
  );

  const setModelCatalog = useCallback(
    (catalog: ModelCatalogEntry[]) => {
      orchestrator.setModelCatalog(catalog);
      setModelCatalogState(orchestrator.getModelCatalog());
      if (dbCtx?.appSettingsRepo) {
        void dbCtx.appSettingsRepo.setSetting(STORAGE_MODEL_CATALOG_KEY, JSON.stringify(catalog));
      }
    },
    [orchestrator, dbCtx],
  );

  const value = useMemo<AiContextValue>(
    () => ({
      aiGateway,
      orchestrator,
      defaultModel,
      modelCatalog,
      hasActiveKey,
      setDefaultModel,
      setModelCatalog,
    }),
    [aiGateway, orchestrator, defaultModel, modelCatalog, hasActiveKey, setDefaultModel, setModelCatalog],
  );

  return <AiContext.Provider value={value}>{children}</AiContext.Provider>;
}
