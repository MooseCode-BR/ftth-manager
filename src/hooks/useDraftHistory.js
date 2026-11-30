/*
 * Hook genérico e reutilizável de histórico transacional (Desfazer / Refazer /
 * Comparar Original / Redefinir / Salvar) com limite configurável de passos.
 *
 * Projetado para funcionar tanto na Bancada de Conexões / DetailPanel quanto no Mapa.
 */

import { useState, useRef, useCallback } from 'react';

export const DEFAULT_MAX_HISTORY = 200;

export const useDraftHistory = ({
    initialBaseline = null,
    maxHistory = DEFAULT_MAX_HISTORY,
    onLimitReached,
} = {}) => {
    const [state, setState] = useState(() => ({
        baseline: initialBaseline,
        past: [],
        present: initialBaseline,
        future: [],
    }));

    const [isComparing, setIsComparing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Evita disparar o aviso de limite repetidamente a cada passo após 200 (reseta ao salvar/redefinir)
    const limitNotifiedRef = useRef(false);
    const onLimitReachedRef = useRef(onLimitReached);
    onLimitReachedRef.current = onLimitReached;

    const stateRef = useRef(state);
    stateRef.current = state;

    const isDirty = state.past.length > 0;
    const hasHistory = state.past.length > 0 || state.future.length > 0;
    const canUndo = state.past.length > 0 && !isComparing && !isSaving;
    const canRedo = state.future.length > 0 && !isComparing && !isSaving;

    // Estado efetivo exibido na tela (baseline quando comparando, present caso contrário)
    const activeSnapshot = isComparing ? state.baseline : state.present;

    /**
     * Reinicializa completamente a sessão de edição (ex.: ao trocar de item aberto
     * ou sincronizar um baseline limpo sem alterações pendentes).
     */
    const resetSession = useCallback((nextBaseline) => {
        limitNotifiedRef.current = false;
        setIsComparing(false);
        setState({
            baseline: nextBaseline,
            past: [],
            present: nextBaseline,
            future: [],
        });
    }, []);

    /**
     * Atualiza baseline e present sem criar passo de histórico (ex.: sincronização
     * silenciosa de um novo item criado em modal externo enquanto há rascunho ativo).
     */
    const syncExternal = useCallback((updater) => {
        setState((prev) => {
            if (!prev.baseline || !prev.present) return prev;
            const nextBaseline = updater(prev.baseline, 'baseline');
            const nextPresent = updater(prev.present, 'present');
            const nextPast = prev.past.map((snap) => updater(snap, 'past'));
            const nextFuture = prev.future.map((snap) => updater(snap, 'future'));
            return {
                baseline: nextBaseline,
                past: nextPast,
                present: nextPresent,
                future: nextFuture,
            };
        });
    }, []);

    /**
     * Aplica uma nova alteração no rascunho e empilha o estado anterior em `past`.
     * Se `updater` retornar exatamente a mesma referência (`next === prev.present`),
     * nenhum passo é empilhado.
     */
    const pushChange = useCallback(
        (updater) => {
            let hitLimitNow = false;

            setState((prev) => {
                if (!prev.present) return prev;
                const nextPresent = typeof updater === 'function' ? updater(prev.present) : updater;
                if (!nextPresent || nextPresent === prev.present) return prev;

                let nextPast = [...prev.past, prev.present];
                if (nextPast.length >= maxHistory) {
                    if (nextPast.length > maxHistory) {
                        nextPast = nextPast.slice(nextPast.length - maxHistory);
                    }
                    if (!limitNotifiedRef.current) {
                        limitNotifiedRef.current = true;
                        hitLimitNow = true;
                    }
                }

                return {
                    ...prev,
                    past: nextPast,
                    present: nextPresent,
                    future: [],
                };
            });

            if (hitLimitNow && onLimitReachedRef.current) {
                setTimeout(() => {
                    onLimitReachedRef.current && onLimitReachedRef.current(maxHistory);
                }, 0);
            }
        },
        [maxHistory]
    );

    const undo = useCallback(() => {
        setIsComparing(false);
        setState((prev) => {
            if (prev.past.length === 0) return prev;
            const previous = prev.past[prev.past.length - 1];
            const nextPast = prev.past.slice(0, -1);
            return {
                ...prev,
                past: nextPast,
                present: previous,
                future: [prev.present, ...prev.future],
            };
        });
    }, []);

    const redo = useCallback(() => {
        setIsComparing(false);
        setState((prev) => {
            if (prev.future.length === 0) return prev;
            const next = prev.future[0];
            const nextFuture = prev.future.slice(1);
            return {
                ...prev,
                past: [...prev.past, prev.present],
                present: next,
                future: nextFuture,
            };
        });
    }, []);

    const resetToBaseline = useCallback(() => {
        limitNotifiedRef.current = false;
        setIsComparing(false);
        setState((prev) => ({
            baseline: prev.baseline,
            past: [],
            present: prev.baseline,
            future: [],
        }));
    }, []);

    const toggleCompare = useCallback(() => {
        setIsComparing((prev) => !prev);
    }, []);

    /**
     * Marca o rascunho atual como salvo: o `present` vira o novo `baseline`,
     * zerando `past`, `future`, `isComparing` e a flag de aviso de limite.
     */
    const markSaved = useCallback((savedSnapshot) => {
        limitNotifiedRef.current = false;
        setIsComparing(false);
        setState((prev) => {
            const committed = savedSnapshot || prev.present;
            return {
                baseline: committed,
                past: [],
                present: committed,
                future: [],
            };
        });
    }, []);

    return {
        baseline: state.baseline,
        present: state.present,
        activeSnapshot,
        pastCount: state.past.length,
        futureCount: state.future.length,
        maxHistory,
        isDirty,
        hasHistory,
        canUndo,
        canRedo,
        isComparing,
        setIsComparing,
        toggleCompare,
        isSaving,
        setIsSaving,
        resetSession,
        syncExternal,
        pushChange,
        undo,
        redo,
        resetToBaseline,
        markSaved,
        stateRef,
    };
};

export default useDraftHistory;
