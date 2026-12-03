/*
 * Linha colapsável "Especificações" (recolhida por padrão) para exibição organizada
 * das especificações técnicas preenchidas nos painéis de detalhe e cards internos.
 */

import React, { useState, useEffect } from 'react';
import { ChevronDown, ChevronRight, ClipboardList } from 'lucide-react';
import { getFilledSpecs } from '../config/itemSpecifications';
import { cn } from '../theme/designSystem';

const SpecificationsSection = ({ item, compact = false, className = '' }) => {
    const [isExpanded, setIsExpanded] = useState(false);
    const filledSpecs = getFilledSpecs(item);

    // Recolhe novamente ao trocar de item
    useEffect(() => {
        setIsExpanded(false);
    }, [item?.id]);

    if (filledSpecs.length === 0) return null;

    return (
        <section className={cn(compact ? 'space-y-1.5' : 'space-y-2', className)}>
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    setIsExpanded((prev) => !prev);
                }}
                aria-expanded={isExpanded}
                className={cn(
                    'w-full flex items-center gap-2 group select-none text-left',
                    compact ? 'py-1' : 'py-1.5 gap-2.5'
                )}
            >
                <span
                    className={cn(
                        'flex items-center gap-1.5 font-black uppercase tracking-[0.18em] text-[var(--ds-text-secondary)] group-hover:text-[var(--ds-text-primary)] transition-colors shrink-0',
                        compact ? 'text-[10px]' : 'text-xs'
                    )}
                >
                    {isExpanded ? (
                        <ChevronDown size={compact ? 13 : 15} className="text-[var(--ds-text-accent)] shrink-0" />
                    ) : (
                        <ChevronRight size={compact ? 13 : 15} className="text-[var(--ds-text-muted)] group-hover:text-[var(--ds-text-accent)] transition-colors shrink-0" />
                    )}
                    <ClipboardList size={compact ? 11 : 13} className="text-[var(--ds-text-accent)] shrink-0" />
                    <span>Especificações</span>
                </span>

                <span className="flex-1 h-px bg-[var(--ds-border-default)] group-hover:bg-[var(--ds-border-hover)] transition-colors" />

                <span
                    className={cn(
                        'rounded-full font-extrabold bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)] shrink-0',
                        compact ? 'px-1.5 py-0 text-[10px]' : 'px-2 py-0.5 text-[11px]'
                    )}
                >
                    {filledSpecs.length}
                </span>
            </button>

            {isExpanded && (
                <div
                    className={cn(
                        'rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150',
                        compact ? 'p-2.5 bg-[var(--ds-surface-subtle)]/50' : 'p-3 shadow-sm'
                    )}
                >
                    <dl className={cn('grid gap-2.5', compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2')}>
                        {filledSpecs.map(({ key, label, value }) => (
                            <div
                                key={key}
                                className="min-w-0 rounded-lg bg-[var(--ds-surface-subtle)]/60 border border-[var(--ds-border-subtle)] px-2.5 py-2"
                            >
                                <dt className="text-[10px] font-bold uppercase tracking-wider text-[var(--ds-text-muted)] truncate">
                                    {label}
                                </dt>
                                <dd className="text-xs font-bold text-[var(--ds-text-primary)] mt-0.5 break-words">
                                    {value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </div>
            )}
        </section>
    );
};

export default SpecificationsSection;
