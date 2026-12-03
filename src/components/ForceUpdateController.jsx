import React, { useEffect, useState, useCallback, useRef } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import { VERSAO } from '../config/constants';
import { AlertTriangle, RefreshCw, ArrowRight } from 'lucide-react';
import { DS, ICON_SIZES, cn } from '../theme/designSystem';

const AUTO_UPDATE_STORAGE_KEY = 'ftth_auto_update_attempt';
const AUTO_UPDATE_COOLDOWN_MS = 30000; // Evita loop infinito se o cache/rede impedir a nova versão de carregar

// Função para comparar versões semânticas (ex: 2.0.0 vs 2.1.0)
const isVersionOutdated = (localVersion, requiredVersion) => {
    if (!localVersion || !requiredVersion) return false;

    const cleanLocal = localVersion.split('-')[0].trim();
    const cleanRequired = requiredVersion.split('-')[0].trim();

    const lParts = cleanLocal.split('.').map(Number);
    const rParts = cleanRequired.split('.').map(Number);

    for (let i = 0; i < Math.max(lParts.length, rParts.length); i++) {
        const l = lParts[i] || 0;
        const r = rParts[i] || 0;
        if (l < r) return true;
        if (l > r) return false;
    }
    return false;
};

const hasRecentAutoAttempt = (targetVersion) => {
    try {
        const raw = sessionStorage.getItem(AUTO_UPDATE_STORAGE_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        return (
            parsed?.targetVersion === targetVersion &&
            Date.now() - (parsed?.timestamp || 0) < AUTO_UPDATE_COOLDOWN_MS
        );
    } catch {
        return false;
    }
};

const markAutoAttempt = (targetVersion) => {
    try {
        sessionStorage.setItem(
            AUTO_UPDATE_STORAGE_KEY,
            JSON.stringify({ targetVersion, timestamp: Date.now() })
        );
    } catch {
        // Ignora caso sessionStorage esteja indisponível
    }
};

const clearAutoAttempt = () => {
    try {
        sessionStorage.removeItem(AUTO_UPDATE_STORAGE_KEY);
    } catch {
        // Ignora
    }
};

const ForceUpdateController = ({ children }) => {
    const [isOutdated, setIsOutdated] = useState(false);
    const [requiredVersion, setRequiredVersion] = useState(null);
    const [isClearing, setIsClearing] = useState(false);
    const [autoUpdateFailed, setAutoUpdateFailed] = useState(false);
    const autoTriggeredRef = useRef(false);

    const handleForceUpdate = useCallback(async (isManual = false) => {
        setIsClearing(true);
        if (isManual) {
            setAutoUpdateFailed(false);
        }

        // Fallback de segurança: se o reload não ocorrer em 6s, libera o botão manual
        const safetyTimer = window.setTimeout(() => {
            setIsClearing(false);
            setAutoUpdateFailed(true);
        }, 6000);

        try {
            if ('serviceWorker' in navigator) {
                const registrations = await navigator.serviceWorker.getRegistrations();
                for (const registration of registrations) {
                    await registration.unregister();
                }
            }

            if ('caches' in window) {
                const keys = await caches.keys();
                await Promise.all(keys.map((key) => caches.delete(key)));
            }

            window.location.reload();
        } catch (error) {
            console.error('Erro ao limpar cache na atualização:', error);
            try {
                window.location.reload();
            } catch {
                window.clearTimeout(safetyTimer);
                setIsClearing(false);
                setAutoUpdateFailed(true);
            }
        }
    }, []);

    useEffect(() => {
        const configRef = doc(db, 'system', 'config');

        const unsubscribe = onSnapshot(
            configRef,
            (docSnap) => {
                if (!docSnap.exists()) return;
                const data = docSnap.data();
                const minVersion = data?.min_version;

                if (isVersionOutdated(VERSAO, minVersion)) {
                    setRequiredVersion(minVersion);
                    setIsOutdated(true);

                    // Tenta atualizar automaticamente na primeira detecção (com proteção contra loop)
                    if (!autoTriggeredRef.current) {
                        autoTriggeredRef.current = true;
                        if (hasRecentAutoAttempt(minVersion)) {
                            // Já tentou recarregar recentemente e ainda está na versão antiga -> mostra botão manual
                            setAutoUpdateFailed(true);
                        } else {
                            markAutoAttempt(minVersion);
                            handleForceUpdate(false);
                        }
                    }
                } else {
                    clearAutoAttempt();
                }
            },
            (error) => {
                console.error('Erro ao checar versão:', error);
            }
        );

        return () => unsubscribe();
    }, [handleForceUpdate]);

    // Se NÃO estiver desatualizado, renderiza o aplicativo normalmente
    if (!isOutdated) {
        return <>{children}</>;
    }

    // Se ESTIVER desatualizado, substitui o app pela tela de atualização padronizada
    return (
        <div className={cn(DS.modal.overlay, 'z-[99999]')}>
            <div className={cn(DS.modal.container, 'animate-in zoom-in-95 duration-200')}>
                <div className={DS.card.accentBar} />

                <div className={cn(DS.modal.body, 'text-center')}>
                    <div className="mb-4 flex justify-center">
                        <span className={DS.badge.brand}>FTTH Manager Cloud</span>
                    </div>

                    <div
                        className={cn(
                            'w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-5 border',
                            autoUpdateFailed
                                ? 'bg-[var(--ds-warning-bg)] border-[var(--ds-warning-border)] text-[var(--ds-warning-text)]'
                                : 'bg-[var(--ds-brand-soft-bg)] border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)]'
                        )}
                    >
                        {autoUpdateFailed && !isClearing ? (
                            <AlertTriangle size={ICON_SIZES.hero} />
                        ) : (
                            <RefreshCw size={ICON_SIZES.hero} className="animate-spin" />
                        )}
                    </div>

                    <h2 className={cn(DS.text.h3, 'mb-2.5')}>
                        {isClearing
                            ? 'Atualizando Sistema...'
                            : autoUpdateFailed
                                ? 'Atualização Necessária'
                                : 'Nova Versão Disponível'}
                    </h2>

                    <p className={cn(DS.text.body, 'mb-5')}>
                        {autoUpdateFailed && !isClearing
                            ? 'Não foi possível concluir a atualização automática. Clique no botão abaixo para limpar o cache e atualizar manualmente.'
                            : 'Uma nova versão do FTTH Manager Cloud foi detectada. Estamos atualizando automaticamente para garantir compatibilidade e segurança.'}
                    </p>

                    {/* Comparativo de versões */}
                    <div className="mb-6 inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--ds-surface-subtle)] border border-[var(--ds-border-default)]">
                        <span className={cn(DS.text.mono, 'font-bold')}>{VERSAO}</span>
                        {requiredVersion && (
                            <>
                                <ArrowRight size={ICON_SIZES.xs} className="text-[var(--ds-text-accent)]" />
                                <span className="font-mono text-xs font-black text-[var(--ds-text-accent)]">
                                    {requiredVersion}
                                </span>
                            </>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => handleForceUpdate(true)}
                        disabled={isClearing}
                        className={cn(DS.button.primary, 'w-full')}
                    >
                        <RefreshCw
                            size={ICON_SIZES.md}
                            className={isClearing ? 'animate-spin' : undefined}
                        />
                        <span>{isClearing ? 'Atualizando sistema...' : 'Atualizar Agora'}</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ForceUpdateController;
