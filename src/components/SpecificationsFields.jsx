/*
 * Subformulário retrátil de Especificações Técnicas usado nos modais de criação e edição
 * (ItemModal e AreaModal), renderizando dinamicamente os campos de cada tipo de item.
 */

import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ClipboardList } from 'lucide-react';
import { getSpecSchemaForType } from '../config/itemSpecifications';
import { DS, cn } from '../theme/designSystem';

const SpecificationsFields = ({ itemType, specs = {}, onChange, defaultExpanded = false }) => {
    const schema = getSpecSchemaForType(itemType);
    const [isExpanded, setIsExpanded] = useState(defaultExpanded);

    if (!schema || schema.length === 0) return null;

    const filledCount = schema.reduce(
        (acc, field) => acc + (String(specs?.[field.key] ?? '').trim() ? 1 : 0),
        0
    );

    const handleFieldChange = (key, value) => {
        onChange({
            ...(specs || {}),
            [key]: value,
        });
    };

    return (
        <div className="space-y-2.5 pt-1">
            <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                aria-expanded={isExpanded}
                className="w-full py-1.5 flex items-center gap-2.5 group select-none text-left"
            >
                <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.18em] text-[var(--ds-text-secondary)] group-hover:text-[var(--ds-text-primary)] transition-colors shrink-0">
                    {isExpanded ? (
                        <ChevronDown size={15} className="text-[var(--ds-text-accent)] shrink-0" />
                    ) : (
                        <ChevronRight size={15} className="text-[var(--ds-text-muted)] group-hover:text-[var(--ds-text-accent)] transition-colors shrink-0" />
                    )}
                    <ClipboardList size={13} className="text-[var(--ds-text-accent)] shrink-0" />
                    <span>Especificações</span>
                </span>

                <span className="flex-1 h-px bg-[var(--ds-border-default)] group-hover:bg-[var(--ds-border-hover)] transition-colors" />

                {filledCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)] shrink-0">
                        {filledCount}
                    </span>
                )}
            </button>

            {isExpanded && (
                <div className="p-3 rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-subtle)]/50 space-y-3 animate-in fade-in slide-in-from-top-1 duration-150">
                    {schema.map((field) => {
                        const value = specs?.[field.key] ?? '';
                        return (
                            <div key={field.key} className="space-y-1">
                                <label className={DS.input.label}>
                                    {field.label}
                                    {field.unit && (
                                        <span className="ml-1 font-normal normal-case text-[var(--ds-text-subtle)]">
                                            ({field.unit})
                                        </span>
                                    )}
                                </label>

                                {field.type === 'select' ? (
                                    <select
                                        value={value}
                                        onChange={(e) => handleFieldChange(field.key, e.target.value)}
                                        className={cn(DS.input.base, 'py-2.5 text-sm')}
                                    >
                                        <option value="">Selecionar...</option>
                                        {field.options.map((opt) => (
                                            <option key={opt} value={opt}>
                                                {opt}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        type="text"
                                        value={value}
                                        onChange={(e) => handleFieldChange(field.key, e.target.value)}
                                        placeholder={field.placeholder || ''}
                                        className={cn(DS.input.base, 'py-2.5 text-sm')}
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default SpecificationsFields;
