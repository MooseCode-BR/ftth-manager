/*
 * Componente responsável por exibir um popup para instalar o PWA.
 * Substitui o popup nativo do navegador pelo padrão do Design System (Light & Dark).
 */

import React, { useState, useEffect } from 'react';
import { Download, X } from 'lucide-react';
import { DS, ICON_SIZES, cn } from '../theme/designSystem';

const InstallPwaPopup = () => {
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [showPopup, setShowPopup] = useState(false);

    useEffect(() => {
        // Escuta o evento que o navegador dispara quando o app está pronto para ser instalado
        const handleBeforeInstallPrompt = (e) => {
            e.preventDefault();
            setDeferredPrompt(e);
            setShowPopup(true);
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

        // Oculta o popup automaticamente assim que o app for instalado
        const handleAppInstalled = () => {
            setDeferredPrompt(null);
            setShowPopup(false);
        };

        window.addEventListener('appinstalled', handleAppInstalled);

        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
            window.removeEventListener('appinstalled', handleAppInstalled);
        };
    }, []);

    // Lida com o clique no botão de Instalar
    const handleInstallClick = async () => {
        if (!deferredPrompt) return;

        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        console.log(`Escolha do usuário: ${outcome}`);

        setDeferredPrompt(null);
        setShowPopup(false);
    };

    const handleDismiss = () => {
        setShowPopup(false);
    };

    if (!showPopup) return null;

    return (
        <div
            className="fixed top-5 left-1/2 -translate-x-1/2 w-[92%] max-w-[400px] z-[9999] pointer-events-auto"
            role="dialog"
            aria-label="Instalar FTTH Manager Cloud"
        >
            <div className="rounded-2xl bg-[var(--ds-surface-glass)] border border-[var(--ds-border-default)] backdrop-blur-xl shadow-2xl overflow-hidden text-[var(--ds-text-primary)] animate-in fade-in slide-in-from-top-4 duration-300">
                <div className={DS.card.accentBar} />

                <div className="p-4 flex flex-col gap-4">
                    {/* Cabeçalho com Logo, Textos e Botão Fechar */}
                    <div className="flex items-start gap-3">
                        <img
                            src="/pwa-192x192.png"
                            alt="FTTH Manager Logo"
                            className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[var(--ds-border-default)] shadow-sm"
                        />

                        <div className="flex-1 min-w-0">
                            <span className="block font-brand text-[10px] uppercase tracking-[0.22em] text-[var(--ds-text-accent)] leading-none mb-1">
                                Aplicativo
                            </span>
                            <h3 className="text-sm sm:text-base font-extrabold text-[var(--ds-text-primary)] leading-tight truncate">
                                FTTH Manager Cloud
                            </h3>
                            <p className={cn(DS.text.muted, 'mt-1 leading-snug')}>
                                Instale nosso app para acesso rápido e melhor experiência!
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={handleDismiss}
                            className={cn(DS.button.iconSurface, 'w-8 h-8 shrink-0')}
                            title="Fechar"
                            aria-label="Dispensar instalação"
                        >
                            <X size={ICON_SIZES.sm} />
                        </button>
                    </div>

                    {/* Botões de Ação */}
                    <div className="flex items-center justify-end gap-2.5">
                        <button
                            type="button"
                            onClick={handleDismiss}
                            className={cn(DS.button.neutral, 'py-2.5 px-4 text-xs')}
                        >
                            Agora não
                        </button>
                        <button
                            type="button"
                            onClick={handleInstallClick}
                            className={cn(DS.button.primary, 'py-2.5 px-4 text-xs')}
                        >
                            <Download size={ICON_SIZES.sm} />
                            <span>Instalar App</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default InstallPwaPopup;
