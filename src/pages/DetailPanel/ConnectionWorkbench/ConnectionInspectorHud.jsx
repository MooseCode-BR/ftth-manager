/*
 * Inspector HUD compacto na base da Bancada de Conexões.
 * Substitui o tooltip intrusivo que tampava as fibras: exibe Origem <-> Destino,
 * sinais ópticos, auditoria enxuta e botão rápido de desconectar sem cobrir o canvas.
 */

import React, { memo } from 'react';
import { ArrowLeftRight, Zap, Trash2, X, User, Clock, Lightbulb, LightbulbOff } from 'lucide-react';
import useUserInfo from '../../../hooks/useUserInfo';
import { DS, cn } from '../../../theme/designSystem';

const formatShortDate = (dateStr) => {
    if (!dateStr) return '';
    try {
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return '';
    }
};

const ConnectionInspectorHud = memo(({
    connectionDetails,
    isPinned,
    hasBottomDraftBar = false,
    isComparingOriginal = false,
    onDisconnect,
    onClose,
}) => {
    const authorId = connectionDetails?.createdBy || connectionDetails?.modifiedBy || null;
    const { userInfo } = useUserInfo(authorId);

    if (!connectionDetails) return null;

    const {
        id,
        type,
        fromLabel,
        toLabel,
        fromColor,
        toColor,
        signals = [],
        isLit = false,
        createdAt,
        modifiedAt,
    } = connectionDetails;

    const authorName = userInfo?.displayName || userInfo?.email || '';
    const dateLabel = formatShortDate(modifiedAt || createdAt);
    const hasAudit = Boolean(authorName || dateLabel);

    return (
        <div
            className={cn(
                'pointer-events-none absolute inset-x-0 z-40 flex justify-center px-3 transition-all duration-200',
                hasBottomDraftBar && isComparingOriginal
                    ? 'bottom-[7.25rem] sm:bottom-[7.75rem]'
                    : hasBottomDraftBar
                        ? 'bottom-[4.5rem] sm:bottom-[5rem]'
                        : 'bottom-3 sm:bottom-4'
            )}
        >
            <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className={cn(
                    'w-full max-w-xl rounded-2xl bg-[var(--ds-surface-card)] border shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150',
                    isPinned
                        ? 'pointer-events-auto border-[var(--ds-brand-primary)] ring-1 ring-[var(--ds-brand-primary)]/40'
                        : 'pointer-events-none border-[var(--ds-border-default)]'
                )}
            >
                <div className="h-1 w-full bg-[var(--ds-brand-primary)]" />

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                        {/* Linha 1: Origem <-> Destino + Tipo */}
                        <div className="flex items-center flex-wrap gap-1.5 text-xs font-bold text-[var(--ds-text-primary)]">
                            <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                                <span
                                    className="w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                                    style={{ backgroundColor: fromColor || '#94a3b8' }}
                                />
                                <span className="truncate">{fromLabel}</span>
                            </span>

                            <ArrowLeftRight size={12} className="text-[var(--ds-text-accent)] shrink-0" />

                            <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                                <span
                                    className="w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                                    style={{ backgroundColor: toColor || '#94a3b8' }}
                                />
                                <span className="truncate">{toLabel}</span>
                            </span>

                            <span className="ml-auto sm:ml-1 inline-flex items-center gap-1.5 shrink-0">
                                <span
                                    className={cn(
                                        'inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded border',
                                        isLit
                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/35'
                                            : 'bg-[var(--ds-surface-subtle)] text-[var(--ds-text-muted)] border-[var(--ds-border-default)]'
                                    )}
                                    title={isLit ? 'Fibra acesa (com luz)' : 'Fibra apagada (sem luz)'}
                                >
                                    {isLit ? <Lightbulb size={10} /> : <LightbulbOff size={10} />}
                                    <span>{isLit ? 'Acesa' : 'Apagada'}</span>
                                </span>

                                <span className="text-[9px] font-brand uppercase tracking-widest px-1.5 py-0.5 rounded bg-[var(--ds-surface-subtle)] border border-[var(--ds-border-default)] text-[var(--ds-text-muted)]">
                                    {type === 'PATCH' ? 'Patch' : 'Fusão'}
                                </span>
                            </span>
                        </div>

                        {/* Linha 2: Sinais + Auditoria compacta */}
                        {(signals.length > 0 || hasAudit) && (
                            <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
                                {signals.length > 0 && (
                                    <div className="flex items-center flex-wrap gap-1">
                                        {signals.map((sig, idx) => (
                                            <span
                                                key={sig.id || idx}
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)] max-w-[200px]"
                                            >
                                                <Zap size={10} className="shrink-0" />
                                                <span className="truncate">{sig.name}</span>
                                            </span>
                                        ))}
                                    </div>
                                )}

                                {hasAudit && (
                                    <div className="flex items-center gap-2 text-[10px] text-[var(--ds-text-muted)] min-w-0">
                                        {authorName && (
                                            <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
                                                <User size={10} className="shrink-0" />
                                                <span className="truncate font-semibold text-[var(--ds-text-secondary)]">
                                                    {authorName}
                                                </span>
                                            </span>
                                        )}
                                        {dateLabel && (
                                            <span className="inline-flex items-center gap-1 font-mono shrink-0">
                                                <Clock size={10} className="shrink-0" />
                                                <span>{dateLabel}</span>
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Ações rápidas quando a conexão está fixada (clicada/tocada) */}
                    {isPinned && (
                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => onDisconnect && onDisconnect(id)}
                                className={cn(DS.button.danger, 'h-8 w-8 p-0 sm:w-auto sm:px-3 text-[11px]')}
                                title="Remover conexão"
                                aria-label="Remover conexão"
                            >
                                <Trash2 size={14} className="shrink-0" />
                                <span className="hidden sm:inline">Desconectar</span>
                            </button>
                            <button
                                type="button"
                                onClick={onClose}
                                className={cn(DS.button.iconSurface, 'w-8 h-8')}
                                title="Fechar detalhes"
                                aria-label="Fechar detalhes"
                            >
                                <X size={15} />
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
});

ConnectionInspectorHud.displayName = 'ConnectionInspectorHud';

export default ConnectionInspectorHud;
