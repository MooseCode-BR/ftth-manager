/*
 * Componentes reutilizáveis de UI para histórico transacional:
 * - DraftActionBar: barra flutuante condicional no rodapé (Desfazer, Refazer, Original, Redefinir, Salvar)
 * - ComparingOriginalBanner: aviso flutuante no topo durante o modo Comparar Original
 * - UnsavedChangesModal: modal de 3 opções ao tentar sair sem salvar (Salvar, Descartar, Cancelar)
 * - HistoryLimitModal: aviso ao atingir o limite de 200 alterações com opção de salvar agora
 */

import React, { memo, useState, useEffect, useRef } from 'react';
import {
    Undo2,
    Redo2,
    Eye,
    EyeOff,
    RotateCcw,
    Save,
    Loader2,
    AlertTriangle,
    Trash2,
    X,
} from 'lucide-react';
import ModalPortal from './ModalPortal';
import { DS, ICON_SIZES, cn } from '../theme/designSystem';

// ============================================================================
// 1. BARRA FLUTUANTE CONDICIONAL NO RODAPÉ
// ============================================================================
export const DraftActionBar = memo(({
    visible,
    canUndo,
    canRedo,
    isComparing,
    isSaving,
    pastCount = 0,
    onUndo,
    onRedo,
    onToggleCompare,
    onRequestReset,
    onSave,
}) => {
    const wrapperRef = useRef(null);
    const [showLabels, setShowLabels] = useState(false);

    // Adapta rótulos à largura REAL do container (drawer lateral estreito / smartphone = só ícones; maximizado / tela larga = ícone + texto)
    useEffect(() => {
        if (!visible) return undefined;
        const el = wrapperRef.current;
        if (!el) return undefined;

        const checkWidth = () => {
            setShowLabels(el.clientWidth >= 540);
        };
        checkWidth();

        const ro = new ResizeObserver(checkWidth);
        ro.observe(el);
        return () => ro.disconnect();
    }, [visible]);

    if (!visible) return null;

    const iconBtnBase = cn(
        'h-9 rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap disabled:opacity-35 disabled:pointer-events-none',
        showLabels ? 'w-auto px-3' : 'w-9 p-0'
    );
    const idleBtn =
        'bg-[var(--ds-surface-subtle)] border-[var(--ds-border-default)] text-[var(--ds-text-primary)] hover:bg-[var(--ds-surface-subtle-hover)] hover:border-[var(--ds-border-hover)]';
    const activeBtn =
        'bg-[var(--ds-brand-soft-bg)] border-[var(--ds-brand-primary)] text-[var(--ds-text-accent)] shadow-sm';

    return (
        <div
            ref={wrapperRef}
            className="pointer-events-none absolute inset-x-0 bottom-3 sm:bottom-4 z-40 flex justify-center px-3"
        >
            <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-2 rounded-2xl bg-[var(--ds-surface-card)] border border-[var(--ds-brand-primary)]/45 shadow-2xl shadow-black/25 animate-in fade-in slide-in-from-bottom-3 duration-200 max-w-full"
            >
                {/* Desfazer */}
                <button
                    type="button"
                    onClick={onUndo}
                    disabled={!canUndo}
                    className={cn(iconBtnBase, idleBtn)}
                    title="Desfazer (Ctrl+Z)"
                    aria-label="Desfazer"
                >
                    <Undo2 size={ICON_SIZES.sm} className="shrink-0" />
                    {showLabels && <span>Desfazer</span>}
                </button>

                {/* Refazer */}
                <button
                    type="button"
                    onClick={onRedo}
                    disabled={!canRedo}
                    className={cn(iconBtnBase, idleBtn)}
                    title="Refazer (Ctrl+Y)"
                    aria-label="Refazer"
                >
                    <Redo2 size={ICON_SIZES.sm} className="shrink-0" />
                    {showLabels && <span>Refazer</span>}
                </button>

                <div className="w-px h-6 bg-[var(--ds-border-default)] shrink-0 mx-0.5" />

                {/* Comparar com estado original (antes da 1ª alteração / último salvamento) */}
                <button
                    type="button"
                    onClick={onToggleCompare}
                    disabled={isSaving}
                    className={cn(iconBtnBase, isComparing ? activeBtn : idleBtn)}
                    title={isComparing ? 'Voltar para suas alterações' : 'Ver como estava antes das alterações'}
                    aria-label="Comparar com estado original"
                >
                    {isComparing ? (
                        <EyeOff size={ICON_SIZES.sm} className="shrink-0" />
                    ) : (
                        <Eye size={ICON_SIZES.sm} className="shrink-0" />
                    )}
                    {showLabels && <span>{isComparing ? 'Voltar' : 'Original'}</span>}
                </button>

                {/* Redefinir (com confirmação) */}
                <button
                    type="button"
                    onClick={onRequestReset}
                    disabled={isSaving || (pastCount === 0 && !canRedo)}
                    className={cn(
                        iconBtnBase,
                        'bg-[var(--ds-surface-subtle)] border-[var(--ds-border-default)] text-[var(--ds-error-text)] hover:bg-[var(--ds-error-bg)] hover:border-[var(--ds-error-border)]'
                    )}
                    title="Redefinir alterações"
                    aria-label="Redefinir alterações"
                >
                    <RotateCcw size={ICON_SIZES.sm} className="shrink-0" />
                    {showLabels && <span>Redefinir</span>}
                </button>

                <div className="w-px h-6 bg-[var(--ds-border-default)] shrink-0 mx-0.5" />

                {/* Salvar alterações */}
                <button
                    type="button"
                    onClick={onSave}
                    disabled={isSaving || pastCount === 0}
                    className={cn(
                        DS.button.primary,
                        'h-9 py-0 text-xs normal-case tracking-normal whitespace-nowrap',
                        showLabels ? 'px-4' : 'px-3'
                    )}
                    title="Salvar alterações (Ctrl+S)"
                    aria-label="Salvar alterações"
                >
                    {isSaving ? (
                        <Loader2 size={ICON_SIZES.sm} className="animate-spin shrink-0" />
                    ) : (
                        <Save size={ICON_SIZES.sm} className="shrink-0" />
                    )}
                    <span>{isSaving ? 'Salvando...' : 'Salvar'}</span>
                </button>
            </div>
        </div>
    );
});

DraftActionBar.displayName = 'DraftActionBar';

// ============================================================================
// 2. BANNER DE MODO COMPARAÇÃO (ACIMA DA BARRA FLUTUANTE, ABAIXO DO HUD)
// ============================================================================
export const ComparingOriginalBanner = memo(({ visible, onExitCompare }) => {
    if (!visible) return null;

    return (
        <div className="pointer-events-none absolute inset-x-0 bottom-[4.5rem] sm:bottom-[5rem] z-40 flex justify-center px-3">
            <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--ds-brand-primary)] text-[var(--ds-brand-on-primary)] shadow-xl border border-black/15 text-xs font-bold animate-in fade-in slide-in-from-bottom-2 duration-150 max-w-[calc(100%-2rem)]"
            >
                <Eye size={14} className="shrink-0" />
                <span className="truncate">Visualizando estado original (somente leitura)</span>
                <button
                    type="button"
                    onClick={onExitCompare}
                    className="px-2 py-0.5 rounded-full bg-black/15 hover:bg-black/25 text-[11px] font-extrabold shrink-0 transition-colors"
                >
                    Voltar
                </button>
            </div>
        </div>
    );
});

ComparingOriginalBanner.displayName = 'ComparingOriginalBanner';

// ============================================================================
// 3. MODAL DE CONFIRMAÇÃO AO SAIR SEM SALVAR (3 OPÇÕES)
// ============================================================================
export const UnsavedChangesModal = memo(({
    isOpen,
    isSaving,
    onSaveAndExit,
    onDiscardAndExit,
    onCancel,
}) => {
    return (
        <ModalPortal isOpen={isOpen} onClose={onCancel}>
            <div
                className="fixed inset-0 bg-[var(--ds-surface-overlay)] flex items-center justify-center p-4 animate-in fade-in duration-150"
                onClick={(e) => {
                    if (e.target === e.currentTarget && !isSaving) onCancel && onCancel();
                }}
            >
                <div className={cn(DS.modal.container, 'max-w-sm')}>
                    <div className={DS.card.accentBar} />
                    <div className="p-5">
                        <div className="flex items-start justify-between gap-3 mb-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center text-[var(--ds-text-accent)] shrink-0">
                                    <AlertTriangle size={ICON_SIZES.md} />
                                </div>
                                <div>
                                    <span className="block font-brand text-[10px] uppercase tracking-[0.2em] text-[var(--ds-text-accent)] leading-none mb-0.5">
                                        Atenção
                                    </span>
                                    <h3 className="text-base font-black text-[var(--ds-text-primary)] leading-tight">
                                        Alterações não salvas
                                    </h3>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={onCancel}
                                disabled={isSaving}
                                className={DS.button.iconSurface}
                                aria-label="Cancelar"
                            >
                                <X size={ICON_SIZES.md} />
                            </button>
                        </div>

                        <p className={cn(DS.text.body, 'mb-5')}>
                            Você possui alterações pendentes neste painel. Deseja salvar antes de sair ou descartar tudo?
                        </p>

                        <div className="flex flex-col gap-2">
                            <button
                                type="button"
                                onClick={onSaveAndExit}
                                disabled={isSaving}
                                className={cn(DS.button.primary, 'w-full py-2.5 text-xs')}
                            >
                                {isSaving ? (
                                    <Loader2 size={ICON_SIZES.sm} className="animate-spin" />
                                ) : (
                                    <Save size={ICON_SIZES.sm} />
                                )}
                                <span>{isSaving ? 'Salvando...' : 'Salvar e sair'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={onDiscardAndExit}
                                disabled={isSaving}
                                className={cn(DS.button.danger, 'w-full py-2.5 text-xs')}
                            >
                                <Trash2 size={ICON_SIZES.sm} />
                                <span>Descartar alterações</span>
                            </button>

                            <button
                                type="button"
                                onClick={onCancel}
                                disabled={isSaving}
                                className={cn(DS.button.neutral, 'w-full py-2.5 text-xs')}
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
});

UnsavedChangesModal.displayName = 'UnsavedChangesModal';

// ============================================================================
// 4. MODAL DE AVISO AO ATINGIR LIMITE DE 200 ALTERAÇÕES NO HISTÓRICO
// ============================================================================
export const HistoryLimitModal = memo(({
    isOpen,
    maxHistory = 200,
    isSaving,
    onSaveNow,
    onContinue,
}) => {
    return (
        <ModalPortal isOpen={isOpen} onClose={onContinue}>
            <div
                className="fixed inset-0 bg-[var(--ds-surface-overlay)] flex items-center justify-center p-4 animate-in fade-in duration-150"
                onClick={(e) => {
                    if (e.target === e.currentTarget && !isSaving) onContinue && onContinue();
                }}
            >
                <div className={cn(DS.modal.container, 'max-w-sm')}>
                    <div className={DS.card.accentBar} />
                    <div className="p-5">
                        <div className="flex items-start justify-between gap-3 mb-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center text-[var(--ds-text-accent)] shrink-0">
                                    <AlertTriangle size={ICON_SIZES.md} />
                                </div>
                                <div>
                                    <span className="block font-brand text-[10px] uppercase tracking-[0.2em] text-[var(--ds-text-accent)] leading-none mb-0.5">
                                        Histórico cheio
                                    </span>
                                    <h3 className="text-base font-black text-[var(--ds-text-primary)] leading-tight">
                                        Limite de {maxHistory} alterações
                                    </h3>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={onContinue}
                                disabled={isSaving}
                                className={DS.button.iconSurface}
                                aria-label="Fechar"
                            >
                                <X size={ICON_SIZES.md} />
                            </button>
                        </div>

                        <p className={cn(DS.text.body, 'mb-5')}>
                            Você atingiu o limite de <strong>{maxHistory} alterações</strong> no histórico de desfazer. Salve agora para confirmar seu trabalho e liberar o histórico, ou continue (os passos mais antigos passarão a ser descartados).
                        </p>

                        <div className="flex flex-col gap-2">
                            <button
                                type="button"
                                onClick={onSaveNow}
                                disabled={isSaving}
                                className={cn(DS.button.primary, 'w-full py-2.5 text-xs')}
                            >
                                {isSaving ? (
                                    <Loader2 size={ICON_SIZES.sm} className="animate-spin" />
                                ) : (
                                    <Save size={ICON_SIZES.sm} />
                                )}
                                <span>{isSaving ? 'Salvando...' : 'Salvar agora'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={onContinue}
                                disabled={isSaving}
                                className={cn(DS.button.neutral, 'w-full py-2.5 text-xs')}
                            >
                                Continuar sem salvar
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
});

HistoryLimitModal.displayName = 'HistoryLimitModal';

export default DraftActionBar;
